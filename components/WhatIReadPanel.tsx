"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon } from "./Icons";
import { getOutputLanguage } from "@/lib/languages";
import {
  splitReadAlongSentences,
  splitSentenceWords,
  type ReadAlongState,
} from "@/lib/read-along";
import type { VisualContext } from "@/lib/types";

export function findBestMatchingLineIndex(ocrText: string, sentence: string): number {
  const lines = ocrText.split(/\r?\n/);
  const words = sentence
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  if (words.length === 0) return -1;

  let bestIdx = -1;
  let bestScore = 0;
  for (let i = 0; i < lines.length; i++) {
    const lineLower = lines[i].toLowerCase();
    if (!lineLower.trim()) continue;
    let score = 0;
    for (const w of words) {
      if (lineLower.includes(w)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestScore > 0 ? bestIdx : -1;
}

export function WhatIReadPanel({
  visualContext,
  outputLanguageId,
  ocrLanguageCode,
  resetKey,
  highlightedLineIndex,
  forceOpenKey,
  readAlong = null,
  dataSaver = false,
  onReadPageAloud,
  onClearHighlight,
  onTranslated,
  onLookupWord,
  onUnauthorized,
}: {
  visualContext: VisualContext | null;
  outputLanguageId: string;
  ocrLanguageCode?: string;
  resetKey?: string;
  highlightedLineIndex?: number | null;
  forceOpenKey?: number;
  readAlong?: ReadAlongState | null;
  dataSaver?: boolean;
  onReadPageAloud?: (startIndex?: number) => void;
  onClearHighlight?: () => void;
  onTranslated?: (latencyMs: number) => void;
  onLookupWord?: (
    rawText: string,
    rect: { top: number; left: number; bottom: number; width: number },
    contextText: string,
    sourceHash: string,
    sourceTitle: string
  ) => void;
  onUnauthorized?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [showTranslation, setShowTranslation] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const lineRef = useRef<HTMLDivElement | null>(null);

  // Reset per-source translation UI when a new source loads
  useEffect(() => {
    setShowTranslation(false);
    setError(null);
    setLoading(false);
  }, [resetKey]);

  useEffect(() => {
    if (forceOpenKey && forceOpenKey > 0) {
      setOpen(true);
      window.setTimeout(() => {
        lineRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 100);
    }
  }, [forceOpenKey]);

  if (!visualContext || !visualContext.ocrText.trim()) return null;

  const lines = visualContext.ocrText.split(/\r?\n/);
  const pageSentences = splitReadAlongSentences(visualContext.ocrText);
  const pageTargetId = `page:${visualContext.imageHash}`;
  const isPageReading = readAlong?.targetId === pageTargetId;
  const langOption = getOutputLanguage(outputLanguageId);
  const cacheKey = `${visualContext.imageHash}:${outputLanguageId}`;
  const currentTranslation = translations[cacheKey];
  const sourceCode = visualContext.language || ocrLanguageCode || "en-IN";
  const sameLanguage =
    outputLanguageId !== "hinglish" && sourceCode === langOption.ttsLanguageCode;

  async function toggleTranslation(nextChecked: boolean) {
    setShowTranslation(nextChecked);
    setError(null);
    if (!nextChecked || !visualContext || sameLanguage) return;
    if (translations[cacheKey]) return;

    setLoading(true);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: visualContext.ocrText,
          targetLanguageId: outputLanguageId,
        }),
      });
      if (res.status === 401) {
        onUnauthorized?.();
        throw new Error("Enter the demo access passcode to translate.");
      }
      const data = (await res.json()) as {
        translatedText?: string;
        latencyMs?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Translation failed.");
      }
      setTranslations((prev) => ({
        ...prev,
        [cacheKey]: data.translatedText || "",
      }));
      if (typeof data.latencyMs === "number") {
        onTranslated?.(data.latencyMs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not translate right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="paper-card overflow-hidden rounded-[14px] border border-[var(--border-hairline)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-subtle)]/60 sm:px-5"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-[var(--ink-primary)]">What I read</span>
          <span className="font-mono-data text-[11px] text-[var(--ink-muted)]">
            {lines.filter((l) => l.trim()).length}{" "}
            {lines.filter((l) => l.trim()).length === 1 ? "line" : "lines"}
          </span>
          {typeof highlightedLineIndex === "number" && highlightedLineIndex >= 0 && (
            <span className="rounded-full bg-[var(--kumkum-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--kumkum-text)]">
              Line {highlightedLineIndex + 1} highlighted
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {onReadPageAloud && (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                if (!open) setOpen(true);
                onReadPageAloud(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!open) setOpen(true);
                  onReadPageAloud(0);
                }
              }}
              aria-label="Read the page aloud"
              className="inline-flex min-h-[28px] cursor-pointer items-center rounded-full border border-[var(--neel-border)] bg-[var(--neel-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--neel-text)] hover:opacity-90"
            >
              {isPageReading ? "Reading page…" : "Read the page aloud"}
            </span>
          )}
          <ChevronDownIcon
            className={`h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>

      {open && (
        <div className="space-y-3 border-t border-[var(--border-hairline)] px-4 py-4 sm:px-5">
          {dataSaver && (
            <p className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-1.5 text-[11px] text-[var(--ink-secondary)]">
              Data saver is on. Turn it off in Settings to enable read-along audio.
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {sameLanguage ? (
              <p className="text-xs font-medium text-[var(--ink-secondary)]">
                Already in {langOption.label}
              </p>
            ) : (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
                <input
                  type="checkbox"
                  checked={showTranslation}
                  onChange={(e) => void toggleTranslation(e.target.checked)}
                  className="h-4 w-4 accent-[var(--sarvam-blue)]"
                />
                <span>Show original + translation ({langOption.label} via Mayura)</span>
              </label>
            )}
            <div className="flex items-center gap-2">
              {typeof highlightedLineIndex === "number" && highlightedLineIndex >= 0 && (
                <button
                  type="button"
                  onClick={() => onClearHighlight?.()}
                  className="cursor-pointer rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2.5 py-1 text-[11px] text-[var(--ink-secondary)]"
                >
                  Clear highlight
                </button>
              )}
              {!sameLanguage && showTranslation && !loading && !currentTranslation && (
                <button
                  type="button"
                  onClick={() => void toggleTranslation(true)}
                  className="cursor-pointer rounded-full border border-[var(--border-strong)] bg-[var(--surface-panel)] px-3 py-1 text-xs font-medium text-[var(--ink-primary)]"
                >
                  Retry translation
                </button>
              )}
            </div>
          </div>

          {error && (
            <p className="rounded-[8px] border border-[var(--kumkum-border)] bg-[var(--kumkum-soft)] px-3 py-2 text-xs text-[var(--kumkum-text)]">
              {error}
            </p>
          )}

          <div
            className={`grid gap-3 ${
              !sameLanguage && showTranslation ? "md:grid-cols-2" : "grid-cols-1"
            }`}
          >
            <div className="rounded-[10px] bg-[var(--surface-subtle)]/70 p-3">
              <p className="mb-1.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
                Original extracted text · select up to 4 words for meaning
              </p>
              <div
                className="max-h-60 space-y-1 overflow-auto text-xs leading-relaxed select-text"
                onMouseUp={() => {
                  if (!onLookupWord || !visualContext) return;
                  const sel = window.getSelection();
                  const text = sel?.toString().trim() || "";
                  if (!text || !sel || sel.rangeCount === 0) return;
                  const r = sel.getRangeAt(0).getBoundingClientRect();
                  if (r.width === 0 && r.height === 0) return;
                  onLookupWord(
                    text,
                    { top: r.top, left: r.left, bottom: r.bottom, width: r.width },
                    visualContext.ocrText,
                    visualContext.imageHash,
                    visualContext.fileName || "Source"
                  );
                }}
                onTouchEnd={() => {
                  if (!onLookupWord || !visualContext) return;
                  window.setTimeout(() => {
                    const sel = window.getSelection();
                    const text = sel?.toString().trim() || "";
                    if (!text || !sel || sel.rangeCount === 0) return;
                    const r = sel.getRangeAt(0).getBoundingClientRect();
                    if (r.width === 0 && r.height === 0) return;
                    onLookupWord(
                      text,
                      { top: r.top, left: r.left, bottom: r.bottom, width: r.width },
                      visualContext.ocrText,
                      visualContext.imageHash,
                      visualContext.fileName || "Source"
                    );
                  }, 120);
                }}
              >
                {isPageReading
                  ? pageSentences.map((sentence, si) => {
                      const active = readAlong?.sentenceIndex === si;
                      const words =
                        active && !readAlong?.reducedMotion && (readAlong?.wordIndex ?? -1) >= 0
                          ? splitSentenceWords(sentence)
                          : null;
                      return (
                        <button
                          key={`s-${si}`}
                          type="button"
                          data-read-along-active={active ? "true" : undefined}
                          onClick={() => onReadPageAloud?.(si)}
                          className={`mr-1 inline cursor-pointer rounded px-1 py-0.5 text-left transition-colors ${
                            active
                              ? "bg-[var(--neel-soft)] font-medium text-[var(--ink-primary)] ring-1 ring-[var(--neel-border)]"
                              : "text-[var(--ink-primary)] hover:bg-[var(--surface-panel)]"
                          }`}
                        >
                          {words
                            ? words.map((w, wi) => (
                                <span
                                  key={wi}
                                  className={
                                    wi === readAlong?.wordIndex
                                      ? "rounded bg-[var(--sarvam-blue)]/20 px-0.5 font-semibold"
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
                    })
                  : lines.map((line, i) => {
                      const isHighlighted = i === highlightedLineIndex;
                      return (
                        <div
                          key={i}
                          ref={isHighlighted ? lineRef : undefined}
                          onClick={() => {
                            if (!onReadPageAloud || dataSaver) return;
                            const sel = window.getSelection()?.toString().trim();
                            if (sel) return;
                            const matchIdx = pageSentences.findIndex(
                              (s) => line.trim() && (s.includes(line.trim().slice(0, 24)) || line.includes(s.slice(0, 24)))
                            );
                            if (matchIdx >= 0) onReadPageAloud(matchIdx);
                          }}
                          className={`rounded px-2 py-1 whitespace-pre-wrap break-words transition-colors ${
                            isHighlighted
                              ? "bg-[var(--kumkum-soft)] font-medium text-[var(--kumkum-text)] ring-1 ring-[var(--kumkum-border)]"
                              : "text-[var(--ink-primary)]"
                          }`}
                        >
                          {line || "\u00A0"}
                        </div>
                      );
                    })}
              </div>
            </div>

            {!sameLanguage && showTranslation && (
              <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3">
                <p className="mb-1.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
                  Mayura translation ({langOption.label})
                </p>
                {loading ? (
                  <div className="space-y-2 py-1" aria-label="Translating text">
                    <div className="skeleton-shimmer h-3 w-5/6 rounded" />
                    <div className="skeleton-shimmer h-3 w-4/6 rounded" />
                    <div className="skeleton-shimmer h-3 w-3/6 rounded" />
                  </div>
                ) : (
                  <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--ink-primary)]">
                    {currentTranslation || "Toggle on to translate extracted text."}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
