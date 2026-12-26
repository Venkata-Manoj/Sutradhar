/**
 * Pure word-level alignment helpers for T2 Read-aloud coach.
 * Uses token Levenshtein DP (preserving Indic combining marks via Unicode `\p{M}`).
 */

export const MAX_COACH_WORDS = 120;

export type CoachWordStatus = "correct" | "skipped" | "misread";

export interface CoachAlignedWord {
  text: string;
  normalized: string;
  status: CoachWordStatus;
  spoken?: string;
}

export interface CoachAlignmentResult {
  words: CoachAlignedWord[];
  totalWords: number;
  correctCount: number;
  skippedCount: number;
  misreadCount: number;
  extraCount: number;
  accuracyPct: number;
  practiceWords: string[];
}

export interface ReadAloudAttempt {
  accuracyPct: number;
  wpm: number;
  date: string;
}

/**
 * Normalizes a single word token for fair comparison across English and Indic scripts:
 * - Unicode NFC normalization so decomposed/precomposed matras match
 * - Lowercases Latin scripts
 * - Strips punctuation, danda, quotes, ZWJ/ZWNJ, keeping letters, numbers, and marks
 */
export function normalizeCoachToken(raw: string): string {
  return (raw || "")
    .normalize("NFC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[^\p{L}\p{N}\p{M}]/gu, "")
    .toLowerCase();
}

export function tokenizeCoachPassage(raw: string): Array<{ text: string; normalized: string }> {
  const cleaned = (raw || "").replace(/\[p\.\d+\]/gi, " ").trim();
  if (!cleaned) return [];
  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  const out: Array<{ text: string; normalized: string }> = [];
  for (const token of rawTokens) {
    const norm = normalizeCoachToken(token);
    if (!norm) continue;
    out.push({ text: token, normalized: norm });
  }
  return out;
}

/**
 * Trims a sentence range selection to at most `maxWords` words so STT stays fast.
 */
export function selectCoachPassage(
  sentences: string[],
  startIndex: number,
  endIndex: number,
  maxWords = MAX_COACH_WORDS
): string {
  if (sentences.length === 0) return "";
  const lo = Math.max(0, Math.min(startIndex, endIndex));
  const hi = Math.min(sentences.length - 1, Math.max(startIndex, endIndex));
  const joined = sentences.slice(lo, hi + 1).join(" ").trim();
  const words = joined.split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return joined;
  return words.slice(0, maxWords).join(" ");
}

/**
 * Aligns a spoken transcript against a reference passage using token Levenshtein DP.
 * Marks every passage word as:
 * - "correct": exact normalized match
 * - "skipped": passage word omitted in transcript
 * - "misread": passage word substituted by a different spoken word
 * Extra inserted words in the transcript are counted in `extraCount`.
 */
export function alignReadAloud(passage: string, transcript: string): CoachAlignmentResult {
  const ref = tokenizeCoachPassage(passage).slice(0, MAX_COACH_WORDS);
  const hyp = tokenizeCoachPassage(transcript);

  const m = ref.length;
  const n = hyp.length;
  if (m === 0) {
    return {
      words: [],
      totalWords: 0,
      correctCount: 0,
      skippedCount: 0,
      misreadCount: 0,
      extraCount: n,
      accuracyPct: 0,
      practiceWords: [],
    };
  }

  // DP cost matrix
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const subCost = ref[i - 1].normalized === hyp[j - 1].normalized ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j - 1] + subCost, // match or substitution
        dp[i - 1][j] + 1,           // deletion (skipped reference word)
        dp[i][j - 1] + 1            // insertion (extra spoken word)
      );
    }
  }

  // Backtrace from (m, n) to (0, 0)
  const words: CoachAlignedWord[] = new Array(m);
  let i = m;
  let j = n;
  let extraCount = 0;

  while (i > 0 || j > 0) {
    if (
      i > 0 &&
      j > 0 &&
      ref[i - 1].normalized === hyp[j - 1].normalized &&
      dp[i][j] === dp[i - 1][j - 1]
    ) {
      words[i - 1] = {
        text: ref[i - 1].text,
        normalized: ref[i - 1].normalized,
        status: "correct",
        spoken: hyp[j - 1].text,
      };
      i -= 1;
      j -= 1;
    } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
      words[i - 1] = {
        text: ref[i - 1].text,
        normalized: ref[i - 1].normalized,
        status: "misread",
        spoken: hyp[j - 1].text,
      };
      i -= 1;
      j -= 1;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      words[i - 1] = {
        text: ref[i - 1].text,
        normalized: ref[i - 1].normalized,
        status: "skipped",
      };
      i -= 1;
    } else {
      extraCount += 1;
      j -= 1;
    }
  }

  let correctCount = 0;
  let skippedCount = 0;
  let misreadCount = 0;
  const practiceSet = new Set<string>();

  for (const w of words) {
    if (w.status === "correct") correctCount += 1;
    else if (w.status === "skipped") {
      skippedCount += 1;
      practiceSet.add(w.text.replace(/^[^\p{L}\p{N}\p{M}]+|[^\p{L}\p{N}\p{M}]+$/gu, "") || w.text);
    } else {
      misreadCount += 1;
      practiceSet.add(w.text.replace(/^[^\p{L}\p{N}\p{M}]+|[^\p{L}\p{N}\p{M}]+$/gu, "") || w.text);
    }
  }

  const accuracyPct = Math.round((correctCount / m) * 100);
  return {
    words,
    totalWords: m,
    correctCount,
    skippedCount,
    misreadCount,
    extraCount,
    accuracyPct,
    practiceWords: [...practiceSet].slice(0, 8),
  };
}

export function computeWpm(spokenWordCount: number, durationMs: number): number {
  if (spokenWordCount <= 0 || durationMs < 1_000) return 0;
  const minutes = durationMs / 60_000;
  return Math.max(1, Math.round(spokenWordCount / minutes));
}

export function buildCoachEncouragement(params: {
  accuracyPct: number;
  practiceCount: number;
  kidMode?: boolean;
}): string {
  const { accuracyPct, practiceCount, kidMode } = params;
  if (practiceCount === 0) {
    return kidMode
      ? "Wonderful reading! Every word sounded clear."
      : "Great reading. You read every word accurately.";
  }
  const noun = practiceCount === 1 ? "word" : "words";
  if (kidMode) {
    return accuracyPct >= 80
      ? `Awesome job! Tap these ${practiceCount} ${noun} to hear them slowly.`
      : `Nice try! Let's practice these ${practiceCount} ${noun} together.`;
  }
  return `Great reading. Practice these ${practiceCount} ${noun}.`;
}
