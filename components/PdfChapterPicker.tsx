"use client";

import { useEffect, useRef, useState } from "react";
import {
  MAX_CHAPTER_PAGES,
  parsePageRangeInput,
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
  const [skeletonCount, setSkeletonCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pages, setPages] = useState<PdfPagePreview[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [rangeInput, setRangeInput] = useState("");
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
    setSkeletonCount(0);
    setError(null);
    setPages([]);
    setSelected([]);
    setRangeInput("");

    void (async () => {
      try {
        // Lazy-load pdfjs-dist ONLY when a PDF is picked (same-origin worker)
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const bytes = await file.arrayBuffer();
        const doc = await pdfjs.getDocument({ data: bytes }).promise;
        if (cancelled) return;
        pdfRef.current = doc as unknown as typeof pdfRef.current;

        // Read numPages first and render exact skeleton slots right away
        const totalPages = Math.min(doc.numPages, 40);
        setSkeletonCount(totalPages);

        const defaultSelect = Array.from(
          { length: Math.min(5, totalPages) },
          (_, idx) => idx + 1
        );
        setSelected(defaultSelect);

        // Render page 1 FIRST so the modal feels responsive immediately, then stream the rest
        const renderOne = async (pageNum: number): Promise<PdfPagePreview> => {
          const page = await doc.getPage(pageNum);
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
          return {
            pageNumber: pageNum,
            thumbUrl: canvas.toDataURL("image/jpeg", 0.7),
            textLayer,
            needsOcr: shouldUseOcrForPage(textLayer),
          };
        };

        if (totalPages >= 1) {
          const first = await renderOne(1);
          if (cancelled) return;
          setPages([first]);
          setLoading(false);
        }

        for (let i = 2; i <= totalPages; i++) {
          if (cancelled) return;
          const next = await renderOne(i);
          if (cancelled) return;
          setPages((prev) => [...prev, next]);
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

  function handleSelectAllOrClear() {
    setError(null);
    if (selected.length > 0) {
      setSelected([]);
      return;
    }
    const maxSelectable = Math.min(skeletonCount || pages.length, MAX_CHAPTER_PAGES);
    const next = Array.from({ length: maxSelectable }, (_, i) => i + 1);
    setSelected(next);
    if ((skeletonCount || pages.length) > MAX_CHAPTER_PAGES) {
      setError(`Selected the first ${MAX_CHAPTER_PAGES} pages (maximum per chapter).`);
    }
  }

  function handleApplyRange() {
    const maxPage = skeletonCount || pages.length;
    if (maxPage <= 0) return;
    const result = parsePageRangeInput(rangeInput, maxPage);
    if (result.error) {
      setError(result.error);
      return;
    }
    setError(null);
    setSelected(result.pages);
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

        // Render scanned page to JPEG safely under Vercel 4.5 MB body limit
        const page = await doc.getPage(pageNum);
        let blob: Blob | null = null;
        for (const [scale, quality] of [
          [1.8, 0.8],
          [1.4, 0.72],
          [1.1, 0.62],
        ] as const) {
          const vp = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(vp.width));
          canvas.height = Math.max(1, Math.round(vp.height));
          const ctx = canvas.getContext("2d");
          if (ctx) {
            await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
          }
          blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, "image/jpeg", quality)
          );
          if (blob && blob.size <= 3.6 * 1024 * 1024) break;
        }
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

  const totalSlots = skeletonCount || pages.length;
  const remainingSkeletons = Math.max(0, totalSlots - pages.length);
  const allReadyForSelection = selected.every((n) => pages.some((p) => p.pageNumber === n));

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

        {/* Select all / Clear + page range quick input */}
        {totalSlots > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--surface-rail)]/60 px-4 py-2 sm:px-5">
            <button
              type="button"
              onClick={handleSelectAllOrClear}
              className="btn-sutra-secondary min-h-[32px] cursor-pointer rounded-full px-3 text-[11px] font-medium"
            >
              {selected.length > 0 ? "Clear" : "Select all"}
            </button>

            <div className="flex items-center gap-1.5">
              <label htmlFor="pdf-range-input" className="text-[11px] text-[var(--ink-secondary)]">
                Range:
              </label>
              <input
                id="pdf-range-input"
                type="text"
                value={rangeInput}
                onChange={(e) => setRangeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.stopPropagation();
                    handleApplyRange();
                  }
                }}
                placeholder={`1-${Math.min(totalSlots, 8)}`}
                className="w-24 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2.5 py-1 text-[11px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--sarvam-blue)] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleApplyRange}
                className="min-h-[30px] cursor-pointer rounded-full border border-[var(--border-strong)] bg-[var(--surface-panel)] px-3 text-[11px] font-medium text-[var(--ink-primary)] hover:border-[var(--sarvam-blue)]"
              >
                Apply
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {error && (
            <p className="mb-3 rounded-[10px] border border-[var(--error-border)] bg-[var(--error-soft)] px-3 py-2 text-xs text-[var(--error-text)]">
              {error}
            </p>
          )}

          {loading && totalSlots === 0 && (
            <div className="py-8 text-center text-xs text-[var(--ink-muted)]">
              Reading PDF page count…
            </div>
          )}

          {totalSlots > 0 && (
            <div
              aria-busy={loading || remainingSkeletons > 0}
              className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5"
            >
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

              {Array.from({ length: remainingSkeletons }).map((_, idx) => (
                <div
                  key={`skel_${pages.length + idx + 1}`}
                  role="status"
                  aria-label={`Loading page ${pages.length + idx + 1}`}
                  className="skeleton-shimmer aspect-[3/4] rounded-[10px]"
                />
              ))}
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
              disabled={loading || preparing || selected.length === 0 || !allReadyForSelection}
              onClick={() => void handleConfirm()}
              className="btn-sutra-primary min-h-[38px] cursor-pointer rounded-full px-5 text-xs font-medium disabled:opacity-50"
            >
              {preparing
                ? "Preparing pages…"
                : !allReadyForSelection && selected.length > 0
                  ? "Rendering pages…"
                  : `Load ${selected.length} ${selected.length === 1 ? "page" : "pages"}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
