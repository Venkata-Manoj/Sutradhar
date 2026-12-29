"use client";

import { useEffect, useRef, useState } from "react";
import {
  assessPdfTextQuality,
  MAX_CHAPTER_PAGES,
  parsePageRangeInput,
  reconstructPdfLinesFromItems,
  validateChapterSelection,
  type PdfTextItemLike,
  type PdfTextQuality,
} from "@/lib/pdf-chapter";
import { CloseIcon } from "./Icons";

export interface PdfPagePreview {
  pageNumber: number;
  thumbUrl: string;
  textLayer: string;
  quality: PdfTextQuality;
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
  const [step, setStep] = useState<"select" | "review">("select");
  const [editedTextByPage, setEditedTextByPage] = useState<Record<number, string>>({});
  const [ocrOptInByPage, setOcrOptInByPage] = useState<Record<number, boolean>>({});
  const [reviewedByPage, setReviewedByPage] = useState<Record<number, boolean>>({});
  const dialogRef = useRef<HTMLDivElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const preparingRef = useRef(preparing);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    preparingRef.current = preparing;
  }, [preparing]);

  // Modal Escape, focus trap, and return focus
  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => {
      dialogRef.current
        ?.querySelector<HTMLElement>("button:not([disabled]), input:not([disabled])")
        ?.focus({ preventScroll: true });
    }, 30);
    const onKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === "Escape" && !preparingRef.current) {
        evt.preventDefault();
        onCloseRef.current();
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
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      prevFocusRef.current?.focus?.();
    };
  }, [open]);

  const pdfRef = useRef<{
    getPage: (n: number) => Promise<{
      getViewport: (o: { scale: number }) => { width: number; height: number };
      render: (o: {
        canvas: HTMLCanvasElement;
        canvasContext: CanvasRenderingContext2D;
        viewport: { width: number; height: number };
      }) => { promise: Promise<void> };
      getTextContent: () => Promise<{ items: PdfTextItemLike[] }>;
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
    setStep("select");
    setEditedTextByPage({});
    setOcrOptInByPage({});
    setReviewedByPage({});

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
          const textLayer = reconstructPdfLinesFromItems(
            textContent.items as PdfTextItemLike[]
          );
          const quality = assessPdfTextQuality(textLayer);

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
            quality,
            needsOcr: quality.status !== "clean",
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

  function handleEnterReview() {
    const validationErr = validateChapterSelection(selected);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    const nextEdits: Record<number, string> = {};
    const nextOcr: Record<number, boolean> = {};
    const nextReviewed: Record<number, boolean> = {};
    for (const num of selected) {
      const p = pages.find((x) => x.pageNumber === num);
      if (!p) continue;
      nextEdits[num] = editedTextByPage[num] ?? p.textLayer;
      // Never auto-spend OCR credits — require explicit user opt-in on every page
      nextOcr[num] = ocrOptInByPage[num] ?? false;
      nextReviewed[num] = reviewedByPage[num] ?? (p.quality.status === "clean");
    }
    setEditedTextByPage(nextEdits);
    setOcrOptInByPage(nextOcr);
    setReviewedByPage(nextReviewed);
    setError(null);
    setStep("review");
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

    // Gate unsupported / flagged pages until explicitly reviewed, corrected, or opted into OCR
    for (const pageNum of [...selected].sort((a, b) => a - b)) {
      const preview = pages.find((p) => p.pageNumber === pageNum);
      if (!preview) continue;
      const optInOcr = Boolean(ocrOptInByPage[pageNum]);
      const edited = (editedTextByPage[pageNum] ?? preview.textLayer).normalize("NFC").trim();
      const approved = Boolean(reviewedByPage[pageNum]);
      if (!optInOcr && preview.quality.status !== "clean" && !approved) {
        setError(`Review page ${pageNum} (tick "I checked this text" or opt into OCR) before loading.`);
        return;
      }
      if (!optInOcr && !edited) {
        setError(`Page ${pageNum} has no text. Paste/type text, opt into OCR, or go back and uncheck it.`);
        return;
      }
    }

    setPreparing(true);
    setError(null);
    try {
      const prepared: PreparedChapterPage[] = [];
      for (const pageNum of [...selected].sort((a, b) => a - b)) {
        const preview = pages.find((p) => p.pageNumber === pageNum);
        if (!preview) continue;

        const useOcr = Boolean(ocrOptInByPage[pageNum]);
        const reviewedText = (editedTextByPage[pageNum] ?? preview.textLayer).normalize("NFC").trim();

        if (!useOcr) {
          prepared.push({
            pageNumber: pageNum,
            textLayer: reviewedText,
            needsOcr: false,
          });
          continue;
        }

        // Render scanned/flagged page to JPEG safely under Vercel 4.5 MB body limit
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
  const reviewBlockingCount = [...selected].filter((num) => {
    const p = pages.find((x) => x.pageNumber === num);
    if (!p) return false;
    const useOcr = Boolean(ocrOptInByPage[num]);
    if (useOcr) return false;
    const txt = (editedTextByPage[num] ?? p.textLayer).trim();
    if (!txt) return true;
    return p.quality.status !== "clean" && !reviewedByPage[num];
  }).length;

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
      <div
        ref={dialogRef}
        className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-[16px] border border-[var(--border-hairline)] bg-[var(--surface-panel)]"
      >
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

        {/* Select all / Clear + page range quick input (selection step only) */}
        {step === "select" && totalSlots > 0 && (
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

          {step === "select" && totalSlots > 0 && (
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
                          p.quality.status === "scan"
                            ? "bg-[var(--kumkum-soft)] text-[var(--kumkum-text)]"
                            : p.quality.status === "needs_review"
                              ? "bg-[var(--turmeric-soft)] text-[var(--turmeric-text)]"
                              : "bg-[var(--leaf-soft)] text-[var(--leaf-text)]"
                        }`}
                      >
                        {p.quality.status === "scan"
                          ? "Scan"
                          : p.quality.status === "needs_review"
                            ? "Review"
                            : "Text"}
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

          {step === "review" && (
            <div className="space-y-4">
              <p className="text-xs text-[var(--ink-secondary)]">
                Review extracted text before loading. OCR credits are never spent unless you tick the opt-in box for a page.
              </p>
              {[...selected].sort((a, b) => a - b).map((num) => {
                const p = pages.find((x) => x.pageNumber === num);
                if (!p) return null;
                const useOcr = Boolean(ocrOptInByPage[num]);
                const val = editedTextByPage[num] ?? p.textLayer;
                const flagged = p.quality.status !== "clean";
                return (
                  <div
                    key={num}
                    data-pdf-review-page={num}
                    className={`space-y-2 rounded-[12px] border p-3 ${
                      flagged && !useOcr && !reviewedByPage[num]
                        ? "border-[var(--turmeric-border)] bg-[var(--turmeric-soft)]/35"
                        : "border-[var(--border-hairline)] bg-[var(--surface-canvas)]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-data text-xs font-semibold text-[var(--ink-primary)]">
                        [p.{num}]
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          p.quality.status === "scan"
                            ? "bg-[var(--kumkum-soft)] text-[var(--kumkum-text)]"
                            : p.quality.status === "needs_review"
                              ? "bg-[var(--turmeric-soft)] text-[var(--turmeric-text)]"
                              : "bg-[var(--leaf-soft)] text-[var(--leaf-text)]"
                        }`}
                      >
                        {p.quality.status === "scan"
                          ? "Scan — needs review or OCR"
                          : p.quality.status === "needs_review"
                            ? "Needs review"
                            : "Clean text layer"}
                      </span>
                    </div>

                    {p.quality.reasons.length > 0 && (
                      <ul className="list-disc pl-5 text-[11px] text-[var(--turmeric-text)]">
                        {p.quality.reasons.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    )}

                    {!useOcr && (
                      <div className="space-y-1.5">
                        <textarea
                          rows={4}
                          aria-label={`Extracted text for page ${num}`}
                          value={val}
                          onChange={(e) => {
                            const next = e.target.value.normalize("NFC");
                            setEditedTextByPage((prev) => ({ ...prev, [num]: next }));
                            if (next.trim().length > 0) {
                              setReviewedByPage((prev) => ({ ...prev, [num]: true }));
                            }
                          }}
                          placeholder="No text layer found. Type/paste text here, or tick OCR below."
                          className="w-full resize-y rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface-panel)] p-3 text-base leading-relaxed text-[var(--ink-primary)] focus:border-[var(--sarvam-blue)] focus:outline-none"
                        />
                        <p className="font-mono-data text-sm text-[var(--ink-muted)]">
                          {val.trim().length.toLocaleString()} chars
                          {val.normalize("NFC").trim() !== p.textLayer.normalize("NFC").trim()
                            ? ` · Edited (${val.trim().length - p.textLayer.trim().length >= 0 ? "+" : ""}${val.trim().length - p.textLayer.trim().length} chars)`
                            : ""}
                        </p>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--ink-secondary)]">
                      {flagged && (
                        <label className="flex cursor-pointer items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                          <input
                            type="checkbox"
                            checked={useOcr}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setOcrOptInByPage((prev) => ({ ...prev, [num]: checked }));
                              setError(null);
                            }}
                            className="accent-[#4250d5]"
                          />
                          <span>Send page {num} to Document AI OCR (opt-in, uses credits)</span>
                        </label>
                      )}
                      {flagged && !useOcr && (
                        <label className="flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={Boolean(reviewedByPage[num])}
                            onChange={(e) => {
                              setReviewedByPage((prev) => ({ ...prev, [num]: e.target.checked }));
                              setError(null);
                            }}
                            className="accent-[#4250d5]"
                          />
                          <span>I checked this text</span>
                        </label>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--surface-rail)] px-4 py-3 sm:px-5">
          <span className="text-sm text-[var(--ink-muted)]">
            {file.name} · max 40,000 chars total
            {step === "review" && selected.length > 0
              ? ` · ${selected.filter((n) => !ocrOptInByPage[n]).length} text, ${selected.filter((n) => ocrOptInByPage[n]).length} OCR`
              : ""}
          </span>
          <div className="flex items-center gap-2">
            {step === "review" && (
              <button
                type="button"
                disabled={preparing}
                onClick={() => {
                  setError(null);
                  setStep("select");
                }}
                className="btn-sutra-secondary min-h-[38px] cursor-pointer rounded-full px-4 text-xs font-medium"
              >
                Back
              </button>
            )}
            <button
              type="button"
              disabled={preparing}
              onClick={onClose}
              className="btn-sutra-secondary min-h-[38px] cursor-pointer rounded-full px-4 text-xs font-medium"
            >
              Cancel
            </button>
            {step === "select" ? (
              <button
                type="button"
                disabled={loading || selected.length === 0 || !allReadyForSelection}
                onClick={handleEnterReview}
                className="btn-sutra-primary min-h-[38px] cursor-pointer rounded-full px-5 text-xs font-medium disabled:opacity-50"
              >
                {!allReadyForSelection && selected.length > 0
                  ? "Rendering pages…"
                  : `Review ${selected.length} ${selected.length === 1 ? "page" : "pages"}`}
              </button>
            ) : (
              <button
                type="button"
                disabled={preparing || selected.length === 0 || reviewBlockingCount > 0}
                onClick={() => void handleConfirm()}
                className="btn-sutra-primary min-h-[38px] cursor-pointer rounded-full px-5 text-xs font-medium disabled:opacity-50"
              >
                {preparing
                  ? "Loading pages…"
                  : reviewBlockingCount > 0
                    ? `Review ${reviewBlockingCount} remaining`
                    : `Use ${selected.length} reviewed ${selected.length === 1 ? "page" : "pages"}`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
