export const MAX_CHAPTER_PAGES = 10;
export const MAX_CHAPTER_CHARS = 40_000;
export const MIN_TEXT_LAYER_CHARS = 40;

export interface ChapterPageInput {
  pageNumber: number;
  text: string;
  usedOcr?: boolean;
}

export interface PdfTextItemLike {
  str?: string;
  hasEOL?: boolean;
  transform?: number[];
}

export interface PdfTextQuality {
  status: "clean" | "needs_review" | "scan";
  reasons: string[];
  suggestOcr: boolean;
}

/**
 * Reconstructs readable lines from pdf.js text items using EOL flags and baseline Y positions,
 * normalizing output to NFC so Indic matras (e.g. गाँव, शनिवार, बैठक) stay intact.
 */
export function reconstructPdfLinesFromItems(items: readonly PdfTextItemLike[]): string {
  if (!Array.isArray(items) || items.length === 0) return "";
  const lines: string[] = [];
  let current = "";
  let lastY: number | null = null;

  for (const item of items) {
    const raw = typeof item?.str === "string" ? item.str : "";
    const y =
      Array.isArray(item?.transform) && typeof item.transform[5] === "number"
        ? item.transform[5]
        : null;

    if (lastY !== null && y !== null && Math.abs(y - lastY) > 4 && current.trim()) {
      lines.push(current.replace(/[ \t]{2,}/g, " ").trim());
      current = "";
    }

    if (raw) {
      // Avoid inserting a space right before a combining mark / Devanagari matra cluster
      const startsWithCombining = /^\p{M}/u.test(raw);
      if (current && !current.endsWith(" ") && !raw.startsWith(" ") && !startsWithCombining) {
        current += " ";
      }
      current += raw;
    }

    if (item?.hasEOL && current.trim()) {
      lines.push(current.replace(/[ \t]{2,}/g, " ").trim());
      current = "";
      lastY = null;
    } else if (y !== null) {
      lastY = y;
    }
  }

  if (current.trim()) {
    lines.push(current.replace(/[ \t]{2,}/g, " ").trim());
  }

  return lines.join("\n").normalize("NFC").trim();
}

/**
 * Evaluates extracted PDF text quality without trusting character length alone.
 * Flags scans, replacement/PUA glyphs, CID artifacts, and orphaned Indic combining marks.
 */
export function assessPdfTextQuality(extractedText: string): PdfTextQuality {
  const normalized = (extractedText || "").normalize("NFC");
  const compact = normalized.replace(/\s+/g, " ").trim();
  if (compact.length < MIN_TEXT_LAYER_CHARS) {
    return {
      status: "scan",
      reasons: ["Very little text layer found (looks like a scanned page)."],
      suggestOcr: true,
    };
  }

  const reasons: string[] = [];
  if (compact.includes("\uFFFD")) {
    reasons.push("Contains unreadable replacement characters ().");
  }
  if (/[\uE000-\uF8FF]/.test(compact)) {
    reasons.push("Contains private-use font glyphs that may not decode cleanly.");
  }
  if (/\(cid:\d+\)/i.test(compact)) {
    reasons.push("Contains unmapped PDF font codes (cid:).");
  }
  // Detect orphaned Devanagari / Indic dependent vowel signs (matras) at word boundaries
  if (/(?:^|\s)[\u0900-\u0903\u093A-\u094F\u0962-\u0963\u0B82-\u0B83\u0BBE-\u0BCD\u0C00-\u0C03\u0C3E-\u0C56]/.test(compact)) {
    reasons.push("Some Indic vowel marks (मात्रा) appear detached from their letters.");
  }
  // Detect fragmented single-letter Latin spacing (e.g. broken kerning: "t h e v i l l a g e")
  const tokens = compact.split(" ").filter(Boolean);
  const singleLatin = tokens.filter((t) => /^[A-Za-z]$/.test(t)).length;
  if (tokens.length >= 12 && singleLatin / tokens.length > 0.45) {
    reasons.push("Letters appear split apart across spaces.");
  }

  if (reasons.length > 0) {
    return { status: "needs_review", reasons, suggestOcr: true };
  }
  return { status: "clean", reasons: [], suggestOcr: false };
}

