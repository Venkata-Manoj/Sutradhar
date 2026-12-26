"use client";

import { useEffect, useRef } from "react";
import { CloseIcon, VolumeIcon } from "./Icons";

export interface WordHelpPopoverState {
  word: string;
  rect: { top: number; left: number; bottom: number; width: number };
  loading: boolean;
  meaning?: string;
  example?: string;
  exampleIsExact?: boolean;
  cached?: boolean;
  error?: string;
  saved?: boolean;
}

export function WordHelpPopover({
  state,
  isSpeaking = false,
  onClose,
  onSpeak,
  onSave,
}: {
  state: WordHelpPopoverState | null;
  isSpeaking?: boolean;
  onClose: () => void;
  onSpeak: (word: string) => void;
  onSave: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!state) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onOutside = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onOutside);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onOutside);
    };
  }, [state, onClose]);

  if (!state) return null;

  // Collision-aware placement: prefer below then above, and avoid overlapping the left rail controls on desktop
  const viewportW = typeof window !== "undefined" ? window.innerWidth : 390;
  const viewportH = typeof window !== "undefined" ? window.innerHeight : 760;
  const popWidth = Math.min(312, viewportW - 24);
  const estimatedHeight = 210;

  let minLeft = 12;
  if (typeof window !== "undefined" && viewportW >= 1024) {
    const railRect = document.getElementById("studio-left-rail")?.getBoundingClientRect();
    if (railRect && railRect.width > 0 && railRect.right + 12 + popWidth <= viewportW - 12) {
      minLeft = Math.max(minLeft, railRect.right + 12);
    }
  }

  const centerX = state.rect.left + state.rect.width / 2;
  const left = Math.max(minLeft, Math.min(viewportW - popWidth - 12, centerX - popWidth / 2));

  const spaceBelow = viewportH - state.rect.bottom;
  const spaceAbove = state.rect.top;
  const flipAbove = spaceBelow < estimatedHeight && spaceAbove >= 140;
  const style: React.CSSProperties = {
    width: `${popWidth}px`,
    left: `${left}px`,
    maxHeight: `${Math.max(150, viewportH - 24)}px`,
    overflowY: "auto",
    ...(flipAbove
      ? { bottom: `${Math.max(12, viewportH - state.rect.top + 10)}px` }
      : { top: `${Math.max(12, Math.min(viewportH - estimatedHeight, state.rect.bottom + 10))}px` }),
  };

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={`Word help for ${state.word}`}
      style={style}
      className="paper-card fixed z-50 space-y-2 rounded-[14px] border border-[var(--border-strong)] bg-[var(--surface-panel)] p-3.5 shadow-lg"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
            {state.word}
          </p>
          {state.cached && !state.loading && (
            <span className="mt-0.5 inline-block rounded-full border border-[var(--leaf-border)] bg-[var(--leaf-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--leaf-text)]">
              Cached
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onSpeak(state.word)}
            aria-label={
              isSpeaking
                ? `Playing pronunciation of ${state.word}`
                : `Hear pronunciation of ${state.word}`
            }
            aria-pressed={isSpeaking}
            className={`flex h-7 cursor-pointer items-center justify-center gap-1 rounded-full border px-2 text-[10px] font-medium transition-colors ${
              isSpeaking
                ? "border-[var(--sarvam-blue)] bg-[#4250d5] text-white"
                : "border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-primary)] hover:border-[var(--sarvam-blue)]"
            }`}
          >
            <VolumeIcon className={`h-3.5 w-3.5 ${isSpeaking ? "animate-pulse" : ""}`} />
            {isSpeaking && <span>Playing</span>}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close word help"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {state.loading && (
        <div className="space-y-1.5" aria-label="Looking up meaning">
          <div className="skeleton-shimmer h-3 w-5/6 rounded" />
          <div className="skeleton-shimmer h-3 w-2/3 rounded" />
        </div>
      )}

      {state.error && (
        <p className="text-[11px] font-medium text-[var(--error-text)]">{state.error}</p>
      )}

      {!state.loading && !state.error && state.meaning && (
        <div className="space-y-1.5 text-xs">
          <p className="leading-snug text-[var(--ink-primary)]">{state.meaning}</p>
          {state.example && (
            <p className="rounded-[8px] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--ink-secondary)]">
              {state.exampleIsExact === false ? (
                <>
                  <span className="font-medium text-[var(--ink-primary)]">Example: </span>
                  {state.example}
                </>
              ) : (
                <>&ldquo;{state.example}&rdquo;</>
              )}
            </p>
          )}
          <div className="pt-1">
            <button
              type="button"
              disabled={state.saved}
              onClick={onSave}
              className={
                state.saved
                  ? "min-h-[30px] cursor-default rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--ink-secondary)]"
                  : "btn-sutra-secondary min-h-[30px] cursor-pointer rounded-full px-3 text-[11px] font-medium"
              }
            >
              {state.saved ? "Saved to My words" : "Save word"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
