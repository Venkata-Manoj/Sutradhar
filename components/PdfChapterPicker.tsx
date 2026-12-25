"use client";

import { useEffect, useRef, useState } from "react";
import {
  MAX_CHAPTER_PAGES,
  shouldUseOcrForPage,
  validateChapterSelection,
} from "@/lib/pdf-chapter";
import { CloseIcon } from "./Icons";

export interface PdfPagePreview {
  pageNumber: number;
  thumbUrl: string;
  textLayer: string;
  needsOcr: boolean;
}

export interface PreparedChapterPage {
  pageNumber: number;
  textLayer: string;
  needsOcr: boolean;
  /** Rendered JPEG blob for scanned pages (sent one page at a time to stay <4.5MB). */
  imageBlob?: Blob;
}

export function PdfChapterPicker({
  file,
  open,
  onClose,
  onConfirm,
}: {
  file: File | null;
  open: boolean;
  onClose: () => void;
  onConfirm: (pages: PreparedChapterPage[], fileName: string) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pages, setPages] = useState<PdfPagePreview[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [preparing, setPreparing] = useState(false);
  const pdfRef = useRef<{
    getPage: (n: number) => Promise<{
      getViewport: (o: { scale: number }) => { width: number; height: number };
      render: (o: {
        canvas: HTMLCanvasElement;
        canvasContext: CanvasRenderingContext2D;
        viewport: { width: number; height: number };
      }) => { promise: Promise<void> };
      getTextContent: () => Promise<{ items: Array<{ str?: string }> }>;
    }>;
  } | null>(null);

  useEffect(() => {
    if (!open || !file) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPages([]);
    setSelected([]);

    void (async () => {
      try {
        // Lazy-load pdfjs-dist ONLY when a PDF is picked (same-origin worker)
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const bytes = await file.arrayBuffer();
        const doc = await pdfjs.getDocument({ data: bytes }).promise;
        if (cancelled) return;
        pdfRef.current = doc as unknown as typeof pdfRef.current;

        const totalPages = Math.min(doc.numPages, 40); // preview up to 40 pages
        const previews: PdfPagePreview[] = [];

        for (let i = 1; i <= totalPages; i++) {
          if (cancelled) return;
          const page = await doc.getPage(i);
          const textContent = await page.getTextContent();
          const textLayer = (textContent.items as Array<{ str?: string }>)
            .map((it) => it.str || "")
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();

          const vp = page.getViewport({ scale: 0.35 });
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(vp.width));
          canvas.height = Math.max(1, Math.round(vp.height));
          const ctx = canvas.getContext("2d");
          if (ctx) {
            await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
          }
          previews.push({
            pageNumber: i,
            thumbUrl: canvas.toDataURL("image/jpeg", 0.7),
            textLayer,
            needsOcr: shouldUseOcrForPage(textLayer),
          });
        }

        if (!cancelled) {
          setPages(previews);
          setSelected(previews.slice(0, Math.min(5, previews.length)).map((p) => p.pageNumber));
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? `Could not open PDF (${err.message}).`
              : "Could not read PDF pages in this browser."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, file]);

  if (!open || !file) return null;

  function togglePage(num: number) {
    setError(null);
    setSelected((prev) => {
      if (prev.includes(num)) return prev.filter((n) => n !== num);
      if (prev.length >= MAX_CHAPTER_PAGES) {
        setError(`Maximum ${MAX_CHAPTER_PAGES} pages per chapter. Uncheck a page first.`);
        return prev;
      }
      return [...prev, num].sort((a, b) => a - b);
    });
  }

  async function handleConfirm() {
    const validationErr = validateChapterSelection(selected);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    const doc = pdfRef.current;
    const currentFile = file;
    if (!doc || !currentFile) return;

    setPreparing(true);
    setError(null);
    try {
      const prepared: PreparedChapterPage[] = [];
      for (const pageNum of [...selected].sort((a, b) => a - b)) {
        const preview = pages.find((p) => p.pageNumber === pageNum);
        if (!preview) continue;

        if (!preview.needsOcr) {
          prepared.push({
            pageNumber: pageNum,
            textLayer: preview.textLayer,
            needsOcr: false,
          });
          continue;
        }

        // Render scanned page to JPEG <4.5MB for per-page Document AI OCR
        const page = await doc.getPage(pageNum);
        const vp = page.getViewport({ scale: 1.8 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
        }
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", 0.82)
        );
        prepared.push({
          pageNumber: pageNum,
          textLayer: "",
          needsOcr: true,
          imageBlob: blob ?? undefined,
        });
      }
      onConfirm(prepared, currentFile.name);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed preparing PDF pages.");
    } finally {
      setPreparing(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pick PDF chapter pages"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !preparing) onClose();
      }}
    >
      <div className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-[16px] border border-[var(--border-hairline)] bg-[var(--surface-panel)]">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3 sm:px-5">
          <div>
            <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
              Pick chapter pages ({selected.length}/{MAX_CHAPTER_PAGES} max)
            </h3>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Text pages extract free in your browser. Only scanned pages use Document AI OCR.
            </p>
          </div>
          <button
            type="button"
            disabled={preparing}
            onClick={onClose}
            aria-label="Close PDF picker"
            className="cursor-pointer rounded-full p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {loading && (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="skeleton-shimmer aspect-[3/4] rounded-[10px]" />
              ))}
            </div>
          )}

          {error && (
            <p className="mb-3 rounded-[10px] border border-[var(--error-border)] bg-[var(--error-soft)] px-3 py-2 text-xs text-[var(--error-text)]">
              {error}
            </p>
          )}

          {!loading && pages.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
              {pages.map((p) => {
                const checked = selected.includes(p.pageNumber);
                return (
                  <button
                    key={p.pageNumber}
                    type="button"
                    aria-pressed={checked}
                    onClick={() => togglePage(p.pageNumber)}
                    className={`flex cursor-pointer flex-col overflow-hidden rounded-[10px] border text-left transition-colors ${
                      checked
                        ? "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] ring-1 ring-[var(--sarvam-blue)]"
                        : "border-[var(--border-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <img
                      src={p.thumbUrl}
                      alt={`Page ${p.pageNumber}`}
                      className="aspect-[3/4] w-full object-cover object-top"
                    />
                    <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[10px]">
                      <span className="font-semibold text-[var(--ink-primary)]">
                        p.{p.pageNumber}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-medium ${
                          p.needsOcr
                            ? "bg-[var(--kumkum-soft)] text-[var(--kumkum-text)]"
                            : "bg-[var(--leaf-soft)] text-[var(--leaf-text)]"
                        }`}
                      >
                        {p.needsOcr ? "OCR" : "Text"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--surface-rail)] px-4 py-3 sm:px-5">
          <span className="text-[11px] text-[var(--ink-muted)]">
            {file.name} · max 40,000 chars total
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={preparing}
              onClick={onClose}
              className="btn-sutra-secondary min-h-[38px] cursor-pointer rounded-full px-4 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={loading || preparing || selected.length === 0}
              onClick={() => void handleConfirm()}
              className="btn-sutra-primary min-h-[38px] cursor-pointer rounded-full px-5 text-xs font-medium disabled:opacity-50"
            >
              {preparing ? "Preparing pages…" : `Load ${selected.length} ${selected.length === 1 ? "page" : "pages"}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
