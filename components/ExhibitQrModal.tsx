"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { CloseIcon } from "./Icons";

export function ExhibitQrModal({
  open,
  url,
  title,
  onClose,
}: {
  open: boolean;
  url: string;
  title: string;
  onClose: () => void;
}) {
  const [svgMarkup, setSvgMarkup] = useState("");
  const [copied, setCopied] = useState(false);
  const imgRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !url) return;
    QRCode.toString(url, {
      type: "svg",
      width: 240,
      margin: 2,
      color: { dark: "#141414", light: "#ffffff" },
    })
      .then(setSvgMarkup)
      .catch(() => setSvgMarkup(""));
  }, [open, url]);

  if (!open) return null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="QR code for this exhibit"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm overflow-hidden rounded-[16px] border border-[var(--border-hairline)] bg-[var(--surface-panel)]">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
            QR for this exhibit
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR modal"
            className="cursor-pointer rounded-full p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col items-center space-y-4 p-6 text-center">
          <p className="text-xs font-medium text-[var(--ink-secondary)]">{title}</p>
          {svgMarkup ? (
            <div
              ref={imgRef}
              className="rounded-[12px] border border-[var(--border-hairline)] bg-white p-2"
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />
          ) : (
            <div className="h-60 w-60 animate-pulse rounded-[12px] bg-[var(--surface-subtle)]" />
          )}
          <p className="break-all font-mono-data text-[10px] text-[var(--ink-muted)]">{url}</p>

          <div className="flex w-full gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="btn-sutra-secondary min-h-[40px] flex-1 cursor-pointer rounded-full px-3 text-xs font-medium"
            >
              {copied ? "Link copied" : "Copy link"}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-sutra-primary min-h-[40px] flex-1 cursor-pointer rounded-full px-3 text-xs font-medium"
            >
              Print
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
