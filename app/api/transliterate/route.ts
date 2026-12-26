import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { isTransliterationPairSupported } from "@/lib/bridge";
import {
  checkDemoPasscode,
  consumeDailySarvamCap,
  DailyCapExceededError,
  enforceRequestGuards,
  getDailySarvamCallCap,
  getHourlyRateLimit,
  HOUR_MS,
  isAllowedOrigin,
} from "@/lib/security";

export const runtime = "nodejs";
export const maxDuration = 60;

const TRANSLIT_CACHE_TTL_SEC = 7 * 24 * 60 * 60;
const globalForTranslit = globalThis as unknown as {
  __sutradharTranslitCache?: Map<string, string>;
};
const localTranslitCache =
  globalForTranslit.__sutradharTranslitCache ?? new Map<string, string>();
globalForTranslit.__sutradharTranslitCache = localTranslitCache;

function getUpstashConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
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
      text?: string;
      sourceLanguageCode?: string;
      targetLanguageCode?: string;
    } | null;

    const text = body?.text?.trim();
    const sourceCode = (body?.sourceLanguageCode || "").trim();
    const targetCode = (body?.targetLanguageCode || "").trim();

    if (!text) {
      return NextResponse.json(
        { error: "Provide non-empty text to transliterate.", correlationId },
        { status: 400 }
      );
    }
    if (!isTransliterationPairSupported(sourceCode, targetCode)) {
      return NextResponse.json(
        {
          error:
            "Transliteration supports English-to-Indic and Indic-to-English pairs only.",
          unsupportedPair: true,
          correlationId,
        },
        { status: 400 }
      );
    }

    const clipped = text.slice(0, 1_000);
    const cacheKey = `omni:tl:${sourceCode}:${targetCode}:${crypto
      .createHash("sha256")
      .update(clipped)
      .digest("hex")
      .slice(0, 16)}`;

    const localHit = localTranslitCache.get(cacheKey);
    if (localHit) {
      return NextResponse.json({
        transliteratedText: localHit,
        sourceLanguageCode: sourceCode,
        targetLanguageCode: targetCode,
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
            localTranslitCache.set(cacheKey, j[0].result);
            return NextResponse.json({
              transliteratedText: j[0].result,
              sourceLanguageCode: sourceCode,
              targetLanguageCode: targetCode,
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
      route: "transliterate",
      label: "transliterations",
      limit: getHourlyRateLimit("RATE_LIMIT_TRANSLATE_PER_HOUR", 25),
      windowMs: HOUR_MS,
    });
    if (guardErr) return guardErr;

    await consumeDailySarvamCap(getDailySarvamCallCap(), new Date(), {
      hasReservedAccess: checkDemoPasscode(request),
    });

    const apiKey = process.env.SARVAM_API_KEY?.trim();
    const base = (process.env.SARVAM_BASE_URL?.trim() || "https://api.sarvam.ai").replace(/\/$/, "");
    if (!apiKey) {
      return NextResponse.json(
        { error: "Transliteration service is not configured.", correlationId },
        { status: 500 }
      );
    }

    const start = Date.now();
    const res = await fetch(`${base}/transliterate`, {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        input: clipped,
        source_language_code: sourceCode,
        target_language_code: targetCode,
        numerals_format: "international",
      }),
      cache: "no-store",
    });

    if (!res.ok) {
      console.error("[transliterate]", correlationId, "HTTP", res.status);
      return NextResponse.json(
        { error: "Transliteration is unavailable right now. Please try again.", correlationId },
        { status: 502 }
      );
    }

    const data = (await res.json()) as { transliterated_text?: string };
    const result = (data.transliterated_text || "").trim();
    const latencyMs = Date.now() - start;

    if (result) {
      localTranslitCache.set(cacheKey, result);
      if (localTranslitCache.size > 400) {
        const oldest = localTranslitCache.keys().next().value;
        if (oldest) localTranslitCache.delete(oldest);
      }
      if (cfg) {
        fetch(`${cfg.url}/pipeline`, {
          method: "POST",
          headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
          body: JSON.stringify([["SET", cacheKey, result, "EX", TRANSLIT_CACHE_TTL_SEC]]),
          cache: "no-store",
        }).catch(() => {});
      }
    }

    return NextResponse.json({
      transliteratedText: result,
      sourceLanguageCode: sourceCode,
      targetLanguageCode: targetCode,
      cached: false,
      latencyMs,
    });
  } catch (err) {
    if (err instanceof DailyCapExceededError) {
      return NextResponse.json(
        { error: err.message, capExceeded: true, correlationId },
        { status: 429 }
      );
    }
    console.error("[transliterate]", correlationId, err);
    return NextResponse.json(
      { error: "Could not transliterate right now. Please try again.", correlationId },
      { status: 500 }
    );
  }
}
