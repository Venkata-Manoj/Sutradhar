export interface ShareCardPayload {
  kind: "receipt" | "teach_back";
  title: string;
  scoreLabel: string;
  languageLabel: string;
  rememberPoints: string[];
  /** Strictly at most one short quote line. */
  singleQuote?: string;
}

export const SHARE_CARD_URL = "https://sutradhar-alpha.vercel.app";

export function clipSingleQuoteLine(raw?: string): string {
  const clean = (raw || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  return clean.length > 140 ? `${clean.slice(0, 137).trim()}...` : clean;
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
