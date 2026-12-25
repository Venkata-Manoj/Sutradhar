import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getOutputLanguage, isAllowedLanguageId } from "@/lib/languages";
import { callMayuraTranslate } from "@/lib/sarvam-client";
import {
  DailyCapExceededError,
  enforceRequestGuards,
  getHourlyRateLimit,
  HOUR_MS,
} from "@/lib/security";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const guardErr = await enforceRequestGuards(request, {
    route: "translate",
    label: "translations",
    limit: getHourlyRateLimit("RATE_LIMIT_TRANSLATE_PER_HOUR", 25),
    windowMs: HOUR_MS,
  });
  if (guardErr) return guardErr;

  const correlationId = crypto.randomUUID().slice(0, 8);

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

    const clipped = text.slice(0, 4_000);
    const targetId =
      body?.targetLanguageId && isAllowedLanguageId(body.targetLanguageId)
        ? body.targetLanguageId
        : "en-IN";
    const targetOpt = getOutputLanguage(targetId);

    const mode = targetId === "hinglish" ? "code-mixed" : "formal";
    const result = await callMayuraTranslate({
      text: clipped,
      sourceLanguageCode: body?.sourceLanguageCode || "auto",
      targetLanguageCode: targetOpt.ttsLanguageCode,
      mode,
      signal: request.signal,
    });

    return NextResponse.json(
      {
        translatedText: result.translatedText,
        sourceLanguageCode: result.sourceLanguageCode || "auto",
        targetLanguageId: targetId,
        targetLanguageCode: targetOpt.ttsLanguageCode,
        model: "mayura:v1",
        mode,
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
    const message = err instanceof Error ? err.message : "Translation failed.";
    return NextResponse.json(
      { error: message, correlationId },
      { status: 502, headers: { "x-correlation-id": correlationId } }
    );
  }
}
