export interface ReadingTrailEntry {
  id: string;
  imageHash: string;
  titleGuess: string;
  ocrText: string;
  languageId: string;
  pageRange?: string;
  readingLevel?: "easy" | "standard" | "deep";
  createdAt: string;
  lastReviewedAt?: string;
  quizScore?: {
    score: number;
    total: number;
  };
}

export const READING_TRAIL_KEY = "omni_reading_trail_v1";
const MAX_TRAIL_ENTRIES = 25;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function isPageMarkerLine(line: string): boolean {
  return /^\[p\.?\s*\d{1,4}\]$/i.test(line.trim());
}

export function guessPageTitle(ocrText: string, fallback = "Scanned page"): string {
  const firstLine = ocrText
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*/, "").trim())
    .find((l) => l.length >= 3 && !isPageMarkerLine(l));
  if (!firstLine) return fallback;
  const cleaned = firstLine.replace(/^\[p\.?\s*\d{1,4}\]\s*/i, "").trim();
  if (!cleaned || cleaned.length < 3) return fallback;
  return cleaned.length > 60 ? `${cleaned.slice(0, 57).trim()}...` : cleaned;
}

export function isOlderThanOneDay(isoDate: string, nowMs = Date.now()): boolean {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return false;
  return nowMs - ts >= ONE_DAY_MS;
}

function utcDayKey(isoDate: string): string | null {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
    d.getUTCDate()
  ).padStart(2, "0")}`;
}

export function computeDayStreak(
  entries: ReadingTrailEntry[],
  nowMs = Date.now(),
  extraReviewDates: string[] = []
): number {
  const days = new Set<string>();
  for (const e of entries) {
    const k1 = utcDayKey(e.createdAt);
    if (k1) days.add(k1);
    if (e.lastReviewedAt) {
      const k2 = utcDayKey(e.lastReviewedAt);
      if (k2) days.add(k2);
    }
  }
  for (const d of extraReviewDates) {
    const kd = utcDayKey(d);
    if (kd) days.add(kd);
  }
  if (days.size === 0) return 0;

  let streak = 0;
  const cursor = new Date(nowMs);
  // Check today; if not active today yet, allow streak ending yesterday
  const todayKey = utcDayKey(cursor.toISOString());
  if (todayKey && !days.has(todayKey)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  for (let i = 0; i < 365; i++) {
    const key = utcDayKey(cursor.toISOString());
    if (!key || !days.has(key)) break;
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

export function upsertTrailEntry(
  entries: ReadingTrailEntry[],
  incoming: ReadingTrailEntry
): ReadingTrailEntry[] {
  const filtered = entries.filter((e) => e.imageHash !== incoming.imageHash);
  const existing = entries.find((e) => e.imageHash === incoming.imageHash);
  const preserveChapterTitle =
    existing &&
    (Boolean(existing.pageRange) || /\(pp?\.\s*[\d,\s-]+\)$/i.test(existing.titleGuess)) &&
    (!incoming.pageRange || isPageMarkerLine(incoming.titleGuess));

  const merged: ReadingTrailEntry = existing
    ? {
        ...existing,
        ...incoming,
        id: existing.id,
        titleGuess: preserveChapterTitle ? existing.titleGuess : incoming.titleGuess,
        pageRange: incoming.pageRange ?? existing.pageRange,
        createdAt: existing.createdAt,
        quizScore: incoming.quizScore ?? existing.quizScore,
      }
    : incoming;
  return [merged, ...filtered].slice(0, MAX_TRAIL_ENTRIES);
}

/**
 * Records a completed quiz score in the Reading Trail, creating an entry if
 * the source (e.g. a pre-cached sample or newly scanned page) was not saved yet.
 */
export function recordQuizScoreInTrail(
  entries: ReadingTrailEntry[],
  params: {
    imageHash: string;
    titleGuess?: string;
    pageRange?: string;
    readingLevel?: "easy" | "standard" | "deep";
    ocrText: string;
    languageId: string;
    score: number;
    total: number;
    nowIso?: string;
  }
): ReadingTrailEntry[] {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const exists = entries.some((e) => e.imageHash === params.imageHash);
  if (exists) {
    return entries.map((e) =>
      e.imageHash === params.imageHash
        ? {
            ...e,
            titleGuess:
              e.pageRange || /\(pp?\.\s*[\d,\s-]+\)$/i.test(e.titleGuess)
                ? e.titleGuess
                : params.pageRange && params.titleGuess
                  ? params.titleGuess
                  : e.titleGuess,
            pageRange: e.pageRange ?? params.pageRange,
            readingLevel: params.readingLevel ?? e.readingLevel,
            quizScore: { score: params.score, total: params.total },
            lastReviewedAt: nowIso,
          }
        : e
    );
  }
  const hasExplicitChapterTitle =
    Boolean(params.pageRange) && Boolean(params.titleGuess?.trim());
  return upsertTrailEntry(entries, {
    id: `rt_${params.imageHash.slice(0, 12)}`,
    imageHash: params.imageHash,
    titleGuess: hasExplicitChapterTitle
      ? params.titleGuess!.trim()
      : guessPageTitle(params.ocrText, params.titleGuess || "Scanned page"),
    pageRange: params.pageRange,
    readingLevel: params.readingLevel,
    ocrText: params.ocrText.slice(0, 4_000),
    languageId: params.languageId,
    createdAt: nowIso,
    lastReviewedAt: nowIso,
    quizScore: { score: params.score, total: params.total },
  });
}
