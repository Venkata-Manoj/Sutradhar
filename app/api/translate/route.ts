import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getOutputLanguage, isAllowedLanguageId } from "@/lib/languages";
import { callMayuraTranslate } from "@/lib/sarvam-client";
import {
  checkDemoPasscode,
  DailyCapExceededError,
  enforceRequestGuards,
  getHourlyRateLimit,
  HOUR_MS,
  isAllowedOrigin,
} from "@/lib/security";

export const runtime = "nodejs";
export const maxDuration = 60;

const TRANSLATE_CACHE_TTL_SEC = 7 * 24 * 60 * 60;
const globalForTranslate = globalThis as unknown as {
  __sutradharTranslateCache?: Map<string, string>;
};
const localTranslateCache =
  globalForTranslate.__sutradharTranslateCache ?? new Map<string, string>();
globalForTranslate.__sutradharTranslateCache = localTranslateCache;

function getUpstashConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ""), token };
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
      text?: string;
      targetLanguageId?: string;
      sourceLanguageCode?: string;
    } | null;

    const text = body?.text?.trim();
    if (!text) {
      return NextResponse.json(
        { error: "Provide non-empty text to translate.", correlationId },
        { status: 400 }
      );
    }

    // Cap translation requests at 1,000 characters per call
    const clipped = text.slice(0, 1_000);
    const targetId =
      body?.targetLanguageId && isAllowedLanguageId(body.targetLanguageId)
        ? body.targetLanguageId
        : "en-IN";
    const targetOpt = getOutputLanguage(targetId);
    const mode = targetId === "hinglish" || targetId === "tenglish" ? "code-mixed" : "formal";
    const cacheKey = `omni:tr:${targetId}:${crypto
      .createHash("sha256")
      .update(clipped)
      .digest("hex")
      .slice(0, 16)}`;

    const localHit = localTranslateCache.get(cacheKey);
    if (localHit) {
      return NextResponse.json({
        translatedText: localHit,
        sourceLanguageCode: body?.sourceLanguageCode || "auto",
        targetLanguageId: targetId,
        targetLanguageCode: targetOpt.ttsLanguageCode,
        model: "mayura:v1",
        mode,
        cached: true,
        latencyMs: 0,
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
            localTranslateCache.set(cacheKey, j[0].result);
            return NextResponse.json({
              translatedText: j[0].result,
              sourceLanguageCode: body?.sourceLanguageCode || "auto",
              targetLanguageId: targetId,
              targetLanguageCode: targetOpt.ttsLanguageCode,
              model: "mayura:v1",
              mode,
              cached: true,
              latencyMs: 0,
            });
          }
        }
      } catch {
        // continue live
      }
    }

    const guardErr = await enforceRequestGuards(request, {
      route: "translate",
      label: "translations",
      limit: getHourlyRateLimit("RATE_LIMIT_TRANSLATE_PER_HOUR", 25),
      windowMs: HOUR_MS,
    });
    if (guardErr) return guardErr;

    const result = await callMayuraTranslate({
      text: clipped,
      sourceLanguageCode: body?.sourceLanguageCode || "auto",
      targetLanguageCode: targetOpt.ttsLanguageCode,
      mode,
      signal: request.signal,
    });

    if (result.translatedText) {
      localTranslateCache.set(cacheKey, result.translatedText);
      if (cfg) {
        await fetch(`${cfg.url}/pipeline`, {
          method: "POST",
          headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
          body: JSON.stringify([["SET", cacheKey, result.translatedText, "EX", TRANSLATE_CACHE_TTL_SEC]]),
          cache: "no-store",
        }).catch(() => {});
      }
    }

    return NextResponse.json(
      {
        translatedText: result.translatedText,
        sourceLanguageCode: result.sourceLanguageCode || "auto",
        targetLanguageId: targetId,
        targetLanguageCode: targetOpt.ttsLanguageCode,
        model: "mayura:v1",
        mode,
        cached: false,
        latencyMs: result.latencyMs,
      },
      { headers: { "x-correlation-id": correlationId } }
    );
  } catch (err) {
    if (err instanceof DailyCapExceededError) {
      return NextResponse.json(
        { error: err.message, correlationId, dailyCapReached: true },
        { status: 429, headers: { "x-correlation-id": correlationId } }
      );
    }
    if (request.signal.aborted) {
      return NextResponse.json({ error: "Translation cancelled." }, { status: 499 });
    }
    console.error("[translate]", correlationId, err);
    return NextResponse.json(
      { error: "Translation is unavailable right now. Please try again.", correlationId },
      { status: 502, headers: { "x-correlation-id": correlationId } }
    );
  }
}
