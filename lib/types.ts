export type PersonaId =
  | "socratic_debater"
  | "fineprint_auditor"
  | "interrupt_coach"
  | "family_bridge"
  | "speaking_coach";

export interface PersonaMeta {
  id: PersonaId;
  label: string;
  subtitle: string;
  track: string;
  accentColor: string;
  accentBg: string;
  accentBorder: string;
  routingCriteria: string;
  defaultLanguage: string;
}

export interface IngestResponse {
  sessionId: string;
  sourceType: "text" | "image" | "pdf";
  fileName?: string;
  extractedText: string;
  jobId?: string;
  language?: string;
  latencyMs: number;
}

export interface RoutePersonaResponse {
  sessionId: string;
  personaId: PersonaId;
  label: string;
  subtitle: string;
  accentColor: string;
  accentBg: string;
  accentBorder: string;
  /** Top option probability (calibrated, used against 0.90 threshold). */
  topProbability: number;
  /** Rescaled decisiveness metric returned by Sarvam Prism. */
  confidence: number;
  probabilities: Record<PersonaId, number>;
  flagged: boolean;
  latencyMs: number;
  manualOverride: boolean;
}

export interface SessionTurn {
  id: string;
  timestamp: string;
  sourceType: "text" | "image" | "pdf";
  extractedText: string;
  personaId: PersonaId;
  routingProbability?: number;
  replyText?: string;
}

export interface SessionRecord {
  sessionId: string;
  activePersonaId?: PersonaId;
  turns: SessionTurn[];
  createdAt: string;
  updatedAt: string;
}

export interface ChatDirectiveMeta {
  active_persona: PersonaId;
  language: string;
  voice_preset: string;
}

export interface ChatTurnResult {
  sessionId: string;
  personaId: PersonaId;
  replyText: string;
  meta: ChatDirectiveMeta;
  ttftMs: number;
  totalMs: number;
}
