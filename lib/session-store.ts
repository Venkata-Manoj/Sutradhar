import crypto from "node:crypto";
import { DEFAULT_LANGUAGE_ID } from "./languages.ts";
import { isValidOpaqueSessionId } from "./security.ts";
import type {
  ConversationTurn,
  EvaluationResult,
  PersonaId,
  SessionRecord,
  VisualContext,
} from "./types.ts";

export const MAX_SESSIONS = 50;
export const MAX_TURNS_PER_SESSION = 24;
export const MAX_CACHED_IMAGES_PER_SESSION = 5;
export const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes

const globalForSessions = globalThis as unknown as {
  __omniSessionsV3?: Map<string, SessionRecord>;
  __sutradharOcrCache?: Map<string, VisualContext>;
};

const sessions = globalForSessions.__omniSessionsV3 ?? new Map<string, SessionRecord>();
globalForSessions.__omniSessionsV3 = sessions;

const globalOcrCache = globalForSessions.__sutradharOcrCache ?? new Map<string, VisualContext>();
globalForSessions.__sutradharOcrCache = globalOcrCache;
const MAX_GLOBAL_OCR_CACHE = 100;

export function createSessionId(): string {
  return `sess_${crypto.randomBytes(16).toString("hex")}`;
}

export function pruneSessions(nowMs = Date.now()): void {
  for (const [id, rec] of sessions.entries()) {
    const updatedMs = Date.parse(rec.updatedAt);
    if (Number.isNaN(updatedMs) || nowMs - updatedMs > SESSION_TTL_MS) {
      sessions.delete(id);
    }
  }

  if (sessions.size > MAX_SESSIONS) {
    const sorted = [...sessions.entries()].sort(
      (a, b) => Date.parse(a[1].updatedAt) - Date.parse(b[1].updatedAt)
    );
    const excess = sessions.size - MAX_SESSIONS;
    for (let i = 0; i < excess; i++) {
      sessions.delete(sorted[i][0]);
    }
  }
}

export function getOrCreateSession(sessionId?: string): SessionRecord {
  pruneSessions();
  const validExisting = isValidOpaqueSessionId(sessionId) ? sessions.get(sessionId) : undefined;
  if (validExisting) {
    validExisting.updatedAt = new Date().toISOString();
    return validExisting;
  }

  const id = createSessionId();
  const now = new Date().toISOString();
  const created: SessionRecord = {
    sessionId: id,
    activePersonaId: "expert_guide",
    personaLocked: false,
    languageLocked: false,
    autoRoutingEnabled: true,
    preferredLanguageId: DEFAULT_LANGUAGE_ID,
    lastSwitchTurnIndex: -1,
    turns: [],
    visualCache: {},
    evaluations: {},
    createdAt: now,
    updatedAt: now,
  };
  sessions.set(id, created);
  return created;
}

export function getSession(sessionId: string): SessionRecord | undefined {
  pruneSessions();
  if (!isValidOpaqueSessionId(sessionId)) return undefined;
  return sessions.get(sessionId);
}

export function getCachedVisualContext(
  sessionId: string,
  imageHash: string
): VisualContext | undefined {
  const session = getSession(sessionId);
  if (!session) return undefined;
  return session.visualCache[imageHash];
}

export function setVisualContext(sessionId: string, ctx: VisualContext): SessionRecord {
  const session = getOrCreateSession(sessionId);
  if (ctx.visionStatus === "ok" || ctx.visionStatus === "empty" || ctx.visionStatus === "partial_ok") {
    const keys = Object.keys(session.visualCache);
    if (keys.length >= MAX_CACHED_IMAGES_PER_SESSION && !(ctx.imageHash in session.visualCache)) {
      delete session.visualCache[keys[0]];
    }
    session.visualCache[ctx.imageHash] = ctx;
  }
  session.activeVisualContext = ctx;
  session.updatedAt = new Date().toISOString();
  return session;
}

export function clearActiveVisualContext(sessionId: string): SessionRecord | undefined {
  const session = getSession(sessionId);
  if (!session) return undefined;
  session.activeVisualContext = undefined;
  session.updatedAt = new Date().toISOString();
  return session;
}

