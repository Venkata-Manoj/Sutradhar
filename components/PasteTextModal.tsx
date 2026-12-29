"use client";

import { useEffect, useRef, useState } from "react";
import { CloseIcon } from "./Icons";

export const MIN_PASTE_CHARS = 40;
export const MAX_PASTE_CHARS = 20_000;

export function validatePastedTextSource(raw: string): string | null {
  const len = raw.trim().length;
  if (len < MIN_PASTE_CHARS) {
    return `Paste at least ${MIN_PASTE_CHARS} characters (got ${len}).`;
  }
  if (len > MAX_PASTE_CHARS) {
    return `Text exceeds the ${MAX_PASTE_CHARS.toLocaleString()}-character limit (got ${len.toLocaleString()}).`;
  }
  return null;
}

export function PasteTextModal({
  open,
  submitting,
  onClose,
  onSubmit,
}: {
  open: boolean;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (text: string, title: string) => void;
}) {
  // Draft stays preserved across Cancel/reopen and clears only after confirmed submission
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    window.setTimeout(() => textareaRef.current?.focus({ preventScroll: true }), 30);
    const onKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === "Escape" && !submitting) {
        evt.preventDefault();
        onClose();
        return;
      }
      if (evt.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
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
  }, [open, onClose, submitting]);

  if (!open) return null;

  const trimmedLen = text.trim().length;
  const effectiveTitle = title.trim() || "Pasted notes";

  function handleLoad() {
    const err = validatePastedTextSource(text);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    onSubmit(text.trim(), effectiveTitle);
    setTitle("");
    setText("");
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Paste text source"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="max-h-[90dvh] w-full max-w-xl space-y-4 overflow-y-auto rounded-[16px] border border-[var(--border-strong)] bg-[var(--surface-panel)] p-5"
      >
        <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
          <div>
            <h3 className="text-base font-semibold text-[var(--ink-primary)]">Paste text source</h3>
            <p className="mt-0.5 text-sm text-[var(--ink-secondary)]">
              Skips scanning. Cancel keeps your previous page and preserves this draft.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close paste text dialog"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="paste-source-title" className="block text-sm font-medium text-[var(--ink-primary)]">
            Title (optional)
          </label>
          <input
            id="paste-source-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Chapter 3 highlights"
            className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--sarvam-blue)] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="paste-source-body" className="block text-sm font-medium text-[var(--ink-primary)]">
            Page text
          </label>
          <textarea
            ref={textareaRef}
            id="paste-source-body"
            rows={8}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Paste notes, a highlight, or a chapter excerpt (40 to 20,000 characters)…"
            className="w-full resize-y rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 text-base leading-relaxed text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--sarvam-blue)] focus:outline-none"
          />
          <p className="text-right font-mono-data text-sm text-[var(--ink-muted)]">
            {trimmedLen.toLocaleString()} / {MAX_PASTE_CHARS.toLocaleString()} chars
          </p>
        </div>

        {trimmedLen >= MIN_PASTE_CHARS && (
          <p className="rounded-[10px] border border-[var(--neel-border)] bg-[var(--neel-soft)] px-3.5 py-2 text-sm text-[var(--neel-text)]">
            Ready to use as <strong>{effectiveTitle}</strong> ({trimmedLen.toLocaleString()} chars, stays in this session).
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-[8px] border border-[var(--error-border)] bg-[var(--error-soft)] px-3 py-2 text-sm text-[var(--error-text)]">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="btn-sutra-secondary min-h-[44px] cursor-pointer rounded-full px-4 text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleLoad}
            className="btn-sutra-primary min-h-[44px] cursor-pointer rounded-full px-5 text-sm font-medium disabled:opacity-55"
          >
            {submitting ? "Loading…" : "Use this text"}
          </button>
        </div>
      </div>
    </div>
  );
}
