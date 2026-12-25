"use client";

import { CheckIcon, CopyIcon, PlayIcon } from "./Icons";
import type {
  EvaluationResult,
  PersonaId,
  PersonaThemeTokens,
  RoutingDecision,
  TurnLatencyStats,
  VisionStatus,
} from "@/lib/types";

export interface MessageItem {
  id: string;
  interactionId: string;
  role: "user" | "assistant";
  text: string;
  personaId: PersonaId;
  personaLabel: string;
  personaVersion: string;
  languageId: string;
  languageLabel: string;
  voicePreset?: string;
  theme: PersonaThemeTokens;
  routing?: RoutingDecision;
  visualContextUsed?: boolean;
  visionStatus?: VisionStatus;
  stats?: TurnLatencyStats;
  evaluation?: EvaluationResult | null;
}

const QUICK_SWITCH_PROMPTS = [
  "Explain the same thing more simply in Telugu.",
  "Tell me about this like a story in Hindi.",
  "Give the detailed expert view in Tamil.",
];

export function MessageList({
  messages,
  streamingText,
  activeTheme,
  activeLabel,
  copiedId,
  isBusy,
  onCopy,
  onSpeak,
  onQuickSwitch,
  endRef,
}: {
  messages: MessageItem[];
  streamingText: string;
  activeTheme: PersonaThemeTokens;
  activeLabel: string;
  copiedId: string | null;
  isBusy: boolean;
  onCopy: (id: string, text: string) => void;
  onSpeak: (item: MessageItem) => void;
  onQuickSwitch: (prompt: string) => void;
  endRef: React.RefObject<HTMLDivElement | null>;
}) {
  if (messages.length === 0 && !streamingText) return null;

  return (
    <div className="space-y-4">
      {messages.map((msg) =>
        msg.role === "user" ? (
          <div
            key={msg.id}
            className="ml-auto max-w-[78ch] rounded-[14px] border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-4 py-3 text-sm text-[var(--ink-primary)]"
          >
            <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
          </div>
        ) : (
          <article
            key={msg.id}
            className="persona-response-surface rounded-[16px] border bg-white transition-colors duration-200"
            data-font-scale={msg.theme.fontScale}
            data-density={msg.theme.spacingDensity}
            data-contrast={msg.theme.contrastMode}
            style={{ borderColor: msg.theme.accentBorder }}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold" style={{ color: msg.theme.accentColor }}>
                  {msg.personaLabel}
                </span>
                <span className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                  v{msg.personaVersion} · {msg.languageLabel}
                  {msg.voicePreset ? ` · ${msg.voicePreset}` : ""}
                </span>
                {msg.routing && (
                  <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] text-[var(--ink-secondary)]">
                    {msg.routing.source.replace(/_/g, " ")}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onCopy(msg.id, msg.text)}
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                >
                  {copiedId === msg.id ? (
                    <CheckIcon className="h-3 w-3 text-emerald-700" />
                  ) : (
                    <CopyIcon className="h-3 w-3" />
                  )}
                  <span>{copiedId === msg.id ? "Copied" : "Copy"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSpeak(msg)}
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90"
                  style={{ backgroundColor: msg.theme.accentColor }}
                >
                  <PlayIcon className="h-2.5 w-2.5" />
                  <span>Speak</span>
                </button>
              </div>
            </div>

            <p className="max-w-[70ch] whitespace-pre-wrap">{msg.text}</p>
          </article>
        )
      )}

      {streamingText && (
        <article
          className="persona-response-surface rounded-[16px] border bg-white"
          data-font-scale={activeTheme.fontScale}
          data-density={activeTheme.spacingDensity}
          data-contrast={activeTheme.contrastMode}
          style={{ borderColor: activeTheme.accentBorder }}
        >
          <p className="mb-2 text-xs font-semibold" style={{ color: activeTheme.accentColor }}>
            {activeLabel} (streaming...)
          </p>
          <p className="max-w-[70ch] whitespace-pre-wrap">
            {streamingText}
            <span
              className="streaming-caret"
              style={{ backgroundColor: activeTheme.accentColor }}
            />
          </p>
        </article>
      )}

      <div ref={endRef} />

      {messages.length > 0 && !isBusy && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-[var(--ink-muted)]">Quick switch:</span>
          {QUICK_SWITCH_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onQuickSwitch(prompt)}
              className="min-h-[38px] cursor-pointer rounded-full border border-[var(--border-hairline)] bg-white px-3.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--sarvam-blue)] hover:text-[var(--sarvam-blue)] active:scale-[0.98] sm:min-h-[32px]"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
