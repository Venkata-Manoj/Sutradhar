"use client";

import type { SampleInput } from "@/lib/sample-inputs";

function BookCard({
  sample,
  active,
  onSelect,
}: {
  sample: SampleInput;
  active: boolean;
  onSelect: (sample: SampleInput) => void;
}) {
  const accent = sample.coverAccent || "#4250d5";
  return (
    <button
      type="button"
      onClick={() => onSelect(sample)}
      aria-pressed={active}
      className={`group flex cursor-pointer items-stretch overflow-hidden rounded-[10px] border text-left transition-colors ${
        active
          ? "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] ring-1 ring-[var(--sarvam-blue)]"
          : "border-[var(--border-hairline)] bg-[var(--surface-panel)] hover:border-[var(--border-strong)]"
      }`}
    >
      <div
        aria-hidden="true"
        className="relative flex w-3.5 shrink-0 flex-col items-center justify-between py-2"
        style={{ backgroundColor: accent }}
      >
        <span className="h-1 w-1 rounded-full bg-white/70" />
        <span className="h-4 w-px bg-white/50" />
        <span className="h-1 w-1 rounded-full bg-white/70" />
      </div>
      <div className="min-w-0 flex-1 px-2.5 py-2">
        <p className="truncate text-[11px] font-semibold leading-tight text-[var(--ink-primary)]">
          {sample.title}
        </p>
        <p className="mt-0.5 truncate text-[10px] text-[var(--ink-muted)]">
          {sample.subtitle}
        </p>
      </div>
    </button>
  );
}

export function BookshelfCards({
  samples,
  activeSampleId,
  onSelect,
}: {
  samples: SampleInput[];
  activeSampleId: string | null;
  onSelect: (sample: SampleInput) => void;
}) {
  const books = samples.filter((s) => s.kind === "book");
  const plaques = samples.filter((s) => s.kind !== "book");

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-medium text-[var(--ink-secondary)]">
          <span>Book samples</span>
          <span className="text-[var(--ink-muted)]">Public domain</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
          {books.map((s) => (
            <BookCard
              key={s.id}
              sample={s}
              active={activeSampleId === s.id}
              onSelect={onSelect}
            />
          ))}
        </div>
      </div>

      {plaques.length > 0 && (
        <div className="space-y-1.5 pt-0.5">
          <p className="text-[10px] font-medium text-[var(--ink-muted)]">
            Also works on plaques and signs
          </p>
          <div className="flex flex-wrap gap-1.5">
            {plaques.map((s) => {
              const active = activeSampleId === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelect(s)}
                  aria-pressed={active}
                  className={`min-h-[30px] cursor-pointer rounded-full border px-2.5 text-[10px] font-medium transition-colors ${
                    active
                      ? "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] text-[var(--neel-text)]"
                      : "border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {s.title}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
