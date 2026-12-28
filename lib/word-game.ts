/**
 * Pure helpers for W4 offline Word Bank matching game (0 credits).
 * Hooks directly into the spaced-repetition review deck (`lib/review-deck.ts`):
 * right match moves up a box; wrong match resets to box 1.
 */
import {
  addCustomCardToDeck,
  applyReviewResult,
  type ReviewCard,
} from "./review-deck.ts";
import { buildWordReviewQuestion, type SavedWord } from "./word-help.ts";

export const WORD_GAME_MIN_WORDS = 4;
export const WORD_GAME_ROUND_SIZE = 5;

export const IDGAH_STARTER_WORDS: SavedWord[] = [
  {
    id: "starter_idgah_chimta",
    word: "chimta",
    meaning: "Iron tongs used to pick up hot rotis from a pan",
    example: "At the hardware stall he bargains politely and spends his three paise on a pair of iron chimta (tongs).",
    languageId: "en-IN",
    sourceHash: "sample_sample-premchand",
    sourceTitle: "Idgah",
    savedAt: "2026-12-28T00:00:00.000Z",
  },
  {
    id: "starter_idgah_paise",
    word: "paise",
    meaning: "Small coins worth one hundredth of a rupee",
    example: "On the morning of Eid, young Hamid walks to the fair with three paise in his pocket while his grandmother Ameena stays home baking rotis.",
    languageId: "en-IN",
    sourceHash: "sample_sample-premchand",
    sourceTitle: "Idgah",
    savedAt: "2026-12-28T00:00:01.000Z",
  },
  {
    id: "starter_idgah_eid",
    word: "Eid",
    meaning: "A joyful festival celebrated with prayers, sweets, and fairs",
    example: "On the morning of Eid, young Hamid walks to the fair with three paise in his pocket while his grandmother Ameena stays home baking rotis.",
    languageId: "en-IN",
    sourceHash: "sample_sample-premchand",
    sourceTitle: "Idgah",
    savedAt: "2026-12-28T00:00:02.000Z",
  },
  {
    id: "starter_idgah_roti",
    word: "roti",
    meaning: "Round flatbread cooked on a hot iron pan",
    example: "Hamid remembers that Ameena burns her fingers every time she takes hot rotis off the iron pan because she has no tongs.",
    languageId: "en-IN",
    sourceHash: "sample_sample-premchand",
    sourceTitle: "Idgah",
    savedAt: "2026-12-28T00:00:03.000Z",
  },
  {
    id: "starter_idgah_bargains",
    word: "bargains",
    meaning: "Politely discusses the price before buying something",
    example: "At the hardware stall he bargains politely and spends his three paise on a pair of iron chimta (tongs).",
    languageId: "en-IN",
    sourceHash: "sample_sample-premchand",
    sourceTitle: "Idgah",
    savedAt: "2026-12-28T00:00:04.000Z",
  },
];

export function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pickWordGameRound(
  savedWords: readonly SavedWord[],
  max = WORD_GAME_ROUND_SIZE
): SavedWord[] {
  const seen = new Set<string>();
  const unique: SavedWord[] = [];
  for (const w of savedWords) {
    const key = w.word.trim().toLowerCase();
    if (!key || !w.meaning.trim() || seen.has(key)) continue;
    seen.add(key);
    unique.push(w);
  }
  return shuffleArray(unique).slice(0, max);
}

/**
 * Updates the spaced-repetition review deck after a Word Bank game match:
 * - ensures a review card exists for the saved word
 * - correct match advances the card up one box (1 -> 2 -> 3 -> 4 -> graduated)
 * - wrong match sends the card back to box 1
 */
export function applyWordMatchToDeck(
  deck: ReviewCard[],
  word: SavedWord,
  isCorrect: boolean,
  nowIso = new Date().toISOString()
): ReviewCard[] {
  const q = buildWordReviewQuestion(word, [word, ...IDGAH_STARTER_WORDS]);
  const questionText = q.question.trim().toLowerCase();
  const hasCard = deck.some(
    (c) =>
      c.sourceHash === word.sourceHash &&
      c.question.trim().toLowerCase() === questionText
  );

  const ensured = hasCard
    ? deck
    : addCustomCardToDeck(deck, {
        sourceHash: word.sourceHash,
        sourceTitle: word.sourceTitle,
        languageId: word.languageId,
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        sourceLine: q.sourceLine,
        nowIso,
        dueImmediately: true,
      });

  const target = ensured.find(
    (c) =>
      c.sourceHash === word.sourceHash &&
      c.question.trim().toLowerCase() === questionText
  );
  if (!target) return ensured;
  return applyReviewResult(ensured, target.id, isCorrect, nowIso);
}
