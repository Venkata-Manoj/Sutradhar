"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SAMPLE_INPUTS, type SampleInput } from "@/lib/sample-inputs";
import { CameraIcon, CloseIcon, FileDocIcon, UploadIcon } from "./Icons";

export function ChangePageModal({
  open,
  isOnline = true,
  onClose,
  onSelectSample,
  onUpload,
  onCamera,
  onPaste,
}: {
  open: boolean;
  isOnline?: boolean;
  onClose: () => void;
  onSelectSample: (sample: SampleInput) => void;
  onUpload: () => void;
  onCamera: () => void;
  onPaste: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => {
      dialogRef.current?.querySelector<HTMLElement>("button, [href]")?.focus({ preventScroll: true });
    }, 20);
    const onKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === "Escape") {
        onClose();
        return;
      }
      if (evt.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], summary, [tabindex]:not([tabindex="-1"])'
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
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      prevFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const bookSamples = SAMPLE_INPUTS.filter((s) => s.kind === "book");
  const plaqueSamples = SAMPLE_INPUTS.filter((s) => s.kind !== "book");

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Change page"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-[16px] border border-[var(--border-strong)] bg-[var(--surface-panel)] p-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--ink-primary)]">
              Change page
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Pick a saved story or add your own photo, PDF, or notes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close page picker"
            className="inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-full p-1 text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--ink-primary)]">
            Stories
          </p>
          <div className="grid gap-2">
            {bookSamples.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  onSelectSample(s);
                  onClose();
                }}
                className="flex min-h-[44px] w-full cursor-pointer flex-col items-start justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3.5 py-2 text-left transition-colors hover:border-[var(--sarvam-blue)]"
              >
                <span className="text-xs font-semibold text-[var(--ink-primary)]">
                  {s.title}
                </span>
                <span className="text-[11px] text-[var(--ink-muted)]">
                  {s.subtitle}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
          <p className="text-xs font-semibold text-[var(--ink-primary)]">
            Use your own page
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => {
                onClose();
                onUpload();
              }}
              className="btn-sutra-secondary flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] px-2 text-xs font-medium disabled:opacity-55"
            >
              <UploadIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Upload</span>
            </button>
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => {
                onClose();
                onCamera();
              }}
              className="btn-sutra-secondary flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] px-2 text-xs font-medium disabled:opacity-55"
            >
              <CameraIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Camera</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onPaste();
              }}
              className="btn-sutra-secondary flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] px-2 text-xs font-medium"
            >
              <FileDocIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Paste</span>
            </button>
          </div>
        </div>

        {plaqueSamples.length > 0 && (
          <details className="border-t border-[var(--border-hairline)] pt-3">
            <summary className="cursor-pointer text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
              More samples (plaques &amp; signs)
            </summary>
            <div className="mt-2 grid gap-1.5">
              {plaqueSamples.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    onSelectSample(s);
                    onClose();
                  }}
                  className="flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-left text-xs text-[var(--ink-primary)] hover:border-[var(--sarvam-blue)]"
                >
                  <span className="font-medium">{s.title}</span>
                  <span className="text-[11px] text-[var(--ink-muted)]">{s.subtitle}</span>
                </button>
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
