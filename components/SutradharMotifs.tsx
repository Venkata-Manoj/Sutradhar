"use client";

import { useEffect, useRef } from "react";

/**
 * Thin repeating temple/saree geometric border divider.
 * Used sparingly (at most 3 times on the main page).
 */
export function TempleDivider({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`temple-divider ${className}`} />;
}

const STEPS = [
  {
    num: "01",
    title: "Read",
    detail: "Upload a plaque, sign or book page. OCR runs once per unique file.",
  },
  {
    num: "02",
    title: "Choose voice",
    detail: "Pick Acharya, Mitra or Kathakaar in any of 7 Indian languages.",
  },
  {
    num: "03",
    title: "Listen",
    detail: "Hear ordered speech or read along with the same context intact.",
  },
];

/**
 * Signature Sutradhar motif: one thin indigo thread flowing through
 * Read -> Choose voice -> Listen, drawing gently as the user scrolls.
 * Respects prefers-reduced-motion.
 */
export function SutraThreadSteps() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGLineElement>(null);

  useEffect(() => {
    const line = pathRef.current;
    const container = sectionRef.current;
    if (!line || !container) return;

    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      line.style.strokeDashoffset = "0";
      return;
    }

    let rafId = 0;
    const update = () => {
      const rect = container.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      // Animate from 0 -> 1 as container enters lower 85% down to upper 35%
      const raw = (vh * 0.88 - rect.top) / (vh * 0.55);
      const progress = Math.min(Math.max(raw, 0.12), 1);
      line.style.strokeDashoffset = String(100 - progress * 100);
      rafId = 0;
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div ref={sectionRef} className="relative pt-2" aria-label="How Sutradhar works">
      {/* Desktop horizontal thread line connecting the 3 nodes */}
      <svg
        aria-hidden="true"
        viewBox="0 0 100 4"
        preserveAspectRatio="none"
        className="pointer-events-none absolute left-[8%] right-[8%] top-[21px] hidden h-1 w-[84%] sm:block"
      >
        <line
          x1="0"
          y1="2"
          x2="100"
          y2="2"
          stroke="var(--border-strong)"
          strokeWidth="1"
          strokeDasharray="2 2"
        />
        <line
          ref={pathRef}
          x1="0"
          y1="2"
          x2="100"
          y2="2"
          stroke="var(--sarvam-blue)"
          strokeWidth="1.8"
          pathLength={100}
          strokeDasharray="100"
          strokeDashoffset="88"
        />
      </svg>

      <ol className="relative grid gap-5 sm:grid-cols-3 sm:gap-8">
        {STEPS.map((step, idx) => (
          <li key={step.num} className="flex items-start gap-3 sm:flex-col sm:items-center sm:text-center">
            <span
              className="relative z-10 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--sarvam-blue)] bg-[var(--surface-panel)] font-mono-data text-[11px] font-semibold text-[var(--sarvam-blue)]"
            >
              {step.num}
              {idx === 1 && (
                <span
                  aria-hidden="true"
                  className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[var(--turmeric)]"
                />
              )}
            </span>
            <div className="min-w-0">
              <p className="font-[family-name:var(--font-display)] text-sm font-semibold text-[var(--ink-primary)]">
                {step.title}
              </p>
              <p className="mt-0.5 max-w-[30ch] text-xs leading-relaxed text-[var(--ink-secondary)]">
                {step.detail}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
