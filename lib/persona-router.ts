import { OUTPUT_LANGUAGES } from "./languages.ts";
import { isValidPersonaId, PERSONAS_BY_ID } from "./personas-meta.ts";
import type { PersonaId, RoutingDecision, RoutingSource } from "./types.ts";

export const DEFAULT_AUTO_ROUTE_THRESHOLD = 0.72;
export const DEFAULT_SWITCH_COOLDOWN_TURNS = 1;

export interface RouterInput {
  userText: string;
  hasVisualContext?: boolean;
  isFirstTurnWithImage?: boolean;
  currentPersonaId?: PersonaId;
  personaLocked?: boolean;
  overridePersonaId?: string | null;
  autoRoutingEnabled?: boolean;
  assistantTurnCount: number;
  lastSwitchTurnIndex: number;
  threshold?: number;
  cooldownTurns?: number;
  /** Optional Prism classification result, only consulted if priority 1-3 did not decide. */
  prismPrediction?: {
    personaId: PersonaId;
    topProbability: number;
    confidence: number;
    probabilities: Record<PersonaId, number>;
    latencyMs: number;
  } | null;
}

const SIMPLE_PATTERNS = [
  /\b(explain|say|rephrase|rewrite|put|summarize)\b.{0,24}\b(more\s+simply|simply|simpler|easier|plain\s+(?:words|english|language)|in\s+simple|like\s+i'?m\s+(?:5|five|ten|a\s+kid|new)|for\s+(?:a\s+)?(?:beginner|kid|child)|eli5)\b/i,
  /\b(simplify|more\s+simply|plain\s+english|plain\s+words|less\s+technical|less\s+jargon|tl;?dr|simple\s+mode)\b/i,
  /\b(aasan|asaan|saral|simple\s+bhasha|chhota\s+karke|short\s+mein)\b/i,
  /(आसान भाषा|सरल भाषा|सरल शब्दों|छोटे में|எளிதாக சொல்லு|சுருக்கமாக சொல்லு|సులభంగా చెప్పు|సరళంగా చెప్పు|ಸರಳವಾಗಿ ಹೇಳಿ|ലളിതമായി പറയൂ)/,
];

const STORY_PATTERNS = [
  /\b(tell|share|make|frame|rephrase|explain|turn)\b.{0,24}\b(as\s+a\s+story|like\s+a\s+story|into\s+a\s+story|story\s+mode|like\s+a\s+narrator|as\s+a\s+narrative|storytelling)\b/i,
  /\b(storyteller|story\s+mode|as\s+a\s+story|like\s+a\s+story|bring\s+it\s+to\s+life|walk\s+me\s+through\s+the\s+scene)\b/i,
  /\b(kahani\s+(?:sunao|batao|mein)|story\s+mein|kissa\s+sunao)\b/i,
  /(कहानी की तरह|कहानी में|किस्सा सुनाओ|கதை போல|కథలా|ಕಥೆಯಂತೆ|കഥ പോലെ)/,
];

const EXPERT_PATTERNS = [
  /\b(expert\s+(?:mode|view|guide|summary|analysis|detail)|scholarly|curator\s+view|technical\s+breakdown|in[- ]depth|deep\s+dive|academic\s+analysis|more\s+detail|full\s+detail|formal\s+analysis)\b/i,
  /(विस्तार से|विशेषज्ञ|தொழில்நுட்ப|விரிவாக|వివరంగా|ವಿವರವಾಗಿ|വിശദമായി)/,
];

export function detectExplicitPersonaRequest(
  text: string
): { personaId: PersonaId; matchedCue: string } | null {
  const normalized = text.trim();
  if (!normalized) return null;

  for (const re of SIMPLE_PATTERNS) {
    const m = normalized.match(re);
    if (m) return { personaId: "simple_explainer", matchedCue: m[0] };
  }
  for (const re of STORY_PATTERNS) {
    const m = normalized.match(re);
    if (m) return { personaId: "storyteller", matchedCue: m[0] };
  }
  for (const re of EXPERT_PATTERNS) {
    const m = normalized.match(re);
    if (m) return { personaId: "expert_guide", matchedCue: m[0] };
  }
  return null;
}

export function detectExplicitLanguageRequest(text: string): string | undefined {
  const normalized = text.trim().toLowerCase();
  if (!normalized) return undefined;

  // Ignore meta-questions asking what a word means in another language (e.g. "In Hindi, what does 'namaste' mean?")
  if (/^\s*in\s+[a-z]+\s*,\s*(?:what|how|why|does|is)\b/i.test(normalized)) {
    return undefined;
  }

  for (const lang of OUTPUT_LANGUAGES) {
    for (const alias of lang.requestAliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const isAscii = /^[a-z0-9\s-]+$/i.test(alias);
      if (isAscii) {
        const re = new RegExp(
          `\\b(?:explain|reply|answer|speak|say|write|translate|switch|respond|tell|give|more\\s+simply|simply|story|summary|it|this|that)?\\s*(?:in|into|to|using)\\s+${escaped}(?:\\s+(?:please|now|mode|language))?(?:[.!?]|$|\\s+(?:please|for|about|and)\\b)`,
          "i"
        );
        if (re.test(normalized) && !new RegExp(`\\bwhat\\s+(?:does|is)\\b.+\\bin\\s+${escaped}\\b`, "i").test(normalized)) {
          return lang.id;
        }
      } else if (normalized.includes(alias.toLowerCase())) {
        return lang.id;
      }
    }
  }
  return undefined;
}

function makeDecision(params: {
  personaId: PersonaId;
  source: RoutingSource;
  reason: string;
  locked: boolean;
  previousPersonaId?: PersonaId;
  requestedLanguageId?: string;
  switchBlockedReason?: string;
  cooldownRemainingTurns?: number;
  topProbability?: number;
  confidence?: number;
  probabilities?: Record<PersonaId, number>;
  flagged?: boolean;
  latencyMs?: number;
}): RoutingDecision {
  const meta = PERSONAS_BY_ID[params.personaId];
  return {
    personaId: meta.id,
    label: meta.displayName,
    subtitle: meta.subtitle,
    version: meta.version,
    theme: meta.theme,
    source: params.source,
    reason: params.reason,
    locked: params.locked,
    switched: Boolean(params.previousPersonaId && params.previousPersonaId !== meta.id),
    switchBlockedReason: params.switchBlockedReason,
    cooldownRemainingTurns: params.cooldownRemainingTurns,
    topProbability: params.topProbability,
    confidence: params.confidence,
    probabilities: params.probabilities,
    flagged: Boolean(params.flagged),
    latencyMs: params.latencyMs ?? 0,
    requestedLanguageId: params.requestedLanguageId,
  };
}

/**
 * Deterministic check: should the server call Sarvam Prism for routing?
 * Skips Prism whenever Priority 1 (lock/override), Priority 2 (explicit request),
 * Priority 3 (first upload default or active cooldown), or disabled auto-routing applies.
 */
export function shouldConsultPrismRouter(input: Omit<RouterInput, "prismPrediction">): boolean {
  if (!input.autoRoutingEnabled) return false;
  if (input.personaLocked) return false;
  if (input.overridePersonaId && isValidPersonaId(input.overridePersonaId)) return false;
  if (detectExplicitPersonaRequest(input.userText)) return false;
  if (input.isFirstTurnWithImage) return false;

  const cooldownTurns = input.cooldownTurns ?? DEFAULT_SWITCH_COOLDOWN_TURNS;
  if (
    input.currentPersonaId &&
    input.lastSwitchTurnIndex >= 0 &&
    input.assistantTurnCount - input.lastSwitchTurnIndex < cooldownTurns
  ) {
    return false;
  }

  return true;
}

/**
 * Controlled persona routing following strict priority:
 * 1. Explicit user selection or persona lock
 * 2. Explicit user style request (e.g. "explain this more simply")
 * 3. Deterministic session or task rules (new image -> Expert Guide; keep active persona)
 * 4. Optional Prism prediction with confidence threshold and cooldown protection
 */
export function resolvePersonaRoute(input: RouterInput): RoutingDecision {
  const currentPersona: PersonaId =
    input.currentPersonaId && isValidPersonaId(input.currentPersonaId)
      ? input.currentPersonaId
      : "expert_guide";
  const threshold = input.threshold ?? DEFAULT_AUTO_ROUTE_THRESHOLD;
  const cooldownTurns = input.cooldownTurns ?? DEFAULT_SWITCH_COOLDOWN_TURNS;
  const requestedLanguageId = detectExplicitLanguageRequest(input.userText);

  // Priority 1: Explicit user override or locked persona
  if (input.overridePersonaId && isValidPersonaId(input.overridePersonaId)) {
    const target = PERSONAS_BY_ID[input.overridePersonaId];
    return makeDecision({
      personaId: target.id,
      source: "user_lock",
      reason: `User selected ${target.displayName} manually.`,
      locked: Boolean(input.personaLocked ?? true),
      previousPersonaId: input.currentPersonaId,
      requestedLanguageId,
    });
  }

  // Priority 2: Explicit user style request overrides lock ONLY if unlocked OR user explicitly asks?
  // Wait: if personaLocked is true, keep lock supreme (Priority 1 > Priority 2).
  if (input.personaLocked) {
    const lockedMeta = PERSONAS_BY_ID[currentPersona];
    const explicit = detectExplicitPersonaRequest(input.userText);
    return makeDecision({
      personaId: lockedMeta.id,
      source: "user_lock",
      reason: explicit
        ? `Kept ${lockedMeta.displayName} because persona lock is active (overriding "${explicit.matchedCue}").`
        : `Persona is locked to ${lockedMeta.displayName} by the user.`,
      locked: true,
      previousPersonaId: input.currentPersonaId,
      requestedLanguageId,
      switchBlockedReason: explicit ? "persona_locked" : undefined,
    });
  }

  // Priority 2: Explicit user style request (e.g., "explain this more simply")
  const explicit = detectExplicitPersonaRequest(input.userText);
  if (explicit) {
    const target = PERSONAS_BY_ID[explicit.personaId];
    return makeDecision({
      personaId: target.id,
      source: "explicit_request",
      reason: `Matched explicit style request "${explicit.matchedCue}" -> ${target.displayName}.`,
      locked: false,
      previousPersonaId: input.currentPersonaId,
      requestedLanguageId,
    });
  }

  // Priority 3: Deterministic session/task rules
  if (input.isFirstTurnWithImage) {
    return makeDecision({
      personaId: "expert_guide",
      source: "session_rule",
      reason: `New visual upload defaults to ${PERSONAS_BY_ID.expert_guide.displayName} for a grounded initial reading.`,
      locked: false,
      previousPersonaId: input.currentPersonaId,
      requestedLanguageId,
    });
  }

  // Cooldown check before allowing automatic Prism switch
  const turnsSinceSwitch =
    input.lastSwitchTurnIndex >= 0
      ? input.assistantTurnCount - input.lastSwitchTurnIndex
      : Number.POSITIVE_INFINITY;
  const cooldownRemaining =
    input.currentPersonaId && turnsSinceSwitch < cooldownTurns
      ? cooldownTurns - turnsSinceSwitch
      : 0;

  // Priority 4: Optional Prism model routing (only when enabled, off cooldown, and confident)
  if (input.autoRoutingEnabled && input.prismPrediction) {
    const pred = input.prismPrediction;
    const predictedMeta = PERSONAS_BY_ID[pred.personaId];

    if (cooldownRemaining > 0 && pred.personaId !== currentPersona) {
      return makeDecision({
        personaId: currentPersona,
        source: "session_rule",
        reason: `Held ${PERSONAS_BY_ID[currentPersona].displayName} to prevent rapid switching (cooldown: ${cooldownRemaining} turn${cooldownRemaining === 1 ? "" : "s"}).`,
        locked: false,
        previousPersonaId: input.currentPersonaId,
        requestedLanguageId,
        switchBlockedReason: "cooldown_active",
        cooldownRemainingTurns: cooldownRemaining,
        topProbability: pred.topProbability,
        confidence: pred.confidence,
        probabilities: pred.probabilities,
        latencyMs: pred.latencyMs,
      });
    }

    if (pred.topProbability >= threshold) {
      return makeDecision({
        personaId: pred.personaId,
        source: "prism_auto",
        reason: `Prism auto-routing selected ${predictedMeta.displayName} (${(pred.topProbability * 100).toFixed(0)}% >= ${(threshold * 100).toFixed(0)}% threshold).`,
        locked: false,
        previousPersonaId: input.currentPersonaId,
        requestedLanguageId,
        topProbability: pred.topProbability,
        confidence: pred.confidence,
        probabilities: pred.probabilities,
        flagged: false,
        latencyMs: pred.latencyMs,
      });
    }

    return makeDecision({
      personaId: currentPersona,
      source: "session_rule",
      reason: `Kept ${PERSONAS_BY_ID[currentPersona].displayName}; Prism top probability (${(pred.topProbability * 100).toFixed(0)}%) was below the ${(threshold * 100).toFixed(0)}% auto-switch threshold.`,
      locked: false,
      previousPersonaId: input.currentPersonaId,
      requestedLanguageId,
      switchBlockedReason: "below_confidence_threshold",
      topProbability: pred.topProbability,
      confidence: pred.confidence,
      probabilities: pred.probabilities,
      flagged: true,
      latencyMs: pred.latencyMs,
    });
  }

  // Default: preserve current session persona without extra LLM/Prism routing calls
  return makeDecision({
    personaId: currentPersona,
    source: input.currentPersonaId ? "session_rule" : "default_fallback",
    reason: input.currentPersonaId
      ? `Retained ${PERSONAS_BY_ID[currentPersona].displayName} for conversational continuity.`
      : `Started session with default ${PERSONAS_BY_ID.expert_guide.displayName} persona.`,
    locked: false,
    previousPersonaId: input.currentPersonaId,
    requestedLanguageId,
  });
}
