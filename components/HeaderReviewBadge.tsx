"use client";

import { useEffect, useState } from "react";
import {
  getDueReviewCards,
  REVIEW_DECK_KEY,
  type ReviewCard,
} from "@/lib/review-deck";

export function HeaderReviewBadge() {
  const [dueCount, setDueCount] = useState(0);

  useEffect(() => {
    const refresh = () => {
      try {
        const raw = window.localStorage.getItem(REVIEW_DECK_KEY);
        if (!raw) {
          setDueCount(0);
          return;
        }
        const deck = JSON.parse(raw) as ReviewCard[];
        if (!Array.isArray(deck)) {
          setDueCount(0);
          return;
        }
        setDueCount(getDueReviewCards(deck).length);
      } catch {
        setDueCount(0);
      }
    };

    refresh();
    window.addEventListener("sutradhar:review-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("sutradhar:review-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  if (dueCount < 1) return null;

  return (
    <button
      type="button"
      onClick={() => {
        window.dispatchEvent(new CustomEvent("sutradhar:open-review"));
        document.getElementById("studio")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }}
      aria-label={`Review ${dueCount} due cards`}
      className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full border border-[var(--kumkum-border)] bg-[var(--kumkum-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--kumkum-text)] hover:opacity-90"
    >
      <span>Review ({dueCount} due)</span>
    </button>
  );
}
