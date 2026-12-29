export const NO_VERIFIED_LINE_LABEL = "No verified line";

export interface ReceiptGotItItem {
  question: string;
  answer: string;
  pageLine?: string;
  pageNumber?: number;
}

export interface ReceiptMissedItem {
  question: string;
  correctAnswer: string;
  chosenAnswer: string;
  pageLine: string;
  pageNumber?: number;
}

export interface ReceiptMixedUpItem {
  question: string;
  correctAnswer: string;
  chosenAnswer: string;
  correctLine: string;
  chosenLine: string;
  pageNumber?: number;
}

export interface ReadingReceiptSummary {
  score: number;
  total: number;
  gotIt: ReceiptGotItItem[];
  missed: ReceiptMissedItem[];
  mixedUp: ReceiptMixedUpItem[];
  rememberPoints?: string[];
  createdAt: string;
}

function normForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019\u201C\u201D'"`]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitPageLines(pageText: string): string[] {
  return (pageText || "")
    .split(/\r?\n+|(?<=[.!?।])\s+/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 4 && !/^\[p\.?\s*\d+\]$/i.test(l));
}

/**
 * Verifies a quoted line against `pageText` and returns the exact verbatim line
 * from the page when found, or `null` if it does not actually exist on the page.
 */
export function findExactPageLine(candidate: string, pageText: string): string | null {
  const cleanPage = (pageText || "").trim();
  const cleanCand = (candidate || "").replace(/^\[p\.?\s*\d+\]\s*/i, "").trim();
  if (!cleanPage || !cleanCand) return null;

  const normPage = normForMatch(cleanPage);
  const normCand = normForMatch(cleanCand);
  if (normCand.length >= 6 && normPage.includes(normCand)) {
    const exactLine = splitPageLines(cleanPage).find((l) =>
      normForMatch(l).includes(normCand)
    );
    return exactLine || cleanCand;
  }
  return null;
}

/**
 * Checks whether an option text appears verbatim in another sentence of `pageText`.
 */
function findOptionLineOnPage(optionText: string, pageText: string): string | null {
  const normOpt = normForMatch(optionText);
  if (normOpt.length < 2) return null;
  const lines = splitPageLines(pageText);
  const hit = lines.find((line) => normForMatch(line).includes(normOpt));
  return hit ?? null;
}

export function buildReadingReceipt(params: {
  questions: ReadonlyArray<{
    question: string;
    options: string[];
    correctIndex: number;
    sourceLine: string;
    pageNumber?: number;
  }>;
  selected: Readonly<Record<number, number>>;
  pageText: string;
  nowIso?: string;
}): ReadingReceiptSummary {
  const gotIt: ReceiptGotItItem[] = [];
  const missed: ReceiptMissedItem[] = [];
  const mixedUp: ReceiptMixedUpItem[] = [];

  for (let i = 0; i < params.questions.length; i++) {
    const q = params.questions[i];
    const pickedIdx = params.selected[i];
    const correctAnswer = q.options[q.correctIndex] || "";
    const chosenAnswer = typeof pickedIdx === "number" ? q.options[pickedIdx] || "" : "";

    if (pickedIdx === q.correctIndex) {
      // Strictly validate quote against pageText — NEVER fall back to unverified raw sourceLine.
      const verifiedGotLine =
        findExactPageLine(q.sourceLine, params.pageText) ||
        findOptionLineOnPage(correctAnswer, params.pageText) ||
        undefined;
      gotIt.push({
        question: q.question,
        answer: correctAnswer,
        pageLine: verifiedGotLine,
        pageNumber: q.pageNumber,
      });
      continue;
    }

    // Strictly validate quote against pageText — NEVER fall back to unverified raw sourceLine.
    const verifiedCorrectLine =
      findExactPageLine(q.sourceLine, params.pageText) ||
      findOptionLineOnPage(correctAnswer, params.pageText) ||
      "";

    const chosenLine = chosenAnswer ? findOptionLineOnPage(chosenAnswer, params.pageText) : null;
    if (
      chosenLine &&
      normForMatch(chosenLine) !== normForMatch(verifiedCorrectLine)
    ) {
      mixedUp.push({
        question: q.question,
        correctAnswer,
        chosenAnswer,
        correctLine: verifiedCorrectLine,
        chosenLine,
        pageNumber: q.pageNumber,
      });
    } else {
      missed.push({
        question: q.question,
        correctAnswer,
        chosenAnswer,
        pageLine: verifiedCorrectLine,
        pageNumber: q.pageNumber,
      });
    }
  }

  return {
    score: gotIt.length,
    total: params.questions.length,
    gotIt,
    missed,
    mixedUp,
    createdAt: params.nowIso ?? new Date().toISOString(),
  };
}

/**
 * Validates R2 `focusLines` strictly against `sourceText` so the server never
 * accepts fabricated or injected lines for a retry quiz.
 */
export function validateFocusLines(
  focusLines: unknown,
  sourceText: string
): string[] {
  if (!Array.isArray(focusLines) || !sourceText.trim()) return [];
  const normSource = normForMatch(sourceText);
  const valid: string[] = [];
  for (const raw of focusLines.slice(0, 6)) {
    if (typeof raw !== "string") continue;
    const cleaned = raw.replace(/^\[p\.?\s*\d+\]\s*/i, "").trim();
    const norm = normForMatch(cleaned);
    if (norm.length >= 6 && normSource.includes(norm)) {
      valid.push(cleaned.slice(0, 260));
    }
  }
  return valid;
}
