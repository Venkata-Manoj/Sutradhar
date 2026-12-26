import { SAMPLE_INPUTS_BY_ID } from "./sample-inputs.ts";
import type { SessionRecord } from "./types.ts";

export interface QuizSourceInput {
  session?: SessionRecord;
  activeSourceHash?: string | null;
  sampleId?: string | null;
  savedPageText?: string | null;
  /** Server-supplied SHA-256 verifier (keeps this module browser-safe). */
  verifySavedHash?: (text: string, expectedHash: string) => boolean;
}

export interface ResolvedQuizSource {
  sourceId: string;
  text: string;
  origin: "saved_trail" | "sample" | "session_hash";
}

/**
 * Strictly resolves the text source for /api/quiz so questions can NEVER leak
 * from a previous upload after switching to a new sample or document.
 */
export function resolveQuizSource(input: QuizSourceInput): ResolvedQuizSource | null {
  // 1. Explicit Reading Trail re-quiz text: ONLY accept if verifySavedHash confirms sha256(savedPageText) === activeSourceHash
  const saved = input.savedPageText?.trim();
  const hash = input.activeSourceHash?.trim().toLowerCase();
  if (saved && saved.length >= 20) {
    if (!hash || !input.verifySavedHash || !input.verifySavedHash(saved, hash)) {
      return null;
    }
    return {
      sourceId: hash,
      text: saved.slice(0, 8_000),
      origin: "saved_trail",
    };
  }

  // 2. Explicit active sample ID (validated against trusted SAMPLE_INPUTS_BY_ID)
  const sampleId = input.sampleId?.trim();
  if (sampleId && sampleId in SAMPLE_INPUTS_BY_ID) {
    const sample = SAMPLE_INPUTS_BY_ID[sampleId];
    return {
      sourceId: `sample_${sample.id}`,
      text: sample.text.slice(0, 8_000),
      origin: "sample",
    };
  }

  // 3. Explicit active OCR hash validated strictly against the current session
  if (hash && input.session) {
    if (
      input.session.activeVisualContext?.imageHash === hash &&
      input.session.activeVisualContext.ocrText.trim().length >= 20
    ) {
      return {
        sourceId: hash,
        text: input.session.activeVisualContext.ocrText.trim().slice(0, 8_000),
        origin: "session_hash",
      };
    }
    const cached = input.session.visualCache[hash];
    if (cached && cached.ocrText.trim().length >= 20) {
      return {
        sourceId: hash,
        text: cached.ocrText.trim().slice(0, 8_000),
        origin: "session_hash",
      };
    }
    // Never fall back to a different previous upload when hash does not match
    return null;
  }

  // Do NOT silently fall back to session.activeVisualContext without an explicit source ID
  return null;
}

export interface ShufflableQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  sourceLine: string;
}

/**
 * Fisher-Yates shuffle for multiple-choice options that safely remaps
 * correctIndex so the right answer stays attached to its text.
 */
export function shuffleQuizOptions<T extends ShufflableQuizQuestion>(
  q: T,
  rng: () => number = Math.random
): T {
  const indexed = q.options.map((text, origIndex) => ({
    text,
    isCorrect: origIndex === q.correctIndex,
  }));
  for (let i = indexed.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [indexed[i], indexed[j]] = [indexed[j], indexed[i]];
  }
  const newCorrect = indexed.findIndex((item) => item.isCorrect);
  return {
    ...q,
    options: indexed.map((item) => item.text),
    correctIndex: newCorrect >= 0 ? newCorrect : 0,
  };
}

/**
 * Purely local, synchronous quiz grading helper (zero API calls).
 */
export function gradeQuizAnswers(
  questions: ReadonlyArray<{ correctIndex: number }>,
  selected: Readonly<Record<number, number>>
): { score: number; total: number; results: boolean[] } {
  const results = questions.map((q, i) => selected[i] === q.correctIndex);
  const score = results.reduce((acc, ok) => acc + (ok ? 1 : 0), 0);
  return { score, total: questions.length, results };
}
