import { getPersonaConfig } from "@/config/personas";
import { PERSONAS_BY_ID } from "@/lib/personas-meta";
import { callLatestTtsStream } from "@/lib/sarvam-client";
import { sanitizeTextForTts } from "@/lib/tts-utils";
import type { PersonaId } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const MAX_TTS_CHARS = 500;

function isValidPersonaId(value: string): value is PersonaId {
  return value in PERSONAS_BY_ID;
}

// Lightweight FIFO lock to respect subscription concurrency limits on Sarvam's latest TTS model
const globalForTtsLock = globalThis as unknown as { __omniTtsQueue?: Promise<void> };

async function withTtsLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForTtsLock.__omniTtsQueue ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForTtsLock.__omniTtsQueue = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

export async function POST(request: Request) {
  const correlationId = crypto.randomUUID().slice(0, 8);
  const start = Date.now();

  const body = (await request.json().catch(() => null)) as {
    text?: string;
    personaId?: string;
    speakerKey?: "primary" | "secondary";
    languageCode?: string;
    codec?: "mp3" | "wav";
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
        error: `Text chunk exceeds Sarvam's latest TTS model ${MAX_TTS_CHARS}-character limit (got ${sanitized.length}). Split into sentences first.`,
        correlationId,
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const personaId: PersonaId =
    body?.personaId && isValidPersonaId(body.personaId) ? body.personaId : "socratic_debater";
  const config = getPersonaConfig(personaId);

  const preset =
    body?.speakerKey === "secondary" && config.secondaryVoicePreset
      ? config.secondaryVoicePreset
      : config.voicePreset;

  const languageCode = body?.languageCode?.trim() || preset.languageCode;
  const codec = body?.codec === "wav" ? "wav" : "mp3";

  try {
    // Buffer the short chunk inside the lock so the next queued segment doesn't trigger a 429 in-flight error
    const result = await withTtsLock(async () => {
      const upstream = await callLatestTtsStream({
        text: sanitized,
        languageCode,
        speaker: preset.speaker,
        pace: preset.pace,
        pitch: preset.pitch,
        loudness: preset.loudness,
        outputAudioCodec: codec,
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
      "x-omni-speaker": preset.speaker,
      "x-omni-tts-model": "Sarvam's latest TTS model",
      "x-omni-ttfb-ms": String(result.ttfbMs),
      "x-omni-total-ms": String(Date.now() - start),
    };
    if (result.warnings) {
      headers["x-tts-warnings"] = result.warnings;
    }

    return new Response(result.bytes, { status: 200, headers });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Voice synthesis failed.";
    return new Response(
      JSON.stringify({ error: message, correlationId }),
      { status: 502, headers: { "Content-Type": "application/json", "x-correlation-id": correlationId } }
    );
  }
}
