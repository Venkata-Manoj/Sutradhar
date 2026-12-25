"use client";

const BEADS = [
  { delay: "0ms", size: 6 },
  { delay: "120ms", size: 7.5 },
  { delay: "240ms", size: 9 },
  { delay: "360ms", size: 7.5 },
  { delay: "480ms", size: 6 },
];

/**
 * Subtle pulsing "ghungroo" dot strand indicator for active audio playback.
 * Pure CSS animation respecting prefers-reduced-motion.
 */
export function AudioWaveform({
  active,
  synthesizing,
  color,
}: {
  active: boolean;
  synthesizing: boolean;
  color: string;
}) {
  return (
    <div
      className="relative inline-flex h-6 items-center gap-[5px] px-0.5"
      aria-hidden="true"
    >
      <span
        className="pointer-events-none absolute left-1 right-1 top-1/2 h-[1px] -translate-y-1/2 opacity-35"
        style={{ backgroundColor: active || synthesizing ? color : "var(--border-strong)" }}
      />
      {BEADS.map((bead, i) => (
        <span
          key={i}
          className={`relative rounded-full transition-colors duration-300 ${
            active
              ? "ghungroo-active"
              : synthesizing
                ? "ghungroo-wait"
                : ""
          }`}
          style={{
            width: `${bead.size}px`,
            height: `${bead.size}px`,
            backgroundColor: active
              ? i === 2
                ? "var(--turmeric)"
                : color
              : synthesizing
                ? color
                : "var(--border-strong)",
            animationDelay: bead.delay,
            opacity: active ? 1 : synthesizing ? 0.65 : 0.45,
          }}
        />
      ))}
    </div>
  );
}
