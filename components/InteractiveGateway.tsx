"use client";

import { useState } from "react";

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
    title: "Sarvam Vision (OCR)",
    stat: "Cached by hash",
    detail: "Reads plaques, signs, and PDFs once per unique upload. Reuses the same context for follow-ups.",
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
    title: "Sarvam Prism (Router & Eval)",
    stat: "Async check",
    detail: "Runs only when rules do not decide. Scores persona, tone, and safety after the reply finishes.",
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
    title: "Sarvam 105B (Reasoning)",
    stat: "1 call / turn",
    detail: "Streams answers with full history, active language, and visual context across style switches.",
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
    title: "Sarvam's Latest TTS model (Speech)",
    stat: "7 languages",
    detail: "Plays ordered chunks in English, Hinglish, Hindi, Tamil, Telugu, Kannada, and Malayalam.",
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
  const active = NODES[activeIndex];

  return (
    <div className="flex w-full max-w-[380px] flex-col items-center">
      <svg
        viewBox="0 0 380 330"
        fill="none"
        className="h-auto w-full select-none"
        role="img"
        aria-label="Interactive pipeline diagram across Sarvam Vision, Prism, 105B, and Sarvam's Latest TTS model"
      >
        <defs>
          <linearGradient
            id="gate-stroke-live"
            x1="40"
            y1="290"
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
            y2="300"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor={active.color} stopOpacity="0.1" />
            <stop offset="70%" stopColor="#E07A3A" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#FAF9F6" stopOpacity="0" />
          </linearGradient>
        </defs>

        <path
          d="M34 306V172C34 85.844 103.844 16 190 16C276.156 16 346 85.844 346 172V306"
          fill="url(#gate-wash-live)"
          stroke="url(#gate-stroke-live)"
          strokeWidth="1.5"
          strokeOpacity="0.55"
        />
        <path
          d="M66 306V176C66 107.517 121.517 52 190 52C258.483 52 314 107.517 314 176V306"
          stroke="url(#gate-stroke-live)"
          strokeWidth="1.2"
          strokeOpacity="0.45"
          strokeDasharray="5 8"
        />
        <path
          d="M98 306V180C98 129.19 139.19 88 190 88C240.81 88 282 129.19 282 180V306"
          stroke="url(#gate-stroke-live)"
          strokeWidth="1.8"
        />
        <path
          d="M132 306V184C132 151.968 157.968 126 190 126C222.032 126 248 151.968 248 184V306"
          stroke="url(#gate-stroke-live)"
          strokeWidth="1.2"
          strokeOpacity="0.45"
        />

        <line
          x1="190"
          y1="192"
          x2={active.cx}
          y2={active.cy}
          stroke={active.color}
          strokeWidth="1.5"
          strokeOpacity="0.55"
          strokeDasharray="3 4"
          className="transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
        />

        <line
          x1="16"
          y1="306"
          x2="364"
          y2="306"
          stroke="#141413"
          strokeOpacity="0.16"
          strokeWidth="1"
        />

        <circle
          cx="190"
          cy="192"
          r="24"
          fill="#FFFFFF"
          stroke="url(#gate-stroke-live)"
          strokeWidth="1.75"
        />
        <circle
          cx="190"
          cy="192"
          r="6.5"
          fill={active.color}
          className="transition-colors duration-300"
        />

        {NODES.map((node, idx) => {
          const isSelected = idx === activeIndex;
          return (
            <g
              key={node.id}
              onClick={() => setActiveIndex(idx)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setActiveIndex(idx);
                }
              }}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              aria-label={`Inspect ${node.title}`}
              className="cursor-pointer focus:outline-none"
            >
              <circle cx={node.cx} cy={node.cy} r="22" fill="transparent" />
              <circle
                cx={node.cx}
                cy={node.cy}
                r={isSelected ? 8 : 5.5}
                fill={isSelected ? node.color : "#FAF9F6"}
                stroke={node.color}
                strokeWidth="2.2"
                className="transition-all duration-200"
              />
              <text
                x={node.lx}
                y={node.ly}
                textAnchor={node.anchor}
                fill={isSelected ? "#141413" : "#52504B"}
                fontSize={isSelected ? "12" : "11"}
                fontWeight={isSelected ? "700" : "600"}
                className="transition-colors duration-200"
              >
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div
        key={active.id}
        className="animate-stage-enter w-full rounded-[14px] border border-[var(--border-hairline)] bg-white p-4 text-left"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: active.color }}
            />
            <span className="text-sm font-semibold text-[var(--ink-primary)]">
              {active.title}
            </span>
          </div>
          <span
            className="font-mono-data shrink-0 text-[11px] font-medium"
            style={{ color: active.color }}
          >
            {active.stat}
          </span>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
          {active.detail}
        </p>

        <div className="mt-3 flex items-center gap-2" role="tablist" aria-label="Pipeline stages">
          {NODES.map((n, idx) => {
            const isSel = idx === activeIndex;
            return (
              <button
                key={n.id}
                type="button"
                role="tab"
                aria-selected={isSel}
                aria-label={`Select ${n.label}`}
                onClick={() => setActiveIndex(idx)}
                className="tap-target flex h-8 cursor-pointer items-center justify-center rounded-full px-1"
              >
                <span
                  className="block h-1.5 rounded-full transition-all duration-200"
                  style={{
                    width: isSel ? "24px" : "10px",
                    backgroundColor: isSel ? n.color : "#D6D1C6",
                  }}
                />
              </button>
            );
          })}
          <span className="ml-auto text-xs text-[var(--ink-muted)]">
            Tap nodes to inspect
          </span>
        </div>
      </div>
    </div>
  );
}