export function resetSessionHistory(sessionId: string): SessionRecord | undefined {
  const session = getSession(sessionId);
  if (!session) return undefined;
  session.turns = [];
  session.evaluations = {};
  session.lastSwitchTurnIndex = -1;
  session.updatedAt = new Date().toISOString();
  return session;
}

export function updateSessionPreferences(
  sessionId: string,
  prefs: {
    activePersonaId?: PersonaId;
    personaLocked?: boolean;
    languageLocked?: boolean;
    autoRoutingEnabled?: boolean;
    preferredLanguageId?: string;
    switchedPersona?: boolean;
  }
): SessionRecord {
  const session = getOrCreateSession(sessionId);
  if (prefs.activePersonaId) session.activePersonaId = prefs.activePersonaId;
  if (typeof prefs.personaLocked === "boolean") session.personaLocked = prefs.personaLocked;
  if (typeof prefs.languageLocked === "boolean") session.languageLocked = prefs.languageLocked;
  if (typeof prefs.autoRoutingEnabled === "boolean") {
    session.autoRoutingEnabled = prefs.autoRoutingEnabled;
  }
  if (prefs.preferredLanguageId) session.preferredLanguageId = prefs.preferredLanguageId;
  if (prefs.switchedPersona) {
    session.lastSwitchTurnIndex = session.turns.filter((t) => t.role === "assistant").length;
  }
  session.updatedAt = new Date().toISOString();
  return session;
}

export function appendConversationTurns(
  sessionId: string,
  newTurns: ConversationTurn[]
): SessionRecord {
  const session = getOrCreateSession(sessionId);
  session.turns.push(...newTurns);
  if (session.turns.length > MAX_TURNS_PER_SESSION) {
    session.turns = session.turns.slice(-MAX_TURNS_PER_SESSION);
  }
  session.updatedAt = new Date().toISOString();
  return session;
}

export function getInteractionPair(
  sessionId: string,
  interactionId: string
): {
  userTurn: ConversationTurn;
  assistantTurn: ConversationTurn;
} | null {
  const session = getSession(sessionId);
  if (!session) return null;
  const userTurn = session.turns.find(
    (t) => t.role === "user" && t.interactionId === interactionId
  );
  const assistantTurn = session.turns.find(
    (t) => t.role === "assistant" && t.interactionId === interactionId
  );
  if (!userTurn || !assistantTurn) return null;
  return { userTurn, assistantTurn };
}

export function saveEvaluationResult(
  sessionId: string,
  result: EvaluationResult
): SessionRecord {
  const session = getOrCreateSession(sessionId);
  session.evaluations[result.interactionId] = result;
  const turn = session.turns.find(
    (t) => t.role === "assistant" && t.interactionId === result.interactionId
  );
  if (turn) {
    turn.evaluation = result;
  }
  const evalKeys = Object.keys(session.evaluations);
  if (evalKeys.length > MAX_TURNS_PER_SESSION) {
    for (let i = 0; i < evalKeys.length - MAX_TURNS_PER_SESSION; i++) {
      delete session.evaluations[evalKeys[i]];
    }
  }
  session.updatedAt = new Date().toISOString();
  return session;
}

export function _getSessionCountForTests(): number {
  return sessions.size;
}

// ---------------------------------------------------------------------------
// Optional Upstash Redis REST pluggable store
// Activated only when UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are set.
// In-memory Map above remains the default when omitted.
// ---------------------------------------------------------------------------

const REDIS_TTL_SEC = Math.floor(SESSION_TTL_MS / 1000);
const DEFAULT_OCR_CACHE_TTL_SEC = 7 * 24 * 60 * 60; // 7 days

export function getOcrCacheTtlSec(): number {
  const raw = Number(process.env.OCR_CACHE_TTL_SEC);
  return Number.isFinite(raw) && raw >= 60 ? Math.floor(raw) : DEFAULT_OCR_CACHE_TTL_SEC;
}

function getUpstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ""), token };
}

export function isRedisStoreEnabled(): boolean {
  return getUpstashConfig() !== null;
}

function redisKey(sessionId: string): string {
  return `omni:session:${sessionId}`;
}

