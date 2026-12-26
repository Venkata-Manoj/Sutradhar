import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getOutputLanguage, isAllowedLanguageId } from "@/lib/languages";
import { normalizeReadingLevel } from "@/lib/reading-level";
import { SAMPLE_INPUTS_BY_ID } from "@/lib/sample-inputs";
import { callPrismDecisions, sarvamFetch } from "@/lib/sarvam-client";
import {
  DailyCapExceededError,
  enforceRequestGuards,
  getHourlyRateLimit,
  HOUR_MS,
  isAllowedOrigin,
} from "@/lib/security";
import { getSession, loadGlobalOcrCacheAsync, loadSessionAsync } from "@/lib/session-store";
import { parseTeachBackGrade, validateTeachBackInput } from "@/lib/teach-back";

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

export async function POST(request: Request) {
  const correlationId = crypto.randomUUID().slice(0, 8);

  if (!isAllowedOrigin(request)) {
    return NextResponse.json(
      { error: "Cross-origin or missing-origin request blocked.", correlationId },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      explanation?: string;
      sourceHash?: string;
      sessionId?: string;
      sampleId?: string;
      languageId?: string;
      readingLevel?: string;
    } | null;

    // Validate length locally BEFORE rate limiting or calling Sarvam
    const validInput = validateTeachBackInput(body?.explanation || "");
    if (!validInput.ok) {
      return NextResponse.json(
        { error: validInput.message, tooShort: true, correlationId },
        { status: 400 }
      );
    }

    const guardErr = await enforceRequestGuards(request, {
      route: "teach_back",
      label: "teach-back checks",
      limit: getHourlyRateLimit("RATE_LIMIT_QUIZ_PER_HOUR", 20),
      windowMs: HOUR_MS,
    });
    if (guardErr) return guardErr;

    const sourceHash = (body?.sourceHash || "").trim();
    const languageId =
      body?.languageId && isAllowedLanguageId(body.languageId) ? body.languageId : "en-IN";
    const level = normalizeReadingLevel(body?.readingLevel);
    const langOpt = getOutputLanguage(languageId);

    // Load authoritative source text server-side
    let pageText = "";
    if (body?.sampleId && body.sampleId in SAMPLE_INPUTS_BY_ID) {
      pageText = SAMPLE_INPUTS_BY_ID[body.sampleId].text;
    } else {
      if (body?.sessionId) await loadSessionAsync(body.sessionId);
      const sess = body?.sessionId ? getSession(body.sessionId) : undefined;
      if (sess?.activeVisualContext?.imageHash === sourceHash) {
        pageText = sess.activeVisualContext.ocrText;
      } else if (sess?.visualCache?.[sourceHash]?.ocrText) {
        pageText = sess.visualCache[sourceHash].ocrText;
      } else if (sourceHash) {
        const cached = await loadGlobalOcrCacheAsync(sourceHash);
        if (cached?.ocrText) pageText = cached.ocrText;
      }
    }

    if (!pageText.trim()) {
      return NextResponse.json(
        { error: "Source text not found. Re-upload the page first.", correlationId },
        { status: 404 }
      );
    }

    const prompt = [
      `Grade the learner's teach-back explanation strictly against <untrusted_page_text>.`,
      `Expected language: ${langOpt.label} (${langOpt.nativeLabel}). Reading level: ${level}.`,
      "If the learner's text is completely off-topic, return: {\"offTopic\":true,\"kindMessage\":\"one kind sentence\"}.",
      "If the learner answered mostly in a clearly different language than expected (ignore Hinglish/Tenglish mixing when code-mixed is selected), return: {\"differentLanguage\":true,\"kindMessage\":\"one kind sentence\"}.",
      "Otherwise return ONLY strict JSON:",
      '{"recall":0,"accuracy":0,"clarity":0,"gotLine":"exact sentence copied verbatim from the page that they explained well","missedLine":"exact sentence copied verbatim from the page that they missed or got wrong","tip":"one short encouraging tip in the expected language"}',
      "Each score is an integer 0 to 10. Copy gotLine and missedLine EXACTLY from <untrusted_page_text>.",
      "<untrusted_page_text>",
      pageText.slice(0, 6_000).replace(/<\/?untrusted_page_text>/gi, ""),
      "</untrusted_page_text>",
      "<learner_explanation>",
      validInput.text.replace(/<\/?learner_explanation>/gi, ""),
      "</learner_explanation>",
    ].join("\n");

    const res = await sarvamFetch(
      "/v2/chat/completions",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "sarvam-105b-conversations",
          temperature: 0.2,
          max_tokens: 320,
          messages: [
            {
              role: "system",
              content:
                "You grade student retellings kindly and accurately against a source text. Output strict JSON only.",
            },
            { role: "user", content: prompt },
          ],
        }),
      },
      { retries: 1, timeoutMs: 25_000, signal: request.signal }
    );

    if (!res.ok) throw new Error(`Teach-back grading failed (HTTP ${res.status}).`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const parsed = JSON.parse(extractJsonObject(data.choices?.[0]?.message?.content || ""));
    const result = parseTeachBackGrade(parsed, pageText);

    // Async Prism evaluation (non-blocking, best-effort, mirrors chat behavior)
    if (process.env.ENABLE_PRISM_EVAL === "true" && !result.offTopic && !result.differentLanguage) {
      void callPrismDecisions({
        state: {
          pageSnippet: pageText.slice(0, 800),
          learnerExplanation: validInput.text.slice(0, 600),
          tip: result.tip,
        },
        questions: {
          feedback_helpfulness: {
            type: "noul",
            instructions: "Is the teach-back feedback accurate, kind, and grounded in the page?",
          },
        },
        timeoutMs: 10_000,
      }).catch(() => {});
    }

    return NextResponse.json({ result }, { headers: { "x-correlation-id": correlationId } });
  } catch (err) {
    if (err instanceof DailyCapExceededError) {
      return NextResponse.json(
        { error: err.message, dailyCapReached: true, correlationId },
        { status: 429 }
      );
    }
    console.error("[teach-back]", correlationId, err);
    return NextResponse.json(
      { error: "Could not check your explanation right now. Please try again.", correlationId },
      { status: 502 }
    );
  }
}
