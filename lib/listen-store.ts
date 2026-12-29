import crypto from "node:crypto";
import {
  isCustomListenShareId,
  isListenRecordExpired,
  isValidListenSourceId,
  LISTEN_TTL_SEC,
  normalizeListenSourceKind,
  sanitizeListenText,
  type ListenSourceKind,
} from "./listen-mode.ts";
import { SAMPLE_INPUTS } from "./sample-inputs.ts";

export interface SavedListenSource {
  sourceId: string;
  originSourceHash?: string;
  title: string;
  text: string;
  sourceKind?: ListenSourceKind;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export class ListenStorePersistenceError extends Error {
  constructor(message = "Could not persist listening link to durable storage.") {
    super(message);
    this.name = "ListenStorePersistenceError";
  }
}

const globalForListen = globalThis as unknown as {
  __sutradharListenStore?: Map<string, SavedListenSource>;
};

const listenMemStore =
  globalForListen.__sutradharListenStore ?? new Map<string, SavedListenSource>();
globalForListen.__sutradharListenStore = listenMemStore;

function getUpstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

function listenRedisKey(sourceId: string): string {
  return `omni:listen:${sourceId.trim().toLowerCase()}`;
}

export async function saveListenSourceAsync(params: {
  sourceId: string;
  title: string;
  text: string;
  sourceKind?: ListenSourceKind;
  nowMs?: number;
}): Promise<SavedListenSource> {
  const originId = params.sourceId.trim().toLowerCase();
  if (!isValidListenSourceId(originId)) {
    throw new Error("Invalid source hash.");
  }
  const cleanText = sanitizeListenText(params.text);
  if (!cleanText) {
    throw new Error("Please include readable text before creating a listening link.");
  }
  const originIsSample = originId.startsWith("sample_");
  const cleanTitle =
    sanitizeListenText(params.title || "Reading page").slice(0, 120) || "Reading page";
  const nowIso = new Date(params.nowMs ?? Date.now()).toISOString();
  // Always issue a fresh random share ID per save (never reuse the source hash).
  const shareId = crypto.randomUUID().toLowerCase();
  const record: SavedListenSource = {
    sourceId: shareId,
    originSourceHash: originId,
    title: cleanTitle,
    text: cleanText,
    sourceKind: normalizeListenSourceKind(params.sourceKind, originIsSample),
    createdAt: nowIso,
    updatedAt: nowIso,
    isSample: false,
  };

  // When Redis is configured, ONLY commit in memory and return the link after Redis confirms the write.
  const cfg = getUpstashConfig();
  if (cfg) {
    let writeOk = false;
    try {
      const res = await fetch(`${cfg.url}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["SET", listenRedisKey(shareId), JSON.stringify(record), "EX", LISTEN_TTL_SEC],
        ]),
        cache: "no-store",
      });
      if (res.ok) {
        const body = (await res.json().catch(() => null)) as
          | Array<{ result?: string | null; error?: string }>
          | null;
        writeOk = Array.isArray(body) && body[0]?.result === "OK" && !body[0]?.error;
      }
    } catch {
      writeOk = false;
    }
    if (!writeOk) {
      throw new ListenStorePersistenceError();
    }
  }

  if (listenMemStore.size >= 200) {
    const firstKey = listenMemStore.keys().next().value;
    if (firstKey) listenMemStore.delete(firstKey);
  }
  listenMemStore.set(shareId, record);
  return record;
}

export async function loadListenSourceAsync(
  sourceId?: string | null,
  nowMs: number = Date.now()
): Promise<SavedListenSource | null> {
  if (!isValidListenSourceId(sourceId)) return null;
  const normId = sourceId.trim().toLowerCase();

  // 1. Public curated sample links stay intact (0 credits, offline-ready)
  if (normId.startsWith("sample_")) {
    const rawSampleId = normId.slice("sample_".length);
    const sample = SAMPLE_INPUTS.find((s) => s.id.toLowerCase() === rawSampleId);
    if (sample) {
      return {
        sourceId: `sample_${sample.id}`,
        title: sample.title,
        text: sanitizeListenText(sample.text),
        sourceKind: "sample",
        createdAt: new Date(nowMs).toISOString(),
        updatedAt: new Date(nowMs).toISOString(),
        isSample: true,
      };
    }
    return null;
  }

  // 2. Custom Listen share IDs (random UUID): enforce age check on BOTH memory and Redis reads,
  //    and NEVER fall back to sample or OCR text.
  if (!isCustomListenShareId(normId)) {
    return null;
  }

  const mem = listenMemStore.get(normId);
  if (mem) {
    if (isListenRecordExpired(mem.createdAt || mem.updatedAt, nowMs, LISTEN_TTL_SEC)) {
      listenMemStore.delete(normId);
      return null;
    }
    return mem;
  }

  const cfg = getUpstashConfig();
  if (cfg) {
    try {
      const res = await fetch(`${cfg.url}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([["GET", listenRedisKey(normId)]]),
        cache: "no-store",
      });
      if (res.ok) {
        const body = (await res.json()) as Array<{ result?: string | null }>;
        const raw = body?.[0]?.result;
        if (raw && typeof raw === "string") {
          const parsed = JSON.parse(raw) as SavedListenSource;
          if (
            parsed &&
            typeof parsed.text === "string" &&
            parsed.text.trim() &&
            !isListenRecordExpired(parsed.createdAt || parsed.updatedAt, nowMs, LISTEN_TTL_SEC)
          ) {
            listenMemStore.set(normId, parsed);
            return parsed;
          }
          return null;
        }
      }
    } catch {
      console.warn("[listen-store] Upstash Redis unreachable on read.");
    }
  }

  return null;
}
