import "server-only";
import type { PersonaId, SessionRecord, SessionTurn } from "./types";

const globalForSessions = globalThis as unknown as {
  __omniSessions?: Map<string, SessionRecord>;
};

const sessions = globalForSessions.__omniSessions ?? new Map<string, SessionRecord>();
globalForSessions.__omniSessions = sessions;

export function getOrCreateSession(sessionId?: string): SessionRecord {
  const id = sessionId?.trim() || `sess_${crypto.randomUUID().slice(0, 8)}`;
  const existing = sessions.get(id);
  if (existing) return existing;

  const now = new Date().toISOString();
  const created: SessionRecord = {
    sessionId: id,
    turns: [],
    createdAt: now,
    updatedAt: now,
  };
  sessions.set(id, created);
  return created;
}

export function setActivePersona(sessionId: string, personaId: PersonaId): SessionRecord {
  const session = getOrCreateSession(sessionId);
  session.activePersonaId = personaId;
  session.updatedAt = new Date().toISOString();
  return session;
}

export function appendSessionTurn(sessionId: string, turn: SessionTurn): SessionRecord {
  const session = getOrCreateSession(sessionId);
  session.turns.push(turn);
  session.activePersonaId = turn.personaId;
  session.updatedAt = new Date().toISOString();
  return session;
}

export function getSession(sessionId: string): SessionRecord | undefined {
  return sessions.get(sessionId);
}
