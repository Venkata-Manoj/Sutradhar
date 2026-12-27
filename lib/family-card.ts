/**
 * Pure local-first helpers for U3 "For family" card.
 * Nothing about the child or learner is stored on the server.
 */

export const FAMILY_LANG_STORAGE_KEY = "sutradhar_family_lang";
export const DEFAULT_FAMILY_LANGUAGE_ID = "hi-IN";

export interface FamilyCardInput {
  title: string;
  quizScoreLabel?: string;
  practicedWords?: string[];
  wpmTrend?: number[];
  familyLanguageId: string;
  kidMode?: boolean;
  childName?: string;
}

export interface FamilyCardContent {
  summary: string;
  dinnerQuestion: string;
  languageId: string;
  cached?: boolean;
}

/**
 * Formats the spoken script (~30s max) for Bulbul synthesis and WhatsApp fallback.
 */
export function buildFamilyShareText(params: {
  title: string;
  summary: string;
  dinnerQuestion: string;
  quizScoreLabel?: string;
  wpmTrend?: number[];
}): string {
  const parts = [params.summary.trim()];
  if (params.quizScoreLabel) parts.push(params.quizScoreLabel);
  if (params.wpmTrend && params.wpmTrend.length > 0) {
    const latest = params.wpmTrend[params.wpmTrend.length - 1];
    parts.push(`Reading pace: ${latest} wpm.`);
  }
  parts.push(params.dinnerQuestion.trim());
  return parts.filter(Boolean).join(" ").slice(0, 460);
}

/**
 * Builds the deterministic client-side prompt context (strictly no PII stored server-side).
 */
export function buildFamilyPromptHint(input: FamilyCardInput): {
  subject: string;
  wpmSummary: string;
  wordsLine: string;
} {
  const cleanChild = (input.childName || "").trim().slice(0, 24);
  const subject = input.kidMode
    ? cleanChild
      ? `Write from the parent's point of view, inviting them to ask ${cleanChild} about the story (e.g. "Ask ${cleanChild} about...").`
      : 'Write from the parent\'s point of view, inviting them to ask their child about the story (e.g. "Ask about...").'
    : "Write warmly for a family member checking in on what was read today.";

  const wpm = input.wpmTrend || [];
  const wpmSummary =
    wpm.length >= 2
      ? `${wpm[0]} wpm -> ${wpm[wpm.length - 1]} wpm`
      : wpm.length === 1
        ? `${wpm[0]} wpm`
        : "";

  const wordsLine = (input.practicedWords || []).slice(0, 6).join(", ");
  return { subject, wpmSummary, wordsLine };
}
