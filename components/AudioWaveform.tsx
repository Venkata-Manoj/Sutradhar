"use client";

const BAR_PROFILES = [
  { delay: "0ms", duration: "680ms", base: 0.35 },
  { delay: "120ms", duration: "540ms", base: 0.65 },
  { delay: "240ms", duration: "760ms", base: 0.85 },
  { delay: "90ms", duration: "610ms", base: 0.5 },
  { delay: "300ms", duration: "720ms", base: 0.95 },
  { delay: "180ms", duration: "590ms", base: 0.6 },
  { delay: "60ms", duration: "700ms", base: 0.78 },
  { delay: "210ms", duration: "520ms", base: 0.45 },
  { delay: "150ms", duration: "740ms", base: 0.9 },
  { delay: "330ms", duration: "630ms", base: 0.58 },
  { delay: "40ms", duration: "690ms", base: 0.82 },
  { delay: "260ms", duration: "570ms", base: 0.48 },
];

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
      className="flex h-6 items-center gap-[3px]"
      aria-hidden="true"
    >
      {BAR_PROFILES.map((bar, i) => (
        <span
          key={i}
          className={`w-[3px] rounded-full transition-colors duration-300 ${
            active
              ? "waveform-bar-active"
              : synthesizing
                ? "waveform-bar-pulse"
                : ""
          }`}
          style={{
            height: "18px",
            backgroundColor: active || synthesizing ? color : "#c9c4b8",
            transform: active || synthesizing ? undefined : `scaleY(${Math.max(bar.base * 0.35, 0.2)})`,
            animationDelay: bar.delay,
            animationDuration: bar.duration,
            opacity: active ? 0.95 : synthesizing ? 0.65 : 0.45,
          }}
        />
      ))}
    </div>
  );
}
