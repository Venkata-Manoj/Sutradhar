"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  computeShareCardLayout,
  formatShareCardAsText,
  SHARE_CARD_QR_TOP_Y,
  SHARE_CARD_URL,
  type ShareCardPayload,
} from "@/lib/share-card";
import { CloseIcon } from "./Icons";

export function ShareCardModal({
  payload,
  onClose,
}: {
  payload: ShareCardPayload | null;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!payload || payload.preparing) {
      setReady(false);
      return;
    }
    setReady(false);
    setStatusMsg(null);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isDark = document.documentElement.dataset.theme === "dark";
    const bg = isDark ? "#141414" : "#FBF7EE";
    const cardBg = isDark ? "#1e2026" : "#FFFFFF";
    const ink = isDark ? "#fcfcfc" : "#1F1A17";
    const muted = isDark ? "#b4b8c2" : "#57534e";
    const indigo = isDark ? "#81a0e9" : "#2B3A8C";
    const turmeric = isDark ? "#ffcf86" : "#D99A1E";
    const border = isDark ? "#2f333e" : "#e5dccb";

    void (async () => {
      canvas.width = 1080;
      canvas.height = 1350;

      // Background
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1080, 1350);

      // Top accent thread bar
      ctx.fillStyle = indigo;
      ctx.fillRect(0, 0, 720, 14);
      ctx.fillStyle = turmeric;
      ctx.fillRect(720, 0, 360, 14);

      // Inner card
      ctx.fillStyle = cardBg;
      ctx.strokeStyle = border;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(64, 72, 952, 1206, 36);
      ctx.fill();
      ctx.stroke();

      // Sutradhar brand mark
      ctx.fillStyle = indigo;
      ctx.font = "700 44px Georgia, serif";
      ctx.fillText("Sutradhar", 120, 168);
      ctx.fillStyle = turmeric;
      ctx.font = "600 30px sans-serif";
      ctx.fillText("सूत्रधार", 360, 166);

      ctx.fillStyle = muted;
      ctx.font = "500 26px sans-serif";
      ctx.fillText(
        `${payload.kind === "teach_back" ? "Teach it back" : "Reading receipt"} · ${payload.languageLabel}`,
        120,
        220
      );

      // Divider
      ctx.strokeStyle = border;
      ctx.beginPath();
      ctx.moveTo(120, 260);
      ctx.lineTo(960, 260);
      ctx.stroke();

      const layout = computeShareCardLayout({
        measureAtSize: (text, size) => {
          ctx.font = `500 ${size}px "Noto Sans", "Noto Sans Telugu", "Noto Sans Devanagari", sans-serif`;
          return ctx.measureText(text).width;
        },
        title: payload.title,
        rememberPoints: payload.rememberPoints,
        singleQuote: payload.singleQuote,
      });

      // Title
      ctx.fillStyle = ink;
      ctx.font = '700 46px Georgia, "Noto Serif", serif';
      let y = 330;
      for (const line of layout.titleLines) {
        ctx.fillText(line, 120, y);
        y += 56;
      }

      // Score pill
      ctx.fillStyle = isDark ? "#1d2248" : "#e8effc";
      ctx.beginPath();
      ctx.roundRect(120, layout.scoreTopY, 460, 88, 44);
      ctx.fill();
      ctx.fillStyle = indigo;
      ctx.font = "700 38px sans-serif";
      ctx.fillText(payload.scoreLabel, 156, layout.scoreTopY + 56);

      // 3 things to remember (never overlaps quote or QR)
      if (layout.bulletBlocks.length > 0) {
        ctx.fillStyle = muted;
        ctx.font = "600 24px sans-serif";
        ctx.fillText("3 things to remember", 120, layout.scoreTopY + 140);

        const lineH = Math.round(layout.bulletFontSize * 1.4);
        ctx.fillStyle = ink;
        ctx.font = `400 ${layout.bulletFontSize}px "Noto Sans", "Noto Sans Telugu", "Noto Sans Devanagari", sans-serif`;
        for (const block of layout.bulletBlocks) {
          let by = block.startY;
          for (const line of block.lines) {
            ctx.fillText(line, 120, by);
            by += lineH;
          }
        }
      }

      // At most ONE short quote line (strictly above SHARE_CARD_QR_TOP_Y)
      if (layout.quoteBox) {
        ctx.fillStyle = isDark ? "#2a2c33" : "#f5efe2";
        ctx.beginPath();
        ctx.roundRect(120, layout.quoteBox.topY, 840, layout.quoteBox.height, 18);
        ctx.fill();
        ctx.fillStyle = muted;
        ctx.font = `italic ${layout.quoteBox.fontSize}px Georgia, "Noto Sans Telugu", sans-serif`;
        const qLineH = Math.round(layout.quoteBox.fontSize * 1.45);
        let qy = layout.quoteBox.topY + 42;
        for (const line of layout.quoteBox.lines) {
          ctx.fillText(line, 150, qy);
          qy += qLineH;
        }
      }

      // Bottom QR + CTA (strictly below SHARE_CARD_QR_TOP_Y)
      const qrDataUrl = await QRCode.toDataURL(SHARE_CARD_URL, {
        margin: 1,
        width: 200,
        color: { dark: isDark ? "#fcfcfc" : "#1F1A17", light: isDark ? "#1e2026" : "#FFFFFF" },
      });
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 760, SHARE_CARD_QR_TOP_Y + 20, 196, 196);
        ctx.fillStyle = ink;
        ctx.font = "600 28px sans-serif";
        ctx.fillText("Try Sutradhar", 120, SHARE_CARD_QR_TOP_Y + 106);
        ctx.fillStyle = muted;
        ctx.font = "400 24px sans-serif";
        ctx.fillText("sutradhar-alpha.vercel.app", 120, SHARE_CARD_QR_TOP_Y + 148);
        setReady(true);
      };
      img.src = qrDataUrl;
    })();
  }, [payload]);

  if (!payload) return null;

  async function handleShareOrDownload() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png")
    );
    if (!blob) return;
    const file = new File([blob], "sutradhar-reading-card.png", { type: "image/png" });

    if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: "Sutradhar",
          text: `${payload?.title} — ${payload?.scoreLabel}`,
        });
        setStatusMsg("Shared.");
        return;
      } catch {
        // user cancelled or fallback to download
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sutradhar-reading-card.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5_000);
    setStatusMsg("PNG downloaded.");
  }

  async function handleCopyText() {
    if (!payload) return;
    try {
      await navigator.clipboard.writeText(formatShareCardAsText(payload));
      setStatusMsg("Copied as text.");
    } catch {
      setStatusMsg("Could not copy in this browser.");
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share card"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-[16px] border border-[var(--border-strong)] bg-[var(--surface-panel)] p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Share card (1080×1350)</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share card"
            className="cursor-pointer rounded-full p-1 text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <canvas
          ref={canvasRef}
          className={`aspect-[4/5] w-full rounded-[12px] border border-[var(--border-hairline)] ${
            payload.preparing ? "hidden" : ""
          }`}
        />

        {payload.preparing && (
          <div
            role="status"
            className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-6 text-center"
          >
            <div className="skeleton-shimmer h-6 w-2/3 rounded" />
            <div className="skeleton-shimmer h-4 w-4/5 rounded" />
            <div className="skeleton-shimmer h-4 w-3/4 rounded" />
            <p className="mt-2 text-xs font-medium text-[var(--ink-secondary)]">
              Preparing card…
            </p>
          </div>
        )}

        {statusMsg && (
          <p className="text-center text-xs font-medium text-[var(--leaf-text)]">{statusMsg}</p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!ready}
            onClick={() => void handleShareOrDownload()}
            className="btn-sutra-primary min-h-[40px] flex-1 cursor-pointer rounded-full px-4 text-xs font-medium disabled:opacity-50"
          >
            Share / Download PNG
          </button>
          <button
            type="button"
            onClick={() => void handleCopyText()}
            className="btn-sutra-secondary min-h-[40px] cursor-pointer rounded-full px-4 text-xs font-medium"
          >
            Copy as text
          </button>
        </div>
      </div>
    </div>
  );
}
