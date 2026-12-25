import { SAMPLE_INPUTS_BY_ID } from "./sample-inputs.ts";
import type { SessionRecord } from "./types.ts";

export interface QuizSourceInput {
  session?: SessionRecord;
  activeSourceHash?: string | null;
  sampleId?: string | null;
  savedPageText?: string | null;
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
  // 1. Explicit Reading Trail re-quiz text (only when user clicks "Quiz me again")
  const saved = input.savedPageText?.trim();
  if (saved && saved.length >= 20) {
    return {
      sourceId: input.activeSourceHash?.trim() || "saved_trail",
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
  const hash = input.activeSourceHash?.trim();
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
