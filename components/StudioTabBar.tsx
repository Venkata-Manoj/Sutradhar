"use client";

import { useRef } from "react";
import { PRIMARY_STUDIO_TABS, type StudioTab } from "@/lib/ux-flow";
import { BookmarkIcon } from "./Icons";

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
  const desktopRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const mobileRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function handleTabKeyDown(
    evt: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
    refs: React.MutableRefObject<Array<HTMLButtonElement | null>>
  ) {
    const count = PRIMARY_STUDIO_TABS.length;
    let nextIdx = -1;
    if (evt.key === "ArrowRight") nextIdx = (idx + 1) % count;
    else if (evt.key === "ArrowLeft") nextIdx = (idx - 1 + count) % count;
    else if (evt.key === "Home") nextIdx = 0;
    else if (evt.key === "End") nextIdx = count - 1;
    if (nextIdx < 0) return;
    evt.preventDefault();
    const nextTab = PRIMARY_STUDIO_TABS[nextIdx];
    onSelectTab(nextTab.id);
    refs.current[nextIdx]?.focus();
  }

  const renderPrimaryButton = (
    tab: { id: StudioTab; label: string },
    idx: number,
    mobile: boolean
  ) => {
    const isActive = activeTab === tab.id;
    const isPrimarySelected =
      PRIMARY_STUDIO_TABS.some((t) => t.id === activeTab) ? isActive : idx === 0;
    const showDot = tab.id === "practice" && practiceReady;
    return (
      <button
        key={tab.id}
        ref={(el) => {
          if (mobile) mobileRefs.current[idx] = el;
          else desktopRefs.current[idx] = el;
        }}
        type="button"
        role="tab"
        id={`${mobile ? "m-" : ""}tab-${tab.id}`}
        aria-selected={isActive}
        aria-controls={`panel-${tab.id}`}
        tabIndex={isPrimarySelected ? 0 : -1}
        onKeyDown={(e) => handleTabKeyDown(e, idx, mobile ? mobileRefs : desktopRefs)}
        onClick={() => onSelectTab(tab.id)}
        className={`relative inline-flex cursor-pointer items-center justify-center gap-1.5 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[var(--sarvam-blue)] ${
          mobile
            ? "min-h-[52px] flex-1 px-2 py-2 text-sm"
            : "min-h-[44px] rounded-full px-5 py-2 text-sm"
        } ${
          isActive
            ? mobile
              ? "border-t-2 border-[var(--sarvam-blue)] bg-[var(--neel-soft)]/80 font-semibold text-[var(--neel-text)]"
              : "bg-[var(--neel-soft)] font-semibold text-[var(--neel-text)] ring-1 ring-[var(--neel-border)]"
            : "text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
        }`}
      >
        <span className="truncate">{tab.label}</span>
        {showDot && (
          <span
            aria-label="Practice ready"
            className={`h-2 w-2 rounded-full bg-[var(--sarvam-blue)] ${
              mobile ? "absolute right-2.5 top-2.5" : ""
            }`}
          />
        )}
      </button>
    );
  };

  return (
    <>
      {/* Desktop: 3 primary tabs leading, quiet secondary shortcuts on right */}
      <div className="hidden items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--surface-rail)]/55 px-4 py-2.5 md:flex sm:px-5">
        <div role="tablist" aria-label="Reading workspace" className="flex items-center gap-2">
          {PRIMARY_STUDIO_TABS.map((t, idx) => renderPrimaryButton(t, idx, false))}
        </div>

        <div className="flex items-center gap-2 border-l border-[var(--border-hairline)] pl-3">
          <button
            type="button"
            aria-pressed={activeTab === "shelf"}
            onClick={() => onSelectTab("shelf")}
            className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors ${
              activeTab === "shelf"
                ? "bg-[var(--surface-panel)] text-[var(--ink-primary)] ring-1 ring-[var(--border-strong)]"
                : "text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
            }`}
          >
            <BookmarkIcon className="h-4 w-4 shrink-0" />
            <span>My shelf</span>
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "share"}
            onClick={() => onSelectTab("share")}
            className={`relative inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors ${
              activeTab === "share"
                ? "bg-[var(--leaf-soft)] text-[var(--leaf-text)] ring-1 ring-[var(--leaf-border)]"
                : "text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
            }`}
          >
            <span>Share</span>
            {shareReady && (
              <span
                aria-label="Share ready"
                className="h-2 w-2 rounded-full bg-[var(--leaf)]"
              />
            )}
          </button>
        </div>
      </div>

      {/* Mobile bottom tab bar: 3 clear primary tabs with safe-area padding */}
      <nav
        aria-label="Reading workspace"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-[var(--border-hairline)] bg-[var(--surface-panel)]/95 backdrop-blur-sm md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div role="tablist" aria-label="Primary reading views" className="flex w-full">
          {PRIMARY_STUDIO_TABS.map((t, idx) => renderPrimaryButton(t, idx, true))}
        </div>
        <button
          type="button"
          aria-pressed={activeTab === "share"}
          onClick={() => onSelectTab("share")}
          className={`relative inline-flex min-h-[52px] shrink-0 cursor-pointer items-center justify-center border-l border-[var(--border-hairline)] px-3 text-sm font-medium ${
            activeTab === "share"
              ? "bg-[var(--leaf-soft)] font-semibold text-[var(--leaf-text)]"
              : "text-[var(--ink-secondary)]"
          }`}
        >
          <span>Share</span>
          {shareReady && (
            <span aria-label="Share ready" className="ml-1 h-2 w-2 rounded-full bg-[var(--leaf)]" />
          )}
        </button>
      </nav>
    </>
  );
}
