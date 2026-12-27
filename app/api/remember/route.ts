import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getOutputLanguage, isAllowedLanguageId } from "@/lib/languages";
import { normalizeReadingLevel } from "@/lib/reading-level";
import { SAMPLE_INPUTS_BY_ID } from "@/lib/sample-inputs";
import { applySampleNameMap, buildSampleNamePromptRule } from "@/lib/sample-names";
import { sarvamFetch } from "@/lib/sarvam-client";
import {
  checkDemoPasscode,
  DailyCapExceededError,
  enforceRequestGuards,
  getHourlyRateLimit,
  HOUR_MS,
  isAllowedOrigin,
} from "@/lib/security";
import { getSession, loadGlobalOcrCacheAsync, loadSessionAsync } from "@/lib/session-store";

export const runtime = "nodejs";
export const maxDuration = 60;

const REMEMBER_CACHE_TTL_SEC = 7 * 24 * 60 * 60;
const globalForRemember = globalThis as unknown as {
  __sutradharRememberCache?: Map<string, string[]>;
};
const localRememberCache =
  globalForRemember.__sutradharRememberCache ?? new Map<string, string[]>();
globalForRemember.__sutradharRememberCache = localRememberCache;

function getUpstashConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ""), token };
}

function buildKey(sourceHash: string, languageId: string, level: string) {
  return `omni:remember:${sourceHash.slice(0, 32).toLowerCase()}:${languageId.toLowerCase()}:${level}`;
}

function extractJsonObject(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start >= 0 && end > start) return raw.slice(start, end + 1);
  return raw.trim();
}

export async function POST(request: Request) {
  const correlationId = crypto.randomUUID().slice(0, 8);
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin or missing-origin request blocked." }, { status: 403 });
  }
  if (!checkDemoPasscode(request)) {
    return NextResponse.json({ error: "Demo access passcode required." }, { status: 401 });
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      sourceHash?: string;
      sessionId?: string;
      sampleId?: string;
      languageId?: string;
      readingLevel?: string;
    } | null;

    const languageId =
      body?.languageId && isAllowedLanguageId(body.languageId) ? body.languageId : "en-IN";
    const level = normalizeReadingLevel(body?.readingLevel);
    const sourceHash = (body?.sourceHash || "").trim();

    if (!sourceHash) {
      return NextResponse.json(
        { error: "Active source hash is required.", correlationId },
        { status: 400 }
      );
    }

    const cacheKey = buildKey(sourceHash, languageId, level);
    const localHit = localRememberCache.get(cacheKey);
    if (localHit) {
      return NextResponse.json({ points: localHit, cached: true });
    }

    const cfg = getUpstashConfig();
    if (cfg) {
      try {
        const res = await fetch(`${cfg.url}/pipeline`, {
          method: "POST",
          headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
          body: JSON.stringify([["GET", cacheKey]]),
          cache: "no-store",
        });
        if (res.ok) {
          const j = (await res.json()) as Array<{ result?: string | null }>;
          const raw = j?.[0]?.result;
          if (raw) {
            const pts = JSON.parse(raw) as string[];
            if (Array.isArray(pts) && pts.length > 0) {
              localRememberCache.set(cacheKey, pts);
              return NextResponse.json({ points: pts, cached: true });
            }
          }
        }
      } catch {
        // continue live
      }
    }

    const guardErr = await enforceRequestGuards(request, {
      route: "remember",
      label: "remember notes",
      limit: getHourlyRateLimit("RATE_LIMIT_QUIZ_PER_HOUR", 20),
      windowMs: HOUR_MS,
    });
    if (guardErr) return guardErr;

    // Load authoritative source text server-side
    let sourceText = "";
    if (body?.sampleId && body.sampleId in SAMPLE_INPUTS_BY_ID) {
      sourceText = SAMPLE_INPUTS_BY_ID[body.sampleId].text;
    } else {
      if (body?.sessionId) await loadSessionAsync(body.sessionId);
      const sess = body?.sessionId ? getSession(body.sessionId) : undefined;
      if (sess?.activeVisualContext?.imageHash === sourceHash) {
        sourceText = sess.activeVisualContext.ocrText;
      } else if (sess?.visualCache?.[sourceHash]?.ocrText) {
        sourceText = sess.visualCache[sourceHash].ocrText;
      } else {
        const cached = await loadGlobalOcrCacheAsync(sourceHash);
        if (cached?.ocrText) sourceText = cached.ocrText;
      }
    }

    if (!sourceText.trim()) {
      return NextResponse.json(
        { error: "Source text not found. Re-upload the page first.", correlationId },
        { status: 404 }
      );
    }

    const langOpt = getOutputLanguage(languageId);
    const nameRule = buildSampleNamePromptRule(body?.sampleId, languageId);
    const prompt = [
      `Write exactly 3 things to remember from the text inside <untrusted_page_text> in ${langOpt.label} (${langOpt.nativeLabel}).`,
      nameRule,
      "Each line must be at most 15 words, clear, factual, and grounded only in the page.",
      `Reading level: ${level}.`,
      'Return ONLY strict JSON: {"points":["line 1","line 2","line 3"]}',
      "<untrusted_page_text>",
      sourceText.slice(0, 6_000).replace(/<\/?untrusted_page_text>/gi, ""),
      "</untrusted_page_text>",
    ].join("\n");

    const res = await sarvamFetch(
      "/v2/chat/completions",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "sarvam-105b-conversations",
          temperature: 0.2,
          max_tokens: 180,
          messages: [
            { role: "system", content: "Output strict JSON with exactly 3 short facts only." },
            { role: "user", content: prompt },
          ],
        }),
      },
      { retries: 1, timeoutMs: 20_000, signal: request.signal }
    );

    if (!res.ok) throw new Error(`Failed generating summary points (HTTP ${res.status}).`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const parsed = JSON.parse(extractJsonObject(data.choices?.[0]?.message?.content || "")) as {
      points?: unknown[];
    };
    const points = (parsed.points || [])
      .map((p) => applySampleNameMap(String(p).trim(), body?.sampleId, languageId))
      .filter(Boolean)
      .slice(0, 3);
    if (points.length === 0) throw new Error("No summary points returned.");

    localRememberCache.set(cacheKey, points);
    if (cfg) {
      await fetch(`${cfg.url}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
        body: JSON.stringify([["SET", cacheKey, JSON.stringify(points), "EX", REMEMBER_CACHE_TTL_SEC]]),
        cache: "no-store",
      }).catch(() => {});
    }

    return NextResponse.json({ points, cached: false });
  } catch (err) {
    if (err instanceof DailyCapExceededError) {
      return NextResponse.json({ error: err.message, dailyCapReached: true }, { status: 429 });
    }
    console.error("[remember]", correlationId, err);
    return NextResponse.json(
      { error: "Could not create summary points right now. Please try again.", correlationId },
      { status: 502 }
    );
  }
}
