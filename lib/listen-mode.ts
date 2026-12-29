import { getUiStrings } from "./ui-strings.ts";

export const MAX_LISTEN_TEXT_CHARS = 6_000;
export const LISTEN_SAVE_PER_IP_DAILY_CAP = 20;
export const LISTEN_TTL_SEC = 7 * 24 * 60 * 60; // 7 days

export type ListenShortcutAction =
  | "toggle_play"
  | "ask"
  | "quiz"
  | "repeat"
  | "stop";

export type ListenRecordingIntent = "ask" | "quiz";

export interface ListenSttPayload {
  transcript?: string;
  languageCode?: string;
  noSpeech?: boolean;
  lowConfidence?: boolean;
  error?: string;
}

export type ListenRecordingResult =
  | {
      status: "ok";
      intent: ListenRecordingIntent;
      transcript: string;
      languageCode: string;
    }
  | {
      status: "no_speech";
      intent: ListenRecordingIntent;
      message: string;
    }
  | {
      status: "low_confidence";
      intent: ListenRecordingIntent;
      transcript: string;
      languageCode: string;
      message: string;
    }
  | {
      status: "error";
      intent: ListenRecordingIntent;
      message: string;
    };

/**
 * Shared FormData builder for /api/stt (`file` + `languageCode`).
 * Ensures Listen Ask, Listen Quiz, and tests never drift on field names.
 */
export function buildSttFormData(params: {
  blob: Blob;
  languageCode: string;
  currentLanguage?: string;
  fileName?: string;
  mode?: "transcribe" | "codemix" | "translate" | "translit" | "verbatim";
}): FormData {
  const form = new FormData();
  form.append("file", params.blob, params.fileName || "voice.webm");
  form.append("languageCode", params.languageCode || "unknown");
  if (params.currentLanguage) {
    form.append("currentLanguage", params.currentLanguage);
  }
  if (params.mode) {
    form.append("mode", params.mode);
  }
  return form;
}

/**
 * Normalizes an /api/stt response into a typed recording outcome.
 * Checks `noSpeech` before generic HTTP errors because silence returns HTTP 400.
 */
export function parseListenSttResponse(params: {
  ok: boolean;
  status: number;
  data: ListenSttPayload | null;
  intent: ListenRecordingIntent;
  noSpeechMessage: string;
}): ListenRecordingResult {
  const data = params.data;
  if (data?.noSpeech) {
    return {
      status: "no_speech",
      intent: params.intent,
      message: data.error?.trim() || params.noSpeechMessage,
    };
  }
  if (!params.ok) {
    return {
      status: "error",
      intent: params.intent,
      message: data?.error?.trim() || "Could not understand audio.",
    };
  }
  const transcript = (data?.transcript || "").trim();
  if (!transcript) {
    return {
      status: "no_speech",
      intent: params.intent,
      message: params.noSpeechMessage,
    };
  }
  const languageCode = (data?.languageCode || "unknown").trim();
  if (data?.lowConfidence) {
    return {
      status: "low_confidence",
      intent: params.intent,
      transcript,
      languageCode,
      message: `I heard "${transcript}". Tap Confirm to use it, or Retry.`,
    };
  }
  return {
    status: "ok",
    intent: params.intent,
    transcript,
    languageCode,
  };
}

/**
 * Sends a recorded Ask or Quiz clip to /api/stt using the shared contract.
 */
export async function submitListenRecording(params: {
  blob: Blob;
  intent: ListenRecordingIntent;
  languageCode: string;
  currentLanguage?: string;
  mode?: "transcribe" | "codemix" | "translate" | "translit" | "verbatim";
  fileName?: string;
  noSpeechMessage: string;
  fetchImpl?: typeof fetch;
}): Promise<ListenRecordingResult> {
  const form = buildSttFormData({
    blob: params.blob,
    languageCode: params.languageCode,
    currentLanguage: params.currentLanguage,
    mode: params.mode,
    fileName: params.fileName,
  });
  const fetchFn = params.fetchImpl ?? fetch;
  const res = await fetchFn("/api/stt", { method: "POST", body: form });
  const data = (await res.json().catch(() => null)) as ListenSttPayload | null;
  return parseListenSttResponse({
    ok: res.ok,
    status: res.status,
    data,
    intent: params.intent,
    noSpeechMessage: params.noSpeechMessage,
  });
}

