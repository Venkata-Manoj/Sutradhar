/**
 * Pure batching, caching, and transliteration pair-support helpers for T3 Bridge mode.
 *
 * Per docs.sarvam.ai/api-reference-docs/text/transliterate-text:
 * - POST https://api.sarvam.ai/transliterate supports max 1,000 chars per request.
 * - Supported languages: en-IN, hi-IN, bn-IN, gu-IN, kn-IN, ml-IN, mr-IN, od-IN, pa-IN, ta-IN, te-IN.
 * - Supports Indic-to-English and English-to-Indic transliteration only (not Indic-to-Indic).
 */

export const BRIDGE_BATCH_CHAR_CAP = 920; // safe margin under Mayura's 1,000 char cap
export const BRIDGE_SENTENCE_SEP = "\n|||\n";

const TRANSLITERATE_SUPPORTED_CODES = new Set([
  "en-IN",
  "hi-IN",
  "bn-IN",
  "gu-IN",
  "kn-IN",
  "ml-IN",
  "mr-IN",
  "od-IN",
  "pa-IN",
  "ta-IN",
  "te-IN",
]);

/**
 * Checks whether Sarvam's `/transliterate` API supports the (source, target) pair:
 * both must be supported codes, distinct, and exactly one side must be `en-IN`.
 */
export function isTransliterationPairSupported(
  sourceCode?: string,
  targetCode?: string
): boolean {
  const s = (sourceCode || "").trim();
  const t = (targetCode || "").trim();
  if (!TRANSLITERATE_SUPPORTED_CODES.has(s) || !TRANSLITERATE_SUPPORTED_CODES.has(t)) {
    return false;
  }
  if (s === t) return false;
  return s === "en-IN" || t === "en-IN";
}

/**
 * Packs sentence indices into ordered batches so each Mayura call stays strictly
 * under `maxChars` (including separator tokens).
 */
export function batchSentencesForBridge(
  sentences: string[],
  maxChars = BRIDGE_BATCH_CHAR_CAP
): Array<{ indices: number[]; joined: string }> {
  const batches: Array<{ indices: number[]; joined: string }> = [];
  let curIndices: number[] = [];
  let curText = "";

  for (let i = 0; i < sentences.length; i++) {
    const s = (sentences[i] || "").trim().slice(0, maxChars);
    if (!s) continue;
    const candidate = curText ? `${curText}${BRIDGE_SENTENCE_SEP}${s}` : s;
    if (curIndices.length > 0 && candidate.length > maxChars) {
      batches.push({ indices: curIndices, joined: curText });
      curIndices = [i];
      curText = s;
    } else {
      curIndices.push(i);
      curText = candidate;
    }
  }
  if (curIndices.length > 0) {
    batches.push({ indices: curIndices, joined: curText });
  }
  return batches;
}

/**
 * Strips any stray batch delimiter markers (`|||`, `||`) so they NEVER leak into UI.
 */
export function stripBridgeMarkers(text: string): string {
  return (text || "")
    .replace(/\|{2,}/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * Splits a batched translation response back into individual sentence strings.
 * Returns `exactMatch: false` when the returned count does not match `expectedCount`
 * so callers can cleanly fall back to one request per sentence.
 */
export function unpackBridgeBatchStrict(
  translated: string,
  expectedCount: number
): { exactMatch: boolean; items: string[] } {
  const raw = (translated || "").trim();
  if (!raw || expectedCount <= 0) {
    return { exactMatch: expectedCount === 0, items: new Array<string>(Math.max(0, expectedCount)).fill("") };
  }
  if (expectedCount === 1) {
    return { exactMatch: true, items: [stripBridgeMarkers(raw)] };
  }

  const sepParts = raw
    .split(/\s*\|\|\|\s*/)
    .map((p) => stripBridgeMarkers(p))
    .filter(Boolean);
  if (sepParts.length === expectedCount) {
    return { exactMatch: true, items: sepParts };
  }

  const lineParts = raw
    .split(/\r?\n+/)
    .map((p) => stripBridgeMarkers(p))
    .filter(Boolean);
  if (lineParts.length === expectedCount) {
    return { exactMatch: true, items: lineParts };
  }

  return {
    exactMatch: false,
    items: new Array<string>(expectedCount).fill(""),
  };
}

/**
 * Splits a batched translation response back into individual sentence strings.
 */
export function unpackBridgeBatchResponse(translated: string, expectedCount: number): string[] {
  const strict = unpackBridgeBatchStrict(translated, expectedCount);
  if (strict.exactMatch) return strict.items;

  const raw = (translated || "").trim();
  const sepParts = raw
    .split(/\s*\|{2,}\s*/)
    .map((p) => stripBridgeMarkers(p))
    .filter(Boolean);
  const lineParts = raw
    .split(/\r?\n+/)
    .map((p) => stripBridgeMarkers(p))
    .filter(Boolean);

  const out = new Array<string>(expectedCount).fill("");
  const source = sepParts.length > 0 ? sepParts : lineParts;
  for (let i = 0; i < Math.min(expectedCount, source.length); i++) {
    out[i] = stripBridgeMarkers(source[i]);
  }
  return out;
}

/**
 * Builds deterministic sentence cache key matching `languageId` + text snippet hash.
 */
export function bridgeSentenceKey(sentence: string, targetLanguageId: string): string {
  const norm = sentence.trim().replace(/\s+/g, " ");
  let h = 2166136261;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${targetLanguageId}:${(h >>> 0).toString(16)}:${norm.length}`;
}

/**
 * Interleaves original + translated sentences for Bridge audio playback:
 * `[orig0, trans0, orig1, trans1, ...]` so both languages play back-to-back.
 */
export function buildBridgeAudioQueue(params: {
  originals: string[];
  translations: Record<number, string>;
  pageLanguageCode: string;
  targetLanguageCode: string;
}): Array<{ sentenceIndex: number; kind: "original" | "translated"; text: string; languageCode: string }> {
  const queue: Array<{
    sentenceIndex: number;
    kind: "original" | "translated";
    text: string;
    languageCode: string;
  }> = [];

  for (let i = 0; i < params.originals.length; i++) {
    const orig = params.originals[i]?.trim();
    if (!orig) continue;
    queue.push({
      sentenceIndex: i,
      kind: "original",
      text: orig,
      languageCode: params.pageLanguageCode,
    });
    const trans = params.translations[i]?.trim();
    if (trans) {
      queue.push({
        sentenceIndex: i,
        kind: "translated",
        text: trans,
        languageCode: params.targetLanguageCode,
      });
    }
  }
  return queue;
}
