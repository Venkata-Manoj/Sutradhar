export interface ShareCardPayload {
  kind: "receipt" | "teach_back";
  title: string;
  scoreLabel: string;
  languageLabel: string;
  rememberPoints: string[];
  /** Strictly at most one short quote line. */
  singleQuote?: string;
  /** True while remember points are still being fetched. */
  preparing?: boolean;
}

export const SHARE_CARD_URL = "https://sutradhar-alpha.vercel.app";

/**
 * Extracts up to `maxCount` clean summary sentences as a fallback when
 * `/api/remember` points are unavailable or still empty.
 */
export function extractSummarySentences(raw?: string, maxCount = 2): string[] {
  const clean = (raw || "")
    .replace(/\[p\.\d+\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return [];
  const parts = clean
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 10);
  const picked = (parts.length > 0 ? parts : [clean]).slice(0, maxCount);
  return picked.map((s) => (s.length > 120 ? `${s.slice(0, 117).trim()}...` : s));
}

/**
 * Guarantees a receipt share card always has useful bullet lines and a quote,
 * even on a perfect score (e.g., 3/3) where missed and mixedUp are both empty.
 */
export function buildShareCardPayloadForReceipt(params: {
  title: string;
  score: number;
  total: number;
  languageLabel: string;
  rememberPoints?: string[];
  missedLines?: string[];
  mixedUpLines?: string[];
  gotItPageLines?: string[];
  gotItAnswers?: string[];
  summaryText?: string;
  pageText?: string;
  preparing?: boolean;
}): ShareCardPayload {
  const cleanRemember = (params.rememberPoints || [])
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 3);

  const fallbackPoints =
    cleanRemember.length > 0
      ? cleanRemember
      : extractSummarySentences(params.summaryText || params.pageText, 2);

  const firstQuote =
    params.missedLines?.find((l) => l && l.trim()) ||
    params.mixedUpLines?.find((l) => l && l.trim()) ||
    params.gotItPageLines?.find((l) => l && l.trim()) ||
    params.gotItAnswers?.find((l) => l && l.trim()) ||
    extractSummarySentences(params.pageText || params.summaryText, 1)[0] ||
    "";

  return {
    kind: "receipt",
    title: params.title,
    scoreLabel: `Score ${params.score}/${params.total}`,
    languageLabel: params.languageLabel,
    rememberPoints: fallbackPoints,
    singleQuote: clipSingleQuoteLine(firstQuote),
    preparing: params.preparing,
  };
}

export function clipSingleQuoteLine(raw?: string): string {
  const clean = (raw || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  return clean.length > 140 ? `${clean.slice(0, 137).trim()}...` : clean;
}

export function wrapTextWithEllipsis(
  measure: (text: string) => number,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length === 0 || maxLines <= 0) return [];

  const lines: string[] = [];
  let cur = "";
  let idx = 0;

  while (idx < words.length) {
    const word = words[idx];
    const candidate = cur ? `${cur} ${word}` : word;
    if (measure(candidate) <= maxWidth) {
      cur = candidate;
      idx += 1;
      continue;
    }

    if (cur) {
      lines.push(cur);
      cur = "";
      if (lines.length >= maxLines) break;
    } else {
      // Single very long word (common in Telugu/Malayalam): slice safely with ellipsis
      let sliced = word;
      while (sliced.length > 1 && measure(`${sliced}...`) > maxWidth) {
        sliced = sliced.slice(0, -1);
      }
      lines.push(idx < words.length - 1 || sliced !== word ? `${sliced}...` : sliced);
      idx += 1;
      if (lines.length >= maxLines) break;
    }
  }

  if (cur && lines.length < maxLines) {
    lines.push(cur);
  }

  // If words remain unplaced, append ellipsis to the last line (trimming to fit maxWidth)
  if (idx < words.length && lines.length > 0) {
    let last = lines[lines.length - 1].replace(/[.,;:…]+$/g, "").trim();
    while (last.length > 1 && measure(`${last}...`) > maxWidth) {
      last = last.slice(0, -1).trim();
    }
    lines[lines.length - 1] = `${last}...`;
  }

  return lines;
}

