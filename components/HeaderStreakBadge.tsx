"use client";

import { useEffect, useState } from "react";
import { computeDayStreak, READING_TRAIL_KEY, type ReadingTrailEntry } from "@/lib/reading-trail";

export function HeaderStreakBadge() {
  const [streak, setStreak] = useState(0);

  useEffect(() => {
    const refresh = () => {
      try {
        const raw = window.localStorage.getItem(READING_TRAIL_KEY);
        if (!raw) {
          setStreak(0);
          return;
        }
        const entries = JSON.parse(raw) as ReadingTrailEntry[];
        const hasQuiz = Array.isArray(entries) && entries.some((e) => Boolean(e.quizScore));
        setStreak(hasQuiz ? computeDayStreak(entries) : 0);
      } catch {
        setStreak(0);
      }
    };

    refresh();
    window.addEventListener("sutradhar:trail-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("sutradhar:trail-updated", refresh);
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
