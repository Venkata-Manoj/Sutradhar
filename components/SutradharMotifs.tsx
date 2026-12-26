"use client";

import { useEffect, useRef } from "react";

/**
 * Thin repeating temple/saree geometric border divider.
 * Used sparingly (at most 3 times on the main page).
 */
export function TempleDivider({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`temple-divider ${className}`} />;
}

import { OUTPUT_LANGUAGE_COUNT } from "@/lib/languages";

const STEPS = [
  {
    title: "Read",
    detail: "Upload a book page, a PDF chapter or paste notes. Plaques and signs work too.",
  },
  {
    title: "Choose voice",
    detail: `Pick Acharya, Mitra or Kathakaar in any of ${OUTPUT_LANGUAGE_COUNT} language modes.`,
  },
  {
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
      const raw = (vh * 0.9 - rect.top) / (vh * 0.52);
      const progress = Math.min(Math.max(raw, 0.14), 1);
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
    <div ref={sectionRef} className="relative pt-1" aria-label="How Sutradhar works">
      <svg
        aria-hidden="true"
        viewBox="0 0 100 4"
        preserveAspectRatio="none"
        className="pointer-events-none absolute left-[12%] right-[12%] top-[13px] hidden h-1 w-[76%] sm:block"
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
          stroke="url(#sutra-thread-sr)"
          strokeWidth="1.8"
          pathLength={100}
          strokeDasharray="100"
          strokeDashoffset="86"
        />
        <defs>
          <linearGradient id="sutra-thread-sr" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#4250d5" />
            <stop offset="50%" stopColor="#6a88e2" />
            <stop offset="100%" stopColor="#e96c2f" />
          </linearGradient>
        </defs>
      </svg>

      <ol className="relative grid gap-5 sm:grid-cols-3 sm:gap-8">
        {STEPS.map((step, idx) => (
          <li
            key={step.title}
            className="flex items-start gap-3 sm:flex-col sm:items-center sm:text-center"
          >
            <span
              aria-hidden="true"
              className="relative z-10 mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--sarvam-blue)] bg-[var(--surface-canvas)] sm:mt-0"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor:
                    idx === 0
                      ? "var(--neel)"
                      : idx === 1
                        ? "var(--turmeric)"
                        : "var(--leaf)",
                }}
              />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--ink-primary)]">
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
