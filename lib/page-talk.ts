import { applySampleNameMap } from "./sample-names.ts";

export type PageTalkSpeaker = "acharya" | "mitra";

export interface PageTalkTurn {
  speaker: PageTalkSpeaker;
  text: string;
  /** 1-indexed line number in the source page text (omitted on closing quiz turn). */
  lineRef?: number;
  /** True for the final turn that invites the reader to take the quiz. */
  isClosingQuestion?: boolean;
}

export interface PageTalkScript {
  turns: PageTalkTurn[];
  languageId: string;
  readingLevel: string;
  kidMode?: boolean;
  cached?: boolean;
}

export const PAGE_TALK_CACHE_TTL_SEC = 7 * 24 * 60 * 60;

export function buildPageTalkCacheKey(params: {
  sourceHash: string;
  languageId: string;
  readingLevel: string;
  kidMode?: boolean;
}): string {
  const hash = params.sourceHash.slice(0, 32).toLowerCase();
  const lang = params.languageId.toLowerCase();
  const lvl = params.readingLevel.toLowerCase();
  const kid = params.kidMode ? "kid" : "std";
  return `omni:ptalk:${hash}:${lang}:${lvl}:${kid}`;
}

/**
 * Validates raw JSON turns from Sarvam 105B for Page Talk.
 * Rejects any turn missing a valid 1-indexed `lineRef` within `[1, lineCount]`.
 */
export function validatePageTalkTurns(
  rawTurns: unknown,
  lineCount: number,
  options?: { sampleId?: string | null; languageId?: string | null }
): { valid: boolean; turns: PageTalkTurn[]; invalidCount: number } {
  if (!Array.isArray(rawTurns) || rawTurns.length === 0) {
    return { valid: false, turns: [], invalidCount: 1 };
  }

  const maxLine = Math.max(1, lineCount);
  const cleaned: PageTalkTurn[] = [];
  let invalidCount = 0;

  for (let i = 0; i < rawTurns.length && cleaned.length < 8; i++) {
    const item = rawTurns[i] as {
      speaker?: unknown;
      text?: unknown;
      lineRef?: unknown;
      isClosingQuestion?: unknown;
    } | null;

    if (!item || typeof item !== "object") {
      invalidCount += 1;
      continue;
    }
    const rawSpeaker = String(item.speaker || "").toLowerCase().trim();
    const speaker: PageTalkSpeaker = rawSpeaker === "acharya" ? "acharya" : "mitra";
    const text = applySampleNameMap(
      String(item.text || "").trim(),
      options?.sampleId,
      options?.languageId
    );
    const refNum =
      typeof item.lineRef === "number"
        ? Math.floor(item.lineRef)
        : Number.parseInt(String(item.lineRef || ""), 10);

    if (!text || !Number.isInteger(refNum) || refNum < 1 || refNum > maxLine) {
      invalidCount += 1;
      continue;
    }

    cleaned.push({
      speaker,
      text: text.slice(0, 260),
      lineRef: refNum,
      isClosingQuestion: Boolean(item.isClosingQuestion),
    });
  }

  const valid = invalidCount === 0 && cleaned.length >= 4 && cleaned.length <= 8;
  return { valid, turns: cleaned, invalidCount };
}

/**
 * Ensures the script ends with an "End with a question for you" turn that opens the quiz.
 */
export function ensureClosingQuizTurn(
  turns: PageTalkTurn[],
  languageId: string,
  lineCount: number
): PageTalkTurn[] {
  if (turns.length === 0) return turns;
  const last = turns[turns.length - 1];
  if (last.isClosingQuestion) return turns;

  const closingByLang: Record<string, string> = {
    "hi-IN": "अब आपके लिए एक सवाल: क्या आप इस पन्ने की क्विज़ आज़माने के लिए तैयार हैं?",
    "te-IN": "ఇప్పుడు మీకో ప్రశ్న: ఈ పేజీపై క్విజ్ ప్రయత్నించడానికి సిద్ధంగా ఉన్నారా?",
  };
  const prompt =
    closingByLang[languageId] ||
    "One question for you before we finish: ready to try the quick quiz on this page?";

  const capped = turns.length >= 8 ? turns.slice(0, 7) : [...turns];
  capped.push({
    speaker: "mitra",
    text: prompt,
    lineRef: undefined,
    isClosingQuestion: true,
  });
  void lineCount;
  return capped;
}
