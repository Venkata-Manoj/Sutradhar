"use client";

import { useState } from "react";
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
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  function handleLoad() {
    const err = validatePastedTextSource(text);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    onSubmit(text.trim(), title.trim() || "Pasted notes");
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
      <div className="max-h-[90dvh] w-full max-w-xl space-y-3 overflow-y-auto rounded-[16px] border border-[var(--border-strong)] bg-[var(--surface-panel)] p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Paste text source</h3>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Skips OCR. Works with explain, story, quiz, word help, receipt, and Teach it back.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close paste text dialog"
            className="cursor-pointer rounded-full p-1 text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Optional title (e.g. Chapter 3 highlights)"
          className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--sarvam-blue)] focus:outline-none"
        />

        <div className="space-y-1">
          <textarea
            rows={8}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Paste notes, a highlight, or a chapter excerpt (40 to 20,000 characters)…"
            className="w-full resize-y rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--sarvam-blue)] focus:outline-none"
          />
          <p className="text-right font-mono-data text-[10px] text-[var(--ink-muted)]">
            {text.trim().length.toLocaleString()} / {MAX_PASTE_CHARS.toLocaleString()} chars
          </p>
        </div>

        {error && (
          <p className="rounded-[8px] border border-[var(--error-border)] bg-[var(--error-soft)] px-3 py-2 text-xs text-[var(--error-text)]">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="btn-sutra-secondary min-h-[38px] cursor-pointer rounded-full px-4 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleLoad}
            className="btn-sutra-primary min-h-[38px] cursor-pointer rounded-full px-5 text-xs font-medium disabled:opacity-55"
          >
            {submitting ? "Loading…" : "Use this text"}
          </button>
        </div>
      </div>
    </div>
  );
}
