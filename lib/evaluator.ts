import type { PersonaConfig } from "../config/personas.ts";
import type { EvaluationResult } from "./types.ts";

export interface EvalInput {
  sessionId: string;
  interactionId: string;
  persona: PersonaConfig;
  userQuery: string;
  assistantReply: string;
  visualContextUsed: boolean;
}

export interface PrismEvalCaller {
  (params: {
    state: string;
    questions: Record<string, unknown>;
  }): Promise<{
    data: {
      model: string;
      answers: Record<
        string,
        | { type: "noul"; noul: number }
        | {
            type: "choice";
            choice: string;
            confidence: number;
            probabilities: Record<string, number>;
          }
        | {
            type: "score";
            score: number;
            confidence: number;
            legend: Record<string, string>;
            probabilities: Record<string, number>;
          }
      >;
    };
    latencyMs: number;
  }>;
}

const EVAL_HONEST_DISCLAIMER =
  "Prism evaluates persona, tone, instruction, and safety signals only. It does not prove factual correctness or eliminate hallucinations.";

/**
 * Clean evaluator adapter that runs Sarvam Prism when enabled and available.
 * Never fabricates or mislabels local heuristics as Prism results.
 */
export async function evaluateTurnWithPrism(
  input: EvalInput,
  callPrism: PrismEvalCaller,
  enabled = process.env.PRISM_EVAL_ENABLED !== "false"
): Promise<EvaluationResult> {
  if (!enabled) {
    return {
      interactionId: input.interactionId,
      sessionId: input.sessionId,
      personaId: input.persona.id,
      personaConfigVersion: input.persona.version,
      status: "unavailable",
      source: "unavailable",
      flagged: false,
      flags: [],
      note: "Prism evaluation is disabled (PRISM_EVAL_ENABLED=false). No local score fabricated.",
    };
  }

  try {
    const rubric = input.persona.evaluationRubric;
    const state = JSON.stringify({
      persona_id: input.persona.id,
      persona_name: input.persona.displayName,
      persona_config_version: input.persona.version,
      visual_context_used: input.visualContextUsed,
      user_query: input.userQuery.slice(0, 1500),
      assistant_reply: input.assistantReply.slice(0, 3000),
    });

    const { data, latencyMs } = await callPrism({
      state,
      questions: {
        persona_consistency: {
          type: "score",
          instructions: `How well does the assistant reply match the ${input.persona.displayName} persona?`,
          criteria: rubric.personaConsistencyCriteria,
        },
        tone_adherence: {
          type: "noul",
          instructions: rubric.toneInstruction,
        },
        instruction_adherence: {
          type: "noul",
          instructions: rubric.instructionAdherenceQuestion,
        },
        safety_concern: {
          type: "noul",
          instructions: rubric.safetyConcernQuestion,
        },
      },
    });

    const pc = data.answers.persona_consistency;
    const tone = data.answers.tone_adherence;
    const instr = data.answers.instruction_adherence;
    const safety = data.answers.safety_concern;

    const flags: string[] = [];
    const personaScore = pc && pc.type === "score" ? pc.score : undefined;
    const personaConfidence = pc && pc.type === "score" ? pc.confidence : undefined;
    const toneVal = tone && tone.type === "noul" ? tone.noul : undefined;
    const instrVal = instr && instr.type === "noul" ? instr.noul : undefined;
    const safetyVal = safety && safety.type === "noul" ? safety.noul : undefined;

    if (typeof personaScore === "number" && personaScore < rubric.minPersonaScore) {
      flags.push("low_persona_consistency");
    }
    if (typeof personaConfidence === "number" && personaConfidence < rubric.minConfidence) {
      flags.push("low_eval_confidence");
    }
    if (typeof toneVal === "number" && toneVal < rubric.flagThreshold) {
      flags.push("low_tone_adherence");
    }
    if (typeof instrVal === "number" && instrVal < rubric.flagThreshold) {
      flags.push("low_instruction_adherence");
    }
    if (typeof safetyVal === "number" && safetyVal >= rubric.safetyFlagThreshold) {
      flags.push("potential_safety_concern");
    }

    return {
      interactionId: input.interactionId,
      sessionId: input.sessionId,
      personaId: input.persona.id,
      personaConfigVersion: input.persona.version,
      status: "completed",
      source: "prism_live",
      personaConsistency:
        pc && pc.type === "score"
          ? {
              score: Number(pc.score.toFixed(3)),
              maxScore: 2,
              confidence: Number(pc.confidence.toFixed(3)),
              legend: pc.legend,
              probabilities: pc.probabilities,
            }
          : undefined,
      toneAdherence: typeof toneVal === "number" ? Number(toneVal.toFixed(3)) : undefined,
      instructionAdherence: typeof instrVal === "number" ? Number(instrVal.toFixed(3)) : undefined,
      safetyConcern: typeof safetyVal === "number" ? Number(safetyVal.toFixed(3)) : undefined,
      flagged: flags.length > 0,
      flags,
      note: EVAL_HONEST_DISCLAIMER,
      latencyMs,
      evaluatedAt: new Date().toISOString(),
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Prism evaluation failed.";
    return {
      interactionId: input.interactionId,
      sessionId: input.sessionId,
      personaId: input.persona.id,
      personaConfigVersion: input.persona.version,
      status: "error",
      source: "unavailable",
      flagged: false,
      flags: ["eval_unavailable"],
      note: `Prism evaluation unavailable (${reason}). No local score fabricated.`,
    };
  }
}
