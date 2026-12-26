export interface ReviewCard {
  id: string;
  sourceHash: string;
  sourceTitle: string;
  question: string;
  options: string[];
  correctIndex: number;
  sourceLine: string;
  pageNumber?: number;
  languageId: string;
  box: 1 | 2 | 3 | 4;
  graduated: boolean;
  addedAt: string;
  dueAt: string;
  lastReviewedAt?: string;
}

export const REVIEW_DECK_KEY = "sutradhar_review_deck_v1";
export const REVIEW_DAYS_KEY = "sutradhar_review_days_v1";

export const BOX_INTERVAL_DAYS: Record<1 | 2 | 3 | 4, number> = {
  1: 1,
  2: 3,
  3: 7,
  4: 14,
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns the ISO timestamp for 00:00:00.000 of the LOCAL calendar day that is
 * `days` ahead of `fromIso` (so a card missed at 9 PM is due right when the
 * next local day begins). Accepts optional `tzOffsetMinutes` (e.g. 330 for IST)
 * for deterministic tests.
 */
export function startOfLocalDayPlusDaysIso(
  fromIso: string,
  days: number,
  tzOffsetMinutes?: number
): string {
  const base = Date.parse(fromIso);
  const startMs = Number.isNaN(base) ? Date.now() : base;
  if (typeof tzOffsetMinutes === "number") {
    const shifted = new Date(startMs + tzOffsetMinutes * 60_000);
    const utcMidnightShifted = Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate() + days,
      0,
      0,
      0,
      0
    );
    return new Date(utcMidnightShifted - tzOffsetMinutes * 60_000).toISOString();
  }
  const d = new Date(startMs);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 0, 0, 0, 0).toISOString();
}

function localDayDiff(fromMs: number, toMs: number, tzOffsetMinutes?: number): number {
  const toStart = (ms: number) => {
    if (typeof tzOffsetMinutes === "number") {
      const s = new Date(ms + tzOffsetMinutes * 60_000);
      return Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate());
    }
    const d = new Date(ms);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  return Math.round((toStart(toMs) - toStart(fromMs)) / DAY_MS);
}

function normalizeQuestionKey(sourceHash: string, question: string): string {
  return `${sourceHash}::${question.trim().toLowerCase().replace(/\s+/g, " ")}`;
}

function makeCardId(sourceHash: string, question: string): string {
  let h = 5381;
  const raw = normalizeQuestionKey(sourceHash, question);
  for (let i = 0; i < raw.length; i++) {
    h = (h * 33) ^ raw.charCodeAt(i);
  }
  return `rc_${(h >>> 0).toString(16)}`;
}

export interface WrongQuizQuestionInput {
  question: string;
  options: string[];
  correctIndex: number;
  sourceLine: string;
  pageNumber?: number;
}

/**
 * Adds wrong quiz questions to box 1 (due tomorrow). Duplicates for the same
 * source + question are reset back to box 1 due tomorrow.
 */
export function addWrongQuestionsToDeck(
  deck: ReviewCard[],
  params: {
    sourceHash: string;
    sourceTitle: string;
    languageId: string;
    wrongQuestions: WrongQuizQuestionInput[];
    nowIso?: string;
    tzOffsetMinutes?: number;
  }
): ReviewCard[] {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const dueAt = startOfLocalDayPlusDaysIso(nowIso, BOX_INTERVAL_DAYS[1], params.tzOffsetMinutes);
  const byKey = new Map<string, ReviewCard>();
  for (const card of deck) {
    byKey.set(normalizeQuestionKey(card.sourceHash, card.question), card);
  }

  for (const q of params.wrongQuestions) {
    const cleanQ = q.question.trim();
    if (!cleanQ || q.options.length < 2) continue;
    const key = normalizeQuestionKey(params.sourceHash, cleanQ);
    const existing = byKey.get(key);
    byKey.set(key, {
      id: existing?.id ?? makeCardId(params.sourceHash, cleanQ),
      sourceHash: params.sourceHash,
      sourceTitle: params.sourceTitle || existing?.sourceTitle || "Saved source",
      question: cleanQ,
      options: q.options.slice(0, 4),
      correctIndex: q.correctIndex,
      sourceLine: q.sourceLine || "",
      pageNumber: q.pageNumber,
      languageId: params.languageId,
      box: 1,
      graduated: false,
      addedAt: existing?.addedAt ?? nowIso,
      dueAt,
      lastReviewedAt: existing?.lastReviewedAt,
    });
  }

  return [...byKey.values()];
}

