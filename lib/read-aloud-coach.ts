/**
 * Pure word-level alignment helpers for Read-aloud coach.
 * Handles Indic script variants (chandrabindu -> anusvara, drop nukta, Telugu ళ -> ల),
 * numbers 0-100 in English/Hindi/Telugu, common abbreviations (Mr, Mrs, Dr, St),
 * split/joined words ("o clock" vs "oclock"), and "close" similarity (>= 0.75).
 */

export const MAX_COACH_WORDS = 120;
export const CLOSE_SIMILARITY_THRESHOLD = 0.75;

export type CoachWordStatus = "correct" | "close" | "skipped" | "misread";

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
  closeCount: number;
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

const ABBREV_MAP: Record<string, string> = {
  mr: "mister",
  mrs: "missus",
  dr: "doctor",
  st: "saint",
};

// English number words 0-100
const EN_ONES = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
];
const EN_TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

// Common Hindi and Telugu number words mapped to canonical ASCII digits
const INDIC_NUMBER_WORDS: Record<string, string> = {
  // Hindi 0-20 + tens + 100
  "शून्य": "0", "एक": "1", "दो": "2", "तीन": "3", "चार": "4", "पांच": "5", "पाँच": "5",
  "छह": "6", "सात": "7", "आठ": "8", "नौ": "9", "दस": "10", "ग्यारह": "11", "बारह": "12",
  "तेरह": "13", "चौदह": "14", "पंद्रह": "15", "सोलह": "16", "सत्रह": "17", "अठारह": "18",
  "उन्नीस": "19", "बीस": "20", "तीस": "30", "चालीस": "40", "पचास": "50", "साठ": "60",
  "सत्तर": "70", "अस्सी": "80", "नब्बे": "90", "सौ": "100",
  // Telugu 0-20 + tens + 100
  "సున్నా": "0", "ఒకటి": "1", "రెండు": "2", "మూడు": "3", "నాలుగు": "4", "ఐదు": "5",
  "ఆరు": "6", "ఏడు": "7", "ఎనిమిది": "8", "తొమ్మిది": "9", "పది": "10",
  "పదకొండు": "11", "పన్నెండు": "12", "పదమూడు": "13", "పద్నాలుగు": "14", "పదిహేను": "15",
  "పదహారు": "16", "పదిహేడు": "17", "పద్దెనిమిది": "18", "పందొమ్మిది": "19",
  "ఇరవై": "20", "ముప్పై": "30", "నలభై": "40", "యాభై": "50", "అరవై": "60",
  "డెబ్బై": "70", "ఎనభై": "80", "తొంభై": "90", "వంద": "100",
};

const EN_NUMBER_WORDS: Record<string, string> = (() => {
  const m: Record<string, string> = { hundred: "100" };
  EN_ONES.forEach((w, i) => {
    m[w] = String(i);
  });
  for (const [k, v] of Object.entries(EN_TENS)) {
    m[k] = String(v);
  }
  return m;
})();

function foldIndicDigits(s: string): string {
  // Devanagari 0-9 (U+0966..U+096F) and Telugu 0-9 (U+0C66..U+0C6F) -> ASCII
  return s
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966))
    .replace(/[\u0C66-\u0C6F]/g, (ch) => String(ch.charCodeAt(0) - 0x0c66));
}

/**
 * Normalizes a single word token for fair matching across English, Hindi, and Telugu:
 * - NFC normalize, strip ZWJ/ZWNJ/BOM
 * - Chandrabindu (ँ) -> anusvara (ं), drop nukta (़)
 * - Telugu ళ -> ల (for matching only)
 * - Lowercase Latin, strip punctuation/danda/quotes
 * - Fold abbreviations (Mr -> mister, Mrs -> missus, Dr -> doctor, St -> saint)
 * - Fold numbers 0-100 (digits and words in en/hi/te) to canonical digits
 */
