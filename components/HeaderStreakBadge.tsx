"use client";

import { useEffect, useState } from "react";
import { computeDayStreak, READING_TRAIL_KEY, type ReadingTrailEntry } from "@/lib/reading-trail";
import { REVIEW_DAYS_KEY } from "@/lib/review-deck";

export function HeaderStreakBadge() {
  const [streak, setStreak] = useState(0);

  useEffect(() => {
    const refresh = () => {
      try {
        const raw = window.localStorage.getItem(READING_TRAIL_KEY);
        const rawReviewDays = window.localStorage.getItem(REVIEW_DAYS_KEY);
        const reviewDays: string[] = rawReviewDays ? JSON.parse(rawReviewDays) : [];
        const entries: ReadingTrailEntry[] = raw ? JSON.parse(raw) : [];
        const hasQuiz = Array.isArray(entries) && entries.some((e) => Boolean(e.quizScore));
        const hasReview = Array.isArray(reviewDays) && reviewDays.length > 0;
        setStreak(
          hasQuiz || hasReview
            ? computeDayStreak(Array.isArray(entries) ? entries : [], Date.now(), Array.isArray(reviewDays) ? reviewDays : [])
            : 0
        );
      } catch {
        setStreak(0);
      }
    };

    refresh();
    window.addEventListener("sutradhar:trail-updated", refresh);
    window.addEventListener("sutradhar:review-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("sutradhar:trail-updated", refresh);
      window.removeEventListener("sutradhar:review-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  if (streak < 1) return null;

  return (
    <a
      href="#studio"
      className="hidden items-center gap-1 rounded-full border border-[var(--neel-border)] bg-[var(--neel-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--neel-text)] sm:inline-flex"
      title="Reading quiz streak saved in this browser"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[var(--sarvam-blue)]" aria-hidden="true" />
      <span>
        {streak} {streak === 1 ? "day" : "days"} streak
      </span>
    </a>
  );
}
