import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { EMBED_MODEL } from "@/lib/embeddings";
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

/**
 * Wraps Sarvam Token Factory Embeddings (`POST https://api.sarvam.ai/v2/embeddings`,
 * model `embeddinggemma-2`, 768-dim unit-length vectors, serverless).
 * Never stores vectors on the server — callers store them in browser localStorage.
 */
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

  const guardErr = await enforceRequestGuards(request, {
    route: "embed",
    label: "semantic search",
    limit: getHourlyRateLimit("RATE_LIMIT_WORD_PER_HOUR", 40),
    windowMs: HOUR_MS,
  });
  if (guardErr) return guardErr;

  try {
    const body = (await request.json().catch(() => null)) as { inputs?: unknown[] } | null;
    const inputs = Array.isArray(body?.inputs)
      ? body.inputs
          .map((s) => String(s || "").trim().slice(0, 1_000))
          .filter(Boolean)
          .slice(0, 24)
      : [];

    if (inputs.length === 0) {
      return NextResponse.json(
        { error: "Provide at least one non-empty text input.", correlationId },
        { status: 400 }
      );
    }

    const apiKey = process.env.SARVAM_API_KEY?.trim();
    const base = (process.env.SARVAM_BASE_URL?.trim() || "https://api.sarvam.ai").replace(/\/$/, "");
    if (!apiKey) {
      return NextResponse.json(
        { error: "Embeddings service is not configured.", correlationId },
        { status: 500 }
      );
    }

    await consumeDailySarvamCap(getDailySarvamCallCap(), new Date(), {
      hasReservedAccess: checkDemoPasscode(request),
    });

    const start = Date.now();
    // Do NOT pass `dimensions` — EmbeddingGemma 2 returns fixed 768-dim unit vectors
    const res = await fetch(`${base}/v2/embeddings`, {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: EMBED_MODEL,
        input: inputs,
      }),
      cache: "no-store",
    });

    if (!res.ok) {
      console.error("[embed]", correlationId, "HTTP", res.status);
      return NextResponse.json(
        { error: "Semantic search is unavailable right now.", correlationId },
        { status: 502 }
      );
    }

    const data = (await res.json()) as {
      data?: Array<{ index?: number; embedding?: number[] }>;
    };
    const vectors = (data.data || [])
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      .map((d) => d.embedding || []);

    return NextResponse.json({
      model: EMBED_MODEL,
      vectors,
      latencyMs: Date.now() - start,
      product: "EmbeddingGemma 2",
    });
  } catch (err) {
    if (err instanceof DailyCapExceededError) {
      return NextResponse.json(
        { error: err.message, dailyCapReached: true, correlationId },
        { status: 429 }
      );
    }
    console.error("[embed]", correlationId, err);
    return NextResponse.json(
      { error: "Could not compute embeddings right now.", correlationId },
      { status: 500 }
    );
  }
}
