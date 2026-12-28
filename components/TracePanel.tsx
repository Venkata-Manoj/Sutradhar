"use client";

import { useState } from "react";
import { ChevronDownIcon } from "./Icons";
import type {
  EvaluationResult,
  RoutingDecision,
  TurnLatencyStats,
  VisionStatus,
} from "@/lib/types";

export interface TracePanelProps {
  sessionId?: string;
  turnCount?: number;
  interactionId?: string;
  routing: RoutingDecision | null;
  activeLanguageLabel?: string;
  voicePreset?: string;
  modelName?: string;
  apiStatus: "idle" | "ingesting" | "generating" | "ok" | "partial_fallback" | "error";
  visualContextUsed: boolean;
  visionStatus: VisionStatus;
  visionCached: boolean;
  untrustedWarning: boolean;
  visionUncertainty: string[];
  stats: TurnLatencyStats | null;
  ttsStatus: string;
  sttLatencyMs?: number | null;
  translateLatencyMs?: number | null;
  voiceAgentStatus?: "idle" | "connecting" | "active" | "error";
  evaluation: EvaluationResult | null;
}

const SOURCE_LABELS: Record<string, string> = {
  user_lock: "User lock / manual override",
  explicit_request: "Explicit style request",
  session_rule: "Deterministic session rule",
  prism_auto: "Sarvam Prism auto-routing",
  default_fallback: "Default persona",
};

