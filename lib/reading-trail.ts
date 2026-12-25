export interface ReadingTrailEntry {
  id: string;
  imageHash: string;
  titleGuess: string;
  ocrText: string;
  languageId: string;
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

export function guessPageTitle(ocrText: string, fallback = "Scanned page"): string {
  const firstLine = ocrText
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*/, "").trim())
    .find((l) => l.length >= 3);
  if (!firstLine) return fallback;
  return firstLine.length > 60 ? `${firstLine.slice(0, 57).trim()}...` : firstLine;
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

export function computeDayStreak(entries: ReadingTrailEntry[], nowMs = Date.now()): number {
  const days = new Set<string>();
  for (const e of entries) {
    const k1 = utcDayKey(e.createdAt);
    if (k1) days.add(k1);
    if (e.lastReviewedAt) {
      const k2 = utcDayKey(e.lastReviewedAt);
      if (k2) days.add(k2);
    }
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
  const merged: ReadingTrailEntry = existing
    ? {
        ...existing,
        ...incoming,
        id: existing.id,
        createdAt: existing.createdAt,
        quizScore: incoming.quizScore ?? existing.quizScore,
      }
    : incoming;
  return [merged, ...filtered].slice(0, MAX_TRAIL_ENTRIES);
}
