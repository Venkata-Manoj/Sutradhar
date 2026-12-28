"use client";

import { STUDIO_TABS, type StudioTab } from "@/lib/ux-flow";

export function StudioTabBar({
  activeTab,
  onSelectTab,
  practiceReady = false,
  shareReady = false,
}: {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  practiceReady?: boolean;
  shareReady?: boolean;
}) {
  const renderButton = (tab: { id: StudioTab; label: string }, mobile: boolean) => {
    const isActive = activeTab === tab.id;
    const showDot =
      (tab.id === "practice" && practiceReady) ||
      (tab.id === "share" && shareReady);
    return (
      <button
        key={tab.id}
        type="button"
        role="tab"
        aria-selected={isActive}
        onClick={() => onSelectTab(tab.id)}
        className={`relative inline-flex cursor-pointer items-center justify-center gap-1.5 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[var(--sarvam-blue)] ${
          mobile
            ? "min-h-[48px] flex-1 flex-col px-1 py-1.5 text-[11px]"
            : "min-h-[44px] rounded-full px-4 py-2 text-xs"
        } ${
          isActive
            ? mobile
              ? "border-t-2 border-[var(--sarvam-blue)] bg-[var(--neel-soft)]/70 font-semibold text-[var(--neel-text)]"
              : "bg-[var(--neel-soft)] font-semibold text-[var(--neel-text)] ring-1 ring-[var(--neel-border)]"
            : "text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
        }`}
      >
        <span className="truncate">{tab.label}</span>
        {showDot && (
          <span
            aria-label="New item ready"
            className={`h-2 w-2 rounded-full ${
              tab.id === "share" ? "bg-[var(--leaf)]" : "bg-[var(--sarvam-blue)]"
            } ${mobile ? "absolute right-2 top-2" : ""}`}
          />
        )}
      </button>
    );
  };

  return (
    <>
      {/* Desktop top tabs */}
      <div
        role="tablist"
        aria-label="Guide sections"
        className="hidden flex-wrap items-center gap-2 border-b border-[var(--border-hairline)] bg-[var(--surface-rail)]/50 px-4 py-2.5 md:flex sm:px-5"
      >
        {STUDIO_TABS.map((t) => renderButton(t, false))}
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        role="tablist"
        aria-label="Guide sections"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-[var(--border-hairline)] bg-[var(--surface-panel)]/95 backdrop-blur-sm md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {STUDIO_TABS.map((t) => renderButton(t, true))}
      </nav>
    </>
  );
}
