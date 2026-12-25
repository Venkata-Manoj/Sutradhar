"use client";

import { useEffect, useState } from "react";

interface StageNode {
  id: "vision" | "prism" | "llm" | "voice";
  label: string;
  title: string;
  stat: string;
  detail: string;
  color: string;
  cx: number;
  cy: number;
  lx: number;
  ly: number;
  anchor: "start" | "end";
}

const NODES: StageNode[] = [
  {
    id: "vision",
    label: "Vision",
    title: "Sarvam Vision · Document AI",
    stat: "22 Indic + EN",
    detail: "Extracts clean reading-order text & tables from photos, bills, and PDFs.",
    color: "#1D4ED8",
    cx: 98,
    cy: 180,
    lx: 84,
    ly: 184,
    anchor: "end",
  },
  {
    id: "prism",
    label: "Prism",
    title: "Sarvam Prism · Decisions API",
    stat: "114 ms warm",
    detail: "Scores all 5 personas with calibrated probabilities in a single call.",
    color: "#4F63DF",
    cx: 144,
    cy: 99,
    lx: 136,
    ly: 78,
    anchor: "end",
  },
  {
    id: "llm",
    label: "105B",
    title: "Sarvam 105B · Conversations",
    stat: "153 ms TTFT",
    detail: "Streams code-mixed, grounded replies tailored to the active persona.",
    color: "#D96B2B",
    cx: 236,
    cy: 99,
    lx: 244,
    ly: 78,
    anchor: "start",
  },
  {
    id: "voice",
    label: "Voice",
    title: "Sarvam's latest TTS model",
    stat: "195 ms TTFB",
    detail: "Speaks responses aloud in distinct voices, tags, and chosen Indic script.",
    color: "#C94A17",
    cx: 282,
    cy: 180,
    lx: 296,
    ly: 184,
    anchor: "start",
  },
];

