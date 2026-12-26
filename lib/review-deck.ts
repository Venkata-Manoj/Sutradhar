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

function addDaysIso(fromIso: string, days: number): string {
  const base = Date.parse(fromIso);
  const startMs = Number.isNaN(base) ? Date.now() : base;
  return new Date(startMs + days * DAY_MS).toISOString();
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
  }
): ReviewCard[] {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const dueAt = addDaysIso(nowIso, BOX_INTERVAL_DAYS[1]);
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
    dueAt: params.dueImmediately ? nowIso : addDaysIso(nowIso, BOX_INTERVAL_DAYS[1]),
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
  nowIso: string = new Date().toISOString()
): ReviewCard[] {
  return deck.map((card) => {
    if (card.id !== cardId) return card;

    if (!correct) {
      return {
        ...card,
        box: 1,
        graduated: false,
        dueAt: addDaysIso(nowIso, BOX_INTERVAL_DAYS[1]),
        lastReviewedAt: nowIso,
      };
    }

    if (card.box === 1) {
      return {
        ...card,
        box: 2,
        graduated: false,
        dueAt: addDaysIso(nowIso, BOX_INTERVAL_DAYS[2]),
        lastReviewedAt: nowIso,
      };
    }
    if (card.box === 2) {
      return {
        ...card,
        box: 3,
        graduated: false,
        dueAt: addDaysIso(nowIso, BOX_INTERVAL_DAYS[3]),
        lastReviewedAt: nowIso,
      };
    }
    if (card.box === 3) {
      return {
        ...card,
        box: 4,
        graduated: false,
        dueAt: addDaysIso(nowIso, BOX_INTERVAL_DAYS[4]),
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
