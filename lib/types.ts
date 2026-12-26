export type PersonaId = "expert_guide" | "simple_explainer" | "storyteller";

export type FontScale = "compact" | "normal" | "comfortable";
export type SpacingDensity = "tight" | "normal" | "relaxed";
export type ContrastMode = "standard" | "high";

/**
 * Strictly allowlisted visual design tokens per persona.
 * Models can never inject arbitrary CSS, HTML, or component code.
 */
export interface PersonaThemeTokens {
  accentColor: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  fontScale: FontScale;
  spacingDensity: SpacingDensity;
  contrastMode: ContrastMode;
}

export interface PersonaEvaluationRubric {
  personaConsistencyCriteria: [string, string, string];
  toneInstruction: string;
  instructionAdherenceQuestion: string;
  safetyConcernQuestion: string;
  flagThreshold: number;
  minPersonaScore: number;
  safetyFlagThreshold: number;
  minConfidence: number;
}

export interface PersonaMeta {
  id: PersonaId;
  displayName: string;
  label: string;
  nativeName?: string;
  subtitle: string;
  summary: string;
  version: string;
  theme: PersonaThemeTokens;
  accentColor: string;
  accentBg: string;
  accentBorder: string;
  routingCriteria: string;
  defaultLanguage: string;
  voiceDisplayName: string;
}

export type RoutingSource =
  | "user_lock"
  | "explicit_request"
  | "session_rule"
  | "prism_auto"
  | "default_fallback";

export interface RoutingDecision {
  personaId: PersonaId;
  label: string;
  subtitle: string;
  version: string;
  theme: PersonaThemeTokens;
  source: RoutingSource;
  reason: string;
  locked: boolean;
  switched: boolean;
  switchBlockedReason?: string;
  cooldownRemainingTurns?: number;
  topProbability?: number;
  confidence?: number;
  probabilities?: Record<PersonaId, number>;
  flagged: boolean;
  latencyMs: number;
  requestedLanguageId?: string;
}

export type VisionStatus =
  | "ok"
  | "partial_ok"
  | "empty"
  | "timeout"
  | "error"
  | "text_only"
  | "cached";

export interface VisualContext {
  imageHash: string;
  fileName?: string;
  sourceType: "text" | "image" | "pdf";
  sourceKind?: "single" | "chapter";
  pageRange?: string;
  pageNumbers?: number[];
  ocrText: string;
  sceneSummary: string;
  visibleCues: string[];
  uncertainty: string[];
  untrustedWarning: boolean;
  untrustedPatterns: string[];
  visionStatus: VisionStatus;
  language?: string;
  jobId?: string;
  processedAt: string;
  latencyMs: number;
  cached?: boolean;
}

export interface IngestResponse {
  sessionId: string;
  sourceType: "text" | "image" | "pdf";
  fileName?: string;
  extractedText: string;
  imageHash: string;
  visualContext: VisualContext;
  visionStatus: VisionStatus;
  cached: boolean;
  jobId?: string;
  language?: string;
  latencyMs: number;
  warning?: string;
}

export interface EvaluationResult {
  interactionId: string;
  sessionId: string;
  personaId: PersonaId;
  personaConfigVersion: string;
  status: "pending" | "completed" | "unavailable" | "error";
  source: "prism_live" | "unavailable";
  personaConsistency?: {
    score: number;
    maxScore: number;
    confidence?: number;
    legend?: Record<string, string>;
    probabilities?: Record<string, number>;
  };
  toneAdherence?: number;
  instructionAdherence?: number;
  safetyConcern?: number;
  flagged: boolean;
  flags: string[];
  note: string;
  latencyMs?: number;
  evaluatedAt?: string;
}

export interface TurnLatencyStats {
  ingestMs?: number;
  routeMs?: number;
  ttftMs: number;
  totalMs: number;
  ttsFirstAudioMs?: number;
}

export interface ConversationTurn {
  id: string;
  interactionId: string;
  timestamp: string;
  role: "user" | "assistant";
  text: string;
  personaId: PersonaId;
  personaConfigVersion: string;
  language: string;
  readingLevel?: "easy" | "standard" | "deep";
  sourceType?: "text" | "image" | "pdf";
  visualContextUsed?: boolean;
  visionStatus?: VisionStatus;
  imageHash?: string;
  routing?: RoutingDecision;
  stats?: TurnLatencyStats;
  evaluation?: EvaluationResult;
}

export interface SessionRecord {
  sessionId: string;
  activePersonaId: PersonaId;
  personaLocked: boolean;
  languageLocked: boolean;
  autoRoutingEnabled: boolean;
  preferredLanguageId: string;
  lastSwitchTurnIndex: number;
  turns: ConversationTurn[];
  activeVisualContext?: VisualContext;
  visualCache: Record<string, VisualContext>;
  evaluations: Record<string, EvaluationResult>;
  createdAt: string;
  updatedAt: string;
}

export interface RoutePersonaResponse extends RoutingDecision {
  sessionId: string;
  accentColor: string;
  accentBg: string;
  accentBorder: string;
  manualOverride: boolean;
}