export function TracePanel({
  sessionId,
  turnCount,
  interactionId,
  routing,
  activeLanguageLabel,
  voicePreset,
  modelName,
  apiStatus,
  visualContextUsed,
  visionStatus,
  visionCached,
  untrustedWarning,
  visionUncertainty,
  stats,
  ttsStatus,
  sttLatencyMs,
  translateLatencyMs,
  voiceAgentStatus = "idle",
  evaluation,
}: TracePanelProps) {
  const [open, setOpen] = useState(false);

  const statusLabel =
    apiStatus === "ok"
      ? "OK"
      : apiStatus === "partial_fallback"
        ? "Fallback active"
        : apiStatus === "error"
          ? "Error"
          : apiStatus === "ingesting"
            ? "Processing image"
            : apiStatus === "generating"
              ? "Streaming"
              : "Idle";

  return (
    <section className="paper-card overflow-hidden rounded-[14px] border border-[var(--border-hairline)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="tap-target flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-subtle)]/60 sm:px-5"
      >
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="font-semibold text-[var(--ink-primary)]">
            Developer / Trace Panel
          </span>
          {routing && (
            <span className="font-mono-data rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] text-[var(--ink-secondary)]">
              {routing.label} v{routing.version} · {routing.source}
            </span>
          )}
          {stats?.ttftMs ? (
            <span className="font-mono-data text-[11px] text-[var(--ink-muted)]">
              TTFT {stats.ttftMs}ms
            </span>
          ) : null}
          {evaluation?.status === "completed" && (
            <span
              className={`font-mono-data rounded-full px-2 py-0.5 text-[11px] ${
                evaluation.flagged
                  ? "border border-[var(--kumkum-border)] bg-[var(--kumkum-soft)] text-[var(--kumkum-text)]"
                  : "border border-[var(--leaf-border)] bg-[var(--leaf-soft)] text-[var(--leaf-text)]"
              }`}
            >
              Prism eval: {evaluation.flagged ? `${evaluation.flags.length} flag` : "clear"}
            </span>
          )}
          {evaluation?.status === "pending" && (
            <span className="font-mono-data text-[11px] text-[var(--ink-muted)]">
              eval running…
            </span>
          )}
        </div>
        <ChevronDownIcon
          className={`h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="space-y-4 border-t border-[var(--border-hairline)] px-5 py-4 text-xs">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <p className="font-semibold text-[var(--ink-secondary)]">Active Voice</p>
              <p className="font-mono-data text-[var(--ink-primary)]">
                {routing ? `${routing.label} (${routing.personaId})` : "None yet"}
              </p>
              <p className="text-[11px] text-[var(--ink-muted)]">
                {routing ? `Config v${routing.version}` : "N/A"}
                {activeLanguageLabel ? ` · ${activeLanguageLabel}` : ""}
                {voicePreset ? ` · ${voicePreset}` : ""}
              </p>
            </div>

            <div className="space-y-1">
              <p className="font-semibold text-[var(--ink-secondary)]">Routing Decision</p>
              <p className="text-[var(--ink-primary)]">
                {routing ? SOURCE_LABELS[routing.source] ?? routing.source : "N/A"}
              </p>
              <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
                {routing?.reason || "Submit a question or upload to see routing details."}
              </p>
              {routing?.switchBlockedReason && (
                <p className="font-mono-data text-[11px] text-amber-800">
                  guard: {routing.switchBlockedReason}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <p className="font-semibold text-[var(--ink-secondary)]">Vision &amp; API Status</p>
              <p className="font-mono-data text-[var(--ink-primary)]">
                Vision: {visualContextUsed ? `used (${visionStatus}${visionCached ? ", cached" : ""})` : "not used"}
              </p>
              <p className="text-[11px] text-[var(--ink-muted)]">
                {modelName || "sarvam-105b-conversations"} · {statusLabel} · TTS: {ttsStatus}
              </p>
              {untrustedWarning && (
                <p className="text-[11px] font-medium text-amber-900">
                  Prompt-injection pattern fenced as untrusted data.
                </p>
              )}
            </div>

            <div className="space-y-1">
              <p className="font-semibold text-[var(--ink-secondary)]">Measured Latency</p>
              <dl className="font-mono-data space-y-0.5 text-[11px] text-[var(--ink-primary)]">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Ingest</dt>
                  <dd>{stats?.ingestMs !== undefined ? `${stats.ingestMs} ms` : "N/A"}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">First text token</dt>
                  <dd>{stats?.ttftMs !== undefined ? `${stats.ttftMs} ms` : "N/A"}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">First audio</dt>
                  <dd>{stats?.ttsFirstAudioMs !== undefined ? `${stats.ttsFirstAudioMs} ms` : "N/A"}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Total text</dt>
                  <dd>{stats?.totalMs !== undefined ? `${stats.totalMs} ms` : "N/A"}</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-[11px]">
            <p className="mb-1.5 font-semibold text-[var(--ink-secondary)]">
              Sarvam Products Active
            </p>
            <div className="flex flex-wrap gap-1.5 font-mono-data text-[10px]">
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2 py-0.5 text-[var(--ink-primary)]">
                Document AI ({visualContextUsed ? visionStatus : "standby"})
              </span>
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2 py-0.5 text-[var(--ink-primary)]">
                Prism ({evaluation?.status === "completed" ? `${evaluation.latencyMs}ms` : routing?.source === "prism_auto" ? "routed" : "standby"})
              </span>
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2 py-0.5 text-[var(--ink-primary)]">
                Sarvam 105B ({modelName || "sarvam-105b-conversations"})
              </span>
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2 py-0.5 text-[var(--ink-primary)]">
                Bulbul (bulbul:v4-pro · {ttsStatus})
              </span>
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2 py-0.5 text-[var(--ink-primary)]">
                Saaras (saaras:v4 · {typeof sttLatencyMs === "number" ? `${sttLatencyMs}ms` : "standby"})
              </span>
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2 py-0.5 text-[var(--ink-primary)]">
                Mayura (mayura:v1 · {typeof translateLatencyMs === "number" ? `${translateLatencyMs}ms` : "standby"})
              </span>
              {voiceAgentStatus !== "idle" && (
                <span className="rounded-full border border-[var(--neel-border)] bg-[var(--neel-soft)] px-2 py-0.5 text-[var(--neel-text)]">
                  Voice Agents (Reading Buddy · {voiceAgentStatus})
                </span>
              )}
            </div>
          </div>

          {visionUncertainty.length > 0 && (
            <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/60 px-3 py-2 text-[11px] text-[var(--ink-secondary)]">
              <span className="font-semibold text-[var(--ink-primary)]">Vision scope note: </span>
              {visionUncertainty[0]}
            </div>
          )}

          {/* Async Prism Evaluation Block */}
          <div className="border-t border-[var(--border-hairline)] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[var(--ink-secondary)]">
                Async Evaluation (non-blocking)
              </span>
              <span className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                {sessionId ? `session ${sessionId}` : "bounded memory"}
                {typeof turnCount === "number" ? ` · ${turnCount} ${turnCount === 1 ? "turn" : "turns"}` : ""}
                {interactionId ? ` · id: ${interactionId}` : ""}
                {evaluation?.personaConfigVersion ? ` · config v${evaluation.personaConfigVersion}` : ""}
                {evaluation?.source ? ` · source: ${evaluation.source}` : ""}
                {evaluation?.latencyMs !== undefined ? ` · ${evaluation.latencyMs}ms` : ""}
              </span>
            </div>

            {!evaluation && (
              <p className="mt-1.5 text-[11px] text-[var(--ink-muted)]">
                Evaluation runs after the response completes and never blocks streaming or audio.
              </p>
            )}

            {evaluation?.status === "pending" && (
              <p className="mt-1.5 text-[11px] text-[var(--ink-secondary)]">
                Running Sarvam Prism check outside the main response path...
              </p>
            )}

            {evaluation?.status === "completed" && (
              <div className="mt-2 space-y-2">
                <div className="grid gap-2 sm:grid-cols-4">
                  <div className="rounded-[8px] bg-[var(--surface-subtle)]/70 px-3 py-2">
                    <p className="text-[10px] text-[var(--ink-muted)]">Persona consistency</p>
                    <p className="font-mono-data mt-0.5 font-semibold text-[var(--ink-primary)]">
                      {evaluation.personaConsistency
                        ? `${evaluation.personaConsistency.score.toFixed(2)} / ${evaluation.personaConsistency.maxScore}`
                        : "N/A"}
                    </p>
                  </div>
                  <div className="rounded-[8px] bg-[var(--surface-subtle)]/70 px-3 py-2">
                    <p className="text-[10px] text-[var(--ink-muted)]">Tone adherence</p>
                    <p className="font-mono-data mt-0.5 font-semibold text-[var(--ink-primary)]">
                      {typeof evaluation.toneAdherence === "number"
                        ? `${(evaluation.toneAdherence * 100).toFixed(0)}%`
                        : "N/A"}
                    </p>
                  </div>
                  <div className="rounded-[8px] bg-[var(--surface-subtle)]/70 px-3 py-2">
                    <p className="text-[10px] text-[var(--ink-muted)]">Instruction adherence</p>
                    <p className="font-mono-data mt-0.5 font-semibold text-[var(--ink-primary)]">
                      {typeof evaluation.instructionAdherence === "number"
                        ? `${(evaluation.instructionAdherence * 100).toFixed(0)}%`
                        : "N/A"}
                    </p>
                  </div>
                  <div className="rounded-[8px] bg-[var(--surface-subtle)]/70 px-3 py-2">
                    <p className="text-[10px] text-[var(--ink-muted)]">Safety concern risk</p>
                    <p className="font-mono-data mt-0.5 font-semibold text-[var(--ink-primary)]">
                      {typeof evaluation.safetyConcern === "number"
                        ? `${(evaluation.safetyConcern * 100).toFixed(0)}%`
                        : "N/A"}
                    </p>
                  </div>
                </div>

                {evaluation.flags.length > 0 && (
                  <p className="font-mono-data text-[11px] text-amber-900">
                    Flags: {evaluation.flags.join(", ")}
                  </p>
                )}

                <p className="text-[11px] text-[var(--ink-muted)]">{evaluation.note}</p>
              </div>
            )}

            {(evaluation?.status === "unavailable" || evaluation?.status === "error") && (
              <p className="mt-1.5 text-[11px] text-amber-900">{evaluation.note}</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
