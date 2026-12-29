"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  buildShelfEmbedText,
  orderMatchesByRank,
  rankBySimilarity,
  SHELF_EMBED_MIN_SCORE,
  SHELF_VECTORS_STORAGE_KEY,
} from "@/lib/embeddings";
import { getOutputLanguage } from "@/lib/languages";
import { getReadingLevelLabel } from "@/lib/reading-level";
import { summarizeSourceReviewStatus, type ReviewCard } from "@/lib/review-deck";
import type { SavedWord } from "@/lib/word-help";
import { VolumeIcon } from "./Icons";

const WordBankGame = dynamic(
  () => import("./WordBankGame").then((m) => m.WordBankGame),
  { ssr: false }
);
import {
  computeDayStreak,
  isOlderThanOneDay,
  type ReadingTrailEntry,
} from "@/lib/reading-trail";

export function ReadingTrail({
  entries,
  reviewDays = [],
  reviewDeck = [],
  deckCount = 0,
  savedWords = [],
  onQuizAgain,
  onOpenReview,
  onExportDeck,
  onImportDeck,
  onSpeakWord,
  onAddWordToReview,
  onRemoveWord,
  onWordGameMatch,
  onLoadStarterWords,
  onClearTrail,
}: {
  entries: ReadingTrailEntry[];
  reviewDays?: string[];
  reviewDeck?: ReviewCard[];
  deckCount?: number;
  savedWords?: SavedWord[];
  onQuizAgain: (entry: ReadingTrailEntry) => void;
  onOpenReview?: () => void;
  onExportDeck?: () => void;
  onImportDeck?: (file: File) => void;
  onSpeakWord?: (word: string, languageId: string) => void;
  onAddWordToReview?: (word: SavedWord) => void;
  onRemoveWord?: (wordId: string) => void;
  onWordGameMatch?: (word: SavedWord, isCorrect: boolean) => void;
  onLoadStarterWords?: () => void;
  onClearTrail: () => void;
}) {
  const importRef = useRef<HTMLInputElement>(null);
  const [viewMode, setViewMode] = useState<"list" | "shelf">("list");
  const [wordGameOpen, setWordGameOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchMatches, setSearchMatches] = useState<Array<{ id: string; score: number }> | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  if (entries.length === 0 && deckCount === 0 && savedWords.length === 0) return null;

  async function runSemanticSearch() {
    const q = searchQuery.trim();
    if (!q) {
      setSearchMatches(null);
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const items = [
        ...entries.map((e) => ({
          id: `e:${e.imageHash}`,
          text: buildShelfEmbedText(e.titleGuess, e.ocrText),
        })),
        ...savedWords.map((w) => ({
          id: `w:${w.id}`,
          text: `${w.word} ${w.meaning} ${w.example || ""}`,
        })),
      ];
      if (items.length === 0) return;

      let cache: Record<string, { v: 2; vector: number[] }> = {};
      try {
        const raw = JSON.parse(
          window.localStorage.getItem(SHELF_VECTORS_STORAGE_KEY) || "{}"
        ) as Record<string, unknown>;
        for (const [k, val] of Object.entries(raw)) {
          if (val && typeof val === "object" && "v" in val && (val as { v?: number }).v === 2 && Array.isArray((val as { vector?: unknown }).vector)) {
            cache[k] = val as { v: 2; vector: number[] };
          }
        }
      } catch {
        cache = {};
      }
      const missing = items.filter((it) => !cache[it.id]?.vector?.length);
      const inputs = [q, ...missing.map((m) => m.text)];

      const res = await fetch("/api/embed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inputs }),
      });
      const data = (await res.json()) as { vectors?: number[][]; error?: string };
      if (!res.ok || !data.vectors?.[0]) {
        throw new Error(data.error || "Semantic search unavailable right now.");
      }

      const queryVec = data.vectors[0];
      for (let i = 0; i < missing.length; i++) {
        if (data.vectors[i + 1]?.length) {
          cache[missing[i].id] = { v: 2, vector: data.vectors[i + 1] };
        }
      }
      try {
        window.localStorage.setItem(SHELF_VECTORS_STORAGE_KEY, JSON.stringify(cache));
      } catch {
        // ignore quota errors; vectors stay browser-only
      }

      const ranked = rankBySimilarity(
        queryVec,
        items
          .filter((it) => Boolean(cache[it.id]?.vector?.length))
          .map((it) => ({ id: it.id, vector: cache[it.id].vector })),
        SHELF_EMBED_MIN_SCORE
      );
      setSearchMatches(ranked);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Could not search.");
    } finally {
      setSearching(false);
    }
  }

  const rankedEntries = searchMatches
    ? orderMatchesByRank(entries, (e) => `e:${e.imageHash}`, searchMatches)
    : entries.map((item) => ({ item, score: 0, label: null as "Best match" | "Related" | null }));
  const rankedWords = searchMatches
    ? orderMatchesByRank(savedWords, (w) => `w:${w.id}`, searchMatches)
    : savedWords.map((item) => ({ item, score: 0, label: null as "Best match" | "Related" | null }));
  const visibleEntries = rankedEntries.map((r) => r.item);
  const visibleWords = rankedWords.map((r) => r.item);

  const streak = computeDayStreak(entries, Date.now(), reviewDays);
  const scoredEntries = entries.filter((e) => e.quizScore && e.quizScore.total > 0);
  const avgPct =
    scoredEntries.length > 0
      ? Math.round(
          (scoredEntries.reduce(
            (acc, e) => acc + (e.quizScore!.score / e.quizScore!.total) * 100,
            0
          ) /
            scoredEntries.length)
        )
      : null;

  return (
    <section
      aria-label="Reading trail"
      className="paper-card space-y-3 rounded-[16px] border border-[var(--border-hairline)] p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Reading trail</h3>
          <span className="text-xs text-[var(--ink-muted)]">Private · this browser only</span>
          <span className="rounded-full bg-[var(--neel-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--neel-text)]">
            {streak} day streak
          </span>
          {avgPct !== null && (
            <span className="rounded-full bg-[var(--leaf-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--leaf-text)]">
              Avg {avgPct}%
            </span>
          )}
          {entries.length > 0 && (
            <div className="inline-flex rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-0.5 text-[10px]">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`cursor-pointer rounded-full px-2.5 py-0.5 font-medium ${
                  viewMode === "list"
                    ? "bg-[var(--sarvam-blue)] text-white"
                    : "text-[var(--ink-secondary)]"
                }`}
              >
                List
              </button>
              <button
                type="button"
                onClick={() => setViewMode("shelf")}
                className={`cursor-pointer rounded-full px-2.5 py-0.5 font-medium ${
                  viewMode === "shelf"
                    ? "bg-[var(--sarvam-blue)] text-white"
                    : "text-[var(--ink-secondary)]"
                }`}
              >
                My shelf
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onExportDeck && (deckCount > 0 || savedWords.length > 0) && (
            <button
              type="button"
              onClick={onExportDeck}
              className="cursor-pointer rounded-full border border-[var(--border-hairline)] px-3 py-1 text-[11px] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
            >
              Export deck
            </button>
          )}
          {onImportDeck && (
            <>
              <input
                ref={importRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                aria-label="Import review deck JSON"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.currentTarget.value = "";
                  if (file) onImportDeck(file);
                }}
              />
              <button
                type="button"
                onClick={() => importRef.current?.click()}
                className="cursor-pointer rounded-full border border-[var(--border-hairline)] px-3 py-1 text-[11px] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
              >
                Import deck
              </button>
            </>
          )}
          {entries.length > 0 && (
            <button
              type="button"
              onClick={onClearTrail}
              className="cursor-pointer rounded-full border border-[var(--border-hairline)] px-3 py-1 text-[11px] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
            >
              Clear trail
            </button>
          )}
        </div>
      </div>

      {/* Search my shelf (EmbeddingGemma 2, vectors stored in browser only) */}
      {(entries.length > 0 || savedWords.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (!e.target.value.trim()) setSearchMatches(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void runSemanticSearch();
              }
            }}
            placeholder="Search my shelf by meaning (any language)…"
            aria-label="Search my shelf by meaning"
            className="min-w-[200px] flex-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3.5 py-1.5 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
          />
          <button
            type="button"
            disabled={searching || !searchQuery.trim()}
            onClick={() => void runSemanticSearch()}
            className="btn-sutra-secondary cursor-pointer rounded-full px-3 py-1.5 text-[11px] font-medium disabled:opacity-50"
          >
            {searching ? "Searching…" : "Search"}
          </button>
          {searchMatches && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSearchMatches(null);
              }}
              className="cursor-pointer text-[11px] text-[var(--ink-secondary)] underline"
            >
              Clear
            </button>
          )}
          {searchError && (
            <span className="w-full text-[11px] text-[var(--error-text)]">{searchError}</span>
          )}
        </div>
      )}

      {searchMatches && visibleEntries.length === 0 && visibleWords.length === 0 && (
        <p className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
          No strong matches found on your shelf for &ldquo;{searchQuery}&rdquo;.
        </p>
      )}

      {visibleEntries.length > 0 && viewMode === "shelf" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rankedEntries.map(({ item: entry, label }) => {
            const status = summarizeSourceReviewStatus(reviewDeck, entry.imageHash);
            const teaser =
              entry.receipt?.missed[0]?.pageLine ||
              entry.receipt?.mixedUp[0]?.correctLine ||
              "";
            return (
              <div
                key={entry.id}
                className="flex flex-col justify-between gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="font-semibold text-[var(--ink-primary)]">{entry.titleGuess}</p>
                    {label && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          label === "Best match"
                            ? "bg-[var(--leaf-soft)] text-[var(--leaf-text)]"
                            : "bg-[var(--neel-soft)] text-[var(--neel-text)]"
                        }`}
                      >
                        {label}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[var(--ink-secondary)]">
                    {entry.quizScore
                      ? `Quiz ${entry.quizScore.score}/${entry.quizScore.total}`
                      : "Not quizzed"}
                    {typeof entry.teachBackScore === "number"
                      ? ` · Taught ${entry.teachBackScore}/10`
                      : ""}
                    {status.totalActive > 0
                      ? ` · ${status.totalActive} to revise (${status.dueNow > 0 ? "due now" : `next review ${status.nextDueLabel}`})`
                      : ""}
                  </p>
                  {teaser && (
                    <p className="line-clamp-2 rounded-[8px] bg-[var(--surface-subtle)] px-2 py-1 text-[10px] italic text-[var(--ink-secondary)]">
                      &ldquo;{teaser}&rdquo;
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onQuizAgain(entry)}
                    className="btn-sutra-secondary min-h-[28px] cursor-pointer rounded-full px-3 text-[10px] font-medium"
                  >
                    Quiz again
                  </button>
                  {status.dueNow > 0 && onOpenReview && (
                    <button
                      type="button"
                      onClick={onOpenReview}
                      className="cursor-pointer rounded-full border border-[var(--kumkum-border)] bg-[var(--kumkum-soft)] px-2.5 py-1 text-[10px] font-medium text-[var(--kumkum-text)]"
                    >
                      {status.dueNow} due
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {visibleEntries.length > 0 && viewMode === "list" && (
        <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
          {rankedEntries.map(({ item: entry, label }) => {
            const langLabel = getOutputLanguage(entry.languageId).label;
            const dateLabel = new Date(entry.createdAt).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
            });
            const dueForReview = isOlderThanOneDay(entry.lastReviewedAt || entry.createdAt);
            const status = summarizeSourceReviewStatus(reviewDeck, entry.imageHash);

            return (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate font-medium text-[var(--ink-primary)]">
                      {entry.titleGuess}
                    </p>
                    {label && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          label === "Best match"
                            ? "bg-[var(--leaf-soft)] text-[var(--leaf-text)]"
                            : "bg-[var(--neel-soft)] text-[var(--neel-text)]"
                        }`}
                      >
                        {label}
                      </span>
                    )}
                  </div>
                  <p className="flex flex-wrap items-center gap-1 text-[11px] text-[var(--ink-secondary)]">
                    <span>{dateLabel}</span>
                    {entry.pageRange ? <span>· {entry.pageRange}</span> : null}
                    <span>· {langLabel}</span>
                    {entry.readingLevel ? (
                      <span>· {getReadingLevelLabel(entry.readingLevel)}</span>
                    ) : null}
                    <span>
                      {entry.quizScore
                        ? `· Quiz ${entry.quizScore.score}/${entry.quizScore.total}`
                        : "· Not quizzed yet"}
                    </span>
                    {typeof entry.teachBackScore === "number" && (
                      <span>· Taught back {entry.teachBackScore}/10</span>
                    )}
                    {entry.readAloudHistory && entry.readAloudHistory.length > 0 && (() => {
                      const last = entry.readAloudHistory[entry.readAloudHistory.length - 1];
                      return (
                        <span>
                          · Read aloud {last.accuracyPct} percent, {last.wpm} wpm
                        </span>
                      );
                    })()}
                    {status.dueNow > 0 ? (
                      <button
                        type="button"
                        onClick={onOpenReview}
                        className="ml-1 cursor-pointer rounded-full border border-[var(--kumkum-border)] bg-[var(--kumkum-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--kumkum-text)]"
                      >
                        {status.dueNow} due now
                      </button>
                    ) : status.totalActive > 0 ? (
                      <span className="ml-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
                        {status.totalActive} in deck, next due {status.nextDueLabel}
                      </span>
                    ) : null}
                  </p>
                  {entry.readAloudHistory && entry.readAloudHistory.length > 0 && (
                    <div
                      className="mt-1.5 flex items-end gap-1"
                      aria-label={`Last ${entry.readAloudHistory.length} read-aloud tries`}
                    >
                      {entry.readAloudHistory.slice(-5).map((t, i) => (
                        <span
                          key={i}
                          className="inline-block w-3.5 rounded-t bg-[var(--sarvam-blue)]/75"
                          style={{ height: `${Math.max(5, Math.round((t.accuracyPct / 100) * 18))}px` }}
                          title={`${t.accuracyPct}% · ${t.wpm} wpm`}
                        />
                      ))}
                      <span className="ml-1 text-[10px] text-[var(--ink-muted)]">
                        last {Math.min(5, entry.readAloudHistory.length)} tries
                      </span>
                    </div>
                  )}
                </div>
                {dueForReview && (
                  <button
                    type="button"
                    onClick={() => onQuizAgain(entry)}
                    className="btn-sutra-secondary min-h-[34px] cursor-pointer rounded-full px-3 py-1 text-[11px] font-medium"
                  >
                    Quiz me again
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {(visibleWords.length > 0 || (onWordGameMatch && onLoadStarterWords)) && (
        <div className="space-y-2 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-[var(--ink-primary)]">
              My words ({visibleWords.length})
            </h4>
            {onWordGameMatch && onLoadStarterWords && (
              <button
                type="button"
                data-tour-play="true"
                onClick={() => setWordGameOpen((v) => !v)}
                className="btn-sutra-secondary min-h-[30px] cursor-pointer rounded-full border-[var(--neel-border)] bg-[var(--neel-soft)] px-3 text-[11px] font-semibold text-[var(--neel-text)]"
              >
                {wordGameOpen ? "Hide game" : "Play"}
              </button>
            )}
          </div>
          {wordGameOpen && onWordGameMatch && onLoadStarterWords && (
            <WordBankGame
              savedWords={savedWords}
              onMatchResult={onWordGameMatch}
              onLoadStarterWords={onLoadStarterWords}
              onClose={() => setWordGameOpen(false)}
            />
          )}
          {visibleWords.length > 0 && (
          <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
            {visibleWords.map((w) => (
              <div
                key={w.id}
                className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-semibold text-[var(--ink-primary)]">
                    {w.word}{" "}
                    <span className="font-normal text-[11px] text-[var(--ink-muted)]">
                      · {getOutputLanguage(w.languageId).label}
                    </span>
                  </p>
                  <p className="text-[11px] text-[var(--ink-secondary)]">{w.meaning}</p>
                  {w.example && (
                    <p className="text-[10px] text-[var(--ink-muted)]">
                      &ldquo;{w.example}&rdquo;
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {onSpeakWord && (
                    <button
                      type="button"
                      onClick={() => onSpeakWord(w.word, w.languageId)}
                      aria-label={`Hear ${w.word}`}
                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-primary)]"
                    >
                      <VolumeIcon className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {onAddWordToReview && (
                    <button
                      type="button"
                      onClick={() => onAddWordToReview(w)}
                      className="cursor-pointer rounded-full border border-[var(--neel-border)] bg-[var(--neel-soft)] px-2.5 py-1 text-[10px] font-medium text-[var(--neel-text)]"
                    >
                      Add to review
                    </button>
                  )}
                  {onRemoveWord && (
                    <button
                      type="button"
                      onClick={() => onRemoveWord(w.id)}
                      className="cursor-pointer rounded-full border border-[var(--border-hairline)] px-2 py-1 text-[10px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          )}
        </div>
      )}
    </section>
  );
}
