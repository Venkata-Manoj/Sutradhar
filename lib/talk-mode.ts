export type TalkState =
  | "idle"
  | "listening"
  | "paused"
  | "transcribing"
  | "thinking"
  | "speaking"
  | "error";

export type TalkEvent =
  | "START"
  | "PAUSE"
  | "RESUME"
  | "STOP"
  | "SILENCE"
  | "MAX_DURATION"
  | "TRANSCRIPT_OK"
  | "NO_SPEECH"
  | "SPEAK_START"
  | "DONE"
  | "BARGE_IN"
  | "ERROR"
  | "CANCEL"
  | "RETRY"
  | "RESET";

export const MAX_TALK_DURATION_MS = 30_000;
export const SILENCE_TIMEOUT_MS = 1_500;
export const SILENCE_RMS_THRESHOLD = 0.018;
export const MIN_SPEECH_DURATION_MS = 400;
export const MIN_WAV_DURATION_SEC = 0.5;
export const MIN_WAV_RMS = 0.008;
export const MIN_COMPRESSED_AUDIO_BYTES = 4000;
export const MAX_EMPTY_CONVERSATION_TURNS = 2;

export function transitionTalkState(state: TalkState, event: TalkEvent): TalkState {
  if (event === "CANCEL" || event === "RESET") return "idle";

  switch (state) {
    case "idle":
      if (event === "START") return "listening";
      return state;
    case "listening":
      if (event === "PAUSE") return "paused";
      if (event === "STOP" || event === "SILENCE" || event === "MAX_DURATION") {
        return "transcribing";
      }
      if (event === "ERROR") return "error";
      return state;
    case "paused":
      if (event === "RESUME") return "listening";
      if (event === "STOP") return "transcribing";
      if (event === "ERROR") return "error";
      return state;
    case "transcribing":
      if (event === "TRANSCRIPT_OK") return "thinking";
      if (event === "NO_SPEECH" || event === "ERROR") return "error";
      return state;
    case "thinking":
      if (event === "SPEAK_START") return "speaking";
      if (event === "DONE") return "idle";
      if (event === "ERROR") return "error";
      return state;
    case "speaking":
      if (event === "BARGE_IN") return "listening";
      if (event === "DONE") return "idle";
      if (event === "ERROR") return "error";
      return state;
    case "error":
      if (event === "START" || event === "RETRY") return "listening";
      return state;
  }
}

export function computeRmsLevel(samples: Float32Array | number[]): number {
  if (!samples || samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    sumSq += samples[i] * samples[i];
  }
  return Math.sqrt(sumSq / samples.length);
}

export interface WavAnalysis {
  durationSec: number;
  rms: number;
  sampleRate: number;
  channels: number;
}

/**
 * Parses a RIFF/WAVE PCM or IEEE float buffer to compute duration and RMS.
 * Returns null when the input is not a valid WAV file.
 */
