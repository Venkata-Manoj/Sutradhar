"use client";

import { useRef } from "react";
import { getOutputLanguage } from "@/lib/languages";
import { getReadingLevelLabel } from "@/lib/reading-level";
import { summarizeSourceReviewStatus, type ReviewCard } from "@/lib/review-deck";
import type { SavedWord } from "@/lib/word-help";
import { VolumeIcon } from "./Icons";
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
  onClearTrail: () => void;
}) {
  const importRef = useRef<HTMLInputElement>(null);

  if (entries.length === 0 && deckCount === 0 && savedWords.length === 0) return null;

  const streak = computeDayStreak(entries, Date.now(), reviewDays);

  return (
    <section
      aria-label="Reading trail"
      className="paper-card space-y-3 rounded-[16px] border border-[var(--border-hairline)] p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Reading trail</h3>
          <span className="rounded-full bg-[var(--neel-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--neel-text)]">
            {streak} day streak
          </span>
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

      {entries.length > 0 && (
        <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
          {entries.map((entry) => {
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
                  <p className="truncate font-medium text-[var(--ink-primary)]">
                    {entry.titleGuess}
                  </p>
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

      {savedWords.length > 0 && (
        <div className="space-y-2 pt-2">
          <h4 className="text-xs font-semibold text-[var(--ink-primary)]">
            My words ({savedWords.length})
          </h4>
          <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
            {savedWords.map((w) => (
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
        </div>
      )}
    </section>
  );
}
