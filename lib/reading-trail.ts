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
  teachBackScore?: number;
  readAloudHistory?: Array<{
    accuracyPct: number;
    wpm: number;
    date: string;
  }>;
  readingBuddyHistory?: Array<{
    questionsAnswered: number;
    durationSec: number;
    date: string;
  }>;
  receipt?: {
    score: number;
    total: number;
    gotIt: Array<{ question: string; answer: string; pageNumber?: number }>;
    missed: Array<{ question: string; correctAnswer: string; chosenAnswer: string; pageLine: string; pageNumber?: number }>;
    mixedUp: Array<{ question: string; correctAnswer: string; chosenAnswer: string; correctLine: string; chosenLine: string; pageNumber?: number }>;
    rememberPoints?: string[];
    createdAt: string;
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

/**
 * Formats a date or YYYY-MM-DD key in the user's LOCAL timezone (or an explicit
 * fixed offset in minutes, e.g. +330 for IST, for deterministic tests).
 */
export function localDayKey(isoOrDayKey: string, tzOffsetMinutes?: number): string | null {
  const trimmed = isoOrDayKey.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return null;
  if (typeof tzOffsetMinutes === "number") {
    const shifted = new Date(ms + tzOffsetMinutes * 60_000);
    return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(
      2,
      "0"
    )}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
  }
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function isOlderThanOneDay(isoDate: string, nowMs = Date.now()): boolean {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return false;
  return nowMs - ts >= ONE_DAY_MS;
}

function shiftDayKey(dayKey: string, deltaDays: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(
    2,
    "0"
  )}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function computeDayStreak(
  entries: ReadingTrailEntry[],
  nowMs = Date.now(),
  extraReviewDates: string[] = [],
  tzOffsetMinutes?: number
): number {
  const days = new Set<string>();
  for (const e of entries) {
    const k1 = localDayKey(e.createdAt, tzOffsetMinutes);
    if (k1) days.add(k1);
    if (e.lastReviewedAt) {
      const k2 = localDayKey(e.lastReviewedAt, tzOffsetMinutes);
      if (k2) days.add(k2);
    }
  }
  for (const d of extraReviewDates) {
    const kd = localDayKey(d, tzOffsetMinutes);
    if (kd) days.add(kd);
  }
  if (days.size === 0) return 0;

  let streak = 0;
  let cursorKey = localDayKey(new Date(nowMs).toISOString(), tzOffsetMinutes);
  if (!cursorKey) return 0;

  // Check today; if not active today yet, allow streak ending yesterday
  if (!days.has(cursorKey)) {
    cursorKey = shiftDayKey(cursorKey, -1);
  }

  for (let i = 0; i < 365; i++) {
    if (!days.has(cursorKey)) break;
    streak += 1;
    cursorKey = shiftDayKey(cursorKey, -1);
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

/**
 * Records a completed Read-aloud coach attempt in the Reading Trail, keeping
 * the last 5 tries per source and updating lastReviewedAt so it counts toward the streak.
 */
export function recordReadAloudInTrail(
  entries: ReadingTrailEntry[],
  params: {
    imageHash: string;
    titleGuess?: string;
    ocrText: string;
    languageId: string;
    accuracyPct: number;
    wpm: number;
    nowIso?: string;
  }
): ReadingTrailEntry[] {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const attempt = {
    accuracyPct: Math.max(0, Math.min(100, Math.round(params.accuracyPct))),
    wpm: Math.max(0, Math.round(params.wpm)),
    date: nowIso,
  };
  const existing = entries.find((e) => e.imageHash === params.imageHash);
  if (existing) {
    const nextHistory = [...(existing.readAloudHistory ?? []), attempt].slice(-5);
    return entries.map((e) =>
      e.imageHash === params.imageHash
        ? { ...e, readAloudHistory: nextHistory, lastReviewedAt: nowIso }
        : e
    );
  }
  return upsertTrailEntry(entries, {
    id: `rt_${params.imageHash.slice(0, 12)}`,
    imageHash: params.imageHash,
    titleGuess: guessPageTitle(params.ocrText, params.titleGuess || "Scanned page"),
    ocrText: params.ocrText.slice(0, 4_000),
    languageId: params.languageId,
    createdAt: nowIso,
    lastReviewedAt: nowIso,
    readAloudHistory: [attempt],
  });
}

/**
 * Records a completed Reading Buddy (Voice Agents) session in the Reading Trail.
 * Stores only counts and duration; no audio is persisted.
 */
export function recordReadingBuddyInTrail(
  entries: ReadingTrailEntry[],
  params: {
    imageHash: string;
    titleGuess?: string;
    ocrText: string;
    languageId: string;
    questionsAnswered: number;
    durationSec: number;
    nowIso?: string;
  }
): ReadingTrailEntry[] {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const attempt = {
    questionsAnswered: Math.max(0, Math.min(3, Math.round(params.questionsAnswered))),
    durationSec: Math.max(1, Math.round(params.durationSec)),
    date: nowIso,
  };
  const existing = entries.find((e) => e.imageHash === params.imageHash);
  if (existing) {
    const nextHistory = [...(existing.readingBuddyHistory ?? []), attempt].slice(-5);
    return entries.map((e) =>
      e.imageHash === params.imageHash
        ? { ...e, readingBuddyHistory: nextHistory, lastReviewedAt: nowIso }
        : e
    );
  }
  return upsertTrailEntry(entries, {
    id: `rt_${params.imageHash.slice(0, 12)}`,
    imageHash: params.imageHash,
    titleGuess: guessPageTitle(params.ocrText, params.titleGuess || "Scanned page"),
    ocrText: params.ocrText.slice(0, 4_000),
    languageId: params.languageId,
    createdAt: nowIso,
    lastReviewedAt: nowIso,
    readingBuddyHistory: [attempt],
  });
}
