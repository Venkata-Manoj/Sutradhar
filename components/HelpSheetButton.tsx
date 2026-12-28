"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "./Icons";

export function HelpSheetButton() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const modal = open ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="How to use Sutradhar"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-[16px] border border-[var(--border-strong)] bg-[var(--surface-panel)] p-5 shadow-xl">
        <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--ink-primary)]">
              How to use Sutradhar
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Five quick steps to read and remember any page.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close help"
            className="inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-full p-1 text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-[var(--ink-primary)]">
          <li>Pick a saved story at the top, or drop/upload your own photo, PDF, or notes.</li>
          <li>Choose your language and a voice: Teacher, Friend, or Storyteller.</li>
          <li>Tap <strong>Listen</strong> in Read to hear it out loud with highlights.</li>
          <li>Open <strong>Ask</strong> to type a question or tap <strong>Talk</strong>.</li>
          <li>Open <strong>Practice</strong> for a quick quiz, then save or share your score.</li>
        </ol>

        <div className="rounded-[12px] border border-[var(--neel-border)] bg-[var(--neel-soft)] p-3.5 text-xs">
          <p className="font-semibold text-[var(--neel-text)]">20-second start</p>
          <p className="mt-1 text-[var(--ink-secondary)]">
            Try Idgah right now. It loads instantly from a saved copy with no login needed.
          </p>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              window.dispatchEvent(
                new CustomEvent("omni:load-sample", {
                  detail: { sampleId: "sample-premchand", scrollToAnswer: true },
                })
              );
            }}
            className="btn-sutra-primary mt-3 min-h-[44px] w-full cursor-pointer rounded-full px-4 text-xs font-semibold"
          >
            Start with Idgah
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="How to use Sutradhar"
        title="Help"
        className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--sarvam-blue)] hover:text-[var(--sarvam-blue)]"
      >
        ?
      </button>
      {mounted && modal ? createPortal(modal, document.body) : null}
    </>
  );
}