export async function loadSessionAsync(sessionId?: string): Promise<SessionRecord | undefined> {
  if (!isValidOpaqueSessionId(sessionId)) return undefined;
  const local = getSession(sessionId);
  if (local) return local;

  const cfg = getUpstashConfig();
  if (!cfg) return undefined;

  try {
    const res = await fetch(`${cfg.url}/get/${encodeURIComponent(redisKey(sessionId))}`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
      cache: "no-store",
    });
    if (!res.ok) return undefined;
    const body = (await res.json()) as { result?: string | null };
    if (!body.result) return undefined;
    const parsed = JSON.parse(body.result) as SessionRecord;
    if (!isValidOpaqueSessionId(parsed.sessionId)) return undefined;
    sessions.set(parsed.sessionId, parsed);
    return parsed;
  } catch (err) {
    console.warn(
      "[session-store] Upstash Redis unreachable on read; falling back to in-memory store.",
      err instanceof Error ? err.message : String(err)
    );
    return undefined;
  }
}

export async function persistSessionAsync(session: SessionRecord): Promise<void> {
  const cfg = getUpstashConfig();
  if (!cfg) return;

  try {
    const payload = JSON.stringify(session);
    await fetch(`${cfg.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([["SET", redisKey(session.sessionId), payload, "EX", REDIS_TTL_SEC]]),
      cache: "no-store",
    });
  } catch (err) {
    console.warn(
      "[session-store] Upstash Redis unreachable on write; keeping in-memory store.",
      err instanceof Error ? err.message : String(err)
    );
  }
}

// ---------------------------------------------------------------------------
// Global SHA-256 OCR cache (safety net when a session misses across instances)
// Both writer and reader share getGlobalOcrCacheKey() — no language/contentType suffix.
// ---------------------------------------------------------------------------

export function getGlobalOcrCacheKey(imageHash: string): string {
  return `omni:ocr:${imageHash.trim().toLowerCase()}`;
}

export function isValidOcrHash(hash?: string | null): hash is string {
  return typeof hash === "string" && /^[a-f0-9]{16,64}$/i.test(hash.trim());
}

export async function saveGlobalOcrCacheAsync(ctx: VisualContext): Promise<void> {
  if (!isValidOcrHash(ctx.imageHash) || !ctx.ocrText.trim()) return;
  const normHash = ctx.imageHash.trim().toLowerCase();
  const normalized: VisualContext = { ...ctx, imageHash: normHash };

  if (globalOcrCache.size >= MAX_GLOBAL_OCR_CACHE) {
    const firstKey = globalOcrCache.keys().next().value;
    if (firstKey) globalOcrCache.delete(firstKey);
  }
  globalOcrCache.set(normHash, normalized);

  const cfg = getUpstashConfig();
  if (!cfg) return;
  try {
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["SET", getGlobalOcrCacheKey(normHash), JSON.stringify(normalized), "EX", getOcrCacheTtlSec()],
      ]),
      cache: "no-store",
    });
    if (!res.ok) {
      console.warn("[session-store] Upstash OCR cache write returned HTTP", res.status);
    }
  } catch (err) {
    console.warn(
      "[session-store] Upstash Redis unreachable on OCR cache write:",
      err instanceof Error ? err.message : String(err)
    );
  }
}

export async function loadGlobalOcrCacheAsync(
  imageHash?: string | null
): Promise<VisualContext | undefined> {
  if (!isValidOcrHash(imageHash)) return undefined;
  const normHash = imageHash.trim().toLowerCase();
  const local = globalOcrCache.get(normHash);
  if (local) return local;

  const cfg = getUpstashConfig();
  if (!cfg) return undefined;
  try {
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([["GET", getGlobalOcrCacheKey(normHash)]]),
      cache: "no-store",
    });
    if (!res.ok) return undefined;
    const body = (await res.json()) as Array<{ result?: string | null }>;
    const raw = body?.[0]?.result;
    if (!raw || typeof raw !== "string") return undefined;
    const parsed = JSON.parse(raw) as VisualContext;
    if (!parsed || typeof parsed.ocrText !== "string" || !parsed.ocrText.trim()) return undefined;
    globalOcrCache.set(normHash, parsed);
    return parsed;
  } catch (err) {
    console.warn(
      "[session-store] Upstash Redis unreachable on OCR cache read:",
      err instanceof Error ? err.message : String(err)
    );
    return undefined;
  }
}
