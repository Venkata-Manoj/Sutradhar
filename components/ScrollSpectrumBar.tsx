"use client";

import { useEffect, useRef } from "react";

/**
 * Updates the thin Sutradhar scroll thread directly via rAF (no React re-renders).
 */
export function ScrollSpectrumBar() {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let rafId = 0;

    const update = () => {
      const el = barRef.current;
      if (el) {
        const maxScroll = Math.max(
          document.documentElement.scrollHeight - window.innerHeight,
          1
        );
        const progress = Math.min(Math.max(window.scrollY / maxScroll, 0), 1);
        el.style.transform = `scaleX(${progress})`;
      }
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
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px]"
    >
      <div
        ref={barRef}
        className="h-full origin-left will-change-transform"
        style={{
          transform: "scaleX(0)",
          background:
            "linear-gradient(90deg, #4250d5 0%, #6a88e2 38%, #f38858 72%, #e96c2f 100%)",
        }}
      />
    </div>
  );
}