/**
 * Routes a PDF page to Document AI OCR only if it lacks a usable text layer.
 * Use `assessPdfTextQuality()` for full review gating and opt-in OCR UX.
 */
export function shouldUseOcrForPage(extractedText: string): boolean {
  const compact = extractedText.replace(/\s+/g, " ").trim();
  return compact.length < MIN_TEXT_LAYER_CHARS;
}

export function validateChapterSelection(pageNumbers: number[]): string | null {
  const unique = [...new Set(pageNumbers.filter((n) => Number.isInteger(n) && n >= 1))].sort(
    (a, b) => a - b
  );
  if (unique.length === 0) return "Select at least 1 page.";
  if (unique.length > MAX_CHAPTER_PAGES) {
    return `You selected ${unique.length} pages. Please pick up to ${MAX_CHAPTER_PAGES} pages at a time.`;
  }
  return null;
}

export function formatPageRange(pageNumbers: number[]): string {
  const sorted = [...new Set(pageNumbers)].sort((a, b) => a - b);
  if (sorted.length === 0) return "";
  if (sorted.length === 1) return `p.${sorted[0]}`;
  const contiguous = sorted.every((n, i) => i === 0 || n === sorted[i - 1] + 1);
  if (contiguous) return `pp.${sorted[0]}-${sorted[sorted.length - 1]}`;
  return `pp.${sorted.join(", ")}`;
}

export function buildChapterCombinedText(pages: ChapterPageInput[]): {
  combined: string;
  pageRange: string;
  pageCount: number;
  overLimit: boolean;
} {
  const sorted = [...pages].sort((a, b) => a.pageNumber - b.pageNumber);
  const combined = sorted
    .map((p) => `[p.${p.pageNumber}]\n${p.text.trim()}`)
    .filter((block) => block.trim().length > 0)
    .join("\n\n")
    .trim();

  return {
    combined,
    pageRange: formatPageRange(sorted.map((p) => p.pageNumber)),
    pageCount: sorted.length,
    overLimit: combined.length > MAX_CHAPTER_CHARS,
  };
}

export function extractPageCitations(text: string): number[] {
  const found = new Set<number>();
  for (const m of text.matchAll(/(?:\(|\[|\b)p\.?\s*(\d{1,4})(?:\)|\]|\b)/gi)) {
    const n = Number(m[1]);
    if (Number.isInteger(n) && n >= 1) found.add(n);
  }
  return [...found].sort((a, b) => a - b);
}

export function jumpToPageMarkerLine(ocrText: string, pageNumber: number): number {
  const marker = `[p.${pageNumber}]`;
  const lines = ocrText.split(/\r?\n/);
  return lines.findIndex((line) => line.trim() === marker || line.includes(marker));
}

const INDIC_DIGIT_ZERO_CODES = [
  0x0966, // Devanagari
  0x09e6, // Bengali
  0x0a66, // Gurmukhi
  0x0ae6, // Gujarati
  0x0b66, // Odia
  0x0be6, // Tamil
  0x0c66, // Telugu
  0x0ce6, // Kannada
  0x0d66, // Malayalam
];

function normalizeIndicDigits(raw: string): string {
  let out = "";
  for (const ch of raw) {
    const code = ch.codePointAt(0) ?? 0;
    let mapped: string | null = null;
    for (const zero of INDIC_DIGIT_ZERO_CODES) {
      if (code >= zero && code <= zero + 9) {
        mapped = String(code - zero);
        break;
      }
    }
    out += mapped ?? ch;
  }
  return out;
}

/**
 * Extracts all unique `[p.N]` page markers present in a source's OCR/chapter text.
 */
export function extractLoadedPageNumbers(ocrText?: string | null): number[] {
  if (!ocrText) return [];
  const nums = new Set<number>();
  for (const m of ocrText.matchAll(/^\[p\.(\d{1,4})\]\s*$/gim)) {
    const n = Number(m[1]);
    if (Number.isInteger(n) && n >= 1) nums.add(n);
  }
  return [...nums].sort((a, b) => a - b);
}

/**
 * Returns ONLY the `[p.N]` section (header + text up to the next `[p.M]` marker),
 * or null if page N is not present.
 */
