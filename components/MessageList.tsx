"use client";

import { useState } from "react";
import type { PageSaysResult } from "@/lib/page-says";
import { getUiStrings, startsWithOffPagePrefix } from "@/lib/ui-strings";
import { getReadingLevelLabel, type ReadingLevel } from "@/lib/reading-level";
import {
  splitReadAlongSentences,
  splitSentenceWords,
  type ReadAlongState,
} from "@/lib/read-along";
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
  role: "user" | "assistant" | "divider";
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
  sourceId?: string;
  sourceTitle?: string;
  sourceThumbUrl?: string | null;
  sourceOcrText?: string;
  readingLevel?: ReadingLevel;
  showCitations?: boolean;
  cachedAudioUrl?: string;
  audioCoverage?: "complete" | "excerpt" | "none";
  stats?: TurnLatencyStats;
  evaluation?: EvaluationResult | null;
}

export function buildSarvamFlowSteps(msg: {
  stats?: TurnLatencyStats;
  routing?: RoutingDecision;
  visualContextUsed?: boolean;
  visionStatus?: VisionStatus;
}): Array<{ name: string; label: string }> {
  const steps: Array<{ name: string; label: string }> = [];
  if (msg.visualContextUsed && msg.visionStatus !== "text_only") {
    if (msg.visionStatus === "cached") {
      steps.push({ name: "Document AI", label: "cached" });
    } else if (typeof msg.stats?.ingestMs === "number" && msg.stats.ingestMs > 0) {
      steps.push({ name: "Document AI", label: `${msg.stats.ingestMs}ms` });
    }
  }
  if (
    typeof msg.stats?.routeMs === "number" &&
    msg.stats.routeMs > 0 &&
    msg.routing?.source === "prism_auto"
  ) {
    steps.push({ name: "Prism", label: `${msg.stats.routeMs}ms` });
  } else if (typeof msg.stats?.routeMs === "number" && msg.stats.routeMs > 0) {
    steps.push({ name: "Prism", label: `${msg.stats.routeMs}ms` });
  }
  if (typeof msg.stats?.totalMs === "number" && msg.stats.totalMs > 0) {
    const ttft =
      typeof msg.stats.ttftMs === "number" && msg.stats.ttftMs > 0
        ? `TTFT ${msg.stats.ttftMs}ms · `
        : "";
    steps.push({ name: "105B", label: `${ttft}${msg.stats.totalMs}ms` });
  }
  if (typeof msg.stats?.ttsFirstAudioMs === "number" && msg.stats.ttsFirstAudioMs > 0) {
    steps.push({ name: "Bulbul", label: `${msg.stats.ttsFirstAudioMs}ms` });
  }
  return steps;
}

const QUICK_SWITCH_PROMPTS = [
  "Explain the same thing more simply in Telugu.",
  "Tell me about this like a story in Hindi.",
  "Give the detailed scholar view in Tamil.",
];