export function normalizeCoachToken(raw: string): string {
  let s = (raw || "")
    .normalize("NFC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\u0901/g, "\u0902") // Devanagari chandrabindu -> anusvara
    .replace(/\u093C/g, "")       // Drop Devanagari nukta
    .replace(/\u0C33/g, "\u0C32") // Telugu ళ -> ల
    .replace(/[^\p{L}\p{N}\p{M}]/gu, "")
    .toLowerCase();

  if (!s) return "";
  s = foldIndicDigits(s);
  if (ABBREV_MAP[s]) return ABBREV_MAP[s];
  if (EN_NUMBER_WORDS[s]) return EN_NUMBER_WORDS[s];
  const foldedForNum = s.replace(/\u0901/g, "\u0902").replace(/\u093C/g, "");
  if (INDIC_NUMBER_WORDS[foldedForNum]) return INDIC_NUMBER_WORDS[foldedForNum];
  return s;
}

/**
 * Collapses adjacent English tens+ones words (e.g. "twenty one" -> "21") so
 * 0-100 number words match digits in both directions.
 */
function foldCompoundNumbers(tokens: Array<{ text: string; normalized: string }>) {
  const out: Array<{ text: string; normalized: string }> = [];
  for (let i = 0; i < tokens.length; i++) {
    const cur = tokens[i];
    const next = tokens[i + 1];
    if (
      cur &&
      next &&
      /^(20|30|40|50|60|70|80|90)$/.test(cur.normalized) &&
      /^[1-9]$/.test(next.normalized)
    ) {
      out.push({
        text: `${cur.text} ${next.text}`,
        normalized: String(Number(cur.normalized) + Number(next.normalized)),
      });
      i += 1;
      continue;
    }
    out.push(cur);
  }
  return out;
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
  return foldCompoundNumbers(out);
}

/**
 * Normalized character-level similarity in [0, 1] using Levenshtein distance.
 * Uses Unicode code points so Indic characters are measured cleanly.
 */
export function tokenCharSimilarity(a: string, b: string): number {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  if (a === b) return 1;

  const ca = [...a];
  const cb = [...b];
  const m = ca.length;
  const n = cb.length;
  const dp = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;

  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = ca[i - 1] === cb[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return 1 - dp[n] / Math.max(m, n);
}

/**
 * Checks whether two tokens match exactly or via Indic nasal/vowel folding
 * (e.g. `कुएँ` vs `कुंए` where anusvara shifts one code point).
 */
function isFoldedExactMatch(a: string, b: string): boolean {
  if (a === b) return true;
  // Ignore Devanagari anusvara placement differences when comparing consonants/vowels
  const stripAnusvara = (x: string) => x.replace(/\u0902/g, "");
  if (stripAnusvara(a) === stripAnusvara(b)) return true;
  return false;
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
 * Aligns a spoken transcript against a reference passage using token Levenshtein DP
 * with split/joined word handling ("o clock" <-> "oclock") and "close" matching (>= 0.75).
 * Both "correct" and "close" count as read right for accuracy; only "skipped" and
 * "misread" go into practiceWords.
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
      closeCount: 0,
      skippedCount: 0,
      misreadCount: 0,
      extraCount: n,
      accuracyPct: 0,
      practiceWords: [],
    };
  }

  // DP cost matrix supporting split/joined pair merges with cost 0
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const exact = isFoldedExactMatch(ref[i - 1].normalized, hyp[j - 1].normalized);
      const sim = exact ? 1 : tokenCharSimilarity(ref[i - 1].normalized, hyp[j - 1].normalized);
      const subCost = exact || sim >= CLOSE_SIMILARITY_THRESHOLD ? 0 : 1;

      let best = Math.min(
        dp[i - 1][j - 1] + subCost,
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1
      );

      // Joined in reference, split in transcript: e.g. "oclock" vs "o" + "clock"
      if (j >= 2 && isFoldedExactMatch(ref[i - 1].normalized, hyp[j - 2].normalized + hyp[j - 1].normalized)) {
        best = Math.min(best, dp[i - 1][j - 2]);
      }
      // Split in reference, joined in transcript: e.g. "o" + "clock" vs "oclock"
      if (i >= 2 && isFoldedExactMatch(ref[i - 2].normalized + ref[i - 1].normalized, hyp[j - 1].normalized)) {
        best = Math.min(best, dp[i - 2][j - 1]);
      }

      dp[i][j] = best;
    }
  }

  const words: CoachAlignedWord[] = new Array(m);
  let i = m;
  let j = n;
  let extraCount = 0;

  while (i > 0 || j > 0) {
    if (
      i > 0 &&
      j >= 2 &&
      isFoldedExactMatch(ref[i - 1].normalized, hyp[j - 2].normalized + hyp[j - 1].normalized) &&
      dp[i][j] === dp[i - 1][j - 2]
    ) {
      words[i - 1] = {
        text: ref[i - 1].text,
        normalized: ref[i - 1].normalized,
        status: "correct",
        spoken: `${hyp[j - 2].text} ${hyp[j - 1].text}`,
      };
      i -= 1;
      j -= 2;
      continue;
    }

    if (
      i >= 2 &&
      j > 0 &&
      isFoldedExactMatch(ref[i - 2].normalized + ref[i - 1].normalized, hyp[j - 1].normalized) &&
      dp[i][j] === dp[i - 2][j - 1]
    ) {
      words[i - 2] = {
        text: ref[i - 2].text,
        normalized: ref[i - 2].normalized,
        status: "correct",
        spoken: hyp[j - 1].text,
      };
      words[i - 1] = {
        text: ref[i - 1].text,
        normalized: ref[i - 1].normalized,
        status: "correct",
        spoken: hyp[j - 1].text,
      };
      i -= 2;
      j -= 1;
      continue;
    }

    if (i > 0 && j > 0) {
      const exact = isFoldedExactMatch(ref[i - 1].normalized, hyp[j - 1].normalized);
      const sim = exact ? 1 : tokenCharSimilarity(ref[i - 1].normalized, hyp[j - 1].normalized);
      if (exact && dp[i][j] === dp[i - 1][j - 1]) {
        words[i - 1] = {
          text: ref[i - 1].text,
          normalized: ref[i - 1].normalized,
          status: "correct",
          spoken: hyp[j - 1].text,
        };
        i -= 1;
        j -= 1;
        continue;
      }
      if (!exact && sim >= CLOSE_SIMILARITY_THRESHOLD && dp[i][j] === dp[i - 1][j - 1]) {
        words[i - 1] = {
          text: ref[i - 1].text,
          normalized: ref[i - 1].normalized,
          status: "close",
          spoken: hyp[j - 1].text,
        };
        i -= 1;
        j -= 1;
        continue;
      }
      if (dp[i][j] === dp[i - 1][j - 1] + 1) {
        words[i - 1] = {
          text: ref[i - 1].text,
          normalized: ref[i - 1].normalized,
          status: "misread",
          spoken: hyp[j - 1].text,
        };
        i -= 1;
        j -= 1;
        continue;
      }
    }

    if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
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
  let closeCount = 0;
  let skippedCount = 0;
  let misreadCount = 0;
  const practiceSet = new Set<string>();

  for (const w of words) {
    if (w.status === "correct") correctCount += 1;
    else if (w.status === "close") closeCount += 1;
    else if (w.status === "skipped") {
      skippedCount += 1;
      practiceSet.add(w.text.replace(/^[^\p{L}\p{N}\p{M}]+|[^\p{L}\p{N}\p{M}]+$/gu, "") || w.text);
    } else {
      misreadCount += 1;
      practiceSet.add(w.text.replace(/^[^\p{L}\p{N}\p{M}]+|[^\p{L}\p{N}\p{M}]+$/gu, "") || w.text);
    }
  }

  const accuracyPct = Math.round(((correctCount + closeCount) / m) * 100);
  return {
    words,
    totalWords: m,
    correctCount,
    closeCount,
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
