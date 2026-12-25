"use client";

import { getOutputLanguage } from "@/lib/languages";
import {
  computeDayStreak,
  isOlderThanOneDay,
  type ReadingTrailEntry,
} from "@/lib/reading-trail";

export function ReadingTrail({
  entries,
  onQuizAgain,
  onClearTrail,
}: {
  entries: ReadingTrailEntry[];
  onQuizAgain: (entry: ReadingTrailEntry) => void;
  onClearTrail: () => void;
}) {
  if (entries.length === 0) return null;

  const streak = computeDayStreak(entries);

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
        <button
          type="button"
          onClick={onClearTrail}
          className="cursor-pointer rounded-full border border-[var(--border-hairline)] px-3 py-1 text-[11px] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
        >
          Clear trail
        </button>
      </div>

      <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
        {entries.map((entry) => {
          const langLabel = getOutputLanguage(entry.languageId).label;
          const dateLabel = new Date(entry.createdAt).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
          });
          const dueForReview = isOlderThanOneDay(entry.lastReviewedAt || entry.createdAt);

          return (
            <div
              key={entry.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-[var(--ink-primary)]">
                  {entry.titleGuess}
                </p>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  {dateLabel}
                  {entry.pageRange ? ` · ${entry.pageRange}` : ""} · {langLabel}
                  {entry.quizScore
                    ? ` · Quiz ${entry.quizScore.score}/${entry.quizScore.total}`
                    : " · Not quizzed yet"}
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
    </section>
  );
}
