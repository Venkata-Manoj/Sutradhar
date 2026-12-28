import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { buildFamilyPromptHint, DEFAULT_FAMILY_LANGUAGE_ID } from "@/lib/family-card";
import { getOutputLanguage, isAllowedLanguageId } from "@/lib/languages";
import { SAMPLE_INPUTS_BY_ID } from "@/lib/sample-inputs";
import { sarvamFetch } from "@/lib/sarvam-client";
import { getSession, loadGlobalOcrCacheAsync, loadSessionAsync } from "@/lib/session-store";
import {
  checkDemoPasscode,
  DailyCapExceededError,
  enforceRequestGuards,
  getHourlyRateLimit,
  HOUR_MS,
  isAllowedOrigin,
} from "@/lib/security";
import { signFamilyCardToken } from "@/lib/voice-clone-token";

export const runtime = "nodejs";
export const maxDuration = 60;

function extractJsonObject(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start >= 0 && end > start) return raw.slice(start, end + 1);
  return raw.trim();
}

/**
 * Generates a short, warm "For family" note and one dinner-table question.
 * Stateless by design: NEVER stores anything about the child or learner on the server.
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
    route: "family-card",
    label: "family cards",
    limit: getHourlyRateLimit("RATE_LIMIT_QUIZ_PER_HOUR", 20),
    windowMs: HOUR_MS,
  });
  if (guardErr) return guardErr;

  try {
    const body = (await request.json().catch(() => null)) as {
      title?: string;
      sourceHash?: string;
      sampleId?: string;
      sessionId?: string;
      quizScoreLabel?: string;
      practicedWords?: string[];
      wpmTrend?: number[];
      familyLanguageId?: string;
      kidMode?: boolean;
      childName?: string;
    } | null;

    let pageText = "";
    if (body?.sampleId && body.sampleId in SAMPLE_INPUTS_BY_ID) {
      pageText = SAMPLE_INPUTS_BY_ID[body.sampleId].text;
    } else if (body?.sourceHash || body?.sessionId) {
      if (body?.sessionId) await loadSessionAsync(body.sessionId);
      const session = body?.sessionId ? getSession(body.sessionId) : undefined;
      if (session?.activeVisualContext?.ocrText) {
        pageText = session.activeVisualContext.ocrText;
      } else if (body?.sourceHash) {
        const cached = await loadGlobalOcrCacheAsync(body.sourceHash);
        if (cached?.ocrText) pageText = cached.ocrText;
      }
    }

    const title = (body?.title || "Today's reading").trim().slice(0, 100);
    const familyLanguageId =
      body?.familyLanguageId && isAllowedLanguageId(body.familyLanguageId)
        ? body.familyLanguageId
        : DEFAULT_FAMILY_LANGUAGE_ID;
    const langOpt = getOutputLanguage(familyLanguageId);

    const hint = buildFamilyPromptHint({
      title,
      quizScoreLabel: body?.quizScoreLabel,
      practicedWords: Array.isArray(body?.practicedWords)
        ? body.practicedWords.map((w) => String(w).trim()).filter(Boolean).slice(0, 8)
        : [],
      wpmTrend: Array.isArray(body?.wpmTrend)
        ? body.wpmTrend.filter((n) => typeof n === "number" && Number.isFinite(n)).slice(-5)
        : [],
      familyLanguageId,
      kidMode: Boolean(body?.kidMode),
      childName: typeof body?.childName === "string" ? body.childName.slice(0, 24) : "",
    });

    const cleanChild = typeof body?.childName === "string" ? body.childName.trim().slice(0, 24) : "";
    const subjectLine = cleanChild
      ? `Write from the family's side in third person (e.g. "${cleanChild} read ${title} today"), NEVER "we read".`
      : `Write from the family's side (e.g. "Today's reading was ${title}"), NEVER "we read".`;

    const prompt = [
      `Write a short, warm family reading update (2 sentences max) plus ONE specific question to ask at dinner.`,
      `Language: ${langOpt.label} (${langOpt.nativeLabel}). ${langOpt.promptInstruction}`,
      subjectLine,
      hint.subject,
      `What was read: ${title}`,
      body?.quizScoreLabel ? `Quiz score: ${body.quizScoreLabel}` : "",
      hint.wordsLine ? `Words practiced: ${hint.wordsLine}` : "",
      hint.wpmSummary ? `Read-aloud pace trend: ${hint.wpmSummary}` : "",
      pageText
        ? `DINNER QUESTION RULE: Ask ONE concrete question strictly about an event, character, or choice in the page text below (for example "Why did Hamid buy tongs?"). NEVER ask generic questions like "Which part did you like?".`
        : "Ask one concrete question about the reading.",
      pageText ? `<page_text>\n${pageText.slice(0, 3_000).replace(/<\/?page_text>/gi, "")}\n</page_text>` : "",
      `Return ONLY strict JSON: {"summary":"...","dinnerQuestion":"..."}`,
    ]
      .filter(Boolean)
      .join("\n");

    const res = await sarvamFetch(
      "/v2/chat/completions",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "sarvam-105b-conversations",
          temperature: 0.45,
          max_tokens: 280,
          messages: [
            {
              role: "system",
              content: "Output strict JSON with short, warm family-friendly text only. No markdown.",
            },
            { role: "user", content: prompt },
          ],
        }),
      },
      { retries: 1, timeoutMs: 20_000, signal: request.signal }
    );

    if (!res.ok) throw new Error(`Family card failed (HTTP ${res.status}).`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const parsed = JSON.parse(extractJsonObject(data.choices?.[0]?.message?.content || "")) as {
      summary?: string;
      dinnerQuestion?: string;
    };

    const summary = String(parsed.summary || "").trim();
    const dinnerQuestion = String(parsed.dinnerQuestion || "").trim();
    if (!summary || !dinnerQuestion) {
      throw new Error("Incomplete family card JSON.");
    }

    const cleanSummary = summary.slice(0, 260);
    const cleanDinner = dinnerQuestion.slice(0, 180);
    const cardSourceHash = (body?.sourceHash || body?.sampleId || "none").trim().slice(0, 128);
    const signed = signFamilyCardToken({
      cardText: cleanSummary,
      sourceHash: cardSourceHash,
      language: familyLanguageId,
    });

    return NextResponse.json({
      summary: cleanSummary,
      dinnerQuestion: cleanDinner,
      languageId: familyLanguageId,
      sourceHash: cardSourceHash,
      cardText: signed.cardText,
      cardToken: signed.cardToken,
      cardExpiry: signed.cardExpiry,
    });
  } catch (err) {
    if (err instanceof DailyCapExceededError) {
      return NextResponse.json(
        { error: err.message, dailyCapReached: true, correlationId },
        { status: 429 }
      );
    }
    console.error("[family-card]", correlationId, err);
    return NextResponse.json(
      { error: "Could not create the family card right now. Please try again.", correlationId },
      { status: 502 }
    );
  }
}
