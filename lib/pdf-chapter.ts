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
