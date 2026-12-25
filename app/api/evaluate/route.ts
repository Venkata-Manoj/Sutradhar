import { NextResponse } from "next/server";
import { getPersonaConfig } from "@/config/personas";
import { evaluateTurnWithPrism } from "@/lib/evaluator";
import { callPrismDecisions, type PrismQuestion } from "@/lib/sarvam-client";
import {
  enforceRequestGuards,
  getHourlyRateLimit,
  HOUR_MS,
} from "@/lib/security";
import {
  getInteractionPair,
  getSession,
  loadSessionAsync,
  persistSessionAsync,
  saveEvaluationResult,
} from "@/lib/session-store";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const guardErr = await enforceRequestGuards(request, {
    route: "evaluate",
    label: "quality checks",
    limit: getHourlyRateLimit("RATE_LIMIT_EVAL_PER_HOUR", 20),
    windowMs: HOUR_MS,
  });
  if (guardErr) return guardErr;

  const correlationId = crypto.randomUUID().slice(0, 8);

  const body = (await request.json().catch(() => null)) as {
    sessionId?: string;
    interactionId?: string;
  } | null;

  const sessionId = body?.sessionId?.trim();
  const interactionId = body?.interactionId?.trim();
  if (!sessionId || !interactionId) {
    return NextResponse.json(
      { error: "Required fields: sessionId, interactionId.", correlationId },
      { status: 400, headers: { "x-correlation-id": correlationId } }
    );
  }

  // Strictly verify interactionId belongs to a real server-stored turn (prevents forged eval writes)
  await loadSessionAsync(sessionId);
  const pair = getInteractionPair(sessionId, interactionId);
  if (!pair) {
    return NextResponse.json(
      { error: "Interaction not found in session.", correlationId },
      { status: 404, headers: { "x-correlation-id": correlationId } }
    );
  }

  const persona = getPersonaConfig(pair.assistantTurn.personaId);

  const result = await evaluateTurnWithPrism(
    {
      sessionId,
      interactionId,
      persona,
      userQuery: pair.userTurn.text,
      assistantReply: pair.assistantTurn.text,
      visualContextUsed: Boolean(pair.assistantTurn.visualContextUsed),
    },
    async ({ state, questions }) => {
      const { data, latencyMs } = await callPrismDecisions({
        state,
        questions: questions as Record<string, PrismQuestion>,
        timeoutMs: 12_000,
        signal: request.signal,
      });
      return { data, latencyMs };
    }
  );

  saveEvaluationResult(sessionId, result);
  const updatedSess = getSession(sessionId);
  if (updatedSess) void persistSessionAsync(updatedSess);

  return NextResponse.json(result, {
    headers: { "x-correlation-id": correlationId },
  });
}
