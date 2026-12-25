import type { PersonaId, VisualContext } from "./types.ts";

export interface CachedSampleAnswer {
  sampleId: string;
  personaId: PersonaId;
  languageId: string;
  ttsLanguageCode: string;
  voicePreset: string;
  replyText: string;
  audioUrl?: string;
  generatedAt: string;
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
