"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon } from "./Icons";
import {
  batchSentencesForBridge,
  bridgeSentenceKey,
  buildBridgeAudioQueue,
  isTransliterationPairSupported,
  stripBridgeMarkers,
  unpackBridgeBatchStrict,
} from "@/lib/bridge";
import { applySampleNameMap } from "@/lib/sample-names";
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
  sampleId,
  outputLanguageId,
  ocrLanguageCode,
  resetKey,
  highlightedLineIndex,
  forceOpenKey,
  readAlong = null,
  dataSaver = false,
  defaultOpenOnWide = false,
  onReadPageAloud,
  onPlayBridgeAudio,
  onClearHighlight,
  onTranslated,
  onLookupWord,
  onUnauthorized,
}: {
  visualContext: VisualContext | null;
  sampleId?: string | null;
  outputLanguageId: string;
  ocrLanguageCode?: string;
  resetKey?: string;
  highlightedLineIndex?: number | null;
  forceOpenKey?: number;
  readAlong?: ReadAlongState | null;
  dataSaver?: boolean;
  defaultOpenOnWide?: boolean;
  onReadPageAloud?: (startIndex?: number) => void;
  onPlayBridgeAudio?: (
    items: Array<{
      sentenceIndex: number;
      kind: "original" | "translated";
      text: string;
      languageCode: string;
    }>,
    sourceHash: string
  ) => void;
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
  const [bridgeMode, setBridgeMode] = useState(false);
  const [bridgeTranslations, setBridgeTranslations] = useState<Record<string, string>>({});
  const [bridgeLoading, setBridgeLoading] = useState(false);
  const [showMyScript, setShowMyScript] = useState(false);
  const [bridgeTranslit, setBridgeTranslit] = useState<Record<string, string>>({});
  const [translitLoading, setTranslitLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const lineRef = useRef<HTMLDivElement | null>(null);

  // Open automatically on wide desktop screens when paired side-by-side; stay collapsible on phones
  useEffect(() => {
    if (!defaultOpenOnWide || typeof window === "undefined") return;
    if (window.matchMedia?.("(min-width: 1024px)").matches) {
      setOpen(true);
    }
  }, [defaultOpenOnWide, resetKey]);

  // Reset per-source translation & bridge UI when a new source loads
  useEffect(() => {
    setShowTranslation(false);
    setBridgeMode(false);
    setShowMyScript(false);
    setError(null);
    setLoading(false);
    setBridgeLoading(false);
    setTranslitLoading(false);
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
    outputLanguageId !== "hinglish" &&
    outputLanguageId !== "tenglish" &&
    sourceCode === langOption.ttsLanguageCode;
  const sourceLangLabel = getOutputLanguage(sourceCode).label;
  const sourceIsIndic = sourceCode !== "en-IN" && sourceCode !== "en";
  const targetIsIndic = langOption.ttsLanguageCode !== "en-IN" && langOption.ttsLanguageCode !== "en";
  const canTransliterate = isTransliterationPairSupported(
    sourceCode,
    langOption.ttsLanguageCode
  );
  const bridgeTargetId = `bridge:${visualContext.imageHash}`;
  const isBridgeReading = readAlong?.targetId === bridgeTargetId;

  async function toggleBridge(nextChecked: boolean) {
    setBridgeMode(nextChecked);
    setError(null);
    if (!nextChecked || sameLanguage) return;

    const missingIdx: number[] = [];
    const missingTexts: string[] = [];
    for (let i = 0; i < pageSentences.length; i++) {
      const k = bridgeSentenceKey(pageSentences[i], outputLanguageId);
      if (!bridgeTranslations[k]) {
        missingIdx.push(i);
        missingTexts.push(pageSentences[i]);
      }
    }
    if (missingTexts.length === 0) return;

    setBridgeLoading(true);
    try {
      const batches = batchSentencesForBridge(missingTexts);
      const updates: Record<string, string> = {};
      for (const batch of batches) {
        const res = await fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: batch.joined,
            sourceLanguageCode: sourceCode,
            targetLanguageId: outputLanguageId,
          }),
        });
        if (res.status === 401) {
          onUnauthorized?.();
          throw new Error("Enter the demo access passcode to use Bridge mode.");
        }
        const data = (await res.json()) as {
          translatedText?: string;
          latencyMs?: number;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || "Bridge translation failed.");
        const strict = unpackBridgeBatchStrict(
          data.translatedText || "",
          batch.indices.length
        );
        if (strict.exactMatch) {
          for (let bi = 0; bi < batch.indices.length; bi++) {
            const origIdx = missingIdx[batch.indices[bi]];
            const k = bridgeSentenceKey(pageSentences[origIdx], outputLanguageId);
            updates[k] = applySampleNameMap(
              stripBridgeMarkers(strict.items[bi]),
              sampleId,
              outputLanguageId
            );
          }
        } else {
          // Marker count mismatch -> fall back cleanly to one translation call per sentence
          for (let bi = 0; bi < batch.indices.length; bi++) {
            const origIdx = missingIdx[batch.indices[bi]];
            const singleRes = await fetch("/api/translate", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                text: pageSentences[origIdx],
                sourceLanguageCode: sourceCode,
                targetLanguageId: outputLanguageId,
              }),
            });
            if (!singleRes.ok) continue;
            const singleData = (await singleRes.json()) as { translatedText?: string };
            const k = bridgeSentenceKey(pageSentences[origIdx], outputLanguageId);
            if (singleData.translatedText) {
              updates[k] = applySampleNameMap(
                stripBridgeMarkers(singleData.translatedText),
                sampleId,
                outputLanguageId
              );
            }
          }
        }
        if (typeof data.latencyMs === "number") onTranslated?.(data.latencyMs);
      }
      setBridgeTranslations((prev) => ({ ...prev, ...updates }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Bridge translations.");
    } finally {
      setBridgeLoading(false);
    }
  }

  async function toggleMyScript(nextChecked: boolean) {
    setShowMyScript(nextChecked);
    setError(null);
    if (!nextChecked || !canTransliterate) return;

    const missingIdx: number[] = [];
    for (let i = 0; i < pageSentences.length; i++) {
      const k = bridgeSentenceKey(pageSentences[i], `tl:${langOption.ttsLanguageCode}`);
      if (!bridgeTranslit[k]) missingIdx.push(i);
    }
    if (missingIdx.length === 0) return;

    setTranslitLoading(true);
    try {
      const updates: Record<string, string> = {};
      // Always transliterate one sentence per item so script lines align 1:1 with zero "||" artifacts
      for (const origIdx of missingIdx) {
        const res = await fetch("/api/transliterate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: pageSentences[origIdx],
            sourceLanguageCode: sourceCode,
            targetLanguageCode: langOption.ttsLanguageCode,
          }),
        });
        if (res.status === 401) {
          onUnauthorized?.();
          throw new Error("Enter the demo access passcode to transliterate.");
        }
        const data = (await res.json()) as { transliteratedText?: string; error?: string };
        if (!res.ok) throw new Error(data.error || "Transliteration failed.");
        const cleaned = stripBridgeMarkers(data.transliteratedText || "");
        if (cleaned) {
          const k = bridgeSentenceKey(
            pageSentences[origIdx],
            `tl:${langOption.ttsLanguageCode}`
          );
          updates[k] = cleaned;
        }
      }
      setBridgeTranslit((prev) => ({ ...prev, ...updates }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not transliterate right now.");
    } finally {
      setTranslitLoading(false);
    }
  }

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
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-[var(--ink-primary)]">What I read</span>
          <span className="font-mono-data text-sm text-[var(--ink-muted)]">
            {lines.filter((l) => l.trim()).length}{" "}
            {lines.filter((l) => l.trim()).length === 1 ? "line" : "lines"}
          </span>
          {typeof highlightedLineIndex === "number" && highlightedLineIndex >= 0 && (
            <span className="rounded-full bg-[var(--kumkum-soft)] px-2.5 py-0.5 text-sm font-medium text-[var(--kumkum-text)]">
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
              className="inline-flex min-h-[36px] cursor-pointer items-center rounded-full border border-[var(--neel-border)] bg-[var(--neel-soft)] px-3 py-1 text-sm font-medium text-[var(--neel-text)] hover:opacity-90"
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
              <p className="text-sm font-medium text-[var(--ink-secondary)]">
                Already in {langOption.nativeLabel} ({langOption.label})
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-[var(--ink-primary)]">
                  <input
                    type="checkbox"
                    checked={bridgeMode}
                    onChange={(e) => void toggleBridge(e.target.checked)}
                    className="h-4 w-4 accent-[var(--sarvam-blue)]"
                  />
                  <span>Two languages side by side ({langOption.nativeLabel})</span>
                </label>
                {bridgeMode && canTransliterate && (
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-[var(--ink-secondary)]">
                    <input
                      type="checkbox"
                      checked={showMyScript}
                      onChange={(e) => void toggleMyScript(e.target.checked)}
                      className="h-4 w-4 accent-[var(--sarvam-blue)]"
                    />
                    <span>
                      {sourceLangLabel} sounds in {langOption.label} letters
                    </span>
                  </label>
                )}
                {bridgeMode && onPlayBridgeAudio && !bridgeLoading && (
                  <button
                    type="button"
                    disabled={dataSaver}
                    onClick={() => {
                      const map: Record<number, string> = {};
                      for (let i = 0; i < pageSentences.length; i++) {
                        const k = bridgeSentenceKey(pageSentences[i], outputLanguageId);
                        if (bridgeTranslations[k]) map[i] = bridgeTranslations[k];
                      }
                      const queue = buildBridgeAudioQueue({
                        originals: pageSentences,
                        translations: map,
                        pageLanguageCode: sourceCode,
                        targetLanguageCode: langOption.ttsLanguageCode,
                      });
                      onPlayBridgeAudio(queue, visualContext.imageHash);
                    }}
                    className="cursor-pointer rounded-full border border-[var(--neel-border)] bg-[var(--neel-soft)] px-3 py-1 text-[11px] font-medium text-[var(--neel-text)] disabled:opacity-45"
                  >
                    {isBridgeReading ? "Playing Bridge…" : "Play Bridge audio"}
                  </button>
                )}
              </div>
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

          {!sameLanguage && bridgeMode && (
            <div className="space-y-3 border-t border-[var(--border-hairline)] pt-3">
              <p className="text-sm font-semibold text-[var(--ink-secondary)]">
                Two languages side by side · original + {langOption.nativeLabel} ({langOption.label})
                {bridgeLoading ? " · translating…" : ""}
                {translitLoading ? " · transliterating…" : ""}
              </p>
              <div className="max-h-96 divide-y divide-[var(--border-hairline)] overflow-auto lg:max-h-[34rem]">
                {pageSentences.map((sentence, idx) => {
                  const tKey = bridgeSentenceKey(sentence, outputLanguageId);
                  const tlKey = bridgeSentenceKey(sentence, `tl:${langOption.ttsLanguageCode}`);
                  const trans = bridgeTranslations[tKey];
                  const translit = bridgeTranslit[tlKey];
                  const pairActive =
                    isBridgeReading &&
                    Math.floor((readAlong?.sentenceIndex ?? -1) / 2) === idx;
                  return (
                    <div
                      key={idx}
                      className={`reading-measure py-3 text-[17px] transition-colors ${
                        pairActive
                          ? "rounded-[8px] bg-[var(--neel-soft)] px-3"
                          : ""
                      }`}
                    >
                      <p
                        lang={sourceCode}
                        data-script={sourceIsIndic ? "indic" : "latin"}
                        className="font-medium leading-[1.7] text-[var(--ink-primary)]"
                      >
                        {sentence}
                      </p>
                      {showMyScript && canTransliterate && translit && (
                        <p
                          lang={langOption.ttsLanguageCode}
                          data-script={targetIsIndic ? "indic" : "latin"}
                          className="mt-1 text-sm italic text-[var(--ink-muted)]"
                        >
                          <span className="mr-1 font-medium not-italic">
                            {sourceLangLabel} sounds in {langOption.label} letters:
                          </span>
                          {stripBridgeMarkers(translit)}
                        </p>
                      )}
                      {trans ? (
                        <p
                          lang={langOption.ttsLanguageCode}
                          data-script={targetIsIndic ? "indic" : "latin"}
                          className="mt-1.5 leading-[1.75] text-[var(--neel-text)]"
                        >
                          {applySampleNameMap(stripBridgeMarkers(trans), sampleId, outputLanguageId)}
                        </p>
                      ) : bridgeLoading ? (
                        <div className="skeleton-shimmer mt-2 h-3.5 w-3/4 rounded" />
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div
            className={`grid gap-4 border-t border-[var(--border-hairline)] pt-3 ${
              !sameLanguage && showTranslation ? "md:grid-cols-2" : "grid-cols-1"
            }`}
          >
            <div className="space-y-2">
              <p className="text-sm font-medium text-[var(--ink-secondary)]">
                Original text · select up to 4 words for meaning
              </p>
              <div
                lang={sourceCode}
                data-script={sourceIsIndic ? "indic" : "latin"}
                className="reading-measure max-h-80 space-y-1.5 overflow-auto text-[18px] leading-[1.72] select-text lg:max-h-[34rem]"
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