export function extractPageSection(ocrText: string, pageNumber: number): string | null {
  if (!ocrText || !Number.isInteger(pageNumber) || pageNumber < 1) return null;
  const lines = ocrText.split(/\r?\n/);
  let startIdx = -1;
  let endIdx = lines.length;

  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].trim().match(/^\[p\.(\d{1,4})\]$/i);
    if (!m) continue;
    const num = Number(m[1]);
    if (startIdx < 0 && num === pageNumber) {
      startIdx = i;
    } else if (startIdx >= 0) {
      endIdx = i;
      break;
    }
  }
  if (startIdx < 0) return null;
  return lines.slice(startIdx, endIdx).join("\n").trim();
}

const ENGLISH_PAGE_ORDINALS: Record<string, number> = {
  first: 1,
  "1st": 1,
  one: 1,
  second: 2,
  "2nd": 2,
  two: 2,
  third: 3,
  "3rd": 3,
  three: 3,
  fourth: 4,
  "4th": 4,
  four: 4,
  fifth: 5,
  "5th": 5,
  five: 5,
  sixth: 6,
  "6th": 6,
  six: 6,
  seventh: 7,
  "7th": 7,
  seven: 7,
  eighth: 8,
  "8th": 8,
  eight: 8,
  ninth: 9,
  "9th": 9,
  nine: 9,
  tenth: 10,
  "10th": 10,
  ten: 10,
};

/**
 * Detects an explicit single-page reference inside a user question across
 * English, Hinglish, Hindi, and supported Indic languages.
 */
export function detectRequestedPageNumber(question: string): number | null {
  const norm = normalizeIndicDigits(question || "").trim();
  if (!norm) return null;

  const parsePos = (s?: string): number | null => {
    if (!s) return null;
    const n = Number(s);
    return Number.isInteger(n) && n >= 1 && n <= 9999 ? n : null;
  };

  // Explicit bracket/shorthand: [p.2], p.2, p. 2, p2, pg 2, pg. 2
  const shortMatch = norm.match(/(?:\[|\(|^|\s)(?:p\.?\s*|pg\.?\s*)(\d{1,4})(?:\]|\)|$|\s|[?,.;:!])/i);
  if (shortMatch) return parsePos(shortMatch[1]);

  // "page 2" / localized word + number across supported languages
  const wordNumMatch = norm.match(
    /(?:page|pej|panna|pana|prustha|prishtha|పేజీ|పేజి|పుట|பக்கம்|ಪುಟ|പേജ്|পৃষ্ঠা|পাতা|પેજ|પાનું|ਪੰਨਾ|ପୃଷ୍ଠା|पेज|पृष्ठ|पन्ना|पान)\s*(?:no\.?|number|num|#)?\s*(\d{1,4})(?!\d)/i
  );
  if (wordNumMatch) return parsePos(wordNumMatch[1]);

  // Number before word: "2nd page", "2nd p.", "2 పేజీ"
  const numWordMatch = norm.match(
    /\b(\d{1,4})(?:st|nd|rd|th)?\s+(?:page|పేజీ|పేజి|పుట|பக்கம்|ಪುಟ|പേജ്|পৃষ্ঠা|পাতা|પેજ|પાનું|ਪੰਨਾ|ପୃଷ୍ଠା|पेज|पृष्ठ|पन्ना|पान)\b/i
  );
  if (numWordMatch) return parsePos(numWordMatch[1]);

  // English ordinals & number words: "second page", "page two"
  const ordBefore = norm.match(/\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|1st|2nd|3rd|4th|5th|6th|7th|8th|9th|10th)\s+page\b/i);
  if (ordBefore) return ENGLISH_PAGE_ORDINALS[ordBefore[1].toLowerCase()] ?? null;

  const ordAfter = norm.match(/\bpage\s+(one|two|three|four|five|six|seven|eight|nine|ten)\b/i);
  if (ordAfter) return ENGLISH_PAGE_ORDINALS[ordAfter[1].toLowerCase()] ?? null;

  // Hindi/Hinglish common ordinals
  if (/(?:दूसरा|दूसर[ेी]|dusra|doosra)\s*(?:पेज|पृष्ठ|पन्ना|page)/i.test(norm)) return 2;
  if (/(?:पहला|पहल[ेी]|pehla)\s*(?:पेज|पृष्ठ|पन्ना|page)/i.test(norm)) return 1;
  if (/(?:तीसरा|तीसर[ेी]|teesra)\s*(?:पेज|पृष्ठ|पन्ना|page)/i.test(norm)) return 3;

  return null;
}

