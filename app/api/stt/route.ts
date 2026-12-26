import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { isAllowedTtsLanguageCode } from "@/lib/languages";
import { callSaarasStt } from "@/lib/sarvam-client";
import {
  DailyCapExceededError,
  enforceRequestGuards,
  getHourlyRateLimit,
  HOUR_MS,
} from "@/lib/security";
import {
  analyzeWavBuffer,
  isLowConfidenceTranscript,
  MIN_WAV_DURATION_SEC,
  MIN_WAV_RMS,
} from "@/lib/talk-mode";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB (well above 30s webm/wav clips)

export async function POST(request: Request) {
  const guardErr = await enforceRequestGuards(request, {
    route: "stt",
    label: "voice input",
    limit: getHourlyRateLimit("RATE_LIMIT_STT_PER_HOUR", 25),
    windowMs: HOUR_MS,
  });
  if (guardErr) return guardErr;

  const correlationId = crypto.randomUUID().slice(0, 8);

  try {
    const contentLength = Number(request.headers.get("content-length") || "0");
    if (contentLength > MAX_AUDIO_BYTES + 256 * 1024) {
      return NextResponse.json(
        { error: "Audio clip exceeds the 5 MB limit.", correlationId },
        { status: 413 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const langRaw = (formData.get("languageCode") as string | null)?.trim() || "unknown";
    const languageCode =
      langRaw !== "unknown" && isAllowedTtsLanguageCode(langRaw) ? langRaw : "unknown";
    const currentLangRaw = (formData.get("currentLanguage") as string | null)?.trim() || "";
    const currentLanguage = isAllowedTtsLanguageCode(currentLangRaw) ? currentLangRaw : undefined;
    const modeRaw = (formData.get("mode") as string | null)?.trim() || "transcribe";
    const mode =
      modeRaw === "codemix" ||
      modeRaw === "translate" ||
      modeRaw === "translit" ||
      modeRaw === "verbatim"
        ? modeRaw
        : "transcribe";

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "Provide a non-empty audio recording.", correlationId },
        { status: 400 }
      );
    }
    if (file.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "Audio clip exceeds the 5 MB limit.", correlationId },
        { status: 413 }
      );
    }

    const mime = (file.type || "").split(";")[0].toLowerCase();
    if (mime && !mime.startsWith("audio/") && mime !== "video/webm" && mime !== "application/octet-stream") {
      return NextResponse.json(
        { error: `Unsupported audio format (${mime}).`, correlationId },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());

    // Guard WAV uploads against ultra-short or silent clips before calling Saaras
    const wavInfo = analyzeWavBuffer(bytes);
    if (wavInfo) {
      if (wavInfo.durationSec < MIN_WAV_DURATION_SEC) {
        return NextResponse.json(
          {
            error: "No speech heard. Recording was shorter than half a second.",
            noSpeech: true,
            correlationId,
          },
          { status: 400, headers: { "x-correlation-id": correlationId } }
        );
      }
      if (wavInfo.rms < MIN_WAV_RMS) {
        return NextResponse.json(
          {
            error: "No speech heard. Try speaking closer to the mic.",
            noSpeech: true,
            correlationId,
          },
          { status: 400, headers: { "x-correlation-id": correlationId } }
        );
      }
    }

    const safeMime = mime && mime.startsWith("audio/") ? mime : "audio/webm";
    const result = await callSaarasStt({
      file: new Blob([bytes], { type: safeMime }),
      fileName: file.name?.replace(/[^a-zA-Z0-9._-]/g, "_") || "recording.webm",
      languageCode,
      mode,
      signal: request.signal,
    });

    const detectedLanguageCode = result.languageCode || languageCode;
    const lowConfidence = isLowConfidenceTranscript({
      transcript: result.transcript,
      detectedLanguageCode,
      currentLanguageCode: currentLanguage,
    });

    return NextResponse.json(
      {
        transcript: result.transcript,
        languageCode: detectedLanguageCode,
        lowConfidence,
        model: "saaras:v4",
        latencyMs: result.latencyMs,
      },
      { headers: { "x-correlation-id": correlationId } }
    );
  } catch (err) {
    if (err instanceof DailyCapExceededError) {
      return NextResponse.json(
        { error: err.message, correlationId, dailyCapReached: true },
        { status: 429, headers: { "x-correlation-id": correlationId } }
      );
    }
    if (request.signal.aborted) {
      return NextResponse.json({ error: "Transcription cancelled." }, { status: 499 });
    }
    console.error("[stt]", correlationId, err);
    return NextResponse.json(
      { error: "Could not transcribe audio right now. Please try again.", correlationId },
      { status: 502, headers: { "x-correlation-id": correlationId } }
    );
  }
}
