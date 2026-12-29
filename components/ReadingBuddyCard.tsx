"use client";

import { useEffect, useRef, useState } from "react";
import {
  AgentState,
  BrowserAudioInterface,
  ConversationAgent,
  InteractionType,
  type InteractionConfig,
  type Role,
} from "@sarvam/voice-agents-sdk/browser";
import {
  buildReadingBuddyVariables,
  formatRedactedBuddyTelemetry,
  mapLanguageIdToVoiceAgentName,
  VOICE_AGENT_MAX_DURATION_SEC,
  type ReadingBuddyQuizItem,
} from "@/lib/voice-agent";
import { CloseIcon, MicIcon, PhoneOffIcon } from "./Icons";

interface TranscriptEntry {
  id: string;
  role: `${Role}`;
  content: string;
}

export interface ReadingBuddyStatusConfig {
  configured: boolean;
  orgId: string;
  workspaceId: string;
  appId: string;
  maxDurationSec: number;
}

function formatCountdown(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export const READING_BUDDY_CONNECT_TIMEOUT_MS = 15_000;

export function ReadingBuddyCard({
  config,
  pageTitle,
  pageText,
  questions,
  languageId,
  kidMode,
  disabledOffline = false,
  showDevTools = false,
  onStatusChange,
  onStartQuiz,
  onOpenPageTalk,
  onCallEnded,
  onClose,
}: {
  config: ReadingBuddyStatusConfig;
  pageTitle: string;
  pageText: string;
  questions: ReadingBuddyQuizItem[];
  languageId: string;
  kidMode: boolean;
  disabledOffline?: boolean;
  showDevTools?: boolean;
  onStatusChange?: (status: "idle" | "connecting" | "active" | "error") => void;
  onStartQuiz?: () => void;
  onOpenPageTalk: () => void;
  onCallEnded: (summary: { questionsAnswered: number; durationSec: number }) => void;
  onClose: () => void;
}) {
  const [callState, setCallState] = useState<AgentState>(AgentState.IDLE);
  const [muted, setMuted] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [remainingSec, setRemainingSec] = useState(
    config.maxDurationSec || VOICE_AGENT_MAX_DURATION_SEC
  );
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [limitHit, setLimitHit] = useState(false);
  const [starting, setStarting] = useState(false);
  const [micPrompting, setMicPrompting] = useState(false);
  const [devLogs, setDevLogs] = useState<string[]>([]);

  const agentRef = useRef<ConversationAgent | null>(null);
  const timerRef = useRef<number | null>(null);
  const connectTimeoutRef = useRef<number | null>(null);
  const connectedRef = useRef(false);
  const hasConnectedRef = useRef(false);
  const startedAtRef = useRef<number>(0);
  const userTurnsRef = useRef<number>(0);
  const endedReportedRef = useRef(false);
  const stepRef = useRef<"idle" | "signed_url" | "mic" | "worklet" | "websocket">("idle");

  function pushRedactedLog(stage: string, code: string) {
    const duration = startedAtRef.current > 0 ? Date.now() - startedAtRef.current : 0;
    const line = formatRedactedBuddyTelemetry({ stage, duration, code });
    console.warn("[reading-buddy]", line);
    setDevLogs((prev) => [...prev.slice(-11), `${new Date().toLocaleTimeString()} ${line}`]);
  }

  function clearConnectTimeout() {
    if (connectTimeoutRef.current !== null) {
      window.clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
  }

  async function stopCall(reportResult = true) {
    clearConnectTimeout();
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const active = agentRef.current;
    agentRef.current = null;
    if (active) {
      try {
        await active.stop();
      } catch {
        // ignore teardown errors
      }
    }
    const wasConnected = hasConnectedRef.current;
    connectedRef.current = false;
    hasConnectedRef.current = false;
    stepRef.current = "idle";
    setMicPrompting(false);
    setCallState(AgentState.IDLE);
    setAudioLevel(0);
    setMuted(false);
    onStatusChange?.("idle");

    if (startedAtRef.current > 0 && !endedReportedRef.current) {
      endedReportedRef.current = true;
      const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      const questionsAnswered = Math.min(3, Math.max(0, userTurnsRef.current));
      if (reportResult && wasConnected) {
        pushRedactedLog("completed", "call_ended");
        startedAtRef.current = 0;
        onCallEnded({ questionsAnswered, durationSec });
      } else {
        pushRedactedLog("websocket", "early_disconnect");
        startedAtRef.current = 0;
      }
    }
  }

  useEffect(() => {
    const onBeforeUnload = () => {
      void stopCall(false);
    };
    window.addEventListener("pagehide", onBeforeUnload);
    return () => {
      window.removeEventListener("pagehide", onBeforeUnload);
      void stopCall(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startCall() {
    if (disabledOffline) {
      setError("Needs internet to start a live Reading Buddy call.");
      return;
    }
    if (questions.length === 0) {
      setError("Take the quiz first, then Reading Buddy asks you the same 3 questions.");
      return;
    }
    setError(null);
    setLimitHit(false);
    setTranscripts([]);
    setDevLogs([]);
    setStarting(true);
    setMicPrompting(true);
    connectedRef.current = false;
    hasConnectedRef.current = false;
    endedReportedRef.current = false;
    userTurnsRef.current = 0;
    const maxSec = config.maxDurationSec || VOICE_AGENT_MAX_DURATION_SEC;
    setRemainingSec(maxSec);

    let micState = "unknown";
    try {
      if (navigator.permissions?.query) {
        const perm = await navigator.permissions.query({
          name: "microphone" as PermissionName,
        });
        micState = perm.state;
      }
    } catch {
      micState = "unknown";
    }
    pushRedactedLog("mic", `mic_permission=${micState}`);
    if (micState === "denied") {
      stepRef.current = "mic";
      pushRedactedLog("mic", "permission_denied");
      onStatusChange?.("error");
      setMicPrompting(false);
      setStarting(false);
      setError("Microphone is off. Allow it in your browser and try again.");
      return;
    }

    stepRef.current = "signed_url";
    onStatusChange?.("connecting");
    let agent: ConversationAgent | null = null;
    try {
      const langName = mapLanguageIdToVoiceAgentName(
        languageId
      ) as InteractionConfig["initial_language_name"];
      const variables = buildReadingBuddyVariables({
        pageTitle,
        pageText,
        questions,
        languageId,
        kidMode,
      });

      const audioInterface = new BrowserAudioInterface(16000);
      agent = new ConversationAgent({
        // Leave apiKey empty so `/api/voice-agent/` proxy injects the server key
        apiKey: "",
        baseUrl: "/api/voice-agent/",
        audioInterface,
        config: {
          org_id: config.orgId,
          workspace_id: config.workspaceId,
          app_id: config.appId,
          interaction_type: InteractionType.CALL,
          user_identifier: `sutradhar_${Date.now()}`,
          user_identifier_type: "custom",
          input_sample_rate: 16000,
          output_sample_rate: 22050,
          initial_language_name: langName,
          agent_variables: variables,
        },
        stateCallback: (next) => {
          pushRedactedLog(stepRef.current, `state_${next}`);
          setCallState(next);
          if (
            next === AgentState.CONNECTED ||
            next === AgentState.LISTENING ||
            next === AgentState.SPEAKING
          ) {
            connectedRef.current = true;
            hasConnectedRef.current = true;
            setMicPrompting(false);
            clearConnectTimeout();
            onStatusChange?.("active");
          } else if (next === AgentState.ERROR) {
            clearConnectTimeout();
            setMicPrompting(false);
            onStatusChange?.("error");
            pushRedactedLog(stepRef.current, "agent_state_error");
            setError(
              micState === "denied"
                ? "Microphone is off. Allow it in your browser and try again."
                : "Reading Buddy couldn't connect. Try again or use Quiz me."
            );
            void stopCall(false);
          }
        },
        telemetryCallback: (evt) => {
          const props = (evt.properties || {}) as Record<string, unknown>;
          if (evt.name === "signed_url_requested" || evt.name === "signed_url_failed") {
            stepRef.current = "signed_url";
          } else if (evt.name === "signed_url_received") {
            stepRef.current = "mic";
          } else if (evt.name === "ws_connecting" || evt.name === "ws_connected" || evt.name === "ws_error" || evt.name === "ws_disconnected") {
            stepRef.current = "websocket";
          }
          if (
            evt.name === "ws_disconnected" ||
            evt.name === "ws_error" ||
            evt.name === "session_ended" ||
            evt.name.includes("error") ||
            evt.name.includes("fail")
          ) {
            // Redact SDK telemetry strictly to stage, duration, and short code (never raw props)
            const code =
              props.code !== undefined
                ? `ws_code=${String(props.code)}`
                : evt.name;
            pushRedactedLog(stepRef.current, code);
            if (evt.name === "ws_disconnected" && !connectedRef.current) {
              clearConnectTimeout();
              setMicPrompting(false);
              onStatusChange?.("error");
              setError(
                micState === "denied"
                  ? "Microphone is off. Allow it in your browser and try again."
                  : "Reading Buddy couldn't connect. Try again or use Quiz me."
              );
              void stopCall(false);
            }
          }
        },
        audioLevelCallback: (level) => {
          setAudioLevel(Math.min(1, Math.max(0, level.rms * 3.5)));
        },
        transcriptCallback: async (msg) => {
          const content = (msg.content || "").trim();
          if (!content) return;
          if (msg.role === "user") userTurnsRef.current += 1;
          setTranscripts((prev) => [
            ...prev.slice(-11),
            {
              id: `${Date.now()}_${prev.length}`,
              role: msg.role,
              content,
            },
          ]);
        },
        endCallback: async () => {
          void stopCall(true);
        },
      });

      agentRef.current = agent;
      startedAtRef.current = Date.now();

      connectTimeoutRef.current = window.setTimeout(() => {
        if (!connectedRef.current) {
          pushRedactedLog(stepRef.current, "connect_timeout");
          setError("Reading Buddy couldn't connect. Try again or use Quiz me.");
          void stopCall(false);
        }
      }, READING_BUDDY_CONNECT_TIMEOUT_MS);

      await agent.start();

      timerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAtRef.current) / 1000);
        const left = maxSec - elapsed;
        setRemainingSec(Math.max(0, left));
        if (left <= 0) {
          void stopCall(true);
        }
      }, 500);
    } catch (err) {
      clearConnectTimeout();
      setMicPrompting(false);
      const errName = err instanceof Error ? err.name : typeof err;
      const msg = err instanceof Error ? err.message : String(err);
      const inferredStep = /worklet|addModule|AudioWorklet/i.test(msg)
        ? "worklet"
        : errName === "NotAllowedError" ||
            errName === "PermissionDeniedError" ||
            errName === "NotFoundError" ||
            errName === "NotReadableError" ||
            errName === "OverconstrainedError" ||
            /permission|denied|microphone|getUserMedia/i.test(msg)
          ? "mic"
          : /signed|url|401|403|404|502|auth|no_version/i.test(msg)
            ? "signed_url"
            : stepRef.current;
      stepRef.current = inferredStep;
      const reasonMatch = msg.match(/"reason"\s*:\s*"([a-z_]+)"/i);
      const reason = reasonMatch?.[1] || "upstream";
      onStatusChange?.("error");
      pushRedactedLog(inferredStep, reason);
      if (
        errName === "NotAllowedError" ||
        errName === "PermissionDeniedError" ||
        errName === "NotFoundError" ||
        errName === "NotReadableError" ||
        errName === "OverconstrainedError" ||
        /permission|denied|microphone/i.test(msg)
      ) {
        setError("Microphone is off. Allow it in your browser and try again.");
      } else if (reason === "rate_limited" || /429|resting/i.test(msg)) {
        setLimitHit(true);
        setError("Reading Buddy is resting today. Try Listen or Quiz me.");
      } else {
        setError("Reading Buddy couldn't connect. Try again or use Quiz me.");
      }
      if (agent) {
        try {
          await agent.stop();
        } catch {
          // ignore cleanup failure
        }
      }
      agentRef.current = null;
      startedAtRef.current = 0;
      setCallState(AgentState.IDLE);
    } finally {
      setStarting(false);
    }
  }

  function toggleMute() {
    const active = agentRef.current;
    if (!active) return;
    if (muted) {
      active.unmute();
      setMuted(false);
    } else {
      active.mute();
      setMuted(true);
    }
  }

  const isActive =
    callState === AgentState.CONNECTING ||
    callState === AgentState.CONNECTED ||
    callState === AgentState.LISTENING ||
    callState === AgentState.SPEAKING;

  const stateLabel =
    micPrompting && callState === AgentState.IDLE
      ? "Allow the microphone to talk"
      : callState === AgentState.CONNECTING
        ? micPrompting
          ? "Connecting… (Allow the microphone to talk)"
          : "Connecting"
        : callState === AgentState.SPEAKING
          ? "Speaking"
          : callState === AgentState.LISTENING || callState === AgentState.CONNECTED
            ? "Listening"
            : starting
              ? "Allow the microphone to talk"
              : "Ready";

  return (
    <section
      aria-label="Reading Buddy voice call"
      className="paper-card animate-stage-enter max-w-full space-y-3 overflow-hidden break-words rounded-[16px] border border-[var(--neel-border)] bg-[var(--neel-soft)]/35 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
            Reading Buddy
          </h3>
          <p className="text-xs text-[var(--ink-secondary)]">
            {showDevTools
              ? "Live voice quiz via Sarvam Voice Agents (Web SDK). Max 3 minutes. No audio is saved."
              : "3-minute voice quiz on this page. No audio is saved."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void stopCall(isActive).finally(onClose);
          }}
          aria-label="Close Reading Buddy"
          className="cursor-pointer rounded-full p-1 text-[var(--ink-secondary)] hover:bg-[var(--surface-panel)]"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>

      {!isActive && !starting ? (
        <div className="space-y-2.5">
          {questions.length === 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
              <span>Take the quiz first, then Reading Buddy asks you the same 3 questions.</span>
              {onStartQuiz && (
                <button
                  type="button"
                  onClick={onStartQuiz}
                  className="btn-sutra-secondary min-h-[34px] cursor-pointer rounded-full px-3 text-[11px] font-semibold"
                >
                  Quiz me
                </button>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabledOffline || questions.length === 0}
              onClick={() => void startCall()}
              className="btn-sutra-primary inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-55"
            >
              <MicIcon className="h-3.5 w-3.5" />
              <span>{disabledOffline ? "Needs internet" : "Start voice call"}</span>
            </button>
            <span className="text-[11px] text-[var(--ink-muted)]">
              Language: {mapLanguageIdToVoiceAgentName(languageId)}
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] p-3">
            <div className="flex min-w-0 items-center gap-3">
              <div
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--neel-soft)] text-[var(--neel-text)] transition-transform duration-100"
                style={{
                  transform: `scale(${1 + audioLevel * 0.28})`,
                  boxShadow:
                    audioLevel > 0.08
                      ? `0 0 0 ${Math.round(4 + audioLevel * 8)}px rgba(66,80,213,0.18)`
                      : "none",
                }}
              >
                <MicIcon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--ink-primary)]" aria-live="polite">
                  {stateLabel}
                </p>
                <p className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                  {formatCountdown(remainingSec)} left
                </p>
              </div>
            </div>

            <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">
              <button
                type="button"
                disabled={!isActive}
                onClick={toggleMute}
                aria-pressed={muted}
                className="btn-sutra-secondary min-h-[36px] flex-1 cursor-pointer rounded-full px-3 text-xs font-medium disabled:opacity-50 sm:flex-initial"
              >
                {muted ? "Unmute" : "Mute"}
              </button>
              <button
                type="button"
                onClick={() => void stopCall(true)}
                className="inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#b81514] px-3.5 text-xs font-medium text-white sm:flex-initial"
              >
                <PhoneOffIcon className="h-3.5 w-3.5" />
                <span>End</span>
              </button>
            </div>
          </div>

          {transcripts.length > 0 && (
            <div className="max-h-40 space-y-1.5 overflow-x-hidden overflow-y-auto break-words rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] p-2.5 text-xs">
              {transcripts.map((t) => (
                <p key={t.id} className="leading-relaxed text-[var(--ink-primary)]">
                  <span className="font-semibold text-[var(--neel-text)]">
                    {t.role === "user" ? "You: " : "Buddy: "}
                  </span>
                  <span>{t.content}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--kumkum-border)] bg-[var(--kumkum-soft)] px-3 py-2 text-xs text-[var(--kumkum-text)]"
        >
          <span>{error}</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {onStartQuiz && (
              <button
                type="button"
                onClick={onStartQuiz}
                className="btn-sutra-secondary min-h-[32px] cursor-pointer rounded-full px-3 text-[11px] font-semibold"
              >
                Quiz me
              </button>
            )}
            {limitHit && (
              <button
                type="button"
                onClick={onOpenPageTalk}
                className="btn-sutra-secondary min-h-[32px] cursor-pointer rounded-full px-3 text-[11px] font-semibold"
              >
                Open Page Talk
              </button>
            )}
          </div>
        </div>
      )}

      {showDevTools && devLogs.length > 0 && (
        <details className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] p-2.5 text-[10px] text-[var(--ink-secondary)]">
          <summary className="cursor-pointer font-medium">Reading Buddy SDK log ({devLogs.length})</summary>
          <pre className="mt-1.5 max-h-28 overflow-auto whitespace-pre-wrap font-mono-data">{devLogs.join("\n")}</pre>
        </details>
      )}
    </section>
  );
}
