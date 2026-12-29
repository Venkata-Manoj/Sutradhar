"use client";

import { BookmarkIcon, SlidersIcon } from "./Icons";

export function HeaderQuickLinks({ compact = false }: { compact?: boolean }) {
  function openShelf() {
    window.dispatchEvent(new CustomEvent("sutradhar:open-shelf"));
    document.getElementById("studio")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function openSettings() {
    window.dispatchEvent(new CustomEvent("sutradhar:open-settings"));
  }

  const cls = compact
    ? "inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-3.5 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--sarvam-blue)] hover:text-[var(--sarvam-blue)]"
    : "hidden min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)] sm:inline-flex";

  return (
    <>
      <button type="button" onClick={openShelf} className={cls}>
        <BookmarkIcon className="h-4 w-4 shrink-0" />
        <span>My shelf</span>
      </button>
      <button type="button" onClick={openSettings} className={cls}>
        <SlidersIcon className="h-4 w-4 shrink-0" />
        <span>Settings</span>
      </button>
    </>
  );
}
