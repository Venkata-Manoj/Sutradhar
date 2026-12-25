export interface OutputLanguageOption {
  id: string;
  label: string;
  nativeLabel: string;
  /** BCP-47 code sent to Sarvam's Latest TTS model. */
  ttsLanguageCode: string;
  /** Strong instruction appended to the system prompt when explicitly selected. */
  promptInstruction: string;
  /** Verified live with Sarvam's Latest TTS model during this upgrade. */
  verified: boolean;
  /** Keywords to detect explicit user language requests in text. */
  requestAliases: string[];
}

/**
 * Only configured and live-verified languages are exposed in the UI selector.
 * Verified via POST /text-to-speech/stream (Sarvam's Latest TTS model, warn=none).
 */
export const OUTPUT_LANGUAGES: OutputLanguageOption[] = [
  {
    id: "en-IN",
    label: "English",
    nativeLabel: "English",
    ttsLanguageCode: "en-IN",
    promptInstruction:
      "Respond strictly in clear, natural Indian English (Latin script only).",
    verified: true,
    requestAliases: ["english", "inglish", "angrezi", "अंग्रेज़ी", "इंग्लिश"],
  },
  {
    id: "hinglish",
    label: "Hinglish",
    nativeLabel: "हिंग्लिश",
    ttsLanguageCode: "hi-IN",
    promptInstruction:
      "Respond in natural, respectful Hinglish: conversational Hindi mixed with everyday English nouns. Write Hindi words in Devanagari script and keep English terms in Latin script so speech synthesis sounds natural.",
    verified: true,
    requestAliases: ["hinglish", "हिंग्लिश"],
  },
  {
    id: "hi-IN",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    ttsLanguageCode: "hi-IN",
    promptInstruction:
      "Respond fully in natural, everyday Hindi written in Devanagari script (हिन्दी). Keep only unavoidable proper nouns simple.",
    verified: true,
    requestAliases: ["hindi", "हिन्दी", "हिंदी"],
  },
  {
    id: "ta-IN",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    ttsLanguageCode: "ta-IN",
    promptInstruction:
      "Respond in natural, conversational Tamil written in Tamil script (தமிழ்).",
    verified: true,
    requestAliases: ["tamil", "தமிழ்", "tamizh"],
  },
  {
    id: "te-IN",
    label: "Telugu",
    nativeLabel: "తెలుగు",
    ttsLanguageCode: "te-IN",
    promptInstruction:
      "Respond in natural, conversational Telugu written in Telugu script (తెలుగు).",
    verified: true,
    requestAliases: ["telugu", "తెలుగు"],
  },
  {
    id: "kn-IN",
    label: "Kannada",
    nativeLabel: "ಕನ್ನಡ",
    ttsLanguageCode: "kn-IN",
    promptInstruction:
      "Respond in natural, conversational Kannada written in Kannada script (ಕನ್ನಡ).",
    verified: true,
    requestAliases: ["kannada", "ಕನ್ನಡ"],
  },
  {
    id: "ml-IN",
    label: "Malayalam",
    nativeLabel: "മലയാളം",
    ttsLanguageCode: "ml-IN",
    promptInstruction:
      "Respond in natural, conversational Malayalam written in Malayalam script (മലയാളം).",
    verified: true,
    requestAliases: ["malayalam", "മലയാളം"],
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

export const ALLOWED_TTS_LANGUAGE_CODES = new Set(
  OUTPUT_LANGUAGES.map((l) => l.ttsLanguageCode)
);

export const DEFAULT_LANGUAGE_ID = "en-IN";

export function getOutputLanguage(id?: string): OutputLanguageOption {
  if (!id) return OUTPUT_LANGUAGES_BY_ID[DEFAULT_LANGUAGE_ID];
  return OUTPUT_LANGUAGES_BY_ID[id] ?? OUTPUT_LANGUAGES_BY_ID[DEFAULT_LANGUAGE_ID];
}

export function isAllowedLanguageId(id: string): boolean {
  return id in OUTPUT_LANGUAGES_BY_ID;
}

export function isAllowedTtsLanguageCode(code: string): boolean {
  return ALLOWED_TTS_LANGUAGE_CODES.has(code);
}
