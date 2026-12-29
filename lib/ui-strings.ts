/**
 * Localized small UI strings table for all 13 language modes (with English fallback).
 */

export interface UiStrings {
  offPagePrefix: string;
  askAboutPage: string;
  pageSays: string;
  fromThePage: string;
  notOnThePage: string;
  openQuiz: string;
  quizChip: string;
  shareStory: string;
  downloadAudio: string;
  tapAnySentence: string;
  quickSwitch: string;
}

const EN_STRINGS: UiStrings = {
  offPagePrefix: "The page doesn't say this.",
  askAboutPage: "Ask me something about this page.",
  pageSays: "Page says",
  fromThePage: "From the page",
  notOnThePage: "Not on the page",
  openQuiz: "Open quiz",
  quizChip: "Quiz",
  shareStory: "Share story",
  downloadAudio: "Download audio",
  tapAnySentence: "Tap any sentence to play from there and highlight its source line.",
  quickSwitch: "Switch style",
};

export const UI_STRINGS_BY_LANG: Record<string, UiStrings> = {
  "en-IN": EN_STRINGS,
  hinglish: {
    offPagePrefix: "Page par yeh nahi likha hai.",
    askAboutPage: "Is page ke baare mein kuch poochiye.",
    pageSays: "Page kya kehta hai",
    fromThePage: "Page se",
    notOnThePage: "Page par nahi",
    openQuiz: "Quiz kholo",
    quizChip: "Quiz",
    shareStory: "Story share karo",
    downloadAudio: "Audio download",
    tapAnySentence: "Kisi bhi line par tap karo wahan se sunne aur source dekhne ke liye.",
    quickSwitch: "Style badlo",
  },
  "hi-IN": {
    offPagePrefix: "यह पन्ने पर नहीं लिखा है।",
    askAboutPage: "इस पन्ने के बारे में कुछ पूछिए।",
    pageSays: "पन्ना कहता है",
    fromThePage: "पन्ने से",
    notOnThePage: "पन्ने पर नहीं",
    openQuiz: "क्विज़ खोलें",
    quizChip: "क्विज़",
    shareStory: "कहानी साझा करें",
    downloadAudio: "ऑडियो डाउनलोड",
    tapAnySentence: "किसी भी वाक्य पर टैप करके वहाँ से सुनें और स्रोत पंक्ति देखें।",
    quickSwitch: "शैली बदलें",
  },
  "te-IN": {
    offPagePrefix: "ఈ పేజీలో ఇది లేదు.",
    askAboutPage: "ఈ పేజీ గురించి ఏదైనా అడగండి.",
    pageSays: "పేజీ మాట",
    fromThePage: "పేజీ నుండి",
    notOnThePage: "పేజీలో లేదు",
    openQuiz: "క్విజ్ తెరవండి",
    quizChip: "క్విజ్",
    shareStory: "కథ పంచుకోండి",
    downloadAudio: "ఆడియో డౌన్‌లోడ్",
    tapAnySentence: "ఏదైనా వాక్యాన్ని ట్యాప్ చేసి అక్కడి నుండి వినండి.",
    quickSwitch: "శైలి మార్చండి",
  },
  tenglish: {
    offPagePrefix: "Ee page lo idi ledu.",
    askAboutPage: "Ee page gurinchi edaina adagandi.",
    pageSays: "Page emi cheptundi",
    fromThePage: "Page nunchi",
    notOnThePage: "Page lo ledu",
    openQuiz: "Quiz open cheyandi",
    quizChip: "Quiz",
    shareStory: "Story share cheyandi",
    downloadAudio: "Audio download",
    tapAnySentence: "Ye sentence meedaina tap cheste akkadi nunchi vinachu.",
    quickSwitch: "Style marchandi",
  },
  "ta-IN": {
    offPagePrefix: "இந்த பக்கத்தில் இது இல்லை.",
    askAboutPage: "இந்த பக்கத்தைப் பற்றி ஏதாவது கேளுங்கள்.",
    pageSays: "பக்கம் சொல்வது",
    fromThePage: "பக்கத்திலிருந்து",
    notOnThePage: "பக்கத்தில் இல்லை",
    openQuiz: "வினாடி வினா",
    quizChip: "வினா",
    shareStory: "கதையை பகிரவும்",
    downloadAudio: "ஆடியோ பதிவிறக்கம்",
    tapAnySentence: "எந்த வாக்கியத்தையும் தட்டி அங்கிருந்து கேளுங்கள்.",
    quickSwitch: "பாணியை மாற்று",
  },
  "kn-IN": {
    offPagePrefix: "ಈ ಪುಟದಲ್ಲಿ ಇದು ಇಲ್ಲ.",
    askAboutPage: "ಈ ಪುಟದ ಬಗ್ಗೆ ಏನಾದರೂ ಕೇಳಿ.",
    pageSays: "ಪುಟ ಹೇಳುವುದು",
    fromThePage: "ಪುಟದಿಂದ",
    notOnThePage: "ಪುಟದಲ್ಲಿ ಇಲ್ಲ",
    openQuiz: "ಕ್ವಿಜ್ ತೆರೆಯಿರಿ",
    quizChip: "ಕ್ವಿಜ್",
    shareStory: "ಕಥೆ ಹಂಚಿಕೊಳ್ಳಿ",
    downloadAudio: "ಆಡಿಯೋ ಡೌನ್‌ಲೋಡ್",
    tapAnySentence: "ಯಾವುದೇ ವಾಕ್ಯವನ್ನು ಟ್ಯಾಪ್ ಮಾಡಿ ಅಲ್ಲಿಂದ ಕೇಳಿ.",
    quickSwitch: "ಶೈಲಿ ಬದಲಿಸಿ",
  },
  "ml-IN": {
    offPagePrefix: "ഈ പേജിൽ ഇത് പറയുന്നില്ല.",
    askAboutPage: "ഈ പേജിനെക്കുറിച്ച് എന്തെങ്കിലും ചോദിക്കൂ.",
    pageSays: "പേജ് പറയുന്നത്",
    fromThePage: "പേജിൽ നിന്ന്",
    notOnThePage: "പേജിൽ ഇല്ല",
    openQuiz: "ക്വിസ് തുറക്കുക",
    quizChip: "ക്വിസ്",
    shareStory: "കഥ പങ്കിടുക",
    downloadAudio: "ഓഡിയോ ഡൗൺലോഡ്",
    tapAnySentence: "ഏതെങ്കിലും വാക്യത്തിൽ ടാപ്പ് ചെയ്ത് അവിടെ നിന്ന് കേൾക്കുക.",
    quickSwitch: "ശൈലി മാറ്റുക",
  },
  "bn-IN": {
    offPagePrefix: "এই পাতায় এটি লেখা নেই।",
    askAboutPage: "এই পাতা সম্পর্কে কিছু জিজ্ঞাসা করুন।",
    pageSays: "পাতা বলে",
    fromThePage: "পাতা থেকে",
    notOnThePage: "পাতায় নেই",
    openQuiz: "কুইজ খুলুন",
    quizChip: "কুইজ",
    shareStory: "গল্প শেয়ার করুন",
    downloadAudio: "অডিও ডাউনলোড",
    tapAnySentence: "যে কোনো বাক্যে ট্যাপ করে সেখান থেকে শুনুন।",
    quickSwitch: "শৈলী বদলান",
  },
  "mr-IN": {
    offPagePrefix: "हे पानावर लिहिलेले नाही.",
    askAboutPage: "या पानाबद्दल काहीतरी विचारा.",
    pageSays: "पान सांगते",
    fromThePage: "पानावरून",
    notOnThePage: "पानावर नाही",
    openQuiz: "क्विझ उघडा",
    quizChip: "क्विझ",
    shareStory: "कथा शेअर करा",
    downloadAudio: "ऑडिओ डाउनलोड",
    tapAnySentence: "कोणत्याही वाक्यावर टॅप करून तिथून ऐका.",
    quickSwitch: "शैली बदला",
  },
  "gu-IN": {
    offPagePrefix: "આ પાના પર આ લખેલું નથી.",
    askAboutPage: "આ પાના વિશે કંઈક પૂછો.",
    pageSays: "પાનું કહે છે",
    fromThePage: "પાનામાંથી",
    notOnThePage: "પાના પર નથી",
    openQuiz: "ક્વિઝ ખોલો",
    quizChip: "ક્વિઝ",
    shareStory: "વાર્તા શેર કરો",
    downloadAudio: "ઓડિયો ડાઉનલોડ",
    tapAnySentence: "કોઈપણ વાક્ય પર ટૅપ કરીને ત્યાંથી સાંભળો.",
    quickSwitch: "શૈલી બદલો",
  },
  "pa-IN": {
    offPagePrefix: "ਇਹ ਪੰਨੇ ਉੱਤੇ ਨਹੀਂ ਲਿਖਿਆ ਹੈ।",
    askAboutPage: "ਇਸ ਪੰਨੇ ਬਾਰੇ ਕੁਝ ਪੁੱਛੋ।",
    pageSays: "ਪੰਨਾ ਕਹਿੰਦਾ ਹੈ",
    fromThePage: "ਪੰਨੇ ਤੋਂ",
    notOnThePage: "ਪੰਨੇ ਉੱਤੇ ਨਹੀਂ",
    openQuiz: "ਕਵਿਜ਼ ਖੋਲ੍ਹੋ",
    quizChip: "ਕਵਿਜ਼",
    shareStory: "ਕਹਾਣੀ ਸਾਂਝੀ ਕਰੋ",
    downloadAudio: "ਆਡੀਓ ਡਾਊਨਲੋਡ",
    tapAnySentence: "ਕਿਸੇ ਵੀ ਵਾਕ ਉੱਤੇ ਟੈਪ ਕਰਕੇ ਉੱਥੋਂ ਸੁਣੋ।",
    quickSwitch: "ਸ਼ੈਲੀ ਬਦਲੋ",
  },
  "od-IN": {
    offPagePrefix: "ଏହି ପୃଷ୍ଠାରେ ଏହା ଲେଖା ନାହିଁ।",
    askAboutPage: "ଏହି ପୃଷ୍ଠା ବିଷୟରେ କିଛି ପଚାରନ୍ତୁ।",
    pageSays: "ପୃଷ୍ଠା କହେ",
    fromThePage: "ପୃଷ୍ଠାରୁ",
    notOnThePage: "ପୃଷ୍ଠାରେ ନାହିଁ",
    openQuiz: "କ୍ୱିଜ୍ ଖୋଲନ୍ତୁ",
    quizChip: "କ୍ୱିଜ୍",
    shareStory: "ଗଳ୍ପ ସେୟାର କରନ୍ତୁ",
    downloadAudio: "ଅଡିଓ ଡାଉନଲୋଡ୍",
    tapAnySentence: "ଯେକୌଣସି ବାକ୍ୟରେ ଟ୍ୟାପ୍ କରି ସେଠାରୁ ଶୁଣନ୍ତୁ।",
    quickSwitch: "ଶୈଳୀ ବଦଳାନ୍ତୁ",
  },
};

export const ALL_OFF_PAGE_PREFIXES: string[] = Object.values(UI_STRINGS_BY_LANG).map(
  (s) => s.offPagePrefix
);

export function getUiStrings(languageId?: string): UiStrings {
  if (!languageId) return EN_STRINGS;
  return UI_STRINGS_BY_LANG[languageId] ?? EN_STRINGS;
}

export function startsWithOffPagePrefix(text: string): boolean {
  return matchOffPageRefusalPrefix(text) !== null;
}

export function matchOffPageRefusalPrefix(text: string): string | null {
  const trimmed = (text || "").trim().toLowerCase();
  if (!trimmed) return null;
  for (const prefix of ALL_OFF_PAGE_PREFIXES) {
    if (trimmed.startsWith(prefix.toLowerCase())) return prefix;
  }
  return null;
}

export function buildLocalizedOffPageRefusal(languageId?: string): string {
  const s = getUiStrings(languageId);
  return `${s.offPagePrefix} ${s.askAboutPage}`.trim();
}