/**
 * Strips HTML tags, scripts/styles, zero-width chars, and unsafe control characters
 * while preserving readable line breaks. Caps at 6,000 characters.
 */
export function sanitizeListenText(raw: string): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_LISTEN_TEXT_CHARS);
}

const CUSTOM_LISTEN_UUID_RE =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

/**
 * Returns true for random UUID share IDs generated for helper-saved custom Listen links.
 */
export function isCustomListenShareId(id?: string | null): id is string {
  if (typeof id !== "string") return false;
  return CUSTOM_LISTEN_UUID_RE.test(id.trim());
}

/**
 * Returns true when a saved Listen link record is missing a valid timestamp or older than ttlSec.
 */
export function isListenRecordExpired(
  createdAt?: string | null,
  nowMs: number = Date.now(),
  ttlSec: number = LISTEN_TTL_SEC
): boolean {
  if (!createdAt || typeof createdAt !== "string") return true;
  const parsed = Date.parse(createdAt);
  if (!Number.isFinite(parsed)) return true;
  return nowMs - parsed > ttlSec * 1000;
}

/**
 * Accepts random custom Listen UUID share IDs, SHA-256 / hex hashes (16-64 hex chars),
 * or curated sample IDs (`sample_sample-*`).
 */
export function isValidListenSourceId(id?: string | null): id is string {
  if (typeof id !== "string") return false;
  const t = id.trim();
  return (
    CUSTOM_LISTEN_UUID_RE.test(t) ||
    /^[a-f0-9]{16,64}$/i.test(t) ||
    /^sample_sample-[a-z0-9-]+$/i.test(t)
  );
}

export function normalizeListenLevel(level?: string | null): "easy" | "standard" | "deep" {
  if (level === "easy" || level === "deep") return level;
  return "standard";
}

export function buildListenPath(params: {
  sourceId: string;
  languageId: string;
  level: string;
}): string {
  const sp = new URLSearchParams({
    s: params.sourceId.trim(),
    lang: params.languageId.trim() || "en-IN",
    lv: normalizeListenLevel(params.level),
  });
  return `/listen?${sp.toString()}`;
}

export function parseListenSearchParams(
  input: URLSearchParams | Record<string, string | string[] | undefined>
): { sourceId: string | null; languageId: string; level: "easy" | "standard" | "deep" } {
  const get = (key: string): string | undefined => {
    if (input instanceof URLSearchParams) return input.get(key) ?? undefined;
    const val = input[key];
    return Array.isArray(val) ? val[0] : val;
  };
  const rawSource = get("s")?.trim();
  const sourceId = isValidListenSourceId(rawSource) ? rawSource : null;
  const languageId = get("lang")?.trim() || "en-IN";
  const level = normalizeListenLevel(get("lv"));
  return { sourceId, languageId, level };
}

export type ListenSourceKind = "photo" | "sample" | "paste" | "pdf";

export function normalizeListenSourceKind(
  raw?: string | null,
  fallbackIsSample = false
): ListenSourceKind {
  if (raw === "photo" || raw === "sample" || raw === "paste" || raw === "pdf") {
    return raw;
  }
  if (raw === "image") return "photo";
  if (raw === "text") return fallbackIsSample ? "sample" : "paste";
  return fallbackIsSample ? "sample" : "photo";
}

export function mapListenShortcutKey(
  key: string,
  targetTagName?: string | null,
  targetRole?: string | null
): ListenShortcutAction | null {
  const tag = (targetTagName || "").toUpperCase();
  const role = (targetRole || "").toLowerCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return null;
  // Preserve native Space activation on focused buttons, links, and interactive controls
  if (
    (key === " " || key === "Spacebar") &&
    (tag === "BUTTON" || tag === "A" || tag === "SUMMARY" || role === "button" || role === "link")
  ) {
    return null;
  }
  if (key === " " || key === "Spacebar") return "toggle_play";
  if (key === "a" || key === "A") return "ask";
  if (key === "q" || key === "Q") return "quiz";
  if (key === "r" || key === "R") return "repeat";
  if (key === "Escape") return "stop";
  return null;
}

