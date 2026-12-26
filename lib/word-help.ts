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
}): string {
  const normWord = params.word.trim().toLowerCase().replace(/\s+/g, "_");
  const normLang = params.languageId.trim().toLowerCase();
  const normHash = (params.sourceHash || "none").trim().toLowerCase().slice(0, 32);
  return `omni:word:${normHash}:${normLang}:${normWord}`;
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
