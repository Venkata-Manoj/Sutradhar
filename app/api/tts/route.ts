import { getPersonaConfig } from "@/config/personas";
import { isAllowedTtsLanguageCode } from "@/lib/languages";
import { isValidPersonaId } from "@/lib/personas-meta";
import { callLatestTtsStream } from "@/lib/sarvam-client";
import {
  DailyCapExceededError,
  enforceRequestGuards,
  getHourlyRateLimit,
  HOUR_MS,
} from "@/lib/security";
import { sanitizeTextForTts } from "@/lib/tts-utils";
import type { PersonaId } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_TTS_CHARS = 500;
const MAX_TTS_QUEUE = 12;

interface TtsLockState {
  queue: Promise<void>;
  depth: number;
}

// Bounded FIFO lock to respect subscription concurrency limits on Bulbul (bulbul:v4-pro)
const globalForTtsLock = globalThis as unknown as { __omniTtsLock?: TtsLockState };
const lockState: TtsLockState = globalForTtsLock.__omniTtsLock ?? {
  queue: Promise.resolve(),
  depth: 0,
};
globalForTtsLock.__omniTtsLock = lockState;

async function withBoundedTtsLock<T>(signal: AbortSignal, fn: () => Promise<T>): Promise<T> {
  if (lockState.depth >= MAX_TTS_QUEUE) {
    throw new Error("TTS_QUEUE_FULL");
  }
  lockState.depth += 1;

  const prev = lockState.queue;
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  lockState.queue = prev.then(() => next);

  // Stop waiting immediately if client cancels while queued
  let onAbort: (() => void) | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      if (signal.aborted) {
        reject(new DOMException("TTS cancelled while queued", "AbortError"));
        return;
      }
      onAbort = () => reject(new DOMException("TTS cancelled while queued", "AbortError"));
      signal.addEventListener("abort", onAbort, { once: true });
      prev.then(resolve, resolve);
    });
    if (onAbort) signal.removeEventListener("abort", onAbort);

    if (signal.aborted) {
      throw new DOMException("TTS request aborted before synthesis", "AbortError");
    }
    return await fn();
  } finally {
    if (onAbort) signal.removeEventListener("abort", onAbort);
    lockState.depth = Math.max(0, lockState.depth - 1);
    release();
  }
}

export async function POST(request: Request) {
  const guardErr = await enforceRequestGuards(request, {
    route: "tts",
    label: "voice synthesis",
    limit: getHourlyRateLimit("RATE_LIMIT_TTS_PER_HOUR", 30),
    windowMs: HOUR_MS,
  });
  if (guardErr) return guardErr;

  const correlationId = crypto.randomUUID().slice(0, 8);
  const start = Date.now();

  const body = (await request.json().catch(() => null)) as {
    text?: string;
    personaId?: string;
    languageCode?: string;
    codec?: "mp3" | "wav";
    sequence?: number;
    pace?: number;
  } | null;

  const rawText = body?.text?.trim();
  if (!rawText) {
    return new Response(
      JSON.stringify({ error: "Request body must include non-empty 'text'.", correlationId }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const sanitized = sanitizeTextForTts(rawText);
  if (!sanitized) {
    return new Response(
      JSON.stringify({ error: "No speakable text remains after sanitization.", correlationId }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  if (sanitized.length > MAX_TTS_CHARS) {
    return new Response(
      JSON.stringify({
        error: `Text chunk exceeds ${MAX_TTS_CHARS}-character limit (got ${sanitized.length}).`,
        correlationId,
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const personaId: PersonaId = isValidPersonaId(body?.personaId)
    ? body.personaId
    : "expert_guide";
  const config = getPersonaConfig(personaId);

  const requestedLang = body?.languageCode?.trim() || config.voicePreset.languageCode;
  if (!isAllowedTtsLanguageCode(requestedLang)) {
    return new Response(
      JSON.stringify({
        error: `Unsupported TTS language code "${requestedLang}".`,
        correlationId,
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const codec = body?.codec === "wav" ? "wav" : "mp3";
  const sequence = typeof body?.sequence === "number" ? body.sequence : 0;

  const requestedPace =
    typeof body?.pace === "number" && Number.isFinite(body.pace)
      ? Math.max(0.6, Math.min(1.5, body.pace))
      : config.voicePreset.pace;

  try {
    const result = await withBoundedTtsLock(request.signal, async () => {
      const upstream = await callLatestTtsStream({
        text: sanitized,
        languageCode: requestedLang,
        speaker: config.voicePreset.speaker,
        pace: requestedPace,
        pitch: config.voicePreset.pitch,
        loudness: config.voicePreset.loudness,
        outputAudioCodec: codec,
        signal: request.signal,
      });
      const ttfbMs = Date.now() - start;
      const bytes = await upstream.arrayBuffer();
      const warnings = upstream.headers.get("x-tts-warnings") || "";
      const contentType =
        upstream.headers.get("content-type") || (codec === "wav" ? "audio/wav" : "audio/mpeg");
      return { bytes, ttfbMs, warnings, contentType };
    });

    const headers: Record<string, string> = {
      "Content-Type": result.contentType,
      "Cache-Control": "no-store",
      "x-correlation-id": correlationId,
      "x-omni-speaker": config.voicePreset.speaker,
      "x-omni-language": requestedLang,
      "x-omni-sequence": String(sequence),
      "x-omni-tts-model": config.ttsModelLabel,
      "x-omni-ttfb-ms": String(result.ttfbMs),
      "x-omni-total-ms": String(Date.now() - start),
    };
    if (result.warnings) {
      headers["x-tts-warnings"] = result.warnings;
    }

    return new Response(result.bytes, { status: 200, headers });
  } catch (err) {
    if (err instanceof DailyCapExceededError) {
      return new Response(
        JSON.stringify({ error: err.message, correlationId, dailyCapReached: true }),
        { status: 429, headers: { "Content-Type": "application/json", "x-correlation-id": correlationId } }
      );
    }
    if (err instanceof Error && err.message === "TTS_QUEUE_FULL") {
      return new Response(
        JSON.stringify({
          error: "Voice queue is busy. Showing text response while retrying shortly.",
          correlationId,
        }),
        { status: 429, headers: { "Content-Type": "application/json", "Retry-After": "3" } }
      );
    }
    if (err instanceof Error && err.name === "AbortError") {
      return new Response(JSON.stringify({ error: "TTS cancelled.", correlationId }), {
        status: 499,
        headers: { "Content-Type": "application/json", "x-correlation-id": correlationId },
      });
    }
    console.error("[tts]", correlationId, err);
    return new Response(
      JSON.stringify({ error: "Voice playback is unavailable right now. Showing text instead.", correlationId }),
      { status: 502, headers: { "Content-Type": "application/json", "x-correlation-id": correlationId } }
    );
  }
}
