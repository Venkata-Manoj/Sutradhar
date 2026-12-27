import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { dotProduct, EMBED_MODEL } from "@/lib/embeddings";
import {
  buildPageSaysCacheKey,
  PAGE_SAYS_CACHE_TTL_SEC,
  verifyPageSaysClaims,
  verifyQuoteOnPage,
  type PageSaysResult,
} from "@/lib/page-says";
import { SAMPLE_INPUTS_BY_ID } from "@/lib/sample-inputs";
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

const globalForPageSays = globalThis as unknown as {
  __sutradharPageSaysCache?: Map<string, PageSaysResult>;
};
const localCache =
  globalForPageSays.__sutradharPageSaysCache ?? new Map<string, PageSaysResult>();
globalForPageSays.__sutradharPageSaysCache = localCache;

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
      answerText?: string;
      sourceHash?: string;
      sessionId?: string;
      sampleId?: string;
    } | null;

    const answerText = (body?.answerText || "").trim().slice(0, 3_000);
    const sourceHash = (body?.sourceHash || "").trim();
    if (!answerText || !sourceHash) {
      return NextResponse.json(
        { error: "answerText and sourceHash are required.", correlationId },
        { status: 400 }
      );
    }

    const cacheKey = buildPageSaysCacheKey(answerText, sourceHash);
    const localHit = localCache.get(cacheKey);
    if (localHit) {
      return NextResponse.json({ ...localHit, cached: true });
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
            const parsed = JSON.parse(j[0].result) as PageSaysResult;
            localCache.set(cacheKey, parsed);
            return NextResponse.json({ ...parsed, cached: true });
          }
        }
      } catch {
        // continue live
      }
    }

    const guardErr = await enforceRequestGuards(request, {
      route: "page-says",
      label: "source checks",
      limit: getHourlyRateLimit("RATE_LIMIT_EVAL_PER_HOUR", 20),
      windowMs: HOUR_MS,
    });
    if (guardErr) return guardErr;

    let pageText = "";
    if (body?.sampleId && body.sampleId in SAMPLE_INPUTS_BY_ID) {
      pageText = SAMPLE_INPUTS_BY_ID[body.sampleId].text;
    } else {
      if (body?.sessionId) await loadSessionAsync(body.sessionId);
      const session = body?.sessionId ? getSession(body.sessionId) : undefined;
      if (session?.activeVisualContext?.ocrText) {
        const ctxHash = (session.activeVisualContext.imageHash || "").toLowerCase();
        const reqHash = sourceHash.toLowerCase();
        const ocrSha = crypto
          .createHash("sha256")
          .update(session.activeVisualContext.ocrText)
          .digest("hex")
          .toLowerCase();
        if (body?.sessionId && ctxHash !== reqHash && ocrSha !== reqHash) {
          return NextResponse.json(
            { error: "Source hash does not match active session page.", correlationId },
            { status: 400 }
          );
        }
        pageText = session.activeVisualContext.ocrText;
      } else {
        const cachedCtx = await loadGlobalOcrCacheAsync(sourceHash);
        if (cachedCtx?.ocrText) pageText = cachedCtx.ocrText;
      }
    }

    if (!pageText.trim()) {
      return NextResponse.json(
        { error: "Source text not found for verification.", correlationId },
        { status: 404 }
      );
    }

    const prompt = [
      "Split the ASSISTANT_ANSWER into up to 4 main factual claims.",
      "For each claim, check if PAGE_TEXT directly supports it.",
      "If supported, copy an EXACT verbatim substring (quote) from PAGE_TEXT (at least 10 chars). Never paraphrase the quote.",
      "If NOT supported by PAGE_TEXT, set supported=false and quote=\"\".",
      'Return ONLY strict JSON: {"claims":[{"claim":"...","supported":true,"quote":"exact substring from PAGE_TEXT"}]}',
      "<PAGE_TEXT>",
      pageText.slice(0, 6_000).replace(/<\/?PAGE_TEXT>/gi, ""),
      "</PAGE_TEXT>",
      "<ASSISTANT_ANSWER>",
      answerText.replace(/<\/?ASSISTANT_ANSWER>/gi, ""),
      "</ASSISTANT_ANSWER>",
    ].join("\n");

    const res = await sarvamFetch(
      "/v2/chat/completions",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "sarvam-105b-conversations",
          temperature: 0.1,
          max_tokens: 450,
          messages: [
            { role: "system", content: "Return strict JSON only. Quote PAGE_TEXT verbatim." },
            { role: "user", content: prompt },
          ],
        }),
      },
      { retries: 1, timeoutMs: 20_000, signal: request.signal }
    );

    if (!res.ok) throw new Error(`Page says check failed (HTTP ${res.status}).`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const parsed = JSON.parse(extractJsonObject(data.choices?.[0]?.message?.content || "")) as {
      claims?: unknown[];
    };

    const verified = verifyPageSaysClaims(parsed.claims, pageText, answerText);

    // Optional EmbeddingGemma 2 second check: for non-off-page claims missing an exact quote,
    // embed claim + page lines to find the closest real line and re-verify before accepting.
    if (!verified.offPage && verified.unsupportedCount > 0) {
      const candidateLines = pageText
        .split(/\r?\n+|(?<=[.!?।])\s+/)
        .map((l) => l.trim())
        .filter((l) => l.length >= 12)
        .slice(0, 16);
      const missingClaims = verified.claims.filter((c) => !c.supported);
      if (candidateLines.length > 0 && missingClaims.length > 0) {
        try {
          const embRes = await sarvamFetch(
            "/v2/embeddings",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                model: EMBED_MODEL,
                input: [...missingClaims.map((c) => c.claim), ...candidateLines],
              }),
            },
            { retries: 0, timeoutMs: 8_000, signal: request.signal }
          );
          if (embRes.ok) {
            const embJson = (await embRes.json()) as {
              data?: Array<{ index?: number; embedding?: number[] }>;
            };
            const vecs = (embJson.data || [])
              .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
              .map((d) => d.embedding || []);
            const claimVecs = vecs.slice(0, missingClaims.length);
            const lineVecs = vecs.slice(missingClaims.length);
            for (let ci = 0; ci < missingClaims.length; ci++) {
              let bestScore = 0;
              let bestLine = "";
              for (let li = 0; li < candidateLines.length; li++) {
                const s = dotProduct(claimVecs[ci] || [], lineVecs[li] || []);
                if (s > bestScore) {
                  bestScore = s;
                  bestLine = candidateLines[li];
                }
              }
              if (bestScore >= 0.72 && verifyQuoteOnPage(bestLine, pageText)) {
                missingClaims[ci].supported = true;
                missingClaims[ci].quote = bestLine.slice(0, 240);
              }
            }
            verified.supportedCount = verified.claims.filter((c) => c.supported).length;
            verified.unsupportedCount = verified.claims.filter((c) => !c.supported).length;
          }
        } catch {
          // Non-fatal fallback: keep exact-match result
        }
      }
    }

    localCache.set(cacheKey, verified);
    if (localCache.size > 400) {
      const oldest = localCache.keys().next().value;
      if (oldest) localCache.delete(oldest);
    }
    if (cfg) {
      await fetch(`${cfg.url}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
        body: JSON.stringify([
          ["SET", cacheKey, JSON.stringify(verified), "EX", PAGE_SAYS_CACHE_TTL_SEC],
        ]),
        cache: "no-store",
      }).catch(() => {});
    }

    return NextResponse.json({ ...verified, cached: false });
  } catch (err) {
    if (err instanceof DailyCapExceededError) {
      return NextResponse.json(
        { error: err.message, dailyCapReached: true, correlationId },
        { status: 429 }
      );
    }
    console.error("[page-says]", correlationId, err);
    return NextResponse.json(
      { error: "Could not verify claims right now.", correlationId },
      { status: 502 }
    );
  }
}
