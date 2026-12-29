"use client";

import { useState } from "react";
import { encodeChallengeUrl } from "@/lib/challenge";
import { NO_VERIFIED_LINE_LABEL, type ReadingReceiptSummary } from "@/lib/reading-receipt";
import type { QuizQuestionItem } from "./BookQuizCard";
import { VolumeIcon } from "./Icons";

function isLikelyEnglishLine(text: string): boolean {
  return !/[\u0900-\u0D7F]/.test(text);
}

function TranslatableQuote({
  text,
  pageNumber,
  outputLanguageId,
}: {
  text: string;
  pageNumber?: number;
  outputLanguageId: string;
}) {
  const [translated, setTranslated] = useState<string | null>(null);
  const [showTranslated, setShowTranslated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hide translate toggle when both the line and output language are English
  const sameLanguage = outputLanguageId === "en-IN" && isLikelyEnglishLine(text);

  async function handleToggle() {
    if (showTranslated) {
      setShowTranslated(false);
      return;
    }
    if (translated) {
      setShowTranslated(true);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          targetLanguageId: outputLanguageId,
        }),
      });
      const data = (await res.json()) as { translatedText?: string; error?: string };
      if (!res.ok || !data.translatedText) {
        throw new Error(data.error || "Translation failed.");
      }
      setTranslated(data.translatedText);
      setShowTranslated(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not translate.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-1 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2.5 py-2">
      <p className="text-[11px] leading-relaxed text-[var(--ink-primary)]">
        {pageNumber ? (
          <span className="mr-1 font-mono-data text-[10px] text-[var(--ink-muted)]">
            (p.{pageNumber})
          </span>
        ) : null}
        &ldquo;{text}&rdquo;
      </p>
      {showTranslated && translated && (
        <p className="border-t border-[var(--border-hairline)] pt-1 text-[11px] leading-relaxed text-[var(--neel-text)]">
          {translated}
        </p>
      )}
      {!sameLanguage && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleToggle()}
            className="cursor-pointer text-[10px] font-medium text-[var(--neel-text)] underline-offset-2 hover:underline disabled:opacity-50"
          >
            {loading
              ? "Translating…"
              : showTranslated
                ? "Hide translation"
                : "Translate this line"}
          </button>
          {error && <span className="text-[10px] text-[var(--error-text)]">{error}</span>}
        </div>
      )}
    </div>
  );
}

