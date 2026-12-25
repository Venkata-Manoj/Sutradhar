"use client";

import { useEffect, useRef, useState } from "react";
import { UploadIcon } from "./Icons";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "application/pdf",
]);

export function validateDroppedFile(file: File): string | null {
  const okType =
    ALLOWED_MIME.has(file.type) || /\.(png|jpe?g|webp|pdf)$/i.test(file.name);
  if (!okType) {
    return "Unsupported file type. Drop a PNG, JPG, WebP, or PDF.";
  }
  if (file.size > MAX_BYTES) {
    return "File exceeds the 10 MB limit. Choose a smaller image or PDF.";
  }
  return null;
}

export function FullPageDropOverlay({
  guideMode = "plaque",
  onFileAccepted,
  onInvalidFile,
}: {
  guideMode?: "plaque" | "book";
  onFileAccepted: (file: File) => void;
  onInvalidFile: (message: string) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [shakeError, setShakeError] = useState<string | null>(null);
  const dragCounterRef = useRef(0);

  useEffect(() => {
    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes("Files");

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragCounterRef.current += 1;
      setDragging(true);
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) setDragging(false);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };

    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragCounterRef.current = 0;
      const file = e.dataTransfer?.files?.[0];
      if (!file) {
        setDragging(false);
        return;
      }
      const err = validateDroppedFile(file);
      if (err) {
        setShakeError(err);
        onInvalidFile(err);
        window.setTimeout(() => {
          setShakeError(null);
          setDragging(false);
        }, 900);
        return;
      }
      setDragging(false);
      onFileAccepted(file);
    };

    const onPaste = (e: ClipboardEvent) => {
      const items = Array.from(e.clipboardData?.items ?? []);
      const imgItem = items.find((i) => i.type.startsWith("image/"));
      if (!imgItem) return;
      const blob = imgItem.getAsFile();
      if (!blob) return;
      const file = new File(
        [blob],
        `pasted-${Date.now()}.${blob.type.split("/")[1] || "png"}`,
        { type: blob.type }
      );
      const err = validateDroppedFile(file);
      if (err) {
        onInvalidFile(err);
        return;
      }
      onFileAccepted(file);
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("paste", onPaste);
    };
  }, [onFileAccepted, onInvalidFile]);

  if (!dragging) return null;

  return (
    <div
      aria-live="assertive"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--surface-canvas)]/90 p-6 backdrop-blur-sm"
    >
      <div
        className={`flex max-w-md flex-col items-center space-y-4 rounded-[20px] border-2 border-dashed bg-[var(--surface-panel)] px-10 py-12 text-center transition-colors ${
          shakeError
            ? "quiz-opt-wrong border-[var(--error-accent)]"
            : "drop-zone-dash border-[var(--sarvam-blue)]"
        }`}
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--neel-soft)] text-[var(--neel-text)]">
          <UploadIcon className="h-5 w-5" />
        </div>
        <p className="font-[family-name:var(--font-display)] text-xl font-semibold text-[var(--ink-primary)]">
          {shakeError
            ? "Cannot read that file"
            : guideMode === "book"
              ? "Drop a book page or chapter PDF"
              : "Drop your plaque or page"}
        </p>
        <p className="text-xs text-[var(--ink-secondary)]">
          {shakeError || "PNG, JPG, WebP, or PDF up to 10 MB · you can also paste (Ctrl+V)"}
        </p>
        <svg viewBox="0 0 120 16" className="h-4 w-28" aria-hidden="true">
          <path
            d="M4 12 C28 2, 52 2, 60 8 C68 14, 92 14, 116 4"
            fill="none"
            stroke="url(#drop-thread-grad)"
            strokeWidth="2"
            strokeLinecap="round"
            className="thread-weave-path"
          />
          <defs>
            <linearGradient id="drop-thread-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#4250d5" />
              <stop offset="55%" stopColor="#6a88e2" />
              <stop offset="100%" stopColor="#e96c2f" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    </div>
  );
}