export function capListenAnswerSentences(text: string, maxSentences = 3): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const parts = clean
    .split(/(?<=[.!?।॥])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length <= maxSentences) return clean;
  return parts.slice(0, maxSentences).join(" ");
}

export interface ListenStrings {
  guideIntro: string;
  photoDisclaimer: string;
  sampleDisclaimer: string;
  pasteDisclaimer: string;
  pdfDisclaimer: string;
  expired: string;
  askEnd: string;
  notOnPage: string;
  optionWord: string;
  rightPrefix: string;
  wrongPrefix: string;
  scorePrefix: string;
  noSpeech: string;
  repeatQuizPrompt: string;
}

const DEFAULT_STRINGS: ListenStrings = {
  guideIntro: "Use the Play button to listen or resume where you paused, Ask a question to speak a question, and Quiz me for three voice questions. Press R to repeat the last sentence or Escape to stop.",
  photoDisclaimer: "This text was read from a photo. If something sounds wrong, ask your helper.",
  sampleDisclaimer: "This is a curated sample story.",
  pasteDisclaimer: "This text was pasted by your helper.",
  pdfDisclaimer: "This text was read from a PDF file. If something sounds wrong, ask your helper.",
  expired: "This listening link has expired. Ask your helper to make a new one.",
  askEnd: "Ask another, or tap Play to keep listening.",
  notOnPage: "The page doesn't say this.",
  optionWord: "Option",
  rightPrefix: "Right!",
  wrongPrefix: "Not quite. The right answer is:",
  scorePrefix: "Your score is",
  noSpeech: "I did not hear a question. Tap Ask to try again.",
  repeatQuizPrompt: "I didn't catch a clear choice. Please say the option number or words again.",
};

