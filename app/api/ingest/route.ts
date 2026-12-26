import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { isAllowedTtsLanguageCode } from "@/lib/languages";
import { parseDocumentWithVision } from "@/lib/sarvam-client";
import {
  DailyCapExceededError,
  enforceRequestGuards,
  getHourlyRateLimit,
  HOUR_MS,
  validateFileMagicBytes,
} from "@/lib/security";
import {
  clearActiveVisualContext,
  getCachedVisualContext,
  getOrCreateSession,
  loadSessionAsync,
  persistSessionAsync,
  saveGlobalOcrCacheAsync,
  setVisualContext,
} from "@/lib/session-store";
import type { IngestResponse } from "@/lib/types";
import {
  buildFallbackVisualContext,
  sanitizeFileName,
  structureVisionOutput,
} from "@/lib/visual-context";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_MULTIPART_BYTES = MAX_FILE_BYTES + 256 * 1024; // small overhead for multipart headers

function sha256Hex(input: Uint8Array | string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export async function DELETE(request: Request) {
  const guardErr = await enforceRequestGuards(request, {
    route: "ingest_clear",
    limit: 30,
    windowMs: 60_000,
  });
  if (guardErr) return guardErr;

  const body = (await request.json().catch(() => null)) as { sessionId?: string } | null;
  if (body?.sessionId) {
    clearActiveVisualContext(body.sessionId);
  }
  return NextResponse.json({ ok: true });
}

export async function POST(request: Request) {
  const guardErr = await enforceRequestGuards(request, {
    route: "ingest",
    label: "document uploads",
    limit: getHourlyRateLimit("RATE_LIMIT_INGEST_PER_HOUR", 15),
    windowMs: HOUR_MS,
  });
  if (guardErr) return guardErr;

  const start = Date.now();
  const correlationId = crypto.randomUUID().slice(0, 8);

  try {
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      // Reject oversized payloads BEFORE buffering multipart body into RAM
      const contentLength = Number(request.headers.get("content-length") || "0");
      if (contentLength > MAX_MULTIPART_BYTES) {
        return NextResponse.json(
          { error: "Upload exceeds the 10 MB limit.", correlationId },
          { status: 413, headers: { "x-correlation-id": correlationId } }
        );
      }

      const formData = await request.formData();
      const file = formData.get("file");
      const rawText = formData.get("text");
      const sessionIdInput = formData.get("sessionId");
      const languageInput = (formData.get("language") as string | null)?.trim() || "en-IN";
      const language = isAllowedTtsLanguageCode(languageInput) ? languageInput : "en-IN";
      const docContentTypeRaw = (formData.get("contentType") as string | null) || "printed";
      const docContentType =
        docContentTypeRaw === "handwritten" || docContentTypeRaw === "mixed"
          ? docContentTypeRaw
          : "printed";

      const rawSessId = typeof sessionIdInput === "string" ? sessionIdInput : undefined;
      if (rawSessId) await loadSessionAsync(rawSessId);
      const session = getOrCreateSession(rawSessId);

      if (file instanceof File && file.size > 0) {
        if (file.size > MAX_FILE_BYTES) {
          return NextResponse.json(
            { error: "File exceeds the 10 MB upload limit.", correlationId },
            { status: 413, headers: { "x-correlation-id": correlationId } }
          );
        }

        const bytes = new Uint8Array(await file.arrayBuffer());
        const detectedKind = validateFileMagicBytes(bytes);
        if (!detectedKind) {
          return NextResponse.json(
            {
              error: "File contents do not match PNG, JPEG, WebP, or PDF format.",
              correlationId,
            },
            { status: 400, headers: { "x-correlation-id": correlationId } }
          );
        }

        const safeName = sanitizeFileName(file.name) ?? `upload.${detectedKind}`;
        const sourceType: "image" | "pdf" = detectedKind === "pdf" ? "pdf" : "image";
        const canonicalMime =
          detectedKind === "pdf" ? "application/pdf" : `image/${detectedKind}`;
        const imageHash = sha256Hex(bytes);

        const cached = getCachedVisualContext(session.sessionId, imageHash);
        if (cached) {
          const reused = { ...cached, cached: true, latencyMs: Date.now() - start };
          setVisualContext(session.sessionId, reused);
          await saveGlobalOcrCacheAsync(reused);
          await persistSessionAsync(session);
          const payload: IngestResponse = {
            sessionId: session.sessionId,
            sourceType: reused.sourceType,
            fileName: reused.fileName ?? safeName,
            extractedText: reused.ocrText,
            imageHash,
            visualContext: reused,
            visionStatus: "cached",
            cached: true,
            jobId: reused.jobId,
            language: reused.language,
            latencyMs: Date.now() - start,
          };
          return NextResponse.json(payload, {
            headers: { "x-correlation-id": correlationId },
          });
        }

        try {
          const visionResult = await parseDocumentWithVision({
            file: new Blob([bytes], { type: canonicalMime }),
            fileName: safeName,
            language,
            contentType: docContentType,
            signal: request.signal,
          });

          const statusOverride = visionResult.partial
            ? "partial_ok"
            : visionResult.extractedText.trim()
              ? "ok"
              : "empty";

          const visualContext = structureVisionOutput({
            imageHash,
            fileName: safeName,
            sourceType,
            rawOcrText: visionResult.extractedText,
            latencyMs: Date.now() - start,
            jobId: visionResult.jobId,
            language,
            visionStatus: statusOverride,
          });
          setVisualContext(session.sessionId, visualContext);
          await saveGlobalOcrCacheAsync(visualContext);
          await persistSessionAsync(session);

          const resHeaders: Record<string, string> = { "x-correlation-id": correlationId };
          if (statusOverride === "partial_ok") {
            resHeaders["X-Omni-Vision-Fallback"] = "partial";
          }

          const payload: IngestResponse = {
            sessionId: session.sessionId,
            sourceType,
            fileName: safeName,
            extractedText: visualContext.ocrText,
            imageHash,
            visualContext,
            visionStatus: visualContext.visionStatus,
            cached: false,
            jobId: visionResult.jobId,
            language,
            latencyMs: visualContext.latencyMs,
            warning:
              visualContext.visionStatus === "empty"
                ? "Couldn't find any text here. Try a straighter, brighter photo."
                : visualContext.visionStatus === "partial_ok"
                  ? "Sarvam Vision returned partial extraction. Verify uncertain details before relying on them."
                  : visualContext.untrustedWarning
                    ? "Instruction-like text was detected in the image and fenced as untrusted data."
                    : undefined,
          };

          return NextResponse.json(payload, { headers: resHeaders });
        } catch (err) {
          if (err instanceof DailyCapExceededError) {
            return NextResponse.json(
              { error: err.message, correlationId, dailyCapReached: true },
              { status: 429, headers: { "x-correlation-id": correlationId } }
            );
          }
          if (request.signal.aborted) {
            return NextResponse.json(
              { error: "Upload cancelled.", correlationId },
              { status: 499, headers: { "x-correlation-id": correlationId } }
            );
          }

          const message = err instanceof Error ? err.message : "Vision processing failed.";
          const timedOut = /timed out|timeout|abort/i.test(message);
          const fallbackCtx = buildFallbackVisualContext({
            imageHash,
            fileName: safeName,
            sourceType,
            reason: message,
            timedOut,
            latencyMs: Date.now() - start,
          });
          setVisualContext(session.sessionId, fallbackCtx);
          await persistSessionAsync(session);

          const payload: IngestResponse = {
            sessionId: session.sessionId,
            sourceType,
            fileName: safeName,
            extractedText: "",
            imageHash,
            visualContext: fallbackCtx,
            visionStatus: fallbackCtx.visionStatus,
            cached: false,
            language,
            latencyMs: fallbackCtx.latencyMs,
            warning: timedOut
              ? "Sarvam Vision timed out. Continuing without OCR text. You can retry or describe the exhibit."
              : "Sarvam Vision was unavailable. Continuing without OCR text.",
          };

          return NextResponse.json(payload, {
            status: 200,
            headers: {
              "x-correlation-id": correlationId,
              "X-Omni-Vision-Fallback": timedOut ? "timeout" : "error",
            },
          });
        }
      }

      if (typeof rawText === "string" && rawText.trim()) {
        const cleaned = rawText.trim().slice(0, 40_000);
        const imageHash = sha256Hex(cleaned);
        const visualContext = structureVisionOutput({
          imageHash,
          sourceType: "text",
          rawOcrText: cleaned,
          latencyMs: Date.now() - start,
          visionStatus: "text_only",
        });
        setVisualContext(session.sessionId, visualContext);
        await saveGlobalOcrCacheAsync(visualContext);
        await persistSessionAsync(session);
        const payload: IngestResponse = {
          sessionId: session.sessionId,
          sourceType: "text",
          extractedText: visualContext.ocrText,
          imageHash,
          visualContext,
          visionStatus: "text_only",
          cached: false,
          latencyMs: visualContext.latencyMs,
        };
        return NextResponse.json(payload, {
          headers: { "x-correlation-id": correlationId },
        });
      }

      return NextResponse.json(
        { error: "Provide a valid PNG, JPEG, WebP, or PDF file, or non-empty text.", correlationId },
        { status: 400, headers: { "x-correlation-id": correlationId } }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      text?: string;
      sessionId?: string;
      fileName?: string;
      sourceType?: "text" | "pdf";
      sourceKind?: "single" | "chapter";
      pageRange?: string;
      pageNumbers?: number[];
      language?: string;
    } | null;

    const text = body?.text?.trim();
    if (!text) {
      return NextResponse.json(
        { error: "Request body must include non-empty 'text'.", correlationId },
        { status: 400, headers: { "x-correlation-id": correlationId } }
      );
    }

    if (text.length > 40_000) {
      return NextResponse.json(
        {
          error: "Combined text exceeds the 40,000 character chapter limit. Please pick fewer pages.",
          correlationId,
        },
        { status: 413, headers: { "x-correlation-id": correlationId } }
      );
    }

    const clipped = text;
    if (body?.sessionId) await loadSessionAsync(body.sessionId);
    const session = getOrCreateSession(body?.sessionId);
    const imageHash = sha256Hex(clipped);
    const sanitizedPageNumbers = Array.isArray(body?.pageNumbers)
      ? [...new Set(body.pageNumbers.filter((n) => Number.isInteger(n) && n >= 1))]
          .sort((a, b) => a - b)
          .slice(0, 10)
      : undefined;
    const isChapter = body?.sourceKind === "chapter" && (sanitizedPageNumbers?.length ?? 0) > 0;
    const visualContext = structureVisionOutput({
      imageHash,
      fileName: body?.fileName,
      sourceType: body?.sourceType === "pdf" ? "pdf" : "text",
      rawOcrText: clipped,
      language: body?.language,
      latencyMs: Date.now() - start,
      visionStatus: body?.sourceType === "pdf" ? "ok" : "text_only",
    });
    if (isChapter) {
      visualContext.sourceKind = "chapter";
      visualContext.pageNumbers = sanitizedPageNumbers;
      if (typeof body?.pageRange === "string" && body.pageRange.trim()) {
        visualContext.pageRange = body.pageRange.trim().slice(0, 48);
      }
    }
    setVisualContext(session.sessionId, visualContext);
    await saveGlobalOcrCacheAsync(visualContext);
    await persistSessionAsync(session);

    const payload: IngestResponse = {
      sessionId: session.sessionId,
      sourceType: visualContext.sourceType,
      fileName: visualContext.fileName,
      extractedText: visualContext.ocrText,
      imageHash,
      visualContext,
      visionStatus: visualContext.visionStatus,
      cached: false,
      latencyMs: visualContext.latencyMs,
    };

    return NextResponse.json(payload, {
      headers: { "x-correlation-id": correlationId },
    });
  } catch (err) {
    console.error("[ingest]", correlationId, err);
    return NextResponse.json(
      { error: "Could not process this file right now. Please try again.", correlationId },
      { status: 500, headers: { "x-correlation-id": correlationId } }
    );
  }
}
