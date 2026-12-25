"use client";

import { CheckIcon, CopyIcon, PlayIcon } from "./Icons";
import { PERSONAS_BY_ID } from "@/lib/personas-meta";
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
  "Give the detailed scholar view in Tamil.",
];

function splitIntoSentences(text: string): string[] {
  const parts = text.split(/(?<=[.!?।])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  return parts.length > 0 ? parts : [text];
}

export function MessageList({
  messages,
  streamingText,
  isGenerating,
  isIngesting,
  activeTheme,
  activeLabel,
  copiedId,
  isBusy,
  canHighlightSource,
  onCopy,
  onSpeak,
  onQuickSwitch,
  onHighlightSentence,
  endRef,
}: {
  messages: MessageItem[];
  streamingText: string;
  isGenerating: boolean;
  isIngesting: boolean;
  activeTheme: PersonaThemeTokens;
  activeLabel: string;
  copiedId: string | null;
  isBusy: boolean;
  canHighlightSource: boolean;
  onCopy: (id: string, text: string) => void;
  onSpeak: (item: MessageItem) => void;
  onQuickSwitch: (prompt: string) => void;
  onHighlightSentence?: (sentence: string) => void;
  endRef: React.RefObject<HTMLDivElement | null>;
}) {
  if (messages.length === 0 && !streamingText && !isGenerating && !isIngesting) return null;

  return (
    <div className="space-y-4">
      {isIngesting && (
        <div
          className="paper-card rounded-[14px] border border-[var(--border-hairline)] p-4"
          aria-label="Reading the inscription"
        >
          <p className="mb-2 text-xs font-medium text-[var(--ink-secondary)]">
            Reading the inscription…
          </p>
          <div className="space-y-2">
            <div className="h-3 w-3/4 animate-pulse rounded bg-[var(--surface-subtle)]" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-[var(--surface-subtle)]" />
          </div>
        </div>
      )}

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
            className="paper-card persona-response-surface rounded-[16px] border transition-colors duration-200"
            data-font-scale={msg.theme.fontScale}
            data-density={msg.theme.spacingDensity}
            data-contrast={msg.theme.contrastMode}
            style={{ borderColor: msg.theme.accentBorder }}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span data-persona={msg.personaId} className="persona-text font-semibold">
                  {msg.personaLabel}
                </span>
                {PERSONAS_BY_ID[msg.personaId]?.nativeName && (
                  <span lang="hi" className="text-[11px] text-[var(--ink-muted)]">
                    {PERSONAS_BY_ID[msg.personaId]?.nativeName}
                  </span>
                )}
                <span className="text-[11px] text-[var(--ink-muted)]">
                  {msg.languageLabel} ·{" "}
                  {PERSONAS_BY_ID[msg.personaId]?.voiceDisplayName ?? "Voice"}
                </span>
                {msg.routing && (
                  <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] text-[var(--ink-secondary)]">
                    {msg.routing.source === "user_lock"
                      ? "Manual"
                      : msg.routing.source === "explicit_request"
                        ? "Requested"
                        : msg.routing.source === "prism_auto"
                          ? "Auto"
                          : "Default"}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onCopy(msg.id, msg.text)}
                  aria-label="Copy answer"
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                >
                  {copiedId === msg.id ? (
                    <CheckIcon className="h-3 w-3 text-[var(--leaf-text)]" />
                  ) : (
                    <CopyIcon className="h-3 w-3" />
                  )}
                  <span>{copiedId === msg.id ? "Copied" : "Copy"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSpeak(msg)}
                  aria-label={`Play answer in ${msg.personaLabel} voice`}
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-[#fcfcfc] hover:opacity-90"
                  style={{ backgroundColor: msg.theme.accentColor }}
                >
                  <PlayIcon className="h-2.5 w-2.5" />
                  <span>Speak</span>
                </button>
              </div>
            </div>

            {canHighlightSource && onHighlightSentence ? (
              <div className="max-w-[70ch] space-y-1">
                {splitIntoSentences(msg.text).map((sentence, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onHighlightSentence(sentence)}
                    title="Tap to highlight the matching line in What I read"
                    className="mr-1 inline cursor-pointer rounded px-0.5 text-left transition-colors hover:bg-[var(--kumkum-soft)] focus:bg-[var(--kumkum-soft)]"
                  >
                    {sentence}
                  </button>
                ))}
                <p className="pt-1.5 text-[11px] text-[var(--ink-muted)]">
                  Tap any sentence to highlight its matching line in What I read.
                </p>
              </div>
            ) : (
              <p className="max-w-[70ch] whitespace-pre-wrap">{msg.text}</p>
            )}
          </article>
        )
      )}

      {isGenerating && !streamingText && (
        <article
          className="paper-card persona-response-surface rounded-[16px] border"
          style={{ borderColor: activeTheme.accentBorder }}
          aria-label="Gathering the threads"
        >
          <p
            data-persona={
              activeTheme.accentColor === "#496d21"
                ? "simple_explainer"
                : activeTheme.accentColor === "#a5460f"
                  ? "storyteller"
                  : "expert_guide"
            }
            className="persona-text mb-3 text-xs font-semibold"
          >
            Gathering the threads…
          </p>
          <div className="space-y-2.5">
            <div className="h-3.5 w-11/12 animate-pulse rounded bg-[var(--surface-subtle)]" />
            <div className="h-3.5 w-4/5 animate-pulse rounded bg-[var(--surface-subtle)]" />
            <div className="h-3.5 w-3/5 animate-pulse rounded bg-[var(--surface-subtle)]" />
          </div>
        </article>
      )}

      {streamingText && (
        <article
          className="paper-card persona-response-surface rounded-[16px] border"
          data-font-scale={activeTheme.fontScale}
          data-density={activeTheme.spacingDensity}
          data-contrast={activeTheme.contrastMode}
          style={{ borderColor: activeTheme.accentBorder }}
        >
          <p
            data-persona={
              activeTheme.accentColor === "#496d21"
                ? "simple_explainer"
                : activeTheme.accentColor === "#a5460f"
                  ? "storyteller"
                  : "expert_guide"
            }
            className="persona-text mb-2 text-xs font-semibold"
          >
            {activeLabel} (narrating…)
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
              className="min-h-[38px] cursor-pointer rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--sarvam-blue)] hover:text-[var(--sarvam-blue)] active:scale-[0.98] sm:min-h-[32px]"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
