/**
 * Pure helpers for T1 Read-Along highlighting and sentence navigation.
 * Bulbul REST/stream APIs do not return word-level timestamps, so word
 * progress inside a sentence is estimated proportionally by character count.
 */

export interface ReadAlongState {
  targetId: string;
  sentenceIndex: number;
  wordIndex: number;
  totalSentences: number;
  reducedMotion: boolean;
}

/**
 * Splits prose or OCR text into clean, speakable sentences while dropping
 * standalone chapter markers like `[p.12]`.
 * Supports English `.!?`, Devanagari `।`, and line breaks.
 */
export function splitReadAlongSentences(raw: string): string[] {
  const normalized = (raw || "").replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const parts = normalized
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.replace(/^\s*\[p\.\d+\]\s*/i, "").trim())
    .filter((s) => s.length > 0 && /[\p{L}\p{N}]/u.test(s));

  return parts.length > 0 ? parts : [normalized];
}

/**
 * Splits a sentence into display words while preserving punctuation attached
 * to each token so joined rendering matches the original text cleanly.
 */
export function splitSentenceWords(sentence: string): string[] {
  const trimmed = (sentence || "").trim();
  if (!trimmed) return [];
  return trimmed.split(/\s+/).filter(Boolean);
}

/**
 * Estimates which word index inside a sentence is currently being spoken
 * given normalized playback progress in [0, 1], weighted by character length.
 */
export function estimateWordHighlightIndex(sentence: string, progress: number): number {
  const words = splitSentenceWords(sentence);
  if (words.length === 0) return -1;
  if (words.length === 1) return 0;

  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  if (clamped >= 1) return words.length - 1;

  // Weight each word by its Unicode code point count (+1 for natural inter-word breath)
  const weights = words.map((w) => Math.max(1, [...w].length) + 1);
  const total = weights.reduce((acc, n) => acc + n, 0);
  const target = clamped * total;

  let elapsed = 0;
  for (let i = 0; i < words.length; i++) {
    elapsed += weights[i];
    if (target < elapsed) return i;
  }
  return words.length - 1;
}

/**
 * Keeps sentences 1:1 with TTS chunks whenever possible (<= maxChars) so
 * Prev / Next / Repeat / tap-to-jump align cleanly with the audio queue.
 * Overly long sentences are trimmed at word boundaries to stay inside Bulbul's cap.
 */
export function buildSentenceChunkList(sentences: string[], maxChars = 480): string[] {
  return sentences
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (s.length <= maxChars ? s : s.slice(0, maxChars - 1).trim()));
}

/**
 * Computes a clamped next sentence index for Prev / Next / Repeat navigation.
 */
export function clampSentenceIndex(index: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(total - 1, index));
}
