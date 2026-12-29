"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import {
  buildListenPath,
  MAX_LISTEN_TEXT_CHARS,
  sanitizeListenText,
  type ListenSourceKind,
} from "@/lib/listen-mode";
import { CloseIcon } from "./Icons";

export function ListenLinkModal({
  open,
  sourceId,
  title,
  initialText,
  languageId,
  readingLevel,
  isSample = false,
  sourceKind = "photo",
  onClose,
}: {
  open: boolean;
  sourceId: string;
  title: string;
  initialText: string;
  languageId: string;
  readingLevel: string;
  isSample?: boolean;
  sourceKind?: ListenSourceKind;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [text, setText] = useState(initialText.slice(0, MAX_LISTEN_TEXT_CHARS));
  const [baseText, setBaseText] = useState(sanitizeListenText(initialText));
  const [savedText, setSavedText] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listenUrl, setListenUrl] = useState<string | null>(null);
  const [svgMarkup, setSvgMarkup] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const initializedForRef = useRef<string | null>(null);
  const initialTextRef = useRef(initialText);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    initialTextRef.current = initialText;
  }, [initialText]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDirty = savedText !== null
    ? sanitizeListenText(text) !== savedText
    : sanitizeListenText(text) !== baseText;

  const requestClose = useRef(() => {});
  requestClose.current = () => {
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    onCloseRef.current();
  };

  // Effect 1: Initialize draft and link ONLY when opening or when sourceId changes.
  // Parent re-renders (e.g. toast expiry) must NEVER wipe edits or the generated link.
  useEffect(() => {
    if (!open) {
      initializedForRef.current = null;
      return;
    }
    if (initializedForRef.current === sourceId) return;
    initializedForRef.current = sourceId;
    const initialClean = sanitizeListenText(initialTextRef.current);
    setText(initialClean);
    setBaseText(initialClean);
    setSavedText(null);
    setError(null);
    setListenUrl(null);
    setSvgMarkup("");
    setCopied(false);
    setConfirmDiscard(false);
  }, [open, sourceId]);

  // Effect 2: Focus, scroll lock, and keyboard trap — strictly separate from draft initialization.
  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => textareaRef.current?.focus({ preventScroll: true }), 40);

    const onKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === "Escape") {
        evt.preventDefault();
        requestClose.current();
        return;
      }
      if (evt.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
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
  }, [open]);

  function handleTextChange(nextVal: string) {
    const clipped = nextVal.slice(0, MAX_LISTEN_TEXT_CHARS);
    setText(clipped);
    setConfirmDiscard(false);
    // Invalidate an existing generated link ONLY when the actual sanitized content changes
    if (listenUrl && savedText !== null && sanitizeListenText(clipped) !== savedText) {
      setListenUrl(null);
      setSvgMarkup("");
      setCopied(false);
    }
  }

  async function handleGenerate() {
    const cleaned = sanitizeListenText(text);
    if (!cleaned) {
      setError("Add readable text before making a listening link.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      // Save checked text to server (samples also save edits, or resolve from cache offline)
      const res = await fetch("/api/listen-source", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceId,
          title,
          text: cleaned,
          sourceKind: isSample ? "sample" : sourceKind,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        sourceId?: string;
        error?: string;
      };
      let shareId = data.sourceId || "";
      if (!res.ok || !shareId) {
        if (isSample && typeof navigator !== "undefined" && !navigator.onLine) {
          shareId = sourceId;
        } else {
          throw new Error(data.error || "Could not save listening link.");
        }
      }
      const path = buildListenPath({
        sourceId: shareId,
        languageId,
        level: readingLevel,
      });
      const fullUrl =
        typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
      setSavedText(cleaned);
      setBaseText(cleaned);
      setConfirmDiscard(false);
      setListenUrl(fullUrl);
      QRCode.toString(fullUrl, {
        type: "svg",
        width: 200,
        margin: 2,
        color: { dark: "#141414", light: "#ffffff" },
      })
        .then(setSvgMarkup)
        .catch(() => setSvgMarkup(""));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save listening link.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCopy() {
    if (!listenUrl) return;
    try {
      await navigator.clipboard.writeText(listenUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  if (!open || !mounted) return null;

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="listen-link-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose.current();
      }}
    >
      <div
        ref={dialogRef}
        className="max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-[16px] border border-[var(--border-strong)] bg-[var(--surface-panel)] p-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
          <div>
            <h2 id="listen-link-title" className="text-base font-semibold text-[var(--ink-primary)]">
              Make a listening link
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Read this once. Fix anything the scan got wrong, so the reader hears the right words.
            </p>
          </div>
          <button
            type="button"
            onClick={() => requestClose.current()}
            aria-label="Close listening link modal"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-full p-1 text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {!listenUrl ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="listen-check-text" className="block text-sm font-medium text-[var(--ink-primary)]">
                Checked page text
              </label>
              <span className="font-mono-data text-sm text-[var(--ink-muted)]">
                {text.length.toLocaleString()} / {MAX_LISTEN_TEXT_CHARS.toLocaleString()} chars
              </span>
            </div>
            {sanitizeListenText(text) !== baseText && (
              <p className="rounded-[8px] border border-[var(--leaf-border)] bg-[var(--leaf-soft)] px-3 py-1.5 text-sm text-[var(--leaf-text)]">
                Corrections made ({sanitizeListenText(text).length - baseText.length >= 0 ? "+" : ""}
                {sanitizeListenText(text).length - baseText.length} chars from original).
              </p>
            )}
            <textarea
              ref={textareaRef}
              id="listen-check-text"
              rows={7}
              maxLength={MAX_LISTEN_TEXT_CHARS}
              value={text}
              onChange={(e) => handleTextChange(e.target.value)}
              className="w-full resize-y rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface-canvas)] p-3 text-base leading-relaxed text-[var(--ink-primary)] focus:border-[var(--sarvam-blue)] focus:outline-none"
            />
            <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-rail)]/65 px-3 py-2 text-sm text-[var(--ink-secondary)]">
              <span className="font-semibold text-[var(--ink-primary)]">What will be sent:</span>{" "}
              {title} · {languageId} · {readingLevel} · {sanitizeListenText(text).length.toLocaleString()} chars · expires in 7 days.
            </div>
            {confirmDiscard && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--turmeric-border)] bg-[var(--turmeric-soft)] px-3 py-2 text-sm text-[var(--turmeric-text)]"
              >
                <span>You have unsaved edits. Discard them?</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(false)}
                    className="btn-sutra-secondary min-h-[36px] cursor-pointer rounded-full px-3 text-sm font-semibold"
                  >
                    Keep editing
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDiscard(false);
                      onCloseRef.current();
                    }}
                    className="min-h-[36px] cursor-pointer rounded-full bg-[#b81514] px-3 text-sm font-semibold text-white"
                  >
                    Discard edits
                  </button>
                </div>
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm text-[var(--error-text)]">
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-[var(--ink-muted)]">
                Works for 7 days. Max 6,000 characters.
              </span>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleGenerate()}
                className="btn-sutra-primary min-h-[44px] cursor-pointer rounded-full px-5 text-sm font-semibold disabled:opacity-55"
              >
                {saving ? "Saving…" : "Save and make link"}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-[12px] border border-[var(--neel-border)] bg-[var(--neel-soft)] px-3.5 py-2.5 text-sm font-medium text-[var(--neel-text)]">
              Works for 7 days. Open this link on the reader&apos;s phone — no login needed. Human TalkBack and VoiceOver testing is still pending.
            </div>
            {svgMarkup && (
              <div className="flex justify-center">
                <div
                  role="img"
                  aria-label="QR code for listening link"
                  className="rounded-[12px] border border-[var(--border-hairline)] bg-white p-2"
                  dangerouslySetInnerHTML={{ __html: svgMarkup }}
                />
              </div>
            )}
            <input
              type="text"
              readOnly
              value={listenUrl}
              aria-label="Listening link URL"
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 font-mono-data text-xs text-[var(--ink-primary)]"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="btn-sutra-primary min-h-[44px] flex-1 cursor-pointer rounded-full px-4 text-xs font-semibold"
              >
                {copied ? "Copied" : "Copy link"}
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Listen to "${title}" in Sutradhar (works for 7 days): ${listenUrl}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-sutra-secondary inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border-[var(--leaf-border)] bg-[var(--leaf-soft)] px-4 text-xs font-semibold text-[var(--leaf-text)]"
              >
                WhatsApp
              </a>
              <a
                href={listenUrl}
                className="btn-sutra-secondary inline-flex min-h-[44px] items-center justify-center rounded-full px-4 text-xs font-medium"
              >
                Open
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