const LISTEN_STRINGS_BY_LANG: Record<string, Partial<ListenStrings>> = {
  "hi-IN": {
    guideIntro: "सुनने या रुके हुए वाक्य से फिर शुरू करने के लिए प्ले बटन, सवाल पूछने के लिए सवाल पूछें बटन, और तीन सवालों के लिए क्विज़ बटन दबाएं।",
    photoDisclaimer: "यह पाठ एक फ़ोटो से पढ़ा गया है। अगर कुछ गलत लगे तो अपने सहायक से पूछें।",
    expired: "यह सुनने का लिंक समाप्त हो गया है। कृपया नया लिंक बनवाएं।",
    askEnd: "एक और सवाल पूछें, या सुनना जारी रखने के लिए प्ले दबाएं।",
    optionWord: "विकल्प",
    rightPrefix: "सही जवाब!",
    wrongPrefix: "सही जवाब है:",
    scorePrefix: "आपका स्कोर है",
    noSpeech: "कोई आवाज़ नहीं सुनी गई। दोबारा कोशिश करने के लिए पूछें दबाएं।",
    repeatQuizPrompt: "विकल्प साफ सुनाई नहीं दिया। कृपया विकल्प संख्या या उत्तर फिर से बोलें।",
  },
  hinglish: {
    guideIntro: "Sunne ya jahan pause kiya tha wahin se shuru karne ke liye Play button, sawal ke liye Ask a question button, aur 3 sawalon ke liye Quiz me button dabayein.",
    photoDisclaimer: "Yeh text photo se padha gaya hai. Agar kuch galat lage to apne helper se poochein.",
    expired: "Yeh listening link expire ho gaya hai. Helper se naya link maangein.",
    askEnd: "Ek aur sawal poochein, ya Play daba kar aage sunein.",
    optionWord: "Option",
    rightPrefix: "Sahi jawab!",
    wrongPrefix: "Sahi jawab hai:",
    scorePrefix: "Aapka score hai",
    repeatQuizPrompt: "Option saaf sunai nahi diya. Kripya option number ya jawab dobara bolein.",
  },
  "te-IN": {
    guideIntro: "వినడానికి లేదా ఆపిన చోట నుండి కొనసాగించడానికి ప్లే బటన్, ప్రశ్న అడగడానికి Ask a question బటన్, మూడు ప్రశ్నలకు క్విజ్ బటన్ నొక్కండి.",
    photoDisclaimer: "ఈ పాఠం ఫోటో నుండి చదవబడింది. ఏదైనా తప్పుగా అనిపిస్తే మీ సహాయకుడిని అడగండి.",
    expired: "ఈ వినే లింక్ గడువు ముగిసింది. కొత్త లింక్ కోసం మీ సహాయకుడిని అడగండి.",
    askEnd: "మరో ప్రశ్న అడగండి, లేదా వినడం కొనసాగించడానికి ప్లే నొక్కండి.",
    optionWord: "ఎంపిక",
    rightPrefix: "సరైన సమాధానం!",
    wrongPrefix: "సరైన సమాధానం:",
    scorePrefix: "మీ స్కోరు",
    noSpeech: "మీ మాట వినిపించలేదు. మళ్ళీ ప్రయత్నించడానికి అడగండి నొక్కండి.",
    repeatQuizPrompt: "సమాధానం స్పష్టంగా వినిపించలేదు. దయచేసి ఎంపిక సంఖ్య లేదా మాట మళ్ళీ చెప్పండి.",
  },
  "ta-IN": {
    guideIntro: "கேட்க அல்லது நிறுத்திய இடத்திலிருந்து தொடர பிளே பொத்தானை, கேள்வி கேட்க கேள்வி பொத்தானை, மூன்று கேள்விகளுக்கு வினாடிவினா பொத்தானை அழுத்தவும்.",
    photoDisclaimer: "இந்த உரை புகைப்படத்திலிருந்து படிக்கப்பட்டது. தவறாகத் தோன்றினால் உங்கள் உதவியாளரிடம் கேளுங்கள்.",
    expired: "இந்த கேட்கும் இணைப்பு காலாவதியாகிவிட்டது. புதிய இணைப்பைக் கேளுங்கள்.",
    askEnd: "மற்றொரு கேள்வி கேளுங்கள், அல்லது தொடர்ந்து கேட்க பிளே தட்டவும்.",
    optionWord: "விருப்பம்",
    rightPrefix: "சரியான பதில்!",
    wrongPrefix: "சரியான பதில்:",
    scorePrefix: "உங்கள் மதிப்பெண்",
    repeatQuizPrompt: "பதில் தெளிவாகக் கேட்கவில்லை. விருப்ப எண்ணை அல்லது சொல்லை மீண்டும் சொல்லுங்கள்.",
  },
  "kn-IN": {
    guideIntro: "ಕೇಳಲು ಅಥವಾ ನಿಲ್ಲಿಸಿದಲ್ಲಿಂದ ಮುಂದುವರಿಸಲು ಪ್ಲೇ ಬಟನ್, ಪ್ರಶ್ನೆ ಕೇಳಲು ಪ್ರಶ್ನೆ ಬಟನ್, ಮೂರು ಪ್ರಶ್ನೆಗಳಿಗೆ ಕ್ವಿಜ್ ಬಟನ್ ಒತ್ತಿ.",
    photoDisclaimer: "ಈ ಪಠ್ಯವನ್ನು ಫೋಟೋದಿಂದ ಓದಲಾಗಿದೆ. ತಪ್ಪಾಗಿದ್ದರೆ ನಿಮ್ಮ ಸಹಾಯಕರನ್ನು ಕೇಳಿ.",
    expired: "ಈ ಲಿಂಕ್ ಅವಧಿ ಮುಗಿದಿದೆ. ಹೊಸ ಲಿಂಕ್ ಕೇಳಿ.",
    askEnd: "ಮತ್ತೊಂದು ಪ್ರಶ್ನೆ ಕೇಳಿ, ಅಥವಾ ಮುಂದುವರಿಸಲು ಪ್ಲೇ ಒತ್ತಿ.",
    optionWord: "ಆಯ್ಕೆ",
    rightPrefix: "ಸರಿಯಾದ ಉತ್ತರ!",
    wrongPrefix: "ಸರಿಯಾದ ಉತ್ತರ:",
    scorePrefix: "ನಿಮ್ಮ ಅಂಕ",
    repeatQuizPrompt: "ಉತ್ತರ ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಆಯ್ಕೆ ಸಂಖ್ಯೆ ಅಥವಾ ಪದವನ್ನು ಮತ್ತೆ ಹೇಳಿ.",
  },
  "ml-IN": {
    guideIntro: "കേൾക്കാനോ നിർത്തിയ ഇടത്ത് നിന്ന് തുടരാനോ പ്ലേ ബട്ടണും, ചോദ്യം ചോദിക്കാൻ ചോദ്യ ബട്ടണും, മൂന്ന് ചോദ്യങ്ങൾക്ക് ക്വിസ് ബട്ടണും ഉപയോഗിക്കുക.",
    photoDisclaimer: "ഈ പാഠം ഫോട്ടോയിൽ നിന്ന് വായിച്ചതാണ്. തെറ്റുണ്ടെങ്കിൽ സഹായിയോട് ചോദിക്കുക.",
    expired: "ഈ ലിങ്കിന്റെ കാലാവധി കഴിഞ്ഞു. പുതിയ ലിങ്ക് ആവശ്യപ്പെടുക.",
    askEnd: "മറ്റൊരു ചോദ്യം ചോദിക്കൂ, അല്ലെങ്കിൽ തുടരാൻ പ്ലേ തൊടുക.",
    optionWord: "തിരഞ്ഞെടുപ്പ്",
    rightPrefix: "ശരിയുത്തരം!",
    wrongPrefix: "ശരിയുത്തരം:",
    scorePrefix: "നിങ്ങളുടെ സ്കോർ",
    repeatQuizPrompt: "ഉത്തരം വ്യക്തമായി കേട്ടില്ല. ദയവായി തിരഞ്ഞെടുപ്പ് നമ്പറോ വാക്കുകളോ വീണ്ടും പറയൂ.",
  },
  "bn-IN": {
    guideIntro: "শুনতে বা যেখানে থামিয়েছিলেন সেখান থেকে আবার শুরু করতে প্লে বোতাম, প্রশ্ন করতে প্রশ্ন বোতাম, আর তিনটি প্রশ্নের জন্য কুইজ বোতাম ব্যবহার করুন।",
    photoDisclaimer: "এই লেখাটি ছবি থেকে পড়া হয়েছে। ভুল মনে হলে আপনার সাহায্যকারীকে জিজ্ঞাসা করুন।",
    expired: "এই লিঙ্কটির মেয়াদ শেষ হয়ে গেছে। নতুন লিঙ্ক নিন।",
    askEnd: "আরেকটি প্রশ্ন করুন, অথবা শুনতে প্লে ট্যাপ করুন।",
    optionWord: "বিকল্প",
    rightPrefix: "সঠিক উত্তর!",
    wrongPrefix: "সঠিক উত্তর হলো:",
    scorePrefix: "আপনার স্কোর",
    repeatQuizPrompt: "উত্তরটি পরিষ্কার শোনা যায়নি। অনুগ্রহ করে বিকল্প নম্বর বা উত্তর আবার বলুন।",
  },
  "mr-IN": {
    guideIntro: "ऐकण्यासाठी किंवा थांबलेल्या ठिकाणाहून पुन्हा सुरू करण्यासाठी प्ले बटण, प्रश्न विचारण्यासाठी प्रश्न बटण आणि तीन प्रश्नांसाठी क्विझ बटण वापरा.",
    photoDisclaimer: "हा मजकूर फोटोवरून वाचला आहे. काही चुकीचे वाटल्यास आपल्या मदतनीसाला विचारा.",
    expired: "हा लिंक कालबाह्य झाला आहे. नवीन लिंक मागवा.",
    askEnd: "आणखी प्रश्न विचारा, किंवा ऐकत राहण्यासाठी प्ले दाबा.",
    optionWord: "पर्याय",
    rightPrefix: "बरोबर उत्तर!",
    wrongPrefix: "बरोबर उत्तर आहे:",
    scorePrefix: "तुमचा गुण",
    repeatQuizPrompt: "पर्याय स्पष्ट ऐकू आला नाही. कृपया पर्याय क्रमांक किंवा उत्तर पुन्हा सांगा.",
  },
  "gu-IN": {
    guideIntro: "સાંભળવા અથવા જ્યાં રોક્યા હતા ત્યાંથી ફરી શરૂ કરવા પ્લે બટન, પ્રશ્ન પૂછવા પ્રશ્ન બટન અને ત્રણ પ્રશ્નો માટે ક્વિઝ બટન વાપરો.",
    photoDisclaimer: "આ લખાણ ફોટામાંથી વાંચવામાં આવ્યું છે. ભૂલ લાગે તો તમારા મદદગારને પૂછો.",
    expired: "આ લિંકની મુદત પૂરી થઈ ગઈ છે. નવી લિંક બનાવો.",
    askEnd: "બીજો પ્રશ્ન પૂછો, અથવા સાંભળવા પ્લે દબાવો.",
    optionWord: "વિકલ્પ",
    rightPrefix: "સાચો જવાબ!",
    wrongPrefix: "સાચો જવાબ છે:",
    scorePrefix: "તમારો સ્કોર",
    repeatQuizPrompt: "જવાબ સ્પષ્ટ સંભળાયો નથી. કૃપા કરીને વિકલ્પ નંબર અથવા શબ્દો ફરીથી બોલો.",
  },
  "pa-IN": {
    guideIntro: "ਸੁਣਨ ਜਾਂ ਜਿੱਥੇ ਰੋਕਿਆ ਸੀ ਉੱਥੋਂ ਮੁੜ ਸ਼ੁਰੂ ਕਰਨ ਲਈ ਪਲੇ ਬਟਨ, ਸਵਾਲ ਪੁੱਛਣ ਲਈ ਸਵਾਲ ਬਟਨ ਅਤੇ ਤਿੰਨ ਸਵਾਲਾਂ ਲਈ ਕੁਇਜ਼ ਬਟਨ ਵਰਤੋ।",
    photoDisclaimer: "ਇਹ ਲਿਖਤ ਫੋਟੋ ਤੋਂ ਪੜ੍ਹੀ ਗਈ ਹੈ। ਗਲਤ ਲੱਗੇ ਤਾਂ ਆਪਣੇ ਮਦਦਗਾਰ ਨੂੰ ਪੁੱਛੋ।",
    expired: "ਇਸ ਲਿੰਕ ਦੀ ਮਿਆਦ ਪੁੱਗ ਗਈ ਹੈ। ਨਵਾਂ ਲਿੰਕ ਲਓ।",
    askEnd: "ਹੋਰ ਸਵਾਲ ਪੁੱਛੋ, ਜਾਂ ਸੁਣਨ ਲਈ ਪਲੇ ਦਬਾਓ।",
    optionWord: "ਵਿਕਲਪ",
    rightPrefix: "ਸਹੀ ਜਵਾਬ!",
    wrongPrefix: "ਸਹੀ ਜਵਾਬ ਹੈ:",
    scorePrefix: "ਤੁਹਾਡਾ ਸਕੋਰ",
    repeatQuizPrompt: "ਚੋਣ ਸਾਫ਼ ਸੁਣਾਈ ਨਹੀਂ ਦਿੱਤੀ। ਕਿਰਪਾ ਕਰਕੇ ਵਿਕਲਪ ਨੰਬਰ ਜਾਂ ਜਵਾਬ ਦੁਬਾਰਾ ਬੋਲੋ।",
  },
  "od-IN": {
    guideIntro: "ଶୁଣିବାକୁ କିମ୍ବା ଯେଉଁଠାରେ ଅଟକିଥିଲେ ସେଠାରୁ ପୁଣି ଆରମ୍ଭ କରିବାକୁ ପ୍ଲେ ବଟନ୍, ପ୍ରଶ୍ନ ପଚାରିବାକୁ ପ୍ରଶ୍ନ ବଟନ୍ ଏବଂ ତିନୋଟି ପ୍ରଶ୍ନ ପାଇଁ କ୍ୱିଜ୍ ବଟନ୍ ବ୍ୟବହାର କରନ୍ତୁ।",
    photoDisclaimer: "ଏହି ଲେଖା ଫଟୋରୁ ପଢ଼ାଯାଇଛି। ଭୁଲ ଲାଗିଲେ ସହାୟକଙ୍କୁ ପଚାରନ୍ତୁ।",
    expired: "ଏହି ଲିଙ୍କର ସମୟ ସରିଯାଇଛି। ନୂଆ ଲିଙ୍କ ନିଅନ୍ତୁ।",
    askEnd: "ଆଉ ଏକ ପ୍ରଶ୍ନ ପଚାରନ୍ତୁ, କିମ୍ବା ପ୍ଲେ ଦବାନ୍ତୁ।",
    optionWord: "ବିକଳ୍ପ",
    rightPrefix: "ସଠିକ୍ ଉତ୍ତର!",
    wrongPrefix: "ସଠିକ୍ ଉତ୍ତର:",
    scorePrefix: "ଆପଣଙ୍କ ସ୍କୋର୍",
    repeatQuizPrompt: "ଉତ୍ତର ସ୍ପଷ୍ଟ ଶୁଣାଗଲା ନାହିଁ। ଦୟାକରି ବିକଳ୍ପ ନମ୍ବର କିମ୍ବା ଉତ୍ତର ପୁଣି କୁହନ୍ତୁ।",
  },
};

