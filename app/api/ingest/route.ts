import { NextResponse } from "next/server";
import { parseDocumentWithVision } from "@/lib/sarvam-client";
import { getOrCreateSession } from "@/lib/session-store";
import type { IngestResponse } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per PRD NFR-02
const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "application/pdf",
]);

function inferSourceType(mimeType: string, fileName: string): "image" | "pdf" {
  if (mimeType === "application/pdf" || fileName.toLowerCase().endsWith(".pdf")) {
    return "pdf";
  }
  return "image";
}

export async function POST(request: Request) {
  const start = Date.now();
  const correlationId = crypto.randomUUID().slice(0, 8);

  try {
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      const rawText = formData.get("text");
      const sessionIdInput = formData.get("sessionId");
      const language = (formData.get("language") as string | null) || "en-IN";
      const docContentType =
        (formData.get("contentType") as "printed" | "handwritten" | "mixed" | null) || "printed";

      const session = getOrCreateSession(
        typeof sessionIdInput === "string" ? sessionIdInput : undefined
      );

      if (file instanceof File && file.size > 0) {
        if (file.size > MAX_FILE_BYTES) {
          return NextResponse.json(
            { error: "File exceeds the 10 MB upload limit.", correlationId },
            { status: 413 }
          );
        }

        const mime = file.type || "";
        const extOk = /\.(png|jpe?g|pdf)$/i.test(file.name);
        if (!ALLOWED_MIME_TYPES.has(mime) && !extOk) {
          return NextResponse.json(
            {
              error: `Unsupported file type (${mime || file.name}). Upload PNG, JPG, or PDF.`,
              correlationId,
            },
            { status: 400 }
          );
        }

        const visionResult = await parseDocumentWithVision({
          file,
          fileName: file.name,
          language,
          contentType: docContentType,
        });

        const payload: IngestResponse = {
          sessionId: session.sessionId,
          sourceType: inferSourceType(mime, file.name),
          fileName: file.name,
          extractedText: visionResult.extractedText,
          jobId: visionResult.jobId,
          language,
          latencyMs: Date.now() - start,
        };

        return NextResponse.json(payload, {
          headers: { "x-correlation-id": correlationId },
        });
      }

      if (typeof rawText === "string" && rawText.trim()) {
        const payload: IngestResponse = {
          sessionId: session.sessionId,
          sourceType: "text",
          extractedText: rawText.trim(),
          latencyMs: Date.now() - start,
        };
        return NextResponse.json(payload, {
          headers: { "x-correlation-id": correlationId },
        });
      }

      return NextResponse.json(
        { error: "Provide a file (PNG/JPG/PDF) or non-empty text.", correlationId },
        { status: 400 }
      );
    }

    // JSON text submission
    const body = (await request.json().catch(() => null)) as {
      text?: string;
      sessionId?: string;
    } | null;

    const text = body?.text?.trim();
    if (!text) {
      return NextResponse.json(
        { error: "Request body must include non-empty 'text'.", correlationId },
        { status: 400 }
      );
    }

    const session = getOrCreateSession(body?.sessionId);
    const payload: IngestResponse = {
      sessionId: session.sessionId,
      sourceType: "text",
      extractedText: text,
      latencyMs: Date.now() - start,
    };

    return NextResponse.json(payload, {
      headers: { "x-correlation-id": correlationId },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Ingestion failed.";
    return NextResponse.json(
      { error: message, correlationId },
      { status: 500, headers: { "x-correlation-id": correlationId } }
    );
  }
}
