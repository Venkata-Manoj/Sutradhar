import "server-only";
import {
  DEFAULT_AUTO_ROUTE_THRESHOLD,
  DEFAULT_SWITCH_COOLDOWN_TURNS,
  resolvePersonaRoute,
  shouldConsultPrismRouter,
} from "@/lib/persona-router";
import { isValidPersonaId, PRISM_PERSONA_CRITERIA } from "@/lib/personas-meta";
import { callPrismDecisions } from "@/lib/sarvam-client";
import type { PersonaId, RoutingDecision, SessionRecord } from "@/lib/types";

export async function resolveServerRoutingDecision(params: {
  session: SessionRecord;
  userText: string;
  hasVisualContext?: boolean;
  isFirstTurnWithImage?: boolean;
  overridePersonaId?: string | null;
  personaLocked?: boolean;
  autoRoutingEnabled?: boolean;
  signal?: AbortSignal;
}): Promise<RoutingDecision> {
  const assistantTurnCount = params.session.turns.filter((t) => t.role === "assistant").length;
  const autoRoutingEnabled = params.autoRoutingEnabled ?? params.session.autoRoutingEnabled;
  const personaLocked = params.personaLocked ?? params.session.personaLocked;
  const threshold = Number(process.env.PRISM_CONFIDENCE_THRESHOLD || DEFAULT_AUTO_ROUTE_THRESHOLD);
  const cooldownTurns = Number(
    process.env.PERSONA_SWITCH_COOLDOWN_TURNS || DEFAULT_SWITCH_COOLDOWN_TURNS
  );

  const routerBase = {
    userText: params.userText,
    hasVisualContext: Boolean(params.hasVisualContext),
    isFirstTurnWithImage: Boolean(params.isFirstTurnWithImage),
    currentPersonaId: params.session.activePersonaId,
    personaLocked,
    overridePersonaId: params.overridePersonaId ?? null,
    autoRoutingEnabled,
    assistantTurnCount,
    lastSwitchTurnIndex: params.session.lastSwitchTurnIndex,
    threshold,
    cooldownTurns,
  };

  let prismPrediction: {
    personaId: PersonaId;
    topProbability: number;
    confidence: number;
    probabilities: Record<PersonaId, number>;
    latencyMs: number;
  } | null = null;

  if (shouldConsultPrismRouter(routerBase)) {
    try {
      const stateText = params.userText.length > 8_000 ? params.userText.slice(0, 8_000) : params.userText;
      const { data, latencyMs } = await callPrismDecisions({
        state: stateText,
        questions: {
          persona: {
            type: "choice",
            instructions: "Which explanation style best fits the user's message?",
            criteria: PRISM_PERSONA_CRITERIA,
          },
        },
        timeoutMs: 8_000,
        signal: params.signal,
      });

      const answer = data.answers.persona;
      if (answer && answer.type === "choice" && isValidPersonaId(answer.choice)) {
        const probs: Record<PersonaId, number> = {
          expert_guide: answer.probabilities.expert_guide ?? 0,
          simple_explainer: answer.probabilities.simple_explainer ?? 0,
          storyteller: answer.probabilities.storyteller ?? 0,
        };
        prismPrediction = {
          personaId: answer.choice,
          topProbability: probs[answer.choice] ?? 0,
          confidence: answer.confidence,
          probabilities: probs,
          latencyMs,
        };
      }
    } catch {
      prismPrediction = null;
    }
  }

  return resolvePersonaRoute({
    ...routerBase,
    prismPrediction,
  });
}