function splitIntoSentences(text: string): string[] {
  return splitReadAlongSentences(text);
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
  showSarvamFlow = false,
  readAlong = null,
  dataSaver = false,
  selectedLanguageId,
  selectedLanguageLabel,
  onRetellInLanguage,
  pageSaysByMsgId,
  pageSaysLoadingId,
  onCheckPageSays,
  sttLatencyMs,
  translateLatencyMs,
  onCopy,
  onSpeak,
  onPlayFromSentence,
  onShare,
  onDownloadAudio,
  onQuizMe,
  onChangeLevel,
  onLookupWord,
  downloadingId,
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
  showSarvamFlow?: boolean;
  readAlong?: ReadAlongState | null;
  dataSaver?: boolean;
  selectedLanguageId?: string;
  selectedLanguageLabel?: string;
  onRetellInLanguage?: (msg: MessageItem, languageId: string) => void;
  pageSaysByMsgId?: Record<string, PageSaysResult>;
  pageSaysLoadingId?: string | null;
  onCheckPageSays?: (msg: MessageItem) => void;
  sttLatencyMs?: number | null;
  translateLatencyMs?: number | null;
  onCopy: (id: string, text: string) => void;
  onSpeak: (item: MessageItem) => void;
  onPlayFromSentence?: (item: MessageItem, sentenceIndex: number) => void;
  onShare?: (item: MessageItem) => void;
  onDownloadAudio?: (item: MessageItem) => void;
  onQuizMe?: () => void;
  onChangeLevel?: (msg: MessageItem, direction: "simpler" | "deeper") => void;
  onLookupWord?: (
    rawText: string,
    rect: { top: number; left: number; bottom: number; width: number },
    contextText: string,
    sourceHash: string,
    sourceTitle: string
  ) => void;
  downloadingId?: string | null;
  onQuickSwitch: (prompt: string) => void;
  onHighlightSentence?: (sentence: string, item?: MessageItem) => void;
  endRef: React.RefObject<HTMLDivElement | null>;
}) {
  const [openPageSaysId, setOpenPageSaysId] = useState<string | null>(null);
  if (messages.length === 0 && !streamingText && !isGenerating && !isIngesting) return null;
  const lastAssistantId = [...messages].reverse().find((m) => m.role === "assistant")?.id;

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
            <div className="skeleton-shimmer h-3 w-3/4 rounded" />
            <div className="skeleton-shimmer h-3 w-1/2 rounded" />
          </div>
        </div>
      )}

      {messages.map((msg) => {
        if (msg.role === "divider") {
          return (
            <div
              key={msg.id}
              className="flex items-center gap-3 py-1 text-xs text-[var(--ink-muted)]"
              role="separator"
            >
              <span className="h-px flex-1 bg-[var(--border-hairline)]" />
              <div className="inline-flex max-w-[85%] items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-rail)] px-3 py-1">
                {msg.sourceThumbUrl && (
                  <img
                    src={msg.sourceThumbUrl}
                    alt={msg.sourceTitle || "Source thumbnail"}
                    width={20}
                    height={20}
                    className="h-5 w-5 rounded object-cover"
                  />
                )}
                <span className="truncate font-medium text-[var(--ink-secondary)]">
                  New source: {msg.sourceTitle || msg.text}
                </span>
              </div>
              <span className="h-px flex-1 bg-[var(--border-hairline)]" />
            </div>
          );
        }

        if (msg.role === "user") {
          return (
            <div
              key={msg.id}
              className="ml-auto max-w-[78ch] rounded-[14px] border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-4 py-3 text-sm text-[var(--ink-primary)]"
            >
              <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
            </div>
          );
        }

        const pMeta = PERSONAS_BY_ID[msg.personaId];
        const msgUi = getUiStrings(msg.languageId);
        const msgLangAttr =
          msg.languageId === "hinglish"
            ? "hi-IN"
            : msg.languageId === "tenglish"
              ? "te-IN"
              : msg.languageId;
        const msgIsIndic = msg.languageId !== "en-IN" && msg.languageId !== "en";
        const canTapSentence = Boolean(msg.sourceOcrText?.trim() || canHighlightSource);
        const shareSnippet = `${msg.personaLabel} (${msg.languageLabel}): ${msg.text.slice(0, 240)}${msg.text.length > 240 ? "…" : ""}`;
        const siteUrl =
          typeof window !== "undefined" ? window.location.origin : "https://sutradhar-alpha.vercel.app";
        const waHref = `https://wa.me/?text=${encodeURIComponent(`${shareSnippet}\n\n${siteUrl}`)}`;

        return (
          <article
            key={msg.id}
            data-sample-source={msg.sourceId || undefined}
            className="paper-card persona-response-surface rounded-[16px] border transition-colors duration-200"
            data-font-scale={msg.theme.fontScale}
            data-density={msg.theme.spacingDensity}
            data-contrast={msg.theme.contrastMode}
            style={{ borderColor: msg.theme.accentBorder }}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
              <div className="flex flex-wrap items-center gap-1.5 text-sm">
                <span data-persona={msg.personaId} className="persona-text font-semibold">
                  {msg.personaLabel}
                </span>
                {pMeta?.nativeName && (
                  <>
                    <span className="text-[var(--ink-muted)]" aria-hidden="true">·</span>
                    <span lang="hi" className="text-sm text-[var(--ink-muted)]">
                      {pMeta.nativeName}
                    </span>
                  </>
                )}
                <span className="text-[var(--ink-muted)]" aria-hidden="true">·</span>
                <span className="text-sm text-[var(--ink-muted)]">
                  {msg.languageLabel}
                </span>
                {pMeta?.voiceDisplayName && (
                  <>
                    <span className="text-[var(--ink-muted)]" aria-hidden="true">·</span>
                    <span className="text-sm text-[var(--ink-muted)]">
                      {pMeta.voiceDisplayName}
                    </span>
                  </>
                )}
                {msg.readingLevel && (
                  <>
                    <span className="text-[var(--ink-muted)]" aria-hidden="true">·</span>
                    <span className="text-sm text-[var(--ink-muted)]">
                      {getReadingLevelLabel(msg.readingLevel)}
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onCopy(msg.id, msg.text)}
                  aria-label="Copy answer"
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-3 py-1.5 text-sm font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                >
                  {copiedId === msg.id ? (
                    <CheckIcon className="h-3.5 w-3.5 text-[var(--leaf-text)]" />
                  ) : (
                    <CopyIcon className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedId === msg.id ? "Copied" : "Copy"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSpeak(msg)}
                  aria-label={`Play answer in ${msg.personaLabel} voice`}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium text-[#fcfcfc] hover:opacity-90"
                  style={{ backgroundColor: msg.theme.accentColor }}
                >
                  <PlayIcon className="h-3 w-3" />
                  <span>Speak</span>
                </button>
              </div>
            </div>

            {canTapSentence && onHighlightSentence ? (
              <div
                lang={msgLangAttr}
                data-script={msgIsIndic ? "indic" : "latin"}
                className="reading-measure space-y-1.5 select-text"
                onMouseUp={() => {
                  if (!onLookupWord) return;
                  const sel = window.getSelection();
                  const text = sel?.toString().trim() || "";
                  if (!text || !sel || sel.rangeCount === 0) return;
                  const r = sel.getRangeAt(0).getBoundingClientRect();
                  if (r.width === 0 && r.height === 0) return;
                  onLookupWord(
                    text,
                    { top: r.top, left: r.left, bottom: r.bottom, width: r.width },
                    msg.sourceOcrText || msg.text,
                    msg.sourceId || "answer",
                    msg.sourceTitle || "Answer"
                  );
                }}
                onTouchEnd={() => {
                  if (!onLookupWord) return;
                  window.setTimeout(() => {
                    const sel = window.getSelection();
                    const text = sel?.toString().trim() || "";
                    if (!text || !sel || sel.rangeCount === 0) return;
                    const r = sel.getRangeAt(0).getBoundingClientRect();
                    if (r.width === 0 && r.height === 0) return;
                    onLookupWord(
                      text,
                      { top: r.top, left: r.left, bottom: r.bottom, width: r.width },
                      msg.sourceOcrText || msg.text,
                      msg.sourceId || "answer",
                      msg.sourceTitle || "Answer"
                    );
                  }, 120);
                }}
              >
                {splitIntoSentences(msg.text).map((sentence, idx) => {
                  const isSentenceActive =
                    readAlong?.targetId === msg.id && readAlong.sentenceIndex === idx;
                  const words =
                    isSentenceActive && !readAlong.reducedMotion && readAlong.wordIndex >= 0
                      ? splitSentenceWords(sentence)
                      : null;

                  return (
                    <button
                      key={idx}
                      type="button"
                      data-read-along-active={isSentenceActive ? "true" : undefined}
                      onClick={() => {
                        const sel = window.getSelection()?.toString().trim();
                        if (sel) return;
                        onHighlightSentence(sentence, msg);
                        if (!dataSaver && onPlayFromSentence) {
                          onPlayFromSentence(msg, idx);
                        }
                      }}
                      title={
                        dataSaver
                          ? "Tap to highlight source line (Data saver turns off read-along audio)"
                          : "Tap to play from this sentence and highlight its source line"
                      }
                      className={`mr-1 inline cursor-pointer select-text rounded px-1 py-0.5 text-left transition-colors ${
                        isSentenceActive
                          ? "bg-[var(--neel-soft)] text-[var(--ink-primary)] ring-1 ring-[var(--neel-border)]"
                          : "hover:bg-[var(--kumkum-soft)] focus:bg-[var(--kumkum-soft)]"
                      }`}
                    >
                      {words
                        ? words.map((w, wi) => (
                            <span
                              key={wi}
                              className={
                                wi === readAlong?.wordIndex
                                  ? "rounded bg-[var(--sarvam-blue)]/20 px-0.5 font-medium"
                                  : undefined
                              }
                            >
                              {w}
                              {wi < words.length - 1 ? " " : ""}
                            </span>
                          ))
                        : sentence}
                    </button>
                  );
                })}
                <p className="pt-2 text-sm text-[var(--ink-muted)]">
                  {dataSaver
                    ? "Data saver is on: audio read-along is paused. Tap a sentence to highlight its source line."
                    : msg.cachedAudioUrl && msg.audioCoverage === "excerpt" && readAlong?.targetId !== msg.id
                      ? "Audio excerpt (first part only, plain MP3 — not sentence-synced). Tap a sentence to highlight its source line."
                      : msg.cachedAudioUrl && readAlong?.targetId !== msg.id
                        ? "Saved audio clip (plain MP3 — not sentence-synced). Tap a sentence to highlight its source line."
                        : msgUi.tapAnySentence}
                </p>
                {msg.cachedAudioUrl && msg.audioCoverage === "excerpt" && (
                  <p className="mt-1 inline-flex rounded-full border border-[var(--turmeric-border)] bg-[var(--turmeric-soft)] px-2.5 py-0.5 text-sm font-semibold text-[var(--turmeric-text)]">
                    Audio excerpt
                  </p>
                )}
              </div>
            ) : (
              <p
                lang={msgLangAttr}
                data-script={msgIsIndic ? "indic" : "latin"}
                className="reading-measure whitespace-pre-wrap select-text"
                onMouseUp={() => {
                  if (!onLookupWord) return;
                  const sel = window.getSelection();
                  const text = sel?.toString().trim() || "";
                  if (!text || !sel || sel.rangeCount === 0) return;
                  const r = sel.getRangeAt(0).getBoundingClientRect();
                  if (r.width === 0 && r.height === 0) return;
                  onLookupWord(
                    text,
                    { top: r.top, left: r.left, bottom: r.bottom, width: r.width },
                    msg.sourceOcrText || msg.text,
                    msg.sourceId || "answer",
                    msg.sourceTitle || "Answer"
                  );
                }}
              >
                {msg.text}
              </p>
            )}

            {/* Share a story & Download audio row */}
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-2.5">
              {onShare && (
                <button
                  type="button"
                  onClick={() => onShare(msg)}
                  className="inline-flex min-h-[32px] cursor-pointer items-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 text-[11px] font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                >
                  {msgUi.shareStory}
                </button>
              )}
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[32px] items-center rounded-full border border-[var(--leaf-border)] bg-[var(--leaf-soft)] px-3 text-[11px] font-medium text-[var(--leaf-text)] hover:opacity-90"
              >
                WhatsApp
              </a>
              {onDownloadAudio && (
                <button
                  type="button"
                  disabled={downloadingId === msg.id}
                  onClick={() => onDownloadAudio(msg)}
                  className="inline-flex min-h-[32px] cursor-pointer items-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 text-[11px] font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] disabled:opacity-55"
                >
                  {downloadingId === msg.id ? "Preparing MP3…" : msgUi.downloadAudio}
                </button>
              )}
              {onChangeLevel && (
                <>
                  <button
                    type="button"
                    disabled={isBusy || (msg.readingLevel ?? "standard") === "easy"}
                    onClick={() => onChangeLevel(msg, "simpler")}
                    className="inline-flex min-h-[32px] cursor-pointer items-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 text-[11px] font-medium text-[var(--ink-secondary)] hover:border-[var(--sarvam-blue)] hover:text-[var(--sarvam-blue)] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Explain simpler
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || (msg.readingLevel ?? "standard") === "deep"}
                    onClick={() => onChangeLevel(msg, "deeper")}
                    className="inline-flex min-h-[32px] cursor-pointer items-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 text-[11px] font-medium text-[var(--ink-secondary)] hover:border-[var(--sarvam-blue)] hover:text-[var(--sarvam-blue)] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Go deeper
                  </button>
                </>
              )}
              {onRetellInLanguage &&
                selectedLanguageId &&
                selectedLanguageLabel &&
                msg.id === lastAssistantId &&
                msg.languageId !== selectedLanguageId && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRetellInLanguage(msg, selectedLanguageId)}
                    className="inline-flex min-h-[32px] cursor-pointer items-center rounded-full border border-[var(--sarvam-blue)] bg-[var(--neel-soft)] px-3 text-[11px] font-semibold text-[var(--neel-text)] hover:opacity-90 disabled:opacity-50"
                  >
                    Retell in {selectedLanguageLabel}
                  </button>
                )}
              {onQuizMe && msg.id === lastAssistantId && (
                <button
                  type="button"
                  onClick={onQuizMe}
                  className="inline-flex min-h-[32px] cursor-pointer items-center rounded-full border border-[var(--neel-border)] bg-[var(--neel-soft)] px-3 text-[11px] font-medium text-[var(--neel-text)] hover:opacity-90"
                >
                  Quiz me
                </button>
              )}
              {onCheckPageSays && msg.sourceOcrText?.trim() && (() => {
                const ps = pageSaysByMsgId?.[msg.id];
                const isLoadingPs = pageSaysLoadingId === msg.id;
                const isOff = Boolean(ps?.offPage) || startsWithOffPagePrefix(msg.text);
                const label = isLoadingPs
                  ? "Checking…"
                  : ps
                    ? isOff
                      ? msgUi.notOnThePage
                      : `${msgUi.fromThePage} (${ps.supportedCount})`
                    : startsWithOffPagePrefix(msg.text)
                      ? msgUi.notOnThePage
                      : msgUi.pageSays;
                const badgeCls = ps || isOff
                  ? isOff
                    ? "border-[var(--kumkum-border)] bg-[var(--kumkum-soft)] text-[var(--kumkum-text)]"
                    : "border-[var(--leaf-border)] bg-[var(--leaf-soft)] text-[var(--leaf-text)]"
                  : "border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]";
                return (
                  <button
                    type="button"
                    disabled={isLoadingPs}
                    onClick={() => {
                      if (!ps && !isOff) {
                        onCheckPageSays(msg);
                        setOpenPageSaysId(msg.id);
                      } else {
                        setOpenPageSaysId((prev) => (prev === msg.id ? null : msg.id));
                      }
                    }}
                    className={`inline-flex min-h-[32px] cursor-pointer items-center rounded-full border px-3 text-[11px] font-medium ${badgeCls}`}
                  >
                    {label}
                  </button>
                );
              })()}
            </div>

            {openPageSaysId === msg.id &&
              (pageSaysByMsgId?.[msg.id]?.offPage || startsWithOffPagePrefix(msg.text) ? (
                <div className="mt-2 rounded-[10px] border border-[var(--kumkum-border)] bg-[var(--kumkum-soft)] p-3 text-[11px] font-medium text-[var(--kumkum-text)]">
                  {msgUi.notOnThePage} (general knowledge)
                </div>
              ) : pageSaysByMsgId?.[msg.id] ? (
                <div className="mt-2 space-y-1.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3 text-[11px]">
                  <p className="font-semibold text-[var(--ink-primary)]">
                    {msgUi.fromThePage}
                  </p>
                  {pageSaysByMsgId[msg.id].claims.length === 0 ? (
                    <p className="text-[var(--ink-secondary)]">
                      No direct page quotes matched this answer.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {pageSaysByMsgId[msg.id].claims.map((c, ci) => (
                        <li key={ci} className="space-y-0.5">
                          <span
                            className={`mr-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                              c.supported
                                ? "bg-[var(--leaf-soft)] text-[var(--leaf-text)]"
                                : "bg-[var(--kumkum-soft)] text-[var(--kumkum-text)]"
                            }`}
                          >
                            {c.supported ? msgUi.fromThePage : msgUi.notOnThePage}
                          </span>
                          <span className="text-[var(--ink-primary)]">{c.claim}</span>
                          {c.supported && c.quote && (
                            <p className="pl-2 text-[10px] italic text-[var(--ink-muted)]">
                              &ldquo;{c.quote}&rdquo;
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null)}

            {showSarvamFlow && (() => {
              const steps = buildSarvamFlowSteps(msg);
              if (msg.id === lastAssistantId) {
                if (typeof sttLatencyMs === "number" && sttLatencyMs > 0) {
                  steps.push({ name: "Saaras", label: `${sttLatencyMs}ms` });
                }
                if (typeof translateLatencyMs === "number" && translateLatencyMs > 0) {
                  steps.push({ name: "Translate", label: `${translateLatencyMs}ms` });
                }
              }
              if (steps.length === 0) return null;
              return (
                <div
                  aria-label="Sarvam pipeline flow for this turn"
                  className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-rail)] px-2.5 py-1.5 font-mono-data text-[10px] text-[var(--ink-secondary)]"
                >
                  {steps.map((step, si) => (
                    <span key={step.name} className="inline-flex items-center gap-1">
                      <span className="font-semibold text-[var(--ink-primary)]">{step.name}</span>
                      <span>{step.label}</span>
                      {si < steps.length - 1 && (
                        <span aria-hidden="true" className="text-[var(--ink-muted)]">
                          →
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              );
            })()}
          </article>
        );
      })}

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
            <div className="skeleton-shimmer h-3.5 w-11/12 rounded" />
            <div className="skeleton-shimmer h-3.5 w-4/5 rounded" />
            <div className="skeleton-shimmer h-3.5 w-3/5 rounded" />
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
            {activeLabel} · narrating…
          </p>
            <p className="reading-measure whitespace-pre-wrap stream-fade-up">
            {streamingText}
            <span
              className="streaming-caret"
              style={{ backgroundColor: activeTheme.accentColor }}
            />
          </p>
        </article>
      )}

      <div ref={endRef} />

      {messages.some((m) => m.role === "assistant") && !isBusy && (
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