export function analyzeWavBuffer(bytes: Uint8Array): WavAnalysis | null {
  if (bytes.byteLength < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const riff =
    String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const wave =
    String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (riff !== "RIFF" || wave !== "WAVE") return null;

  let offset = 12;
  let audioFormat = 0;
  let channels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= bytes.byteLength) {
    const chunkId = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    const chunkSize = view.getUint32(offset + 4, true);
    const payloadOffset = offset + 8;

    if (chunkId === "fmt " && chunkSize >= 16 && payloadOffset + 16 <= bytes.byteLength) {
      audioFormat = view.getUint16(payloadOffset, true);
      channels = view.getUint16(payloadOffset + 2, true);
      sampleRate = view.getUint32(payloadOffset + 4, true);
      bitsPerSample = view.getUint16(payloadOffset + 14, true);
    } else if (chunkId === "data") {
      dataOffset = payloadOffset;
      dataSize = Math.min(chunkSize, bytes.byteLength - payloadOffset);
      break;
    }

    offset = payloadOffset + chunkSize + (chunkSize % 2);
  }

  if (
    dataOffset < 0 ||
    channels <= 0 ||
    sampleRate <= 0 ||
    (audioFormat !== 1 && audioFormat !== 3) ||
    (bitsPerSample !== 8 && bitsPerSample !== 16 && bitsPerSample !== 24 && bitsPerSample !== 32)
  ) {
    return null;
  }

  const bytesPerSample = bitsPerSample / 8;
  const totalSamples = Math.floor(dataSize / bytesPerSample);
  if (totalSamples <= 0) {
    return { durationSec: 0, rms: 0, sampleRate, channels };
  }

  const durationSec = totalSamples / (sampleRate * channels);
  let sumSq = 0;

  for (let i = 0; i < totalSamples; i++) {
    const pos = dataOffset + i * bytesPerSample;
    let sample = 0;
    if (audioFormat === 3 && bitsPerSample === 32) {
      sample = view.getFloat32(pos, true);
    } else if (bitsPerSample === 16) {
      sample = view.getInt16(pos, true) / 32768;
    } else if (bitsPerSample === 8) {
      sample = (bytes[pos] - 128) / 128;
    } else if (bitsPerSample === 24) {
      let val = bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16);
      if (val & 0x800000) val |= ~0xffffff;
      sample = val / 8388608;
    }
    sumSq += sample * sample;
  }

  return {
    durationSec,
    rms: Math.sqrt(sumSq / totalSamples),
    sampleRate,
    channels,
  };
}

/**
 * Flags very short transcripts (1-2 words) when Saaras auto-detects a different
 * language from the user's current output language (prevents silence hallucinations
 * from switching languages or auto-sending in Talk/Conversation mode).
 */
export function isLowConfidenceTranscript(params: {
  transcript: string;
  detectedLanguageCode?: string;
  currentLanguageCode?: string;
}): boolean {
  const words = params.transcript.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 2) return false;
  const detected = (params.detectedLanguageCode || "").trim().toLowerCase();
  const current = (params.currentLanguageCode || "").trim().toLowerCase();
  if (!detected || detected === "unknown" || !current || current === "unknown") {
    return false;
  }
  return detected !== current;
}

/**
 * Checks raw audio bytes before calling Sarvam Dictate or Saaras.
 * Rejects short or silent WAV clips via RMS/duration, and tiny webm/ogg clips
 * that carry only container headers with no usable speech.
 */
export function checkAudioForSilence(
  bytes: Uint8Array,
  mime = ""
): { noSpeech: boolean; reason?: string; wavInfo: WavAnalysis | null } {
  const wavInfo = analyzeWavBuffer(bytes);
  if (wavInfo) {
    if (wavInfo.durationSec < MIN_WAV_DURATION_SEC) {
      return {
        noSpeech: true,
        reason: "Didn't catch that. Recording was shorter than half a second. Try again.",
        wavInfo,
      };
    }
    if (wavInfo.rms < MIN_WAV_RMS) {
      return {
        noSpeech: true,
        reason: "Didn't catch that. Try again.",
        wavInfo,
      };
    }
    return { noSpeech: false, wavInfo };
  }

  const normMime = (mime || "").split(";")[0].trim().toLowerCase();
  const isWebmMagic =
    bytes.byteLength >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3;
  const isOggMagic =
    bytes.byteLength >= 4 &&
    bytes[0] === 0x4f &&
    bytes[1] === 0x67 &&
    bytes[2] === 0x67 &&
    bytes[3] === 0x53;

  if (
    (normMime === "audio/webm" ||
      normMime === "video/webm" ||
      normMime === "audio/ogg" ||
      isWebmMagic ||
      isOggMagic) &&
    bytes.byteLength < MIN_COMPRESSED_AUDIO_BYTES
  ) {
    return {
      noSpeech: true,
      reason: "Didn't catch that. Try again.",
      wavInfo: null,
    };
  }

  return { noSpeech: false, wavInfo: null };
}