const PAGE_NOT_LOADED_TEMPLATES: Record<string, (n: number, range: string) => string> = {
  "en-IN": (n, range) => `Page ${n} wasn't loaded. You picked pages ${range}.`,
  hinglish: (n, range) => `Page ${n} load nahi hua hai. Aapne pages ${range} chune hain.`,
  "hi-IN": (n, range) => `पेज ${n} लोड नहीं हुआ है। आपने पेज ${range} चुने हैं।`,
  "te-IN": (n, range) => `పేజీ ${n} లోడ్ కాలేదు. మీరు ఎంచుకున్న పేజీలు ${range}.`,
  tenglish: (n, range) => `Page ${n} load kaaledu. Meeru ${range} pick chesaru.`,
  "ta-IN": (n, range) => `பக்கம் ${n} ஏற்றப்படவில்லை. நீங்கள் தேர்ந்தெடுத்த பக்கங்கள் ${range}.`,
  "kn-IN": (n, range) => `ಪುಟ ${n} ಲೋಡ್ ಆಗಿಲ್ಲ. ನೀವು ಆಯ್ಕೆ ಮಾಡಿದ ಪುಟಗಳು ${range}.`,
  "ml-IN": (n, range) => `പേജ് ${n} ലോഡ് ചെയ്തിട്ടില്ല. നിങ്ങൾ തിരഞ്ഞെടുത്ത പേജുകൾ ${range}.`,
  "bn-IN": (n, range) => `পৃষ্ঠা ${n} লোড করা হয়নি। আপনি ${range} নির্বাচন করেছেন।`,
  "mr-IN": (n, range) => `पृष्ठ ${n} लोड झालेले नाही. तुम्ही ${range} निवडली आहेत.`,
  "gu-IN": (n, range) => `પેજ ${n} લોડ થયું નથી. તમે ${range} પસંદ કર્યા છે.`,
  "pa-IN": (n, range) => `ਪੰਨਾ ${n} ਲੋਡ ਨਹੀਂ ਹੋਇਆ ਹੈ। ਤੁਸੀਂ ${range} ਚੁਣੇ ਹਨ।`,
  "od-IN": (n, range) => `ପୃଷ୍ଠା ${n} ଲୋଡ୍ ହୋଇନାହିଁ। ଆପଣ ${range} ବାଛିଛନ୍ତି।`,
};

export function buildPageNotLoadedMessage(
  requestedPage: number,
  loadedPages: number[],
  languageId?: string
): string {
  const sorted = [...new Set(loadedPages)].sort((a, b) => a - b);
  const rangeText =
    sorted.length === 0
      ? "none"
      : sorted.every((n, i) => i === 0 || n === sorted[i - 1] + 1) && sorted.length > 1
        ? `${sorted[0]}-${sorted[sorted.length - 1]}`
        : sorted.join(", ");
  const fn = (languageId && PAGE_NOT_LOADED_TEMPLATES[languageId]) || PAGE_NOT_LOADED_TEMPLATES["en-IN"];
  return fn(requestedPage, rangeText);
}

/**
 * Parses a human page range input like "1-8" or "1-3, 5, 7-9".
 * Rejects invalid tokens, out-of-bounds pages, and selections over MAX_CHAPTER_PAGES.
 */
