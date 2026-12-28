import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { toDictateLanguageCode } from "@/lib/embeddings";
import {
  checkDemoPasscode,
  consumeDailySarvamCap,
  DailyCapExceededError,
  enforceRequestGuards,
  getDailySarvamCallCap,
  getHourlyRateLimit,
  HOUR_MS,
  isAllowedOrigin,
} from "@/lib/security";
import { checkAudioForSilence } from "@/lib/talk-mode";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_DICTATE_BYTES = 10 * 1024 * 1024; // 10 MB per docs.sarvam.ai/api-reference/dictate/clip

/**
 * Wraps Sarvam Dictate (`POST https://api.sarvam.ai/v2/dictate` — exact path, NO trailing slash).
 * Used for Teach it back voice answers <= 30s so names and keyterms are spelled right.
 * Guards against silent/too-short clips locally before calling Sarvam to prevent hallucinations.
 * Returns both raw `transcript` and finished `text`.
 */
export async function POST(request: Request) {
  const correlationId = crypto.randomUUID().slice(0, 8);
  if (!isAllowedOrigin(request)) {
    return NextResponse.json(
      { error: "Cross-origin or missing-origin request blocked." },
      { status: 403 }
    );
  }
  if (!checkDemoPasscode(request)) {
    return NextResponse.json({ error: "Demo access passcode required." }, { status: 401 });
  }

  const guardErr = await enforceRequestGuards(request, {
    route: "dictate",
    label: "voice dictation",
    limit: getHourlyRateLimit("RATE_LIMIT_STT_PER_HOUR", 25),
    windowMs: HOUR_MS,
  });
  if (guardErr) return guardErr;

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "Didn't catch that. Try again.", noSpeech: true, correlationId },
        { status: 400 }
      );
    }
    if (file.size > MAX_DICTATE_BYTES) {
      return NextResponse.json(
        { error: "Audio clip exceeds the 10 MB limit.", correlationId },
        { status: 413 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const silenceCheck = checkAudioForSilence(bytes, file.type || "");
    if (silenceCheck.noSpeech) {
      return NextResponse.json(
        {
          noSpeech: true,
          error: silenceCheck.reason || "Didn't catch that. Try again.",
          correlationId,
        },
        { status: 200, headers: { "x-correlation-id": correlationId } }
      );
    }

    const langRaw = (formData.get("languageCode") as string | null)?.trim() || "auto";
    const languageCode = toDictateLanguageCode(langRaw);
    const termsRaw = (formData.get("keyterms") as string | null)?.trim() || "";
    let vocabulary: Array<{ word: string }> = [];
    if (termsRaw) {
      try {
        const parsed = JSON.parse(termsRaw) as unknown[];
        if (Array.isArray(parsed)) {
          vocabulary = parsed
            .map((w) => String(w || "").trim().slice(0, 48))
            .filter(Boolean)
            .slice(0, 24)
            .map((word) => ({ word }));
        }
      } catch {
        // ignore invalid keyterms JSON
      }
    }

    const apiKey = process.env.SARVAM_API_KEY?.trim();
    const base = (process.env.SARVAM_BASE_URL?.trim() || "https://api.sarvam.ai").replace(/\/$/, "");
    if (!apiKey) {
      return NextResponse.json(
        { error: "Dictate service is not configured.", correlationId },
        { status: 500 }
      );
    }

    await consumeDailySarvamCap(getDailySarvamCallCap(), new Date(), {
      hasReservedAccess: checkDemoPasscode(request),
    });

    const outForm = new FormData();
    const safeMime = file.type?.split(";")[0].toLowerCase() || "audio/webm";
    outForm.append("file", new Blob([bytes], { type: safeMime }), file.name || "teach-back.webm");
    outForm.append("language_code", languageCode);
    outForm.append("mode", "transcribe");
    outForm.append("style", JSON.stringify({ preset: "clean" }));
    if (vocabulary.length > 0) {
      outForm.append("vocabulary", JSON.stringify(vocabulary));
    }

    const start = Date.now();
    // Exact path without trailing slash (trailing slash returns 307 to http://)
    const res = await fetch(`${base}/v2/dictate`, {
      method: "POST",
      headers: { "api-subscription-key": apiKey },
      body: outForm,
      cache: "no-store",
    });

    if (!res.ok) {
      console.error("[dictate]", correlationId, "HTTP", res.status);
      return NextResponse.json(
        { error: "Could not process voice answer right now.", correlationId },
        { status: 502 }
      );
    }

    const data = (await res.json()) as {
      transcript?: string;
      text?: string;
      language_code?: string | null;
      degraded?: string | null;
    };
    const latencyMs = Date.now() - start;

    return NextResponse.json({
      transcript: (data.transcript || "").trim(),
      text: (data.text || data.transcript || "").trim(),
      languageCode: data.language_code || languageCode,
      degraded: data.degraded ?? null,
      latencyMs,
      product: "Dictate",
    });
  } catch (err) {
    if (err instanceof DailyCapExceededError) {
      return NextResponse.json(
        { error: err.message, dailyCapReached: true, correlationId },
        { status: 429 }
      );
    }
    console.error("[dictate]", correlationId, err);
    return NextResponse.json(
      { error: "Could not dictate right now. Please try again.", correlationId },
      { status: 500 }
    );
  }
}
