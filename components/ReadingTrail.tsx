"use client";

import { useRef } from "react";
import { getOutputLanguage } from "@/lib/languages";
import { getReadingLevelLabel } from "@/lib/reading-level";
import {
  computeDayStreak,
  isOlderThanOneDay,
  type ReadingTrailEntry,
} from "@/lib/reading-trail";

export function ReadingTrail({
  entries,
  reviewDays = [],
  reviewCountByHash = {},
  deckCount = 0,
  onQuizAgain,
  onOpenReview,
  onExportDeck,
  onImportDeck,
  onClearTrail,
}: {
  entries: ReadingTrailEntry[];
  reviewDays?: string[];
  reviewCountByHash?: Record<string, number>;
  deckCount?: number;
  onQuizAgain: (entry: ReadingTrailEntry) => void;
  onOpenReview?: () => void;
  onExportDeck?: () => void;
  onImportDeck?: (file: File) => void;
  onClearTrail: () => void;
}) {
  const importRef = useRef<HTMLInputElement>(null);

  if (entries.length === 0 && deckCount === 0) return null;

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
          {onExportDeck && deckCount > 0 && (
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
            const reviewCount = reviewCountByHash[entry.imageHash] || 0;

            return (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-[var(--ink-primary)]">
                    {entry.titleGuess}
                  </p>
                  <p className="flex flex-wrap items-center gap-1 text-[11px] text-[var(--ink-muted)]">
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
                    {reviewCount > 0 && (
                      <button
                        type="button"
                        onClick={onOpenReview}
                        className="ml-1 cursor-pointer rounded-full bg-[var(--kumkum-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--kumkum-text)] hover:opacity-90"
                      >
                        {reviewCount} to review
                      </button>
                    )}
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
    </section>
  );
}