export function parsePageRangeInput(
  raw: string,
  maxPage: number
): { pages: number[]; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { pages: [], error: "Enter a page range like 1-5 or 1, 3, 5." };

  const picked = new Set<number>();
  const parts = trimmed.split(",").map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) {
        return { pages: [], error: `Invalid range "${part}". Use e.g. 1-5.` };
      }
      if (end > maxPage) {
        return { pages: [], error: `Page ${end} exceeds the PDF length (${maxPage} pages).` };
      }
      for (let p = start; p <= end; p++) {
        picked.add(p);
        if (picked.size > MAX_CHAPTER_PAGES) {
          return {
            pages: [],
            error: `Selection exceeds the ${MAX_CHAPTER_PAGES}-page chapter limit.`,
          };
        }
      }
      continue;
    }

    const singleMatch = part.match(/^(\d+)$/);
    if (singleMatch) {
      const n = Number(singleMatch[1]);
      if (n < 1 || n > maxPage) {
        return { pages: [], error: `Page ${n} is outside 1-${maxPage}.` };
      }
      picked.add(n);
      if (picked.size > MAX_CHAPTER_PAGES) {
        return {
          pages: [],
          error: `Selection exceeds the ${MAX_CHAPTER_PAGES}-page chapter limit.`,
        };
      }
      continue;
    }

    return { pages: [], error: `Could not understand "${part}". Use e.g. 1-5 or 1, 3, 5.` };
  }

  const pages = [...picked].sort((a, b) => a - b);
  return { pages, error: pages.length === 0 ? "Select at least 1 page." : null };
}

/**
 * Restores chapter metadata on reload from persisted VisualContext fields,
 * falling back to `[p.N]` markers for chapters saved before sourceKind existed.
 */
export function extractChapterMetaFromContext(ctx?: {
  sourceKind?: "single" | "chapter";
  pageRange?: string;
  pageNumbers?: number[];
  fileName?: string;
  sourceType?: "text" | "image" | "pdf";
  ocrText?: string;
} | null): { pageRange: string; pageNumbers: number[]; fileName: string } | null {
  if (!ctx) return null;

  const cleanFileName = (ctx.fileName || "chapter.pdf")
    .replace(/\s*\(pp?\.\s*[\d,\s-]+\)\s*$/i, "")
    .trim() || "chapter.pdf";

  if (ctx.sourceKind === "chapter" && Array.isArray(ctx.pageNumbers) && ctx.pageNumbers.length > 0) {
    const nums = [...new Set(ctx.pageNumbers.filter((n) => Number.isInteger(n) && n >= 1))].sort(
      (a, b) => a - b
    );
    if (nums.length > 0) {
      return {
        pageNumbers: nums,
        pageRange: ctx.pageRange?.trim() || formatPageRange(nums),
        fileName: cleanFileName,
      };
    }
  }

  // Legacy fallback: detect [p.N] markers inside a PDF source
  if (ctx.ocrText && (ctx.sourceKind === "chapter" || ctx.sourceType === "pdf")) {
    const numsSet = new Set<number>();
    for (const m of ctx.ocrText.matchAll(/^\[p\.(\d{1,4})\]\s*$/gm)) {
      const n = Number(m[1]);
      if (Number.isInteger(n) && n >= 1) numsSet.add(n);
    }
    const nums = [...numsSet].sort((a, b) => a - b);
    if (nums.length >= 1) {
      return {
        pageNumbers: nums,
        pageRange: ctx.pageRange?.trim() || formatPageRange(nums),
        fileName: cleanFileName,
      };
    }
  }

  return null;
}

export type ChapterTaskKind = "chapter_summary" | "explain_page";

/**
 * Maps allowlisted quick-action task kinds to server-side instructions so
 * raw prompt scaffolding never appears in visible user message bubbles.
 */
export function resolveHiddenTaskInstruction(
  taskKind?: string | null,
  pageNumber?: number | null
): string | null {
  if (taskKind === "chapter_summary") {
    return "Return ONLY up to 5 concise bullet points summarizing key ideas, characters, or key terms from the chapter text. Cite page numbers like (p.N). Do NOT include any lead-in sentence, heading, or closing line. Use only the chapter text.";
  }
  if (taskKind === "explain_page" && typeof pageNumber === "number" && Number.isInteger(pageNumber) && pageNumber >= 1) {
    return `Explain page ${pageNumber} (marked [p.${pageNumber}]) clearly using only the text on that page.`;
  }
  return null;
}

/**
 * Runs an async page OCR request with one automatic retry and backoff.
 */
export async function fetchWithSingleRetry<T>(
  fn: () => Promise<T>,
  options: {
    delayMs?: number;
    onRetry?: () => void;
    sleepFn?: (ms: number) => Promise<void>;
  } = {}
): Promise<T> {
  const sleep = options.sleepFn ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  try {
    return await fn();
  } catch {
    options.onRetry?.();
    await sleep(options.delayMs ?? 1200);
    return await fn();
  }
}