export function getListenStrings(languageId: string): ListenStrings {
  const override = LISTEN_STRINGS_BY_LANG[languageId] || {};
  return {
    ...DEFAULT_STRINGS,
    ...override,
    notOnPage: getUiStrings(languageId).offPagePrefix,
  };
}

/**
 * Builds the opening intro conditioned on source kind so only photo sources
 * read the photo-OCR disclaimer; samples and pasted text get accurate intros.
 */
export function buildListenIntroLine(params: {
  title: string;
  sourceKind: ListenSourceKind;
  languageId: string;
}): string {
  const s = getListenStrings(params.languageId);
  const disclaimer =
    params.sourceKind === "sample"
      ? s.sampleDisclaimer
      : params.sourceKind === "paste"
        ? s.pasteDisclaimer
        : params.sourceKind === "pdf"
          ? s.pdfDisclaimer
          : s.photoDisclaimer;
  return `${params.title}. ${s.guideIntro} ${disclaimer}`;
}

// Digit & number word aliases for voice quiz answers across all 13 language modes
const OPTION_NUMBER_WORDS: Record<number, string[]> = {
  0: [
    "1", "one", "first", "1st", "option 1", "option one", "ek", "pehla", "एक", "पहला", "१",
    "ఒకటి", "మొదటి", "ఒకటో", "౧", "okati", "modati",
    "ஒன்று", "முதல்", "௧",
    "ಒಂದು", "ಮೊದಲ", "೧",
    "ഒന്ന്", "ഒന്നാമത്തെ", "൧",
    "এক", "প্রথম", "১",
    "पहिले", "पहिला",
    "એક", "પહેલો", "પહેલું", "૧",
    "ਇੱਕ", "ਪਹਿਲਾ", "੧",
    "ଏକ", "ପ୍ରଥମ", "୧",
  ],
  1: [
    "2", "two", "second", "2nd", "option 2", "option two", "do", "dusra", "doosra", "दो", "दूसरा", "२",
    "రెండు", "రెండవ", "రెండో", "౨", "rendu", "rendava",
    "இரண்டு", "இரண்டாவது", "௨",
    "ಎರಡು", "ಎರಡನೇ", "೨",
    "രണ്ട്", "രണ്ടാമത്തെ", "൨",
    "দুই", "দ্বিতীয়", "২",
    "दोन", "दुसरा", "दुसरे",
    "બે", "બીજો", "બીજું", "૨",
    "ਦੋ", "ਦੂਜਾ", "੨",
    "ଦୁଇ", "ଦ୍ୱିତୀୟ", "୨",
  ],
  2: [
    "3", "three", "third", "3rd", "option 3", "option three", "teen", "teesra", "तीन", "तीसरा", "३",
    "మూడు", "మూడవ", "మూడో", "౩", "moodu", "moodava",
    "மூன்று", "மூன்றாவது", "௩",
    "ಮೂರು", "ಮೂರನೇ", "೩",
    "മൂന്ന്", "മൂന്നാമത്തെ", "൩",
    "তিন", "তৃতীয়", "৩",
    "तिसरा", "तिसरे",
    "ત્રણ", "ત્રીજો", "ત્રીજું", "૩",
    "ਤਿੰਨ", "ਤੀਜਾ", "੩",
    "ତିନି", "ତୃତୀୟ", "୩",
  ],
  3: [
    "4", "four", "fourth", "4th", "option 4", "option four", "char", "chautha", "चार", "चौथा", "४",
    "నాలుగు", "నాలుగవ", "నాలుగో", "౪", "naalugu",
    "நான்கு", "நான்காவது", "௪",
    "ನಾಲ್ಕು", "ನಾಲ್ಕನೇ", "೪",
    "നാല്", "നാലാമത്തെ", "൪",
    "চার", "চতুর্থ", "৪",
    "चौथा", "चौथे",
    "ચાર", "ચોથો", "ચોથું", "૪",
    "ਚਾਰ", "ਚੌਥਾ", "੪",
    "ଚାରି", "ଚତୁର୍ଥ", "୪",
  ],
};

