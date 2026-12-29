/**
 * Shared helpers for Sutradhar Reading Buddy (Sarvam Voice Agents Web SDK).
 * Note: The browser SDK (`@sarvam/voice-agents-sdk/browser`) only makes ONE HTTP GET
 * (`orgs/<org>/workspaces/<ws>/apps/<app>/url`) with `X-API-Key` to obtain a single-use
 * signed WebSocket URL. The WebSocket itself connects directly from the browser to that
 * signed URL, so Vercel never needs to proxy WebSocket traffic.
 */

export const VOICE_AGENT_PER_IP_DAILY_CAP = 2;
export const VOICE_AGENT_DAILY_CAP_DEFAULT = 25;
export const VOICE_AGENT_MAX_DURATION_SEC = 180; // 3:00
export const VOICE_AGENT_BASE_URL = "https://apps.sarvam.ai/api/app-runtime/";

/**
 * Feature flag for Reading Buddy (default OFF unless NEXT_PUBLIC_READING_BUDDY=on).
 * Referenced statically so Next.js inlines it in client bundles.
 */
export function isReadingBuddyFeatureEnabled(): boolean {
  return process.env.NEXT_PUBLIC_READING_BUDDY?.trim().toLowerCase() === "on";
}

export interface RedactedVoiceAgentTelemetry {
  stage: string;
  duration: number;
  code: string;
}

/**
 * Redacts SDK telemetry and error logs strictly to stage, duration (ms), and code.
 * Never logs raw event properties, response bodies, signed URLs, or exception stacks.
 */
export function formatRedactedBuddyTelemetry(
  entry: RedactedVoiceAgentTelemetry
): string {
  const safeStage = String(entry.stage || "idle").replace(/[^a-z0-9_-]/gi, "_").slice(0, 32);
  const safeDuration = Number.isFinite(entry.duration) && entry.duration >= 0 ? Math.round(entry.duration) : 0;
  const safeCode = String(entry.code || "unknown").replace(/[^a-z0-9_.:-]/gi, "_").slice(0, 40);
  return `stage=${safeStage} duration=${safeDuration}ms code=${safeCode}`;
}

export interface VoiceAgentServerConfig {
  orgId: string;
  workspaceId: string;
  appId: string;
  apiKey: string;
}

export function getVoiceAgentDailyCap(): number {
  const raw = Number(process.env.VOICE_AGENT_DAILY_CAP);
  if (!Number.isFinite(raw) || raw < 1) return VOICE_AGENT_DAILY_CAP_DEFAULT;
  return Math.floor(raw);
}

export function getVoiceAgentServerConfig(): VoiceAgentServerConfig | null {
  const orgId = process.env.SARVAM_VA_ORG_ID?.trim() || "";
  const workspaceId = process.env.SARVAM_VA_WORKSPACE_ID?.trim() || "";
  const appId = process.env.SARVAM_VA_APP_ID?.trim() || "";
  const apiKey =
    process.env.SARVAM_VA_API_KEY?.trim() || process.env.SARVAM_API_KEY?.trim() || "";
  if (!orgId || !workspaceId || !appId || !apiKey) return null;
  return { orgId, workspaceId, appId, apiKey };
}

/**
 * Strictly allow-lists ONLY the single signed-URL endpoint that `ConversationAgent.start()`
 * calls in `@sarvam/voice-agents-sdk` (`dist/modules/socket-manager.js`).
 */
export function isAllowedVoiceAgentProxyPath(
  pathSegments: readonly string[],
  orgId: string,
  workspaceId: string,
  appId: string
): boolean {
  if (!orgId || !workspaceId || !appId) return false;
  if (pathSegments.length !== 7) return false;
  return (
    pathSegments[0] === "orgs" &&
    pathSegments[1] === orgId &&
    pathSegments[2] === "workspaces" &&
    pathSegments[3] === workspaceId &&
    pathSegments[4] === "apps" &&
    pathSegments[5] === appId &&
    pathSegments[6] === "url"
  );
}

export function mapLanguageIdToVoiceAgentName(languageId: string): string {
  const id = (languageId || "").trim().toLowerCase();
  const map: Record<string, string> = {
    "en-in": "English",
    "hi-in": "Hindi",
    hinglish: "Hindi",
    "te-in": "Telugu",
    tenglish: "Telugu",
    "ta-in": "Tamil",
    "kn-in": "Kannada",
    "ml-in": "Malayalam",
    "bn-in": "Bengali",
    "mr-in": "Marathi",
    "gu-in": "Gujarati",
    "od-in": "Odia",
    "or-in": "Odia",
    "pa-in": "Punjabi",
  };
  return map[id] || "English";
}

export interface ReadingBuddyQuizItem {
  question: string;
  options: string[];
  correctIndex: number;
  sourceLine: string;
}

export function buildReadingBuddyVariables(params: {
  pageTitle: string;
  pageText: string;
  questions: readonly ReadingBuddyQuizItem[];
  languageId: string;
  kidMode: boolean;
}): Record<string, string> {
  const cleanPageText = (params.pageText || "")
    .replace(/\r\n/g, "\n")
    .replace(/<\/?untrusted_[^>]*>/gi, "")
    .trim()
    .slice(0, 2500);

  const q = (idx: number) => params.questions[idx];
  const answerOf = (idx: number) => {
    const item = q(idx);
    if (!item) return "";
    return item.options[item.correctIndex] || "";
  };

  return {
    page_title: (params.pageTitle || "Book page").trim().slice(0, 120),
    page_text: cleanPageText,
    q1: (q(0)?.question || "").slice(0, 280),
    a1: answerOf(0).slice(0, 180),
    line1: (q(0)?.sourceLine || "").slice(0, 280),
    q2: (q(1)?.question || "").slice(0, 280),
    a2: answerOf(1).slice(0, 180),
    line2: (q(1)?.sourceLine || "").slice(0, 280),
    q3: (q(2)?.question || "").slice(0, 280),
    a3: answerOf(2).slice(0, 180),
    line3: (q(2)?.sourceLine || "").slice(0, 280),
    language_name: mapLanguageIdToVoiceAgentName(params.languageId),
    kid_mode: params.kidMode ? "true" : "false",
  };
}

export type VoiceAgentFailureReason =
  | "auth"
  | "not_found"
  | "no_version"
  | "rate_limited"
  | "upstream";

export function classifyVoiceAgentFailureReason(
  status: number,
  bodySnippet: string
): VoiceAgentFailureReason {
  const lower = (bodySnippet || "").toLowerCase();
  if (status === 401 || status === 403) return "auth";
  if (status === 429) return "rate_limited";
  if (/version|commit|deploy/.test(lower)) return "no_version";
  if (status === 404) return "not_found";
  return "upstream";
}

export function friendlyVoiceAgentReason(reason: VoiceAgentFailureReason): string {
  switch (reason) {
    case "auth":
      return "Reading Buddy key was rejected (auth). Check the Voice Agents workspace API key.";
    case "not_found":
      return "Reading Buddy agent ID was not found (not_found). Verify org, workspace, and app IDs.";
    case "no_version":
      return "Reading Buddy has no committed version yet (no_version). Commit a version in the dashboard.";
    case "rate_limited":
      return "Reading Buddy is resting today (rate_limited). Try Page Talk.";
    default:
      return "Reading Buddy could not connect right now (upstream). Try Page Talk.";
  }
}
