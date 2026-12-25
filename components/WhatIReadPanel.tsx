"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon } from "./Icons";
import { getOutputLanguage } from "@/lib/languages";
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
  highlightedLineIndex,
  forceOpenKey,
  onClearHighlight,
  onTranslated,
  onUnauthorized,
}: {
  visualContext: VisualContext | null;
  outputLanguageId: string;
  highlightedLineIndex?: number | null;
  forceOpenKey?: number;
  onClearHighlight?: () => void;
  onTranslated?: (latencyMs: number) => void;
  onUnauthorized?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [showTranslation, setShowTranslation] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const lineRef = useRef<HTMLDivElement | null>(null);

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
  const langOption = getOutputLanguage(outputLanguageId);
  const cacheKey = `${visualContext.imageHash}:${outputLanguageId}`;
  const currentTranslation = translations[cacheKey];

  async function toggleTranslation(nextChecked: boolean) {
    setShowTranslation(nextChecked);
    setError(null);
    if (!nextChecked || !visualContext) return;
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
            {visualContext.ocrText.length} chars · {visualContext.visionStatus}
          </span>
          {typeof highlightedLineIndex === "number" && highlightedLineIndex >= 0 && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-900">
              Line {highlightedLineIndex + 1} highlighted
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
        <div className="space-y-3 border-t border-[var(--border-hairline)] px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
              <input
                type="checkbox"
                checked={showTranslation}
                onChange={(e) => void toggleTranslation(e.target.checked)}
                className="h-4 w-4 accent-[var(--sarvam-blue)]"
              />
              <span>Show original + translation ({langOption.label} via Mayura)</span>
            </label>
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
              {showTranslation && !loading && !currentTranslation && (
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
            <p className="rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {error}
            </p>
          )}

          <div
            className={`grid gap-3 ${
              showTranslation ? "md:grid-cols-2" : "grid-cols-1"
            }`}
          >
            <div className="rounded-[10px] bg-[var(--surface-subtle)]/70 p-3">
              <p className="mb-1.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
                Original extracted text
              </p>
              <div className="max-h-60 space-y-1 overflow-auto text-xs leading-relaxed">
                {lines.map((line, i) => {
                  const isHighlighted = i === highlightedLineIndex;
                  return (
                    <div
                      key={i}
                      ref={isHighlighted ? lineRef : undefined}
                      className={`rounded px-2 py-1 whitespace-pre-wrap break-words transition-colors ${
                        isHighlighted
                          ? "bg-amber-100 font-medium text-amber-950 ring-1 ring-amber-300"
                          : "text-[var(--ink-primary)]"
                      }`}
                    >
                      {line || "\u00A0"}
                    </div>
                  );
                })}
              </div>
            </div>

            {showTranslation && (
              <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3">
                <p className="mb-1.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
                  Mayura translation ({langOption.label})
                </p>
                {loading ? (
                  <div className="space-y-2 py-1" aria-label="Translating text">
                    <div className="h-3 w-5/6 animate-pulse rounded bg-[var(--border-hairline)]" />
                    <div className="h-3 w-4/6 animate-pulse rounded bg-[var(--border-hairline)]" />
                    <div className="h-3 w-3/6 animate-pulse rounded bg-[var(--border-hairline)]" />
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
