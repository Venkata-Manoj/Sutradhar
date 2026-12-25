export interface OutputLanguageOption {
  id: string;
  label: string;
  nativeLabel: string;
  /** BCP-47 code sent to Sarvam's latest TTS model (empty = use persona default). */
  ttsLanguageCode: string;
  /** Strong instruction appended to the system prompt when explicitly selected. */
  promptInstruction: string;
}

export const OUTPUT_LANGUAGES: OutputLanguageOption[] = [
  {
    id: "auto",
    label: "Auto",
    nativeLabel: "Match persona",
    ttsLanguageCode: "",
    promptInstruction: "",
  },
  {
    id: "en-IN",
    label: "English",
    nativeLabel: "English",
    ttsLanguageCode: "en-IN",
    promptInstruction:
      "Respond strictly in crisp, natural Indian English (Latin script only). Do not switch into Hindi or another Indic language unless quoting a brief proper noun.",
  },
  {
    id: "hinglish",
    label: "Hinglish",
    nativeLabel: "हिंग्लिश",
    ttsLanguageCode: "hi-IN",
    promptInstruction:
      "Respond in lively, natural Hinglish — conversational Hindi mixed with everyday English words. Write Hindi words in Devanagari script (e.g. बिलकुल सही, ध्यान से देखो) and keep common English terms in Latin script so speech synthesis sounds authentic.",
  },
  {
    id: "hi-IN",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    ttsLanguageCode: "hi-IN",
    promptInstruction:
      "Respond fully in natural, everyday Hindi written in Devanagari script. Avoid switching to English sentences; keep only unavoidable brand names or numbers simple.",
  },
  {
    id: "ta-IN",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    ttsLanguageCode: "ta-IN",
    promptInstruction:
      "Respond in natural, conversational Tamil written in Tamil script (தமிழ்). Everyday technical nouns may stay in English only if natural for Tanglish speakers.",
  },
  {
    id: "te-IN",
    label: "Telugu",
    nativeLabel: "తెలుగు",
    ttsLanguageCode: "te-IN",
    promptInstruction:
      "Respond in natural, conversational Telugu written in Telugu script (తెలుగు).",
  },
  {
    id: "kn-IN",
    label: "Kannada",
    nativeLabel: "ಕನ್ನಡ",
    ttsLanguageCode: "kn-IN",
    promptInstruction:
      "Respond in natural, conversational Kannada written in Kannada script (ಕನ್ನಡ).",
  },
  {
    id: "ml-IN",
    label: "Malayalam",
    nativeLabel: "മലയാളം",
    ttsLanguageCode: "ml-IN",
    promptInstruction:
      "Respond in natural, conversational Malayalam written in Malayalam script (മലയാളം).",
  },
  {
    id: "mr-IN",
    label: "Marathi",
    nativeLabel: "मराठी",
    ttsLanguageCode: "mr-IN",
    promptInstruction:
      "Respond in natural, conversational Marathi written in Devanagari script (मराठी).",
  },
  {
    id: "bn-IN",
    label: "Bengali",
    nativeLabel: "বাংলা",
    ttsLanguageCode: "bn-IN",
    promptInstruction:
      "Respond in natural, conversational Bengali written in Bengali script (বাংলা).",
  },
  {
    id: "gu-IN",
    label: "Gujarati",
    nativeLabel: "ગુજરાતી",
    ttsLanguageCode: "gu-IN",
    promptInstruction:
      "Respond in natural, conversational Gujarati written in Gujarati script (ગુજરાતી).",
  },
  {
    id: "pa-IN",
    label: "Punjabi",
    nativeLabel: "ਪੰਜਾਬੀ",
    ttsLanguageCode: "pa-IN",
    promptInstruction:
      "Respond in natural, conversational Punjabi written in Gurmukhi script (ਪੰਜਾਬੀ).",
  },
  {
    id: "od-IN",
    label: "Odia",
    nativeLabel: "ଓଡ଼ିଆ",
    ttsLanguageCode: "od-IN",
    promptInstruction:
      "Respond in natural, conversational Odia written in Odia script (ଓଡ଼ିଆ).",
  },
];

export const OUTPUT_LANGUAGES_BY_ID: Record<string, OutputLanguageOption> =
  OUTPUT_LANGUAGES.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<string, OutputLanguageOption>
  );

export function getOutputLanguage(id?: string): OutputLanguageOption {
  if (!id) return OUTPUT_LANGUAGES_BY_ID.auto;
  return OUTPUT_LANGUAGES_BY_ID[id] ?? OUTPUT_LANGUAGES_BY_ID.auto;
}
