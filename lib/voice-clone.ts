/**
 * Helpers for W2 "Read it in a family voice" using Sarvam instant voice cloning
 * (`POST https://api.sarvam.ai/voices/clone`, Content Studio voice library).
 * Never calls `/voices/create`; clips and synthesized audio stay strictly in memory.
 */
import { analyzeWavBuffer, MIN_WAV_RMS } from "./talk-mode.ts";

export const VOICE_CLONE_PER_IP_DAILY_CAP = 3;
export const VOICE_CLONE_MIN_DURATION_SEC = 8;
export const VOICE_CLONE_MAX_DURATION_SEC = 15;
export const VOICE_CLONE_MAX_BYTES = 10 * 1024 * 1024; // 10 MB per docs.sarvam.ai/api-reference/voice-cloning/clone
export const VOICE_CLONE_MAX_TEXT_CHARS = 400;
export const VOICE_CLONE_CONSENT_LABEL =
  "This is my own voice, and I agree to use it for this card.";
export const VOICE_CLONE_PRODUCT_LABEL =
  "Voice cloning (Bulbul, Content Studio voice library)";

// Languages accepted by POST /voices/clone per official docs (note Odia is od-IN).
const ALLOWED_CLONE_LANGS = new Set([
  "as-IN",
  "bn-IN",
  "en-IN",
  "gu-IN",
  "hi-IN",
  "kn-IN",
  "ml-IN",
  "mr-IN",
  "od-IN",
  "pa-IN",
  "ta-IN",
  "te-IN",
]);

export function resolveVoiceCloneLanguageCode(code: string): string | null {
  const clean = (code || "").trim();
  if (clean === "or-IN") return "od-IN";
  return ALLOWED_CLONE_LANGS.has(clean) ? clean : null;
}

export interface VoiceCloneValidationResult {
  ok: boolean;
  error?: string;
  noSpeech?: boolean;
  durationSec?: number;
}

/**
 * Validates consent flag, text cap, byte size, WAV duration (8-15 s), and silence
 * before sending any reference clip to Sarvam `POST /voices/clone`.
 */
export function validateVoiceCloneInput(params: {
  consent: boolean;
  text: string;
  bytes: Uint8Array;
  maxBytes?: number;
}): VoiceCloneValidationResult {
  if (!params.consent) {
    return {
      ok: false,
      error: "Please tick the consent box before using your voice.",
    };
  }

  const trimmed = (params.text || "").trim();
  if (!trimmed) {
    return { ok: false, error: "Nothing to read on this card yet." };
  }
  if (trimmed.length > VOICE_CLONE_MAX_TEXT_CHARS) {
    return {
      ok: false,
      error: `Card text must be ${VOICE_CLONE_MAX_TEXT_CHARS} characters or shorter.`,
    };
  }

  const limit = params.maxBytes ?? VOICE_CLONE_MAX_BYTES;
  if (params.bytes.byteLength === 0) {
    return { ok: false, error: "Voice clip is empty. Please record 10 to 15 seconds." };
  }
  if (params.bytes.byteLength > limit) {
    return { ok: false, error: "Voice clip exceeds the 10 MB limit." };
  }

  const wavInfo = analyzeWavBuffer(params.bytes);
  if (!wavInfo) {
    return {
      ok: false,
      error: "Please record a WAV voice clip (10 to 15 seconds).",
    };
  }
  if (wavInfo.durationSec < VOICE_CLONE_MIN_DURATION_SEC) {
    return {
      ok: false,
      error: `Voice clip is too short (${wavInfo.durationSec.toFixed(1)}s). Record 8 to 15 seconds.`,
      durationSec: wavInfo.durationSec,
    };
  }
  if (wavInfo.durationSec > VOICE_CLONE_MAX_DURATION_SEC + 0.25) {
    return {
      ok: false,
      error: `Voice clip is too long (${wavInfo.durationSec.toFixed(1)}s). Keep it to 15 seconds or less.`,
      durationSec: wavInfo.durationSec,
    };
  }
  if (wavInfo.rms < MIN_WAV_RMS) {
    return {
      ok: false,
      noSpeech: true,
      error: "Didn't catch your voice. Record again closer to the mic.",
      durationSec: wavInfo.durationSec,
    };
  }

  return { ok: true, durationSec: wavInfo.durationSec };
}

/**
 * Downsamples Float32 PCM samples to mono 16 kHz 16-bit WAV in the browser
 * with no external library.
 */
export function encodeMonoPcm16Wav(
  chunks: readonly Float32Array[],
  inputSampleRate: number,
  targetSampleRate = 16000
): Uint8Array {
  let totalLen = 0;
  for (const c of chunks) totalLen += c.length;
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outLen = Math.max(1, Math.floor(merged.length / ratio));
  const buf = new ArrayBuffer(44 + outLen * 2);
  const view = new DataView(buf);

  const writeStr = (pos: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(pos + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + outLen * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, targetSampleRate, true);
  view.setUint32(28, targetSampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, outLen * 2, true);

  for (let i = 0; i < outLen; i++) {
    const srcIdx = Math.min(merged.length - 1, Math.floor(i * ratio));
    const sample = Math.max(-1, Math.min(1, merged[srcIdx]));
    view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }

  return new Uint8Array(buf);
}
