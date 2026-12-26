"use client";

import { useState } from "react";
import { BOX_INTERVAL_DAYS, type ReviewCard } from "@/lib/review-deck";
import { getOutputLanguage } from "@/lib/languages";

export function ReviewDeckCard({
  dueCards,
  onAnswer,
  onClose,
}: {
  dueCards: ReviewCard[];
  onAnswer: (cardId: string, correct: boolean) => void;
  onClose: () => void;
}) {
  const [queue] = useState<ReviewCard[]>(dueCards);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [rightCount, setRightCount] = useState(0);

  if (queue.length === 0) {
    return (
      <section
        aria-label="Spaced repetition review"
        className="paper-card rounded-[16px] border border-[var(--border-strong)] p-5 text-xs text-[var(--ink-secondary)]"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold text-[var(--ink-primary)]">Review deck is caught up.</p>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-full border border-[var(--border-hairline)] px-3 py-1 text-xs"
          >
            Close
          </button>
        </div>
      </section>
    );
  }

  const finished = index >= queue.length;
  if (finished) {
    return (
      <section
        aria-label="Review complete"
        className="paper-card animate-stage-enter space-y-3 rounded-[16px] border border-[var(--leaf-border)] bg-[var(--leaf-soft)] p-5"
      >
        <h3 className="text-base font-semibold text-[var(--leaf-text)]">
          Review complete: {rightCount} / {answeredCount}
        </h3>
        <p className="text-xs text-[var(--leaf-text)]">
          Cards you got right moved up a box. Wrong cards return to Box 1 for tomorrow.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="btn-sutra-primary min-h-[38px] cursor-pointer rounded-full px-4 text-xs font-medium"
        >
          Done
        </button>
      </section>
    );
  }

  const card = queue[index];
  const answered = picked !== null;
  const isCorrect = picked === card.correctIndex;
  const langLabel = getOutputLanguage(card.languageId).label;

  function handlePick(optionIdx: number) {
    if (answered) return;
    setPicked(optionIdx);
    const ok = optionIdx === card.correctIndex;
    setAnsweredCount((n) => n + 1);
    if (ok) setRightCount((n) => n + 1);
    onAnswer(card.id, ok);
  }

  function handleNext() {
    setPicked(null);
    setIndex((n) => n + 1);
  }

  const nextStepLabel = isCorrect
    ? card.box === 4
      ? "Graduated"
      : `Moved to Box ${card.box + 1} (due in ${BOX_INTERVAL_DAYS[(card.box + 1) as 2 | 3 | 4]} days)`
    : "Back to Box 1 (due tomorrow)";

  return (
    <section
      aria-label="Spaced repetition review"
      className="paper-card animate-stage-enter space-y-4 rounded-[16px] border border-[var(--border-strong)] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[var(--ink-primary)]">
            Review ({index + 1} of {queue.length})
          </h3>
          <p className="text-[11px] text-[var(--ink-muted)]">
            {card.sourceTitle} · {langLabel} · Box {card.box}/4
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-full border border-[var(--border-hairline)] px-3 py-1 text-xs text-[var(--ink-secondary)]"
        >
          Close
        </button>
      </div>

      <div className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4">
        <p className="text-sm font-medium text-[var(--ink-primary)]">
          {card.question}
          {card.pageNumber ? (
            <span className="ml-1.5 text-xs font-normal text-[var(--ink-muted)]">
              (p.{card.pageNumber})
            </span>
          ) : null}
        </p>

        <div className="space-y-1.5">
          {card.options.map((opt, oi) => {
            const chosen = picked === oi;
            const rightOpt = oi === card.correctIndex;
            let cls =
              "border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]";
            if (answered && rightOpt) {
              cls =
                "quiz-opt-correct border-[var(--leaf)] bg-[var(--leaf-soft)] text-[var(--leaf-text)] font-medium";
            } else if (answered && chosen && !rightOpt) {
              cls =
                "quiz-opt-wrong border-[var(--error-accent)] bg-[var(--error-soft)] text-[var(--error-text)]";
            }
            return (
              <button
                key={oi}
                type="button"
                disabled={answered}
                onClick={() => handlePick(oi)}
                style={{ animationDelay: `${oi * 45}ms` }}
                className={`quiz-option-enter min-h-[42px] w-full cursor-pointer rounded-[10px] border px-3 py-2 text-left text-xs transition-colors disabled:cursor-default ${cls}`}
              >
                {opt}
              </button>
            );
          })}
        </div>

        {answered && (
          <div className="space-y-1.5 pt-1 text-xs">
            <p className={isCorrect ? "font-medium text-[var(--leaf-text)]" : "font-medium text-[var(--error-text)]"}>
              {isCorrect ? `Correct. ${nextStepLabel}.` : `Wrong. ${nextStepLabel}.`}
            </p>
            {card.sourceLine && (
              <p className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--ink-secondary)]">
                {card.pageNumber ? `[p.${card.pageNumber}] ` : ""}Source line: &ldquo;{card.sourceLine}&rdquo;
              </p>
            )}
          </div>
        )}
      </div>

      {answered && (
        <button
          type="button"
          onClick={handleNext}
          className="btn-sutra-primary min-h-[40px] cursor-pointer rounded-full px-5 text-xs font-medium"
        >
          {index + 1 >= queue.length ? "Finish review" : "Next card"}
        </button>
      )}
    </section>
  );
}