export function InteractiveGateway() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (mq?.matches) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % NODES.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [paused]);

  const active = NODES[activeIndex];

  return (
    <div
      className="flex w-full max-w-[400px] flex-col items-center"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <svg
        viewBox="0 0 380 340"
        fill="none"
        className="h-auto w-full select-none"
        role="img"
        aria-label="Interactive gateway diagram across Sarvam Vision, Sarvam Prism, Sarvam 105B, and Sarvam's latest TTS model"
      >
        <defs>
          <linearGradient
            id="gate-stroke-live"
            x1="40"
            y1="300"
            x2="340"
            y2="30"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="48%" stopColor="#5A6CE8" />
            <stop offset="78%" stopColor="#E07A3A" />
            <stop offset="100%" stopColor="#C94A17" />
          </linearGradient>
          <linearGradient
            id="gate-wash-live"
            x1="190"
            y1="40"
            x2="190"
            y2="310"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor={active.color} stopOpacity="0.11" />
            <stop offset="70%" stopColor="#E07A3A" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#FAF9F6" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Outer concentric doorway arches */}
        <path
          d="M34 316V172C34 85.844 103.844 16 190 16C276.156 16 346 85.844 346 172V316"
          fill="url(#gate-wash-live)"
          stroke="url(#gate-stroke-live)"
          strokeWidth="1.5"
          strokeOpacity="0.6"
        />
        <path
          className="gateway-dash-drift"
          d="M66 316V176C66 107.517 121.517 52 190 52C258.483 52 314 107.517 314 176V316"
          stroke="url(#gate-stroke-live)"
          strokeWidth="1.25"
          strokeOpacity="0.55"
          strokeDasharray="5 8"
        />
        <path
          d="M98 316V180C98 129.19 139.19 88 190 88C240.81 88 282 129.19 282 180V316"
          stroke="url(#gate-stroke-live)"
          strokeWidth="1.8"
        />
        <path
          d="M132 316V184C132 151.968 157.968 126 190 126C222.032 126 248 151.968 248 184V316"
          stroke="url(#gate-stroke-live)"
          strokeWidth="1.2"
          strokeOpacity="0.5"
        />

        {/* Dynamic tether line to the active model node */}
        <line
          x1="190"
          y1="192"
          x2={active.cx}
          y2={active.cy}
          stroke={active.color}
          strokeWidth="1.5"
          strokeOpacity="0.45"
          strokeDasharray="3 4"
          className="transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
        />

        {/* Horizon rule */}
        <line
          x1="16"
          y1="316"
          x2="364"
          y2="316"
          stroke="#141413"
          strokeOpacity="0.16"
          strokeWidth="1"
        />

        {/* Central living voice ring */}
        <g
          className="gateway-ring-breathe"
          style={{ transformOrigin: "190px 192px" }}
        >
          <circle
            cx="190"
            cy="192"
            r="34"
            stroke={active.color}
            strokeOpacity="0.22"
            strokeWidth="1.25"
            className="transition-colors duration-500"
          />
        </g>
        <circle
          cx="190"
          cy="192"
          r="25"
          fill="#FFFFFF"
          stroke="url(#gate-stroke-live)"
          strokeWidth="1.75"
        />
        {/* Animated signal bars flanking the core */}
        <line
          x1="178"
          y1="186"
          x2="178"
          y2="198"
          stroke={active.color}
          strokeWidth="2"
          strokeLinecap="round"
          className="gateway-mini-wave transition-colors duration-300"
          style={{ transformOrigin: "178px 192px", animationDelay: "0s" }}
        />
        <line
          x1="202"
          y1="186"
          x2="202"
          y2="198"
          stroke={active.color}
          strokeWidth="2"
          strokeLinecap="round"
          className="gateway-mini-wave transition-colors duration-300"
          style={{ transformOrigin: "202px 192px", animationDelay: "0.28s" }}
        />
        <circle
          cx="190"
          cy="192"
          r="6.5"
          fill={active.color}
          className="transition-colors duration-500"
        />

        {/* Interactive nodes */}
        {NODES.map((node, idx) => {
          const isSelected = idx === activeIndex;
          return (
            <g
              key={node.id}
              onClick={() => {
                setActiveIndex(idx);
                setPaused(true);
              }}
              onMouseEnter={() => {
                setActiveIndex(idx);
                setPaused(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setActiveIndex(idx);
                  setPaused(true);
                }
              }}
              role="button"
              tabIndex={0}
              aria-label={`Inspect ${node.title}`}
              className="cursor-pointer focus:outline-none"
            >
              {isSelected && (
                <circle
                  cx={node.cx}
                  cy={node.cy}
                  r="13"
                  fill={node.color}
                  fillOpacity="0.14"
                  className="gateway-node-ping"
                  style={{ transformOrigin: `${node.cx}px ${node.cy}px` }}
                />
              )}
              <circle
                cx={node.cx}
                cy={node.cy}
                r="14"
                fill="transparent"
              />
              <circle
                cx={node.cx}
                cy={node.cy}
                r={isSelected ? 7.5 : 5.5}
                fill={isSelected ? node.color : "#FAF9F6"}
                stroke={node.color}
                strokeWidth="2.2"
                className="transition-all duration-300"
              />
              <text
                x={node.lx}
                y={node.ly}
                textAnchor={node.anchor}
                fill={isSelected ? "#141413" : "#6F6C65"}
                fontSize={isSelected ? "12" : "11"}
                fontWeight={isSelected ? "700" : "600"}
                className="transition-all duration-300"
              >
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Interactive live spotlight caption */}
      <div
        key={active.id}
        className="animate-stage-enter w-full rounded-[14px] border bg-white px-4 py-3.5 text-left transition-colors duration-300"
        style={{ borderColor: `${active.color}40` }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: active.color }}
            />
            <span className="text-xs font-semibold text-[var(--ink-primary)]">
              {active.title}
            </span>
          </div>
          <span
            className="font-mono-data text-[11px] font-medium"
            style={{ color: active.color }}
          >
            {active.stat}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
          {active.detail}
        </p>

        {/* Interactive step selector dots */}
        <div className="mt-3 flex items-center gap-1.5">
          {NODES.map((n, idx) => {
            const isSel = idx === activeIndex;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setPaused(true);
                }}
                aria-label={`Select ${n.label}`}
                className="h-1.5 cursor-pointer rounded-full transition-all duration-300"
                style={{
                  width: isSel ? "24px" : "8px",
                  backgroundColor: isSel ? n.color : "#DEDAD0",
                }}
              />
            );
          })}
          <span className="ml-auto text-[11px] text-[var(--ink-muted)]">
            {paused ? "Click dots to step" : "Live cycle"}
          </span>
        </div>
      </div>
    </div>
  );
}
