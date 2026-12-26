export const MAX_CHAPTER_PAGES = 10;
export const MAX_CHAPTER_CHARS = 40_000;
export const MIN_TEXT_LAYER_CHARS = 40;

export interface ChapterPageInput {
  pageNumber: number;
  text: string;
  usedOcr?: boolean;
}

/**
 * Routes a PDF page to Document AI OCR only if it lacks a usable text layer.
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
