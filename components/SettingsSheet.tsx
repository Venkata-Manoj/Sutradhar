"use client";

import { useEffect, useRef } from "react";
import type { UserSettings } from "@/lib/settings";
import { CloseIcon } from "./Icons";

export function SettingsSheet({
  open,
  settings,
  onChange,
  onClose,
}: {
  open: boolean;
  settings: UserSettings;
  onChange: (patch: Partial<UserSettings>) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    window.setTimeout(() => {
      dialogRef.current?.querySelector<HTMLElement>("button, input")?.focus({ preventScroll: true });
    }, 20);
    const onKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === "Escape") {
        onClose();
        return;
      }
      if (evt.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (evt.shiftKey && document.activeElement === first) {
          evt.preventDefault();
          last.focus();
        } else if (!evt.shiftKey && document.activeElement === last) {
          evt.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      prevFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reading settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-[16px] border border-[var(--border-strong)] bg-[var(--surface-panel)] p-5"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">Reading settings</h2>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Saved locally in this browser and applied right away.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="cursor-pointer rounded-full p-1 text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span>
              <span className="block font-medium text-[var(--ink-primary)]">Auto-play voice</span>
              <span className="block text-[11px] text-[var(--ink-muted)]">
                Read answers aloud when ready.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.autoPlayVoice && !settings.dataSaver}
              disabled={settings.dataSaver}
              onChange={(e) => onChange({ autoPlayVoice: e.target.checked })}
              className="h-4 w-4 accent-[var(--sarvam-blue)]"
            />
          </label>

          <div className="flex items-center justify-between gap-3">
            <span>
              <span className="block font-medium text-[var(--ink-primary)]">Quiz length</span>
              <span className="block text-[11px] text-[var(--ink-muted)]">
                Questions per single page quiz.
              </span>
            </span>
            <div className="inline-flex rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-0.5">
              {([3, 5] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={settings.quizLength === n}
                  onClick={() => onChange({ quizLength: n })}
                  className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-medium ${
                    settings.quizLength === n
                      ? "bg-[#4250d5] text-white"
                      : "text-[var(--ink-secondary)]"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span>
              <span className="block font-medium text-[var(--ink-primary)]">Data saver</span>
              <span className="block text-[11px] text-[var(--ink-muted)]">
                Text only, no auto audio, stronger image compression.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.dataSaver}
              onChange={(e) => onChange({ dataSaver: e.target.checked })}
              className="h-4 w-4 accent-[var(--sarvam-blue)]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span>
              <span className="block font-medium text-[var(--ink-primary)]">Easy reading font</span>
              <span className="block text-[11px] text-[var(--ink-muted)]">
                Larger Atkinson Hyperlegible font with extra line spacing.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.easyReadingFont}
              onChange={(e) => onChange({ easyReadingFont: e.target.checked })}
              className="h-4 w-4 accent-[var(--sarvam-blue)]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span>
              <span className="block font-medium text-[var(--ink-primary)]">Show citations</span>
              <span className="block text-[11px] text-[var(--ink-muted)]">
                Show (p.N) chips and tap-to-highlight source lines.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.showCitations}
              onChange={(e) => onChange({ showCitations: e.target.checked })}
              className="h-4 w-4 accent-[var(--sarvam-blue)]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span>
              <span className="block font-medium text-[var(--ink-primary)]">Kid mode</span>
              <span className="block text-[11px] text-[var(--ink-muted)]">
                Locks Easy level, hides Deep and trace panel, gentler quiz text.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.kidMode}
              onChange={(e) => onChange({ kidMode: e.target.checked })}
              className="h-4 w-4 accent-[var(--sarvam-blue)]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3">
            <span>
              <span className="block font-medium text-[var(--ink-primary)]">
                Show how it works (for developers)
              </span>
              <span className="block text-[11px] text-[var(--ink-muted)]">
                {settings.showDevTools
                  ? "Shows advanced routing, OCR codes, model names, and trace panel. Also enabled by ?dev=1."
                  : "Off by default."}
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.showDevTools}
              onChange={(e) => onChange({ showDevTools: e.target.checked })}
              className="h-4 w-4 accent-[var(--sarvam-blue)]"
            />
          </label>

          <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-3">
            <div className="flex justify-between">
              <span className="font-medium text-[var(--ink-primary)]">Voice speed</span>
              <span className="font-mono-data text-[var(--ink-secondary)]">
                {settings.voiceSpeed.toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.4}
              step={0.05}
              value={settings.voiceSpeed}
              aria-label="Voice speed"
              onChange={(e) => onChange({ voiceSpeed: Number(e.target.value) })}
              className="w-full accent-[var(--sarvam-blue)]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
