"use client";

import { useEffect, useRef, useState } from "react";
import { gradeQuizAnswers } from "@/lib/quiz-source";

export interface QuizQuestionItem {
  question: string;
  options: string[];
  correctIndex: number;
  sourceLine: string;
  pageNumber?: number;
}

export function BookQuizCard({
  questions,
  loading,
  error,
  initialSelected,
  kidMode = false,
  showCitations = true,
  onClose,
  onRetry,
  onNewQuestions,
  onHighlightSourceLine,
  onComplete,
}: {
  questions: QuizQuestionItem[];
  loading: boolean;
  error: string | null;
  initialSelected?: Record<number, number>;
  kidMode?: boolean;
  showCitations?: boolean;
  onClose: () => void;
  onRetry?: () => void;
  onNewQuestions?: () => void;
  onHighlightSourceLine?: (sourceLine: string) => void;
  onComplete: (
    score: number,
    total: number,
    wrongQuestions: QuizQuestionItem[],
    selectedAnswers: Record<number, number>
  ) => void;
}) {
  const [selected, setSelected] = useState<Record<number, number>>(initialSelected ?? {});
  const [submitted, setSubmitted] = useState(false);
  const [displayScore, setDisplayScore] = useState(0);
  const cardRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (loading) {
      cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [loading]);

  const total = questions.length;
  const allQuestionsValid =
    total > 0 &&
    questions.every(
      (q) =>
        Boolean(q.question?.trim()) &&
        Array.isArray(q.options) &&
        q.options.length >= 2 &&
        Number.isInteger(q.correctIndex) &&
        q.correctIndex >= 0 &&
        q.correctIndex < q.options.length
    );
  const answeredCount = Object.keys(selected).length;
  const score = submitted && allQuestionsValid ? gradeQuizAnswers(questions, selected).score : 0;

  useEffect(() => {
    if (!submitted) {
      setDisplayScore(0);
      return;
    }
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced || score === 0) {
      setDisplayScore(score);
      return;
    }
    let current = 0;
    const stepMs = Math.max(90, Math.floor(320 / score));
    const timer = window.setInterval(() => {
      current += 1;
      setDisplayScore(current);
      if (current >= score) window.clearInterval(timer);
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [submitted, score]);

  if (!loading && !error && questions.length === 0) return null;

  function handleCheck(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (!allQuestionsValid || answeredCount < total || submitted) return;
    setSubmitted(true);
    const graded = gradeQuizAnswers(questions, selected);
    const wrongQuestions = questions.filter((_, i) => !graded.results[i]);
    onComplete(graded.score, graded.total, wrongQuestions, selected);
  }

  return (
    <section
      ref={cardRef}
      aria-label="Sutradhar recall quiz"
      className="paper-card animate-stage-enter space-y-4 rounded-[16px] border border-[var(--border-strong)] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3
            ref={headingRef}
            tabIndex={-1}
            className="text-lg font-semibold text-[var(--ink-primary)] focus:outline-none"
          >
            Recall Quiz · from this source only
          </h3>
          {!submitted && !loading && !error && total > 0 && (
            <p className="mt-0.5 text-sm text-[var(--ink-secondary)]">
              Progress: {answeredCount} of {total} answered · private to this browser
            </p>
          )}
          {submitted && (
            <p
              aria-live="polite"
              className="mt-0.5 text-sm font-semibold text-[var(--leaf-text)]"
            >
              Score: {displayScore} / {total} · saved privately in this browser
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-full border border-[var(--border-hairline)] px-3 py-1 text-xs text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
        >
          Close
        </button>
      </div>

      {loading && (
        <div className="space-y-3" aria-label="Generating quiz questions">
          <div className="skeleton-shimmer h-4 w-4/5 rounded" />
          <div className="skeleton-shimmer h-10 w-full rounded-[10px]" />
          <div className="skeleton-shimmer h-10 w-full rounded-[10px]" />
          <div className="skeleton-shimmer h-10 w-full rounded-[10px]" />
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--error-border)] bg-[var(--error-soft)] px-3.5 py-2.5 text-xs text-[var(--error-text)]"
        >
          <span>{error}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="cursor-pointer rounded-full border border-[var(--error-accent)] bg-[var(--surface-panel)] px-3 py-1 text-xs font-medium text-[var(--error-text)]"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {!loading &&
        !error &&
        questions.map((q, qi) => {
          const picked = selected[qi];
          const isCorrect = picked === q.correctIndex;
          return (
            <div
              key={qi}
              className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4"
            >
              <p className="text-sm font-medium text-[var(--ink-primary)]">
                {qi + 1}. {q.question}
                {showCitations && q.pageNumber ? (
                  <span className="ml-1.5 text-xs font-normal text-[var(--ink-muted)]">
                    (p.{q.pageNumber})
                  </span>
                ) : null}
              </p>
              <div className="space-y-1.5">
                {q.options.map((opt, oi) => {
                  const chosen = picked === oi;
                  const rightOpt = oi === q.correctIndex;
                  let cls =
                    "border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]";
                  if (submitted && rightOpt) {
                    cls =
                      "quiz-opt-correct border-[var(--leaf)] bg-[var(--leaf-soft)] text-[var(--leaf-text)] font-medium";
                  } else if (submitted && chosen && !rightOpt) {
                    cls =
                      "quiz-opt-wrong border-[var(--error-accent)] bg-[var(--error-soft)] text-[var(--error-text)]";
                  } else if (chosen) {
                    cls =
                      "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] text-[var(--neel-text)] font-medium";
                  }
                  return (
                    <button
                      key={oi}
                      type="button"
                      disabled={submitted}
                      onClick={() => setSelected((prev) => ({ ...prev, [qi]: oi }))}
                      style={{ animationDelay: `${oi * 55}ms` }}
                      className={`quiz-option-enter min-h-[48px] w-full cursor-pointer rounded-[12px] border px-4 py-2.5 text-left text-base leading-snug transition-colors disabled:cursor-default ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {submitted && (
                <div className="space-y-1.5 pt-1 text-xs text-[var(--ink-secondary)]">
                  <p
                    className={
                      isCorrect
                        ? "font-medium text-[var(--leaf-text)]"
                        : "font-medium text-[var(--error-text)]"
                    }
                  >
                    {isCorrect
                      ? kidMode
                        ? "Great job! You got it."
                        : "Correct."
                      : kidMode
                        ? `Nice try! Look here: ${q.options[q.correctIndex] || ""}`
                        : `Correct answer: ${q.options[q.correctIndex] || ""}`}
                  </p>
                  {showCitations && (
                    q.sourceLine ? (
                      <button
                        type="button"
                        onClick={() => onHighlightSourceLine?.(q.sourceLine)}
                        title="Highlight this line in What I read"
                        className="block min-h-[44px] w-full cursor-pointer rounded-[8px] border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2 text-left text-sm text-[var(--ink-secondary)] transition-colors hover:border-[var(--sarvam-blue)] hover:text-[var(--ink-primary)]"
                      >
                        {q.pageNumber ? `[p.${q.pageNumber}] ` : ""}Open line on page: &ldquo;{q.sourceLine}&rdquo;
                      </button>
                    ) : (
                      <p className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--ink-muted)]">
                        No verified line
                      </p>
                    )
                  )}
                </div>
              )}
            </div>
          );
        })}

      {!loading && !error && questions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {!submitted ? (
            <button
              type="button"
              disabled={answeredCount < total}
              onClick={handleCheck}
              className="btn-sutra-primary min-h-[44px] cursor-pointer rounded-full px-5 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50"
            >
              Check answers ({answeredCount}/{total})
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setSelected({});
                  setSubmitted(false);
                }}
                className="btn-sutra-secondary min-h-[44px] cursor-pointer rounded-full px-4 py-2 text-sm font-medium"
              >
                Try again
              </button>
              {onNewQuestions && (
                <button
                  type="button"
                  onClick={onNewQuestions}
                  className="btn-sutra-secondary min-h-[44px] cursor-pointer rounded-full px-4 py-2 text-sm font-medium"
                >
                  New questions
                </button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
