import { NextResponse } from "next/server";
import { PERSONAS_BY_ID, PRISM_PERSONA_CRITERIA } from "@/lib/personas-meta";
import { callPrismDecisions } from "@/lib/sarvam-client";
import { getOrCreateSession, setActivePersona } from "@/lib/session-store";
import type { PersonaId, RoutePersonaResponse } from "@/lib/types";

export const runtime = "nodejs";

function isValidPersonaId(value: string): value is PersonaId {
  return value in PERSONAS_BY_ID;
}

export async function POST(request: Request) {
  const correlationId = crypto.randomUUID().slice(0, 8);

  try {
    const body = (await request.json().catch(() => null)) as {
      text?: string;
      sessionId?: string;
      overridePersonaId?: string;
    } | null;

    const text = body?.text?.trim();
    if (!text) {
      return NextResponse.json(
        { error: "Request body must include non-empty 'text'.", correlationId },
        { status: 400 }
      );
    }

    const session = getOrCreateSession(body?.sessionId);
    const threshold = Number(process.env.PRISM_CONFIDENCE_THRESHOLD || "0.90");

    // Manual override bypasses Prism classification
    if (body?.overridePersonaId && isValidPersonaId(body.overridePersonaId)) {
      const meta = PERSONAS_BY_ID[body.overridePersonaId];
      setActivePersona(session.sessionId, meta.id);

      const zeroProbs = {
        socratic_debater: 0,
        fineprint_auditor: 0,
        interrupt_coach: 0,
        family_bridge: 0,
        speaking_coach: 0,
        [meta.id]: 1,
      };

      const payload: RoutePersonaResponse = {
        sessionId: session.sessionId,
        personaId: meta.id,
        label: meta.label,
        subtitle: meta.subtitle,
        accentColor: meta.accentColor,
        accentBg: meta.accentBg,
        accentBorder: meta.accentBorder,
        topProbability: 1,
        confidence: 1,
        probabilities: zeroProbs,
        flagged: false,
        latencyMs: 0,
        manualOverride: true,
      };

      return NextResponse.json(payload, {
        headers: { "x-correlation-id": correlationId },
      });
    }

    // Truncate state safely to stay well below Prism's 32,768-token per-question limit
    const stateText = text.length > 24_000 ? text.slice(0, 24_000) : text;

    const { data, latencyMs } = await callPrismDecisions({
      state: stateText,
      questions: {
        persona: {
          type: "choice",
          instructions:
            "Which Omni-Persona Engine mode best matches the user's input and intent?",
          criteria: PRISM_PERSONA_CRITERIA,
        },
      },
    });

    const answer = data.answers.persona;
    if (!answer || answer.type !== "choice" || !isValidPersonaId(answer.choice)) {
      return NextResponse.json(
        { error: "Sarvam Prism returned an unexpected persona answer.", correlationId },
        { status: 502 }
      );
    }

    const meta = PERSONAS_BY_ID[answer.choice];
    setActivePersona(session.sessionId, meta.id);

    const probs: Record<PersonaId, number> = {
      socratic_debater: answer.probabilities.socratic_debater ?? 0,
      fineprint_auditor: answer.probabilities.fineprint_auditor ?? 0,
      interrupt_coach: answer.probabilities.interrupt_coach ?? 0,
      family_bridge: answer.probabilities.family_bridge ?? 0,
      speaking_coach: answer.probabilities.speaking_coach ?? 0,
    };

    const topProbability = probs[meta.id] ?? 0;

    const payload: RoutePersonaResponse = {
      sessionId: session.sessionId,
      personaId: meta.id,
      label: meta.label,
      subtitle: meta.subtitle,
      accentColor: meta.accentColor,
      accentBg: meta.accentBg,
      accentBorder: meta.accentBorder,
      topProbability,
      confidence: answer.confidence,
      probabilities: probs,
      flagged: topProbability < threshold,
      latencyMs,
      manualOverride: false,
    };

    return NextResponse.json(payload, {
      headers: { "x-correlation-id": correlationId },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Persona routing failed.";
    return NextResponse.json(
      { error: message, correlationId },
      { status: 500, headers: { "x-correlation-id": correlationId } }
    );
  }
}