function normalizeMatchText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Matches a spoken quiz answer to an option index in strict priority order:
 * 1. Exact normalized option text first (so "Three paise" -> 0, "One rupee" -> 2, never hijacked by number words!)
 * 2. Whole option command match (e.g. "one", "1", "option 2", "दूसरा", "ఒకటి") — never partial substring inside longer text
 * 3. Unique unambiguous substring or high-confidence token overlap (>= 0.6)
 * Returns null for ambiguous, tied, empty, or unclear answers so callers repeat without scoring.
 */
export function matchVoiceQuizOption(
  transcript: string,
  options: string[]
): number | null {
  const norm = normalizeMatchText(transcript);
  if (!norm || options.length === 0) return null;

  // 1. Exact normalized option text first
  const exactHits: number[] = [];
  for (let idx = 0; idx < options.length; idx++) {
    const optNorm = normalizeMatchText(options[idx]);
    if (optNorm && norm === optNorm) exactHits.push(idx);
  }
  if (exactHits.length === 1) return exactHits[0];
  if (exactHits.length > 1) return null;

  // 2. Whole option command match (entire utterance matches an alias, e.g. "one" or "option 2")
  const cmdHits: number[] = [];
  for (let idx = 0; idx < Math.min(options.length, 4); idx++) {
    const words = OPTION_NUMBER_WORDS[idx] || [];
    for (const w of words) {
      const nw = normalizeMatchText(w);
      if (nw && norm === nw) {
        cmdHits.push(idx);
        break;
      }
    }
  }
  if (cmdHits.length === 1) return cmdHits[0];
  if (cmdHits.length > 1) return null;

  // 3. Unique unambiguous substring match
  const subHits: number[] = [];
  for (let idx = 0; idx < options.length; idx++) {
    const optNorm = normalizeMatchText(options[idx]);
    if (!optNorm) continue;
    if (norm.includes(optNorm) || (norm.length >= 4 && optNorm.includes(norm))) {
      subHits.push(idx);
    }
  }
  if (subHits.length === 1) return subHits[0];
  if (subHits.length > 1) return null;

  // 4. Unambiguous token-overlap fuzzy match (>= 0.6 overlap, strictly unique leader)
  const tokens = norm.split(" ").filter((t) => t.length >= 2);
  if (tokens.length === 0) return null;
  const tSet = new Set(tokens);
  let bestIdx = -1;
  let bestScore = 0;
  let tied = false;
  for (let idx = 0; idx < options.length; idx++) {
    const optTokens = normalizeMatchText(options[idx])
      .split(" ")
      .filter((t) => t.length >= 2);
    if (optTokens.length === 0) continue;
    let hits = 0;
    for (const ot of optTokens) {
      if (tSet.has(ot)) hits += 1;
    }
    const score = hits / Math.max(1, optTokens.length);
    if (score >= 0.6) {
      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
        tied = false;
      } else if (score === bestScore) {
        tied = true;
      }
    }
  }
  return !tied && bestIdx >= 0 ? bestIdx : null;
}

export function playListenCue(kind: "mic_open" | "mic_close" | "thinking_tick"): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;

    if (kind === "mic_open") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.12);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (kind === "mic_close") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.12);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.16);
    } else {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      gain.gain.setValueAtTime(0.025, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.start(now);
      osc.stop(now + 0.06);
    }

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 300);
  } catch {
    // ignore WebAudio restrictions
  }
}

export function vibrateListenCue(pattern: number | number[]): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // ignore unsupported environments
  }
}
