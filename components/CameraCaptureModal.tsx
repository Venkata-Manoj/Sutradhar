"use client";

import { useEffect, useRef, useState } from "react";
import { CameraIcon, CloseIcon } from "./Icons";

export function CameraCaptureModal({
  open,
  onClose,
  onCapture,
}: {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setReady(false);

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Camera access is not supported in this browser. Use Choose file instead.");
      return;
    }

    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
          setReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("Camera permission was denied or no camera was found. Use Choose file instead.");
        }
      });

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [open]);

  if (!open) return null;

  function handleSnap() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `camera-${Date.now()}.jpg`, { type: "image/jpeg" });
        onCapture(file);
        onClose();
      },
      "image/jpeg",
      0.88
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Capture photo from camera"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-[16px] border border-[var(--border-hairline)] bg-[var(--surface-panel)]">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
            <CameraIcon className="h-4 w-4 text-[var(--sarvam-blue)]" />
            <span>Take a photo</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera modal"
            className="cursor-pointer rounded-full p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          {error ? (
            <p className="rounded-[10px] border border-[var(--error-border)] bg-[var(--error-soft)] px-4 py-3 text-sm text-[var(--error-text)]">
              {error}
            </p>
          ) : (
            <div className="overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-black">
              <video
                ref={videoRef}
                playsInline
                muted
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          )}

          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-sutra-secondary min-h-[40px] cursor-pointer rounded-full px-4 text-xs font-medium"
            >
              Cancel
            </button>
            {!error && (
              <button
                type="button"
                disabled={!ready}
                onClick={handleSnap}
                className="btn-sutra-primary min-h-[40px] cursor-pointer rounded-full px-5 text-xs font-medium disabled:opacity-50"
              >
                Capture
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
