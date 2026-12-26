export interface SavedWord {
  id: string;
  word: string;
  meaning: string;
  example: string;
  languageId: string;
  sourceHash: string;
  sourceTitle: string;
  savedAt: string;
}

export const SAVED_WORDS_KEY = "sutradhar_saved_words_v1";
export const MAX_WORD_HELP_WORDS = 4;

/**
 * Normalizes a tapped or selected phrase and rejects empty strings or selections
 * longer than 4 words.
 */
export function normalizeSelectedPhrase(raw: string): string | null {
  const cleaned = raw
    .replace(/[\r\n\t]+/g, " ")
    .replace(/^[\s"'“”‘’.,;:!?()[\]{}]+|[\s"'“”‘’.,;:!?()[\]{}]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > 80) return null;
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > MAX_WORD_HELP_WORDS) return null;
  return cleaned;
}

export function buildWordCacheKey(params: {
  word: string;
  languageId: string;
  sourceHash: string;
  contextHash?: string;
}): string {
  const normWord = params.word.trim().toLowerCase().replace(/\s+/g, "_");
  const normLang = params.languageId.trim().toLowerCase();
  const normHash = (params.sourceHash || "none").trim().toLowerCase().slice(0, 32);
  const ctxSuffix = params.contextHash ? `:${params.contextHash.slice(0, 12)}` : "";
  return `omni:word:${normHash}${ctxSuffix}:${normLang}:${normWord}`;
}

function normalizeForQuoteMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019\u201C\u201D'"`]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Finds the exact verbatim sentence from `pageText` that contains `word`,
 * returning "" if none exists. Never returns a paraphrase.
 */
export function findExactPageSentence(word: string, pageText: string): string {
  const cleanPage = (pageText || "").trim();
  if (!cleanPage) return "";
  const normWord = normalizeForQuoteMatch(word);
  if (!normWord) return "";

  const sentences = cleanPage
    .split(/(?<=[.!?।])\s+|\r?\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4 && !/^\[p\.?\s*\d+\]$/i.test(s));

  const hit = sentences.find((c) => normalizeForQuoteMatch(c).includes(normWord));
  if (!hit) return "";
  return hit.length > 260 ? `${hit.slice(0, 257).trim()}...` : hit;
}

/**
 * Verifies a word-help example:
 * - When `pageText` is present: returns the exact verbatim sentence from the page
 *   containing `word` (`isExact: true`), never the model's paraphrase.
 * - When `pageText` is absent: falls back to the model's example without quotes (`isExact: false`).
 */
export function resolveWordExample(
  word: string,
  pageText: string,
  modelExample?: string | null
): { example: string; isExact: boolean } {
  const cleanPage = (pageText || "").trim();
  if (cleanPage) {
    return {
      example: findExactPageSentence(word, cleanPage),
      isExact: true,
    };
  }
  const fallback = (modelExample || "").trim();
  return {
    example: fallback.length > 220 ? `${fallback.slice(0, 217).trim()}...` : fallback,
    isExact: false,
  };
}

/**
 * Ensures any displayed example quote actually comes from the page text.
 * If the model's example is missing or fabricated, finds the real matching
 * line/sentence from `pageText` locally, or returns "" if none exists.
 */
export function findVerifiedPageExample(
  word: string,
  pageText: string,
  modelExample?: string | null
): string {
  return resolveWordExample(word, pageText, modelExample).example;
}

export function upsertSavedWord(words: SavedWord[], incoming: SavedWord): SavedWord[] {
  const key = (w: SavedWord) =>
    `${w.word.trim().toLowerCase()}::${w.languageId.toLowerCase()}::${w.sourceHash}`;
  const incomingKey = key(incoming);
  const rest = words.filter((w) => key(w) !== incomingKey);
  return [incoming, ...rest].slice(0, 100);
}

/**
 * Builds a multiple-choice meaning question for the Leitner review deck from a saved word.
 */
export function buildWordReviewQuestion(
  target: SavedWord,
  allWords: SavedWord[]
): {
  question: string;
  options: string[];
  correctIndex: number;
  sourceLine: string;
} {
  const pool = allWords
    .filter((w) => w.id !== target.id && w.meaning.trim() && w.meaning.trim() !== target.meaning.trim())
    .map((w) => w.meaning.trim());

  const fallbacks = [
    "A type of weather pattern described in the passage",
    "A travel direction or distance marker",
    "A musical instrument or ceremonial sound",
  ];
  const distractors: string[] = [];
  for (const item of [...pool, ...fallbacks]) {
    if (distractors.length >= 2) break;
    if (item !== target.meaning.trim() && !distractors.includes(item)) {
      distractors.push(item);
    }
  }

  return {
    question: `What does "${target.word}" mean in this passage?`,
    options: [target.meaning.trim(), distractors[0], distractors[1]],
    correctIndex: 0,
    sourceLine: target.example || target.word,
  };
}
