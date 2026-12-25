"use client";

import { useState } from "react";

export interface QuizQuestionItem {
  question: string;
  options: string[];
  correctIndex: number;
  sourceLine: string;
}

export function BookQuizCard({
  questions,
  loading,
  error,
  onClose,
  onComplete,
}: {
  questions: QuizQuestionItem[];
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onComplete: (score: number, total: number) => void;
}) {
  const [selected, setSelected] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  if (!loading && !error && questions.length === 0) return null;

  const total = questions.length;
  const answeredCount = Object.keys(selected).length;
  const score = submitted
    ? questions.reduce((acc, q, i) => acc + (selected[i] === q.correctIndex ? 1 : 0), 0)
    : 0;

  function handleCheck() {
    setSubmitted(true);
    const finalScore = questions.reduce(
      (acc, q, i) => acc + (selected[i] === q.correctIndex ? 1 : 0),
      0
    );
    onComplete(finalScore, total);
  }

  return (
    <section
      aria-label="Sutradhar recall quiz"
      className="paper-card space-y-4 rounded-[16px] border border-[var(--border-strong)] p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[var(--ink-primary)]">
            Sutradhar Recall Quiz (from this page only)
          </h3>
          {submitted && (
            <p className="text-xs font-medium text-[var(--leaf-text)]">
              Score: {score} / {total}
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
          <div className="h-4 w-4/5 animate-pulse rounded bg-[var(--surface-subtle)]" />
          <div className="h-10 w-full animate-pulse rounded bg-[var(--surface-subtle)]" />
          <div className="h-10 w-full animate-pulse rounded bg-[var(--surface-subtle)]" />
        </div>
      )}

      {error && (
        <p className="rounded-[10px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {error}
        </p>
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
              </p>
              <div className="space-y-1.5">
                {q.options.map((opt, oi) => {
                  const chosen = picked === oi;
                  const rightOpt = oi === q.correctIndex;
                  let cls =
                    "border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]";
                  if (submitted && rightOpt) {
                    cls = "border-[var(--leaf)] bg-[var(--leaf-soft)] text-[var(--leaf-text)] font-medium";
                  } else if (submitted && chosen && !rightOpt) {
                    cls = "border-[var(--kumkum)] bg-[var(--kumkum-soft)] text-[var(--kumkum-text)]";
                  } else if (chosen) {
                    cls = "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] text-[var(--neel-text)]";
                  }
                  return (
                    <button
                      key={oi}
                      type="button"
                      disabled={submitted}
                      onClick={() => setSelected((prev) => ({ ...prev, [qi]: oi }))}
                      className={`min-h-[40px] w-full cursor-pointer rounded-[10px] border px-3 py-2 text-left text-xs transition-colors disabled:cursor-default ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {submitted && (
                <div className="pt-1 text-xs text-[var(--ink-secondary)]">
                  <p className={isCorrect ? "font-medium text-[var(--leaf-text)]" : "font-medium text-[var(--kumkum-text)]"}>
                    {isCorrect
                      ? "Correct."
                      : `Correct answer: ${q.options[q.correctIndex] || ""}`}
                  </p>
                  {q.sourceLine && (
                    <p className="mt-1 rounded bg-[var(--surface-subtle)] px-2 py-1 text-[11px] text-[var(--ink-secondary)]">
                      Source line: &ldquo;{q.sourceLine}&rdquo;
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}

      {!loading && !error && questions.length > 0 && !submitted && (
        <button
          type="button"
          disabled={answeredCount < total}
          onClick={handleCheck}
          className="btn-sutra-primary min-h-[44px] cursor-pointer rounded-full px-5 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50"
        >
          Check answers ({answeredCount}/{total})
        </button>
      )}
    </section>
  );
}
