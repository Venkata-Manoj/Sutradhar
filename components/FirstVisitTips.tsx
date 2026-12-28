"use client";

import { useEffect, useState } from "react";
import { FIRST_VISIT_TIPS_KEY } from "@/lib/ux-flow";
import { CloseIcon } from "./Icons";

const TIPS = [
  "1. Pick a story above or upload your own page.",
  "2. Tap Listen to hear it with sentence highlighting.",
  "3. Tap Quiz me to test what you remember.",
];

export function FirstVisitTips() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(FIRST_VISIT_TIPS_KEY) !== "seen") {
        setVisible(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  function dismiss() {
    setVisible(false);
    try {
      window.localStorage.setItem(FIRST_VISIT_TIPS_KEY, "seen");
    } catch {
      // ignore storage errors
    }
  }

  if (!visible) return null;

  return (
    <aside
      aria-label="Quick start tips"
      className="mb-4 flex flex-wrap items-start justify-between gap-3 rounded-[14px] border border-[var(--neel-border)] bg-[var(--neel-soft)]/60 px-4 py-3 text-xs text-[var(--neel-text)]"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-semibold">New here? Three quick tips:</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--ink-primary)]">
          {TIPS.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss quick start tips"
        className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--neel-border)] bg-[var(--surface-panel)] px-3 text-[11px] font-medium text-[var(--neel-text)]"
      >
        <CloseIcon className="h-3.5 w-3.5" />
        <span>Got it</span>
      </button>
    </aside>
  );
}
