import {
  isValidListenSourceId,
  LISTEN_TTL_SEC,
  normalizeListenSourceKind,
  sanitizeListenText,
  type ListenSourceKind,
} from "./listen-mode.ts";
import { loadGlobalOcrCacheAsync } from "./session-store.ts";
import { SAMPLE_INPUTS } from "./sample-inputs.ts";

export interface SavedListenSource {
  sourceId: string;
  title: string;
  text: string;
  sourceKind?: ListenSourceKind;
  updatedAt: string;
  isSample?: boolean;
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
}): Promise<SavedListenSource> {
  const normId = params.sourceId.trim().toLowerCase();
  if (!isValidListenSourceId(normId)) {
    throw new Error("Invalid source hash.");
  }
  const cleanText = sanitizeListenText(params.text);
  if (!cleanText) {
    throw new Error("Please include readable text before creating a listening link.");
  }
  const isSample = normId.startsWith("sample_");
  const cleanTitle = sanitizeListenText(params.title || "Reading page").slice(0, 120) || "Reading page";
  const record: SavedListenSource = {
    sourceId: normId,
    title: cleanTitle,
    text: cleanText,
    sourceKind: normalizeListenSourceKind(params.sourceKind, isSample),
    updatedAt: new Date().toISOString(),
    isSample,
  };

  if (listenMemStore.size >= 200) {
    const firstKey = listenMemStore.keys().next().value;
    if (firstKey) listenMemStore.delete(firstKey);
  }
  listenMemStore.set(normId, record);

  const cfg = getUpstashConfig();
  if (cfg) {
    try {
      await fetch(`${cfg.url}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["SET", listenRedisKey(normId), JSON.stringify(record), "EX", LISTEN_TTL_SEC],
        ]),
        cache: "no-store",
      });
    } catch (err) {
      console.warn(
        "[listen-store] Upstash Redis unreachable on write; keeping in-memory copy:",
        err instanceof Error ? err.message : String(err)
      );
    }
  }
  return record;
}

export async function loadListenSourceAsync(
  sourceId?: string | null
): Promise<SavedListenSource | null> {
  if (!isValidListenSourceId(sourceId)) return null;
  const normId = sourceId.trim().toLowerCase();

  // 1. Checked helper text saved in memory or Redis
  const mem = listenMemStore.get(normId);
  if (mem) return mem;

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
          if (parsed && typeof parsed.text === "string" && parsed.text.trim()) {
            listenMemStore.set(normId, parsed);
            return parsed;
          }
        }
      }
    } catch (err) {
      console.warn(
        "[listen-store] Upstash Redis unreachable on read:",
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  // 2. Curated sample fixtures always resolve (0 credits, offline-ready)
  if (normId.startsWith("sample_")) {
    const rawSampleId = normId.slice("sample_".length);
    const sample = SAMPLE_INPUTS.find((s) => s.id.toLowerCase() === rawSampleId);
    if (sample) {
      return {
        sourceId: `sample_${sample.id}`,
        title: sample.title,
        text: sanitizeListenText(sample.text),
        sourceKind: "sample",
        updatedAt: new Date().toISOString(),
        isSample: true,
      };
    }
  }

  // 3. Fallback to global 7-day OCR cache if helper didn't edit
  const ocr = await loadGlobalOcrCacheAsync(normId);
  if (ocr?.ocrText?.trim()) {
    return {
      sourceId: normId,
      title: sanitizeListenText(ocr.fileName || "Reading page").slice(0, 120) || "Reading page",
      text: sanitizeListenText(ocr.ocrText),
      sourceKind: normalizeListenSourceKind(ocr.sourceType, false),
      updatedAt: ocr.processedAt || new Date().toISOString(),
    };
  }

  return null;
}
