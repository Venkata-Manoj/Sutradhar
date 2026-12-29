"use client";

import type { PageTalkTurn } from "@/lib/page-talk";
import type { ReadAlongState } from "@/lib/read-along";
import { PlayIcon } from "./Icons";

export function PageTalkCard({
  turns,
  loading,
  error,
  cached,
  dataSaver,
  languageLabel,
  readAlong,
  targetId,
  onPlayAll,
  onTapTurn,
  onOpenQuiz,
  onRetry,
  onClose,
}: {
  turns: PageTalkTurn[];
  loading: boolean;
  error: string | null;
  cached?: boolean;
  dataSaver?: boolean;
  languageLabel: string;
  readAlong?: ReadAlongState | null;
  targetId: string;
  onPlayAll: (startIndex?: number) => void;
  onTapTurn: (turn: PageTalkTurn, index: number) => void;
  onOpenQuiz: () => void;
  onRetry: () => void;
  onClose: () => void;
}) {
  const isPlaying = readAlong?.targetId === targetId;

  return (
    <section
      aria-label="Page Talk"
      className="paper-card animate-stage-enter space-y-3 rounded-[16px] border border-[var(--neel-border)] bg-[var(--surface-panel)] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
        <div>
          <h4 className="text-base font-semibold text-[var(--ink-primary)]">
            Two friends talk about this page
          </h4>
          <p className="text-sm text-[var(--ink-secondary)]">
            Acharya &amp; Mitra · {languageLabel} · tap any line to jump to the page
            {cached ? " · saved copy" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {turns.length > 0 && !dataSaver && (
            <button
              type="button"
              onClick={() => onPlayAll(0)}
              className="btn-sutra-primary inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm font-medium"
            >
              <PlayIcon className="h-3.5 w-3.5" />
              <span>{isPlaying ? "Playing…" : "Play conversation"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] cursor-pointer rounded-full border border-[var(--border-hairline)] px-4 text-sm text-[var(--ink-secondary)]"
          >
            Close
          </button>
        </div>
      </div>

      {dataSaver && turns.length > 0 && (
        <p className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-1.5 text-[11px] text-[var(--ink-secondary)]">
          Data saver is on. Showing text script only (turn off Data saver in Settings to hear both voices).
        </p>
      )}

      {loading && (
        <div className="space-y-2 py-2" aria-label="Writing Page Talk">
          <div className="skeleton-shimmer h-10 w-4/5 rounded-[12px]" />
          <div className="skeleton-shimmer ml-auto h-10 w-4/5 rounded-[12px]" />
          <div className="skeleton-shimmer h-10 w-3/4 rounded-[12px]" />
        </div>
      )}

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--error-border)] bg-[var(--error-soft)] px-3 py-2 text-xs text-[var(--error-text)]">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="cursor-pointer rounded-full border border-[var(--error-accent)] bg-[var(--surface-panel)] px-3 py-1 text-[11px] font-medium"
          >
            Retry
          </button>
        </div>
      )}

      {turns.length > 0 && (
        <div className="space-y-2.5">
          {turns.map((turn, idx) => {
            const isAcharya = turn.speaker === "acharya";
            const active = isPlaying && readAlong?.sentenceIndex === idx;
            return (
              <div
                key={idx}
                className={`flex flex-col ${isAcharya ? "items-end" : "items-start"}`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onTapTurn(turn, idx);
                    if (turn.isClosingQuestion) onOpenQuiz();
                  }}
                  className={`max-w-[88%] cursor-pointer rounded-[14px] border px-3.5 py-2.5 text-left text-xs leading-relaxed transition-colors ${
                    active
                      ? "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] ring-1 ring-[var(--neel-border)]"
                      : isAcharya
                        ? "border-[#d2dff9] bg-[#e8effc]/60 text-[var(--ink-primary)] dark:border-[#374285] dark:bg-[#1d2248]"
                        : "border-[#c8e4b0] bg-[#f2f8eb]/70 text-[var(--ink-primary)] dark:border-[#365120] dark:bg-[#1d2d12]"
                  }`}
                >
                  <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold">
                    <span
                      className={
                        isAcharya
                          ? "text-[#4250d5] dark:text-[#9cb2ff]"
                          : "text-[#496d21] dark:text-[#a8dc7a]"
                      }
                    >
                      {isAcharya ? "Acharya · आचार्य" : "Mitra · मित्र"}
                    </span>
                    <span className="font-mono-data font-normal text-[var(--ink-muted)]">
                      {turn.isClosingQuestion
                        ? "· Quiz"
                        : typeof turn.lineRef === "number"
                          ? `· L${turn.lineRef}`
                          : ""}
                    </span>
                  </div>
                  <p>{turn.text}</p>
                  {turn.isClosingQuestion && (
                    <span className="mt-1.5 inline-block rounded-full bg-[var(--sarvam-blue)] px-2.5 py-0.5 text-[10px] font-medium text-white">
                      Open quiz →
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