export function ReadingReceiptCard({
  receipt,
  sourceTitle,
  outputLanguageId,
  rememberPoints,
  rememberLoading,
  sampleLabel,
  onLoadRemember,
  onListenRemember,
  onRetryMissed,
  onShareCard,
  challengeQuestions = [],
  onClose,
}: {
  receipt: ReadingReceiptSummary;
  sourceTitle: string;
  outputLanguageId: string;
  rememberPoints: string[];
  rememberLoading: boolean;
  sampleLabel?: string;
  onLoadRemember: () => void;
  onListenRemember: (points: string[]) => void;
  onRetryMissed?: (focusLines: string[]) => void;
  onShareCard?: () => void;
  challengeQuestions?: QuizQuestionItem[];
  onClose: () => void;
}) {
  const [challengeName, setChallengeName] = useState("");
  const [challengeUrl, setChallengeUrl] = useState<string | null>(null);
  const [challengeNote, setChallengeNote] = useState<string | null>(null);
  const [challengeError, setChallengeError] = useState<string | null>(null);
  const [buildingChallenge, setBuildingChallenge] = useState(false);

  async function buildChallengeLink() {
    setChallengeNote(null);
    setChallengeError(null);
    setBuildingChallenge(true);
    try {
      const origin =
        typeof window !== "undefined" ? window.location.origin : "https://sutradhar-alpha.vercel.app";
      const qs = challengeQuestions.slice(0, 3).map((q) => ({
        q: q.question,
        opts: q.options,
        ci: q.correctIndex,
        ...(q.sourceLine ? { line: q.sourceLine } : {}),
      }));
      if (qs.length === 0) {
        setChallengeError("Finish a quiz first to create a challenge link.");
        return;
      }
      const res = await encodeChallengeUrl(
        {
          v: 1,
          title: sourceTitle,
          lang: outputLanguageId,
          qs,
          name: challengeName.trim().slice(0, 20) || undefined,
          score: Math.min(receipt.score, qs.length),
        },
        origin
      );
      if ("error" in res) {
        setChallengeError(res.error);
        return;
      }
      setChallengeUrl(res.url);
      setChallengeNote(
        res.droppedLines
          ? "Link ready (page lines dropped to keep it short). Copy or share below."
          : "Challenge link ready. Copy or share below."
      );
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        try {
          await navigator.share({
            title: "Can you beat my score?",
            text: `I scored ${receipt.score}/${qs.length} on ${sourceTitle}. Try my Sutradhar reading challenge:`,
            url: res.url,
          });
        } catch (shareErr) {
          // Non-fatal: link box with Copy and WhatsApp stays visible
          console.warn("[challenge] share skipped or failed:", shareErr);
        }
      }
    } catch (err) {
      console.error("[challenge] buildChallengeLink failed:", err);
      setChallengeError("Could not create the challenge link. Please try again.");
    } finally {
      setBuildingChallenge(false);
    }
  }

  const allMissedLines = [
    ...receipt.missed.map((m) => m.pageLine),
    ...receipt.mixedUp.map((m) => m.correctLine),
  ].filter(Boolean);

  return (
    <section
      aria-label="Reading receipt"
      data-tour-receipt="true"
      className="paper-card animate-stage-enter space-y-4 rounded-[16px] border border-[var(--border-strong)] p-4 sm:p-5 focus-visible:outline-2 focus-visible:outline-[var(--neel-border)]"
    >
      <div className="space-y-3 border-b border-[var(--border-hairline)] pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                Your score card · {sourceTitle}
              </h3>
              {sampleLabel && (
                <span className="rounded-full border border-[var(--neel-border)] bg-[var(--neel-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--neel-text)]">
                  {sampleLabel}
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-[var(--leaf-text)]">
              Score: {receipt.score} / {receipt.total}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {onShareCard && (
              <button
                type="button"
                onClick={onShareCard}
                className="btn-sutra-secondary min-h-[32px] cursor-pointer rounded-full px-3 text-[11px] font-medium"
              >
                Share card
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-full border border-[var(--border-hairline)] px-3 py-1 text-[11px] text-[var(--ink-secondary)]"
            >
              Close
            </button>
          </div>
        </div>

        {/* One-click Challenge a friend right under Score */}
        {challengeQuestions.length > 0 && (
          <div className="space-y-2 rounded-[12px] border border-[var(--neel-border)] bg-[var(--neel-soft)]/45 p-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={buildingChallenge}
                onClick={() => void buildChallengeLink()}
                className="btn-sutra-primary min-h-[38px] cursor-pointer rounded-full px-4 text-xs font-semibold disabled:opacity-55"
              >
                {buildingChallenge ? "Creating…" : "Challenge a friend"}
              </button>
              <input
                type="text"
                value={challengeName}
                onChange={(e) => setChallengeName(e.target.value.slice(0, 20))}
                placeholder="Your first name (optional)"
                aria-label="Your first name (optional)"
                className="min-w-[160px] flex-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-3 py-1.5 text-xs text-[var(--ink-primary)]"
              />
            </div>
            {challengeUrl && (
              <div className="space-y-2 pt-1">
                <input
                  type="text"
                  readOnly
                  value={challengeUrl}
                  aria-label="Shareable challenge link"
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2.5 py-1.5 font-mono-data text-[11px] text-[var(--ink-primary)]"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(challengeUrl);
                      setChallengeNote("Challenge link copied.");
                    }}
                    className="btn-sutra-secondary min-h-[32px] cursor-pointer rounded-full px-3 text-[11px] font-medium"
                  >
                    Copy link
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`Can you beat my ${receipt.score}/${Math.min(3, challengeQuestions.length)} score on ${sourceTitle}? ${challengeUrl}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[32px] items-center rounded-full border border-[var(--leaf-border)] bg-[var(--leaf-soft)] px-3 text-[11px] font-medium text-[var(--leaf-text)]"
                  >
                    WhatsApp
                  </a>
                </div>
              </div>
            )}
            {challengeError && (
              <p role="alert" className="text-[11px] text-[var(--error-text)]">
                {challengeError}
              </p>
            )}
            {challengeNote && <p className="text-[11px] text-[var(--leaf-text)]">{challengeNote}</p>}
          </div>
        )}
      </div>

      {/* Got it */}
      {receipt.gotIt.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-xs font-semibold text-[var(--leaf-text)]">
            Got it ({receipt.gotIt.length})
          </h4>
          <ul className="space-y-2 rounded-[10px] border border-[var(--leaf-border)] bg-[var(--leaf-soft)] p-3 text-xs text-[var(--leaf-text)]">
            {receipt.gotIt.map((g, i) => (
              <li key={i} className="space-y-1">
                <p>
                  {g.pageNumber ? `(p.${g.pageNumber}) ` : ""}
                  {g.answer}
                </p>
                {g.pageLine && (
                  <TranslatableQuote
                    text={g.pageLine}
                    pageNumber={g.pageNumber}
                    outputLanguageId={outputLanguageId}
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Missed */}
      {receipt.missed.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-[var(--error-text)]">
            Missed ({receipt.missed.length})
          </h4>
          <div className="space-y-2">
            {receipt.missed.map((m, i) => (
              <div
                key={i}
                className="space-y-1.5 rounded-[10px] border border-[var(--error-border)] bg-[var(--error-soft)] p-3 text-xs"
              >
                <p className="font-medium text-[var(--error-text)]">{m.question}</p>
                <p className="text-[11px] text-[var(--ink-primary)]">
                  Right answer: <span className="font-semibold">{m.correctAnswer}</span>
                  {m.chosenAnswer ? ` (you picked: ${m.chosenAnswer})` : ""}
                </p>
                {m.pageLine ? (
                  <TranslatableQuote
                    text={m.pageLine}
                    pageNumber={m.pageNumber}
                    outputLanguageId={outputLanguageId}
                  />
                ) : (
                  <p className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2.5 py-1.5 text-[11px] text-[var(--ink-muted)]">
                    {NO_VERIFIED_LINE_LABEL}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mixed up */}
      {receipt.mixedUp.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-[var(--kumkum-text)]">
            Mixed up ({receipt.mixedUp.length})
          </h4>
          <div className="space-y-2">
            {receipt.mixedUp.map((m, i) => (
              <div
                key={i}
                className="space-y-1.5 rounded-[10px] border border-[var(--kumkum-border)] bg-[var(--kumkum-soft)] p-3 text-xs"
              >
                <p className="font-medium text-[var(--kumkum-text)]">
                  {m.question} — you mixed two real details from the page.
                </p>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  <div>
                    <p className="mb-0.5 text-[10px] font-semibold text-[var(--leaf-text)]">
                      Actually answers this ({m.correctAnswer}):
                    </p>
                    {m.correctLine ? (
                      <TranslatableQuote
                        text={m.correctLine}
                        pageNumber={m.pageNumber}
                        outputLanguageId={outputLanguageId}
                      />
                    ) : (
                      <p className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2.5 py-1.5 text-[11px] text-[var(--ink-muted)]">
                        {NO_VERIFIED_LINE_LABEL}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="mb-0.5 text-[10px] font-semibold text-[var(--kumkum-text)]">
                      Where &ldquo;{m.chosenAnswer}&rdquo; appears:
                    </p>
                    <TranslatableQuote
                      text={m.chosenLine}
                      outputLanguageId={outputLanguageId}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3 things to remember */}
      <div className="space-y-2 rounded-[12px] border border-[var(--neel-border)] bg-[var(--neel-soft)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-[var(--neel-text)]">
            3 things to remember
          </h4>
          <div className="flex items-center gap-1.5">
            {rememberPoints.length > 0 ? (
              <button
                type="button"
                onClick={() => onListenRemember(rememberPoints)}
                className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-full bg-[#4250d5] px-3 text-[11px] font-medium text-white"
              >
                <VolumeIcon className="h-3 w-3" />
                <span>Listen</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={rememberLoading}
                onClick={onLoadRemember}
                className="btn-sutra-secondary min-h-[28px] cursor-pointer rounded-full px-3 text-[11px] font-medium disabled:opacity-55"
              >
                {rememberLoading ? "Gathering…" : "Get 3 lines"}
              </button>
            )}
          </div>
        </div>
        {rememberPoints.length > 0 && (
          <ul className="list-disc space-y-1 pl-4 text-xs text-[var(--neel-text)]">
            {rememberPoints.map((pt, i) => (
              <li key={i}>{pt}</li>
            ))}
          </ul>
        )}
      </div>

      {/* Retry what I missed (0 credits) */}
      {onRetryMissed && allMissedLines.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onRetryMissed(allMissedLines)}
            className="btn-sutra-primary min-h-[40px] cursor-pointer rounded-full px-5 text-xs font-medium"
          >
            Retry what I missed (2 questions)
          </button>
        </div>
      )}
    </section>
  );
}