export const SHARE_CARD_QR_TOP_Y = 995;

/**
 * Pure layout calculator for the 1080x1350 share card.
 * Guarantees bullets and quote box ALWAYS finish above SHARE_CARD_QR_TOP_Y.
 */
export function computeShareCardLayout(params: {
  measureAtSize: (text: string, fontSize: number) => number;
  title: string;
  rememberPoints: string[];
  singleQuote?: string;
}): {
  titleLines: string[];
  titleEndY: number;
  scoreTopY: number;
  bulletFontSize: number;
  bulletBlocks: Array<{ lines: string[]; startY: number }>;
  quoteBox: { topY: number; height: number; fontSize: number; lines: string[] } | null;
} {
  const maxWidth = 840;
  const titleLines = wrapTextWithEllipsis(
    (t) => params.measureAtSize(t, 46),
    params.title,
    maxWidth,
    2
  );
  const titleEndY = 330 + titleLines.length * 56;
  const scoreTopY = titleEndY + 20;
  const bulletsHeaderY = scoreTopY + 140;

  const pts = params.rememberPoints.map((p) => p.trim()).filter(Boolean).slice(0, 3);
  const quoteText = clipSingleQuoteLine(params.singleQuote);
  const quoteReserved = quoteText ? 156 : 0;
  const maxBulletsEndY = SHARE_CARD_QR_TOP_Y - 24 - quoteReserved;

  let bulletFontSize = 30;
  let bulletBlocks: Array<{ lines: string[]; startY: number }> = [];
  let cursorY = bulletsHeaderY;

  // Shrink bullet font cleanly if long Indic/Telugu text would otherwise crowd the quote/QR zone
  for (const size of [30, 26, 23]) {
    bulletFontSize = size;
    const lineH = Math.round(size * 1.4);
    const gap = Math.round(size * 0.45);
    const blocks: Array<{ lines: string[]; startY: number }> = [];
    let y = bulletsHeaderY + 46;

    for (const pt of pts) {
      const lines = wrapTextWithEllipsis(
        (t) => params.measureAtSize(t, size),
        `• ${pt}`,
        maxWidth,
        2
      );
      blocks.push({ lines, startY: y });
      y += lines.length * lineH + gap;
    }

    bulletBlocks = blocks;
    cursorY = y;
    if (cursorY <= maxBulletsEndY) break;
  }

  // Hard clamp so quote never overlaps bullets or QR
  const quoteTopY = Math.min(Math.max(cursorY + 12, bulletsHeaderY + 40), SHARE_CARD_QR_TOP_Y - 140);
  const availableForQuote = SHARE_CARD_QR_TOP_Y - 20 - quoteTopY;

  let quoteBox: { topY: number; height: number; fontSize: number; lines: string[] } | null = null;
  if (quoteText && availableForQuote >= 84) {
    const qFont = availableForQuote < 116 ? 22 : 25;
    const maxQLines = availableForQuote < 116 ? 2 : 3;
    const lines = wrapTextWithEllipsis(
      (t) => params.measureAtSize(t, qFont),
      `"${quoteText}"`,
      780,
      maxQLines
    );
    const height = Math.min(availableForQuote, 44 + lines.length * Math.round(qFont * 1.45));
    quoteBox = { topY: quoteTopY, height, fontSize: qFont, lines };
  }

  return { titleLines, titleEndY, scoreTopY, bulletFontSize, bulletBlocks, quoteBox };
}

export function formatShareCardAsText(payload: ShareCardPayload): string {
  const quote = clipSingleQuoteLine(payload.singleQuote);
  const points = payload.rememberPoints
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 3);
  const lines = [
    `Sutradhar (${payload.kind === "teach_back" ? "Teach it back" : "Reading receipt"})`,
    `${payload.title} · ${payload.languageLabel}`,
    payload.scoreLabel,
  ];
  if (points.length > 0) {
    lines.push("", "3 things to remember:");
    for (const pt of points) lines.push(`- ${pt}`);
  }
  if (quote) {
    lines.push("", `"${quote}"`);
  }
  lines.push("", SHARE_CARD_URL);
  return lines.join("\n");
}
