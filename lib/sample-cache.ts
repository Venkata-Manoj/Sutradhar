import { chunkTextForTts } from "./tts-utils.ts";
import type { PersonaId, VisualContext } from "./types.ts";

export type SampleAudioCoverage = "complete" | "excerpt" | "none";

export interface CachedSampleAnswer {
  sampleId: string;
  personaId: PersonaId;
  languageId: string;
  ttsLanguageCode: string;
  voicePreset: string;
  replyText: string;
  audioUrl?: string;
  audioCoverage?: SampleAudioCoverage;
  audioChunkCount?: number;
  totalChunkCount?: number;
  generatedAt: string;
}

/**
 * Classifies whether a cached sample MP3 covers the entire reply text or only the
 * first chunk (`excerpt`). Never claims full coverage for multi-chunk replies
 * synthesized from chunk [0] alone.
 */
export function classifySampleAudioCoverage(
  replyText: string,
  audioUrl?: string,
  explicit?: SampleAudioCoverage
): SampleAudioCoverage {
  if (!audioUrl) return "none";
  if (explicit === "complete" || explicit === "excerpt" || explicit === "none") {
    return explicit;
  }
  const chunks = chunkTextForTts(replyText || "");
  return chunks.length > 1 ? "excerpt" : "complete";
}

export interface SampleCacheBundle {
  version: string;
  generatedAt: string;
  samples: Record<
    string,
    {
      sampleId: string;
      title: string;
      defaultQuery: string;
      defaultPersonaId: PersonaId;
      visualContext: VisualContext;
      answers: Record<string, CachedSampleAnswer>;
    }
  >;
}

export function cacheAnswerKey(personaId: PersonaId, languageId: string): string {
  return `${personaId}:${languageId}`;
}

export function lookupCachedSampleAnswer(
  bundle: SampleCacheBundle | null | undefined,
  sampleId: string | null | undefined,
  personaId: PersonaId,
  languageId: string
): CachedSampleAnswer | null {
  if (!bundle || !sampleId) return null;
  const entry = bundle.samples[sampleId];
  if (!entry) return null;
  return entry.answers[cacheAnswerKey(personaId, languageId)] ?? null;
}