/**
 * Adds a single custom card (such as a saved word meaning question) directly
 * into box 1, due immediately so the user can practice it right away.
 */
export function addCustomCardToDeck(
  deck: ReviewCard[],
  params: {
    sourceHash: string;
    sourceTitle: string;
    languageId: string;
    question: string;
    options: string[];
    correctIndex: number;
    sourceLine: string;
    nowIso?: string;
    dueImmediately?: boolean;
  }
): ReviewCard[] {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const key = normalizeQuestionKey(params.sourceHash, params.question);
  const existing = deck.find(
    (c) => normalizeQuestionKey(c.sourceHash, c.question) === key
  );
  const card: ReviewCard = {
    id: existing?.id ?? makeCardId(params.sourceHash, params.question),
    sourceHash: params.sourceHash,
    sourceTitle: params.sourceTitle || "Saved word",
    question: params.question.trim(),
    options: params.options.slice(0, 4),
    correctIndex: params.correctIndex,
    sourceLine: params.sourceLine,
    languageId: params.languageId,
    box: 1,
    graduated: false,
    addedAt: existing?.addedAt ?? nowIso,
    dueAt: params.dueImmediately
      ? nowIso
      : startOfLocalDayPlusDaysIso(nowIso, BOX_INTERVAL_DAYS[1]),
  };
  const rest = deck.filter(
    (c) => normalizeQuestionKey(c.sourceHash, c.question) !== key
  );
  return [card, ...rest];
}

/**
 * Applies a Leitner review outcome:
 * - Wrong: back to box 1 (due in 1 day)
 * - Right: box 1->2 (3d), box 2->3 (7d), box 3->4 (14d), box 4->graduated
 */
export function applyReviewResult(
  deck: ReviewCard[],
  cardId: string,
  correct: boolean,
  nowIso: string = new Date().toISOString(),
  tzOffsetMinutes?: number
): ReviewCard[] {
  return deck.map((card) => {
    if (card.id !== cardId) return card;

    if (!correct) {
      return {
        ...card,
        box: 1,
        graduated: false,
        dueAt: startOfLocalDayPlusDaysIso(nowIso, BOX_INTERVAL_DAYS[1], tzOffsetMinutes),
        lastReviewedAt: nowIso,
      };
    }

    if (card.box === 1) {
      return {
        ...card,
        box: 2,
        graduated: false,
        dueAt: startOfLocalDayPlusDaysIso(nowIso, BOX_INTERVAL_DAYS[2], tzOffsetMinutes),
        lastReviewedAt: nowIso,
      };
    }
    if (card.box === 2) {
      return {
        ...card,
        box: 3,
        graduated: false,
        dueAt: startOfLocalDayPlusDaysIso(nowIso, BOX_INTERVAL_DAYS[3], tzOffsetMinutes),
        lastReviewedAt: nowIso,
      };
    }
    if (card.box === 3) {
      return {
        ...card,
        box: 4,
        graduated: false,
        dueAt: startOfLocalDayPlusDaysIso(nowIso, BOX_INTERVAL_DAYS[4], tzOffsetMinutes),
        lastReviewedAt: nowIso,
      };
    }
    return {
      ...card,
      box: 4,
      graduated: true,
      lastReviewedAt: nowIso,
    };
  });
}

export function getDueReviewCards(
  deck: ReviewCard[],
  nowMs: number = Date.now()
): ReviewCard[] {
  return deck
    .filter((card) => {
      if (card.graduated) return false;
      const dueMs = Date.parse(card.dueAt);
      return Number.isNaN(dueMs) ? true : dueMs <= nowMs;
    })
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
}

