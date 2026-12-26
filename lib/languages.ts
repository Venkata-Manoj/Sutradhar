export interface OutputLanguageOption {
  id: string;
  label: string;
  nativeLabel: string;
  /** Cultural greeting shown above the guide in the language's own script. */
  greeting: string;
  /** BCP-47 code sent to Bulbul (bulbul:v4-pro), Saaras, Mayura, and Document AI. */
  ttsLanguageCode: string;
  /** Strong instruction appended to the system prompt when explicitly selected. */
  promptInstruction: string;
  /** Verified supported per docs.sarvam.ai across Bulbul, Mayura, and Saaras. */
  verified: boolean;
  /** Whether pre-cached sample answers exist in public/cache/samples.json. */
  hasSampleCache?: boolean;
  /** Keywords to detect explicit user language requests in text. */
  requestAliases: string[];
}

/**
 * Supported languages across Sarvam 105B, Bulbul, Mayura, Saaras, and Document AI.
 * Original 7 are live-verified in public/cache; Bengali, Marathi, Gujarati, Odia,
 * and Punjabi added per docs.sarvam.ai language support tables.
 */
export const OUTPUT_LANGUAGES: OutputLanguageOption[] = [
  {
    id: "en-IN",
    label: "English",
    nativeLabel: "English",
    greeting: "Namaste",
    ttsLanguageCode: "en-IN",
    promptInstruction:
      "Respond strictly in clear, natural Indian English (Latin script only).",
    verified: true,
    hasSampleCache: true,
    requestAliases: ["english", "inglish", "angrezi", "अंग्रेज़ी", "इंग्लिश"],
  },
  {
    id: "hinglish",
    label: "Hinglish",
    nativeLabel: "हिंग्लिश",
    greeting: "नमस्ते · Namaste",
    ttsLanguageCode: "hi-IN",
    promptInstruction:
      "Respond in natural, respectful Hinglish: conversational Hindi mixed with everyday English nouns. Write Hindi words in Devanagari script and keep English terms in Latin script so speech synthesis sounds natural.",
    verified: true,
    hasSampleCache: true,
    requestAliases: ["hinglish", "हिंग्लिश"],
  },
  {
    id: "hi-IN",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    greeting: "नमस्ते",
    ttsLanguageCode: "hi-IN",
    promptInstruction:
      "Respond fully in natural, everyday Hindi written in Devanagari script (हिन्दी). Keep only unavoidable proper nouns simple.",
    verified: true,
    hasSampleCache: true,
    requestAliases: ["hindi", "हिन्दी", "हिंदी"],
  },
  {
    id: "bn-IN",
    label: "Bengali",
    nativeLabel: "বাংলা",
    greeting: "নমস্কার",
    ttsLanguageCode: "bn-IN",
    promptInstruction:
      "Respond in natural, conversational Bengali written in Bengali script (বাংলা).",
    verified: true,
    requestAliases: ["bengali", "bangla", "বাংলা"],
  },
  {
    id: "mr-IN",
    label: "Marathi",
    nativeLabel: "मराठी",
    greeting: "नमस्कार",
    ttsLanguageCode: "mr-IN",
    promptInstruction:
      "Respond in natural, conversational Marathi written in Devanagari script (मराठी).",
    verified: true,
    requestAliases: ["marathi", "मराठी"],
  },
  {
    id: "gu-IN",
    label: "Gujarati",
    nativeLabel: "ગુજરાતી",
    greeting: "નમસ્તે",
    ttsLanguageCode: "gu-IN",
    promptInstruction:
      "Respond in natural, conversational Gujarati written in Gujarati script (ગુજરાતી).",
    verified: true,
    requestAliases: ["gujarati", "ગુજરાતી"],
  },
  {
    id: "pa-IN",
    label: "Punjabi",
    nativeLabel: "ਪੰਜਾਬੀ",
    greeting: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ",
    ttsLanguageCode: "pa-IN",
    promptInstruction:
      "Respond in natural, conversational Punjabi written in Gurmukhi script (ਪੰਜਾਬੀ).",
    verified: true,
    requestAliases: ["punjabi", "panjabi", "ਪੰਜਾਬੀ"],
  },
  {
    id: "od-IN",
    label: "Odia",
    nativeLabel: "ଓଡ଼ିଆ",
    greeting: "ନମସ୍କାର",
    ttsLanguageCode: "od-IN",
    promptInstruction:
      "Respond in natural, conversational Odia written in Odia script (ଓଡ଼ିଆ).",
    verified: true,
    requestAliases: ["odia", "oriya", "ଓଡ଼ିଆ"],
  },
  {
    id: "ta-IN",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    greeting: "வணக்கம்",
    ttsLanguageCode: "ta-IN",
    promptInstruction:
      "Respond in natural, conversational Tamil written in Tamil script (தமிழ்).",
    verified: true,
    hasSampleCache: true,
    requestAliases: ["tamil", "தமிழ்", "tamizh"],
  },
  {
    id: "te-IN",
    label: "Telugu",
    nativeLabel: "తెలుగు",
    greeting: "నమస్కారం",
    ttsLanguageCode: "te-IN",
    promptInstruction:
      "Respond in natural, conversational Telugu written in Telugu script (తెలుగు).",
    verified: true,
    hasSampleCache: true,
    requestAliases: ["telugu", "తెలుగు"],
  },
  {
    id: "tenglish",
    label: "Tenglish",
    nativeLabel: "తెంగ్లిష్",
    greeting: "నమస్కారం · Namaskaram",
    ttsLanguageCode: "te-IN",
    promptInstruction:
      "Respond in natural, respectful Tenglish: conversational Telugu mixed with everyday English nouns. Write Telugu words in Telugu script and keep English terms in Latin script so speech synthesis sounds natural.",
    verified: true,
    requestAliases: ["tenglish", "తెంగ్లిష్"],
  },
  {
    id: "kn-IN",
    label: "Kannada",
    nativeLabel: "ಕನ್ನಡ",
    greeting: "ನಮಸ್ಕಾರ",
    ttsLanguageCode: "kn-IN",
    promptInstruction:
      "Respond in natural, conversational Kannada written in Kannada script (ಕನ್ನಡ).",
    verified: true,
    hasSampleCache: true,
    requestAliases: ["kannada", "ಕನ್ನಡ"],
  },
  {
    id: "ml-IN",
    label: "Malayalam",
    nativeLabel: "മലയാളം",
    greeting: "നമസ്കാരം",
    ttsLanguageCode: "ml-IN",
    promptInstruction:
      "Respond in natural, conversational Malayalam written in Malayalam script (മലയാളം).",
    verified: true,
    hasSampleCache: true,
    requestAliases: ["malayalam", "മലയാളം"],
  },
];

export const OUTPUT_LANGUAGE_COUNT = OUTPUT_LANGUAGES.length;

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
