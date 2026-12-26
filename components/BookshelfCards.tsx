"use client";

import type { SampleInput } from "@/lib/sample-inputs";

export function BookshelfCards({
  samples,
  activeSampleId,
  onSelect,
}: {
  samples: SampleInput[];
  activeSampleId: string | null;
  onSelect: (sample: SampleInput) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] font-medium text-[var(--ink-secondary)]">
        <span>Bookshelf &amp; samples</span>
        <span className="text-[var(--ink-muted)]">Public-domain &amp; plaques</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {samples.map((s) => {
          const active = activeSampleId === s.id;
          const accent = s.coverAccent || "#4250d5";
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelect(s)}
              aria-pressed={active}
              className={`group flex cursor-pointer items-stretch overflow-hidden rounded-[10px] border text-left transition-colors ${
                active
                  ? "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] ring-1 ring-[var(--sarvam-blue)]"
                  : "border-[var(--border-hairline)] bg-[var(--surface-panel)] hover:border-[var(--border-strong)]"
              }`}
            >
              {/* Minimal SVG/CSS book spine & cover stripe (no copyrighted art) */}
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
                  {s.title}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-[var(--ink-muted)]">
                  {s.kind === "book" ? "Book · " : ""}
                  {s.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