export function countActiveCardsBySource(deck: ReviewCard[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const card of deck) {
    if (card.graduated) continue;
    counts[card.sourceHash] = (counts[card.sourceHash] || 0) + 1;
  }
  return counts;
}

export interface SourceReviewSummary {
  totalActive: number;
  dueNow: number;
  nextDueLabel: string;
}

export function summarizeSourceReviewStatus(
  deck: ReviewCard[],
  sourceHash: string,
  nowMs: number = Date.now(),
  tzOffsetMinutes?: number
): SourceReviewSummary {
  const active = deck.filter((c) => !c.graduated && c.sourceHash === sourceHash);
  if (active.length === 0) return { totalActive: 0, dueNow: 0, nextDueLabel: "" };

  const dueNow = active.filter((c) => {
    const dueMs = Date.parse(c.dueAt);
    return Number.isNaN(dueMs) ? true : dueMs <= nowMs;
  }).length;

  if (dueNow > 0) {
    return { totalActive: active.length, dueNow, nextDueLabel: "now" };
  }

  const earliestDueMs = Math.min(...active.map((c) => Date.parse(c.dueAt)));
  const dayDelta = localDayDiff(nowMs, earliestDueMs, tzOffsetMinutes);
  const nextDueLabel =
    dayDelta <= 0 ? "today" : dayDelta === 1 ? "tomorrow" : `in ${dayDelta} days`;

  return { totalActive: active.length, dueNow: 0, nextDueLabel };
}

export function exportReviewDeckJson(deck: ReviewCard[]): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      cards: deck,
    },
    null,
    2
  );
}

export function importReviewDeckJson(
  rawJson: string,
  existingDeck: ReviewCard[]
): { deck: ReviewCard[]; added: number; error: string | null } {
  try {
    const parsed = JSON.parse(rawJson) as { cards?: unknown } | unknown[];
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.cards)
        ? parsed.cards
        : null;
    if (!list) {
      return { deck: existingDeck, added: 0, error: "Invalid deck file: expected a cards array." };
    }

    const byId = new Map<string, ReviewCard>();
    for (const c of existingDeck) byId.set(c.id, c);

    let added = 0;
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const c = item as Partial<ReviewCard>;
      if (
        typeof c.id !== "string" ||
        typeof c.question !== "string" ||
        !Array.isArray(c.options) ||
        c.options.length < 2 ||
        typeof c.correctIndex !== "number"
      ) {
        continue;
      }
      const box: 1 | 2 | 3 | 4 =
        c.box === 2 || c.box === 3 || c.box === 4 ? c.box : 1;
      const normalized: ReviewCard = {
        id: c.id,
        sourceHash: typeof c.sourceHash === "string" ? c.sourceHash : "imported",
        sourceTitle: typeof c.sourceTitle === "string" ? c.sourceTitle : "Imported card",
        question: c.question,
        options: c.options.map(String).slice(0, 4),
        correctIndex: Math.max(0, Math.min(c.options.length - 1, Math.floor(c.correctIndex))),
        sourceLine: typeof c.sourceLine === "string" ? c.sourceLine : "",
        pageNumber: typeof c.pageNumber === "number" ? c.pageNumber : undefined,
        languageId: typeof c.languageId === "string" ? c.languageId : "en-IN",
        box,
        graduated: Boolean(c.graduated),
        addedAt: typeof c.addedAt === "string" ? c.addedAt : new Date().toISOString(),
        dueAt: typeof c.dueAt === "string" ? c.dueAt : new Date().toISOString(),
        lastReviewedAt: typeof c.lastReviewedAt === "string" ? c.lastReviewedAt : undefined,
      };
      if (!byId.has(normalized.id)) added += 1;
      byId.set(normalized.id, normalized);
    }

    return { deck: [...byId.values()], added, error: null };
  } catch {
    return { deck: existingDeck, added: 0, error: "Could not parse JSON file." };
  }
}
