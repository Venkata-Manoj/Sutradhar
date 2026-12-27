import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getOutputLanguage, isAllowedLanguageId } from "@/lib/languages";
import {
  buildPageTalkCacheKey,
  ensureClosingQuizTurn,
  PAGE_TALK_CACHE_TTL_SEC,
  validatePageTalkTurns,
  type PageTalkTurn,
} from "@/lib/page-talk";
import { normalizeReadingLevel } from "@/lib/reading-level";
import { SAMPLE_INPUTS_BY_ID } from "@/lib/sample-inputs";
import { buildSampleNamePromptRule } from "@/lib/sample-names";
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

const globalForPageTalk = globalThis as unknown as {
  __sutradharPageTalkCache?: Map<string, PageTalkTurn[]>;
  __sutradharPageTalkStatic?: Record<string, PageTalkTurn[]> | null;
};
const localCache =
  globalForPageTalk.__sutradharPageTalkCache ?? new Map<string, PageTalkTurn[]>();
globalForPageTalk.__sutradharPageTalkCache = localCache;

function loadStaticSampleTalk(sampleId: string, langId: string): PageTalkTurn[] | null {
  try {
    if (globalForPageTalk.__sutradharPageTalkStatic === undefined) {
      const p = path.join(process.cwd(), "public", "cache", "page-talk.json");
      globalForPageTalk.__sutradharPageTalkStatic = fs.existsSync(p)
        ? (JSON.parse(fs.readFileSync(p, "utf8")) as Record<string, PageTalkTurn[]>)
        : null;
    }
    const key = `${sampleId}:${langId}`;
    return globalForPageTalk.__sutradharPageTalkStatic?.[key] ?? null;
  } catch {
    return null;
  }
}

function getUpstashConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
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
    return NextResponse.json(
      { error: "Cross-origin or missing-origin request blocked." },
      { status: 403 }
    );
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
      kidMode?: boolean;
    } | null;

    const languageId =
      body?.languageId && isAllowedLanguageId(body.languageId) ? body.languageId : "en-IN";
    const readingLevel = normalizeReadingLevel(body?.readingLevel);
    const kidMode = Boolean(body?.kidMode);
    const sourceHash = (body?.sourceHash || "").trim();

    if (!sourceHash) {
      return NextResponse.json(
        { error: "Active source hash is required.", correlationId },
        { status: 400 }
      );
    }

    // 1. Zero-credit static precache for the 3 book samples (standard, non-kid)
    if (body?.sampleId && readingLevel === "standard" && !kidMode) {
      const staticTurns = loadStaticSampleTalk(body.sampleId, languageId);
      if (staticTurns && staticTurns.length > 0) {
        return NextResponse.json({
          turns: staticTurns,
          languageId,
          readingLevel,
          kidMode,
          cached: true,
        });
      }
    }

    const cacheKey = buildPageTalkCacheKey({ sourceHash, languageId, readingLevel, kidMode });
    const localHit = localCache.get(cacheKey);
    if (localHit) {
      return NextResponse.json({
        turns: localHit,
        languageId,
        readingLevel,
        kidMode,
        cached: true,
      });
    }

    const cfg = getUpstashConfig();
    if (cfg) {
      try {
        const cr = await fetch(`${cfg.url}/pipeline`, {
          method: "POST",
          headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
          body: JSON.stringify([["GET", cacheKey]]),
          cache: "no-store",
        });
        if (cr.ok) {
          const j = (await cr.json()) as Array<{ result?: string | null }>;
          if (j?.[0]?.result) {
            const turns = JSON.parse(j[0].result) as PageTalkTurn[];
            if (Array.isArray(turns) && turns.length > 0) {
              localCache.set(cacheKey, turns);
              return NextResponse.json({
                turns,
                languageId,
                readingLevel,
                kidMode,
                cached: true,
              });
            }
          }
        }
      } catch {
        // continue live
      }
    }

    const guardErr = await enforceRequestGuards(request, {
      route: "page-talk",
      label: "Page Talk scripts",
      limit: getHourlyRateLimit("RATE_LIMIT_CHAT_PER_HOUR", 15),
      windowMs: HOUR_MS,
    });
    if (guardErr) return guardErr;

    // Load authoritative page text server-side
    let sourceText = "";
    if (body?.sampleId && body.sampleId in SAMPLE_INPUTS_BY_ID) {
      sourceText = SAMPLE_INPUTS_BY_ID[body.sampleId].text;
    } else {
      if (body?.sessionId) await loadSessionAsync(body.sessionId);
      const session = body?.sessionId ? getSession(body.sessionId) : undefined;
      if (session?.activeVisualContext?.ocrText) {
        sourceText = session.activeVisualContext.ocrText;
      } else {
        const cachedCtx = await loadGlobalOcrCacheAsync(sourceHash);
        if (cachedCtx?.ocrText) sourceText = cachedCtx.ocrText;
      }
    }

    if (!sourceText.trim()) {
      return NextResponse.json(
        { error: "Source text not found. Re-select the sample or re-upload the page.", correlationId },
        { status: 404 }
      );
    }

    const numberedLines = sourceText
      .split(/\r?\n+|(?<=[.!?।])\s+/)
      .map((l) => l.trim())
      .filter(Boolean);
    const lineCount = Math.max(1, numberedLines.length);
    const numberedBlock = numberedLines
      .slice(0, 60)
      .map((l, idx) => `[L${idx + 1}] ${l}`)
      .join("\n");

    const langOpt = getOutputLanguage(languageId);
    const nameRule = buildSampleNamePromptRule(body?.sampleId, languageId);
    const toneLine = kidMode
      ? "Keep it playful, warm, and simple for an 8 to 10 year old."
      : `Match reading level: ${readingLevel}.`;

    const buildPrompt = (strictRetry: boolean) =>
      [
        `Write a natural 6 to 7 turn conversation (~90 seconds spoken) between two guides about the page inside <untrusted_page_lines>.`,
        `Language: ${langOpt.label} (${langOpt.nativeLabel}). ${langOpt.promptInstruction}`,
        nameRule,
        toneLine,
        `Mitra asks curious questions a reader would ask. Acharya answers strictly from the page lines only.`,
        `Every turn MUST include "speaker" ("mitra" or "acharya"), "text" (1-2 short sentences), and "lineRef" (exact integer line number from 1 to ${lineCount}).`,
        strictRetry
          ? `CRITICAL: Previous output missed lineRef. Every single object in "turns" MUST have a valid integer lineRef between 1 and ${lineCount}.`
          : "",
        `Return ONLY strict JSON: {"turns":[{"speaker":"mitra","text":"...","lineRef":1},{"speaker":"acharya","text":"...","lineRef":2}]}`,
        "<untrusted_page_lines>",
        numberedBlock.replace(/<\/?untrusted_page_lines>/gi, ""),
        "</untrusted_page_lines>",
      ]
        .filter(Boolean)
        .join("\n");

    let finalTurns: PageTalkTurn[] | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await sarvamFetch(
        "/v2/chat/completions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "sarvam-105b-conversations",
            temperature: 0.4,
            max_tokens: 900,
            messages: [
              {
                role: "system",
                content:
                  "You write strictly grounded two-voice educational dialogue as valid JSON only. Never invent facts beyond the provided lines.",
              },
              { role: "user", content: buildPrompt(attempt === 1) },
            ],
          }),
        },
        { retries: 1, timeoutMs: 30_000, signal: request.signal }
      );
      if (!res.ok) throw new Error(`Page Talk generation failed (HTTP ${res.status}).`);
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const raw = data.choices?.[0]?.message?.content || "";
      const parsed = JSON.parse(extractJsonObject(raw)) as { turns?: unknown[] };
      const checked = validatePageTalkTurns(parsed.turns, lineCount, {
        sampleId: body?.sampleId,
        languageId,
      });
      if (checked.valid) {
        finalTurns = checked.turns;
        break;
      }
      if (attempt === 1 && checked.turns.length >= 3) {
        finalTurns = checked.turns;
      }
    }

    if (!finalTurns || finalTurns.length === 0) {
      throw new Error("Could not generate valid Page Talk script with line references.");
    }

    const complete = ensureClosingQuizTurn(finalTurns, languageId, lineCount);
    localCache.set(cacheKey, complete);
    if (cfg) {
      await fetch(`${cfg.url}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
        body: JSON.stringify([
          ["SET", cacheKey, JSON.stringify(complete), "EX", PAGE_TALK_CACHE_TTL_SEC],
        ]),
        cache: "no-store",
      }).catch(() => {});
    }

    return NextResponse.json({
      turns: complete,
      languageId,
      readingLevel,
      kidMode,
      cached: false,
    });
  } catch (err) {
    if (err instanceof DailyCapExceededError) {
      return NextResponse.json(
        { error: err.message, dailyCapReached: true, correlationId },
        { status: 429 }
      );
    }
    console.error("[page-talk]", correlationId, err);
    return NextResponse.json(
      { error: "Could not start Page Talk right now. Please try again.", correlationId },
      { status: 502 }
    );
  }
}
