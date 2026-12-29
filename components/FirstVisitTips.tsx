"use client";

import { useEffect, useState } from "react";
import { FIRST_VISIT_TIPS_KEY } from "@/lib/ux-flow";
import { CloseIcon } from "./Icons";

const TIPS = [
  "Pick a story or open Use my page.",
  "Listen in your language with sentence highlights.",
  "Try the quick quiz to check what you understood.",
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
      className="flex flex-wrap items-center justify-between gap-2.5 rounded-[12px] border border-[var(--neel-border)] bg-[var(--neel-soft)]/70 px-3.5 py-2.5 text-xs text-[var(--neel-text)]"
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm font-semibold leading-tight">New here?</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm leading-snug text-[var(--ink-primary)]">
          {TIPS.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
      <button
        type="button"
        onClick={dismiss}
        title="Dismiss quick start tips"
        className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--neel-border)] bg-[var(--surface-panel)] px-3.5 text-sm font-medium text-[var(--neel-text)]"
      >
        <CloseIcon className="h-3.5 w-3.5" />
        <span>Got it</span>
      </button>
    </aside>
  );
}
