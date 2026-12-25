"use client";

import { useEffect, useState } from "react";
import {
  EyeScanIcon,
  RouteIcon,
  ShieldCheckIcon,
  SparkReasonIcon,
  VolumeIcon,
} from "./Icons";
import { TryPersonaButton } from "./TryPersonaButton";
import { PERSONA_LIST } from "@/lib/personas-meta";

const PIPELINE_STAGES = [
  {
    name: "Document AI",
    role: "On-Demand Reading",
    detail:
      "Runs once per unique upload (cached by SHA-256 hash). Returns extracted text, visible cues, and uncertainty notes.",
    metric: "doc-ai/v1/job/parse",
    Icon: EyeScanIcon,
  },
  {
    name: "Prism + Router",
    role: "Rules Before Models",
    detail:
      "Applies user lock, explicit style requests, then session rules with cooldown. Runs async post-turn quality checks.",
    metric: "sarvam-prism",
    Icon: RouteIcon,
  },
  {
    name: "Sarvam 105B",
    role: "One Call Per Turn",
    detail:
      "Streams answers while keeping full history, cached plaque context, and selected language across style switches.",
    metric: "sarvam-105b-conversations",
    Icon: SparkReasonIcon,
  },
  {
    name: "Bulbul + Saaras + Mayura",
    role: "Voice, Input & Translation",
    detail:
      "Bulbul speaks ordered chunks, Saaras transcribes mic questions, and Mayura translates extracted OCR text side by side.",
    metric: "bulbul:v4-pro / saaras:v4 / mayura:v1",
    Icon: VolumeIcon,
  },
];

const ARCHITECTURE_LAYERS = [
  {
    layer: "Versioned Personas",
    tech: "config/personas.ts (v1.0.0)",
    responsibility:
      "Three versioned configs store instructions, constraints, style examples, Bulbul voices, allowlisted theme tokens, and Prism rubrics.",
  },
  {
    layer: "Priority Routing",
    tech: "lib/persona-router.ts + Prism",
    responsibility:
      "Enforces lock > explicit request > session rule > Prism threshold and cooldown, recording a plain reason for every turn.",
  },
  {
    layer: "Untrusted OCR Guard",
    tech: "lib/visual-context.ts",
    responsibility:
      "Wraps image text inside <untrusted_image_data> tags, flags injection patterns, forbids sensitive identity guesses, and falls back on timeouts.",
  },
  {
    layer: "Pluggable Sessions",
    tech: "lib/session-store.ts",
    responsibility:
      "Uses bounded in-memory sessions by default, or optional Upstash Redis REST when UPSTASH_REDIS_REST_URL and TOKEN are set.",
  },
  {
    layer: "Ordered Audio Queue",
    tech: "lib/audio-queue.ts + /api/tts",
    responsibility:
      "Sequence-numbered chunks, instant abort on interrupt or switch, Play/Pause/Resume/Stop/Replay, bounded FIFO lock, and text fallback.",
  },
  {
    layer: "Async Prism Eval",
    tech: "lib/evaluator.ts + /api/evaluate",
    responsibility:
      "Checks persona consistency, tone, instruction adherence, and safety after the reply completes. Never alters prompts automatically.",
  },
];

export function HowItsBuiltAccordion() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const openAndScroll = () => {
      setOpen(true);
      window.setTimeout(() => {
        document.getElementById("how-its-built")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    };
    const onHash = () => {
      if (window.location.hash === "#how-its-built") openAndScroll();
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    window.addEventListener("sutradhar:open-how-its-built", openAndScroll);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("sutradhar:open-how-its-built", openAndScroll);
    };
  }, []);

  return (
    <section id="how-its-built" className="below-fold mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      <div className="paper-card overflow-hidden rounded-[16px] border border-[var(--border-hairline)]">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[var(--surface-subtle)]/50 sm:px-6"
        >
          <div>
            <h2 className="text-lg font-semibold text-[var(--ink-primary)] sm:text-xl">
              How it&apos;s built
            </h2>
            <p className="text-xs text-[var(--ink-muted)] sm:text-sm">
              Routing rules, three versioned personas, safety guardrails, and architecture
            </p>
          </div>
          <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
            {open ? "Hide details" : "Inspect"}
          </span>
        </button>

        {open && (
          <div className="space-y-12 border-t border-[var(--border-hairline)] px-5 py-8 sm:px-6 sm:py-10">
            {/* 1. How routing and speech stay predictable */}
            <div>
              <h3 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
                How routing and speech stay predictable
              </h3>
              <p className="mt-1.5 max-w-[65ch] text-sm text-[var(--ink-secondary)]">
                Every step runs through clear rules, untrusted-data boundaries, and utterance-level
                voice switching instead of three disconnected prompts.
              </p>
              <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {PIPELINE_STAGES.map(({ name, role, detail, metric, Icon }) => (
                  <div
                    key={name}
                    className="flex flex-col border-t border-[var(--border-strong)] pt-4"
                  >
                    <Icon className="h-5 w-5 text-[var(--sarvam-blue)]" />
                    <h4 className="mt-3 text-base font-semibold text-[var(--ink-primary)]">
                      {name}
                    </h4>
                    <p className="mt-0.5 text-xs font-medium text-[var(--ink-muted)]">{role}</p>
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-[var(--ink-secondary)]">
                      {detail}
                    </p>
                    <p className="font-mono-data mt-3 text-[11px] text-[var(--ink-muted)]">
                      {metric}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* 2. Three versioned voices */}
            <div className="border-t border-[var(--border-hairline)] pt-8">
              <h3 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
                Three versioned voices
              </h3>
              <p className="mt-1.5 max-w-[65ch] text-sm text-[var(--ink-secondary)]">
                Stored as config (v1.0.0) with allowlisted colors, typography scale, voice presets,
                and Prism evaluation rubrics. Models cannot inject CSS or UI code.
              </p>
              <div className="mt-6 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
                {PERSONA_LIST.map((p) => (
                  <div
                    key={p.id}
                    className="grid items-start gap-3 py-4 sm:grid-cols-12 sm:items-center"
                  >
                    <div className="sm:col-span-3">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: p.theme.accentColor }}
                        />
                        <span className="font-semibold text-[var(--ink-primary)]">
                          {p.displayName}
                        </span>
                        {p.nativeName && (
                          <span lang="hi" className="text-[11px] text-[var(--ink-muted)]">
                            {p.nativeName}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 pl-4 text-xs text-[var(--ink-muted)]">
                        {p.subtitle}, v{p.version}
                      </p>
                    </div>
                    <p className="text-sm text-[var(--ink-secondary)] sm:col-span-5">
                      {p.summary}
                    </p>
                    <p className="text-xs font-medium text-[var(--ink-primary)] sm:col-span-2">
                      {p.voiceDisplayName}
                    </p>
                    <div className="sm:col-span-2 sm:text-right">
                      <TryPersonaButton personaId={p.id} accentColor={p.theme.accentColor} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Built on Next.js with no extra infra */}
            <div className="grid gap-8 border-t border-[var(--border-hairline)] pt-8 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <h3 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
                  Built on Next.js with no extra infra
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
                  Uses server-side route handlers and bounded in-memory sessions by default, with
                  optional Upstash Redis for serverless persistence.
                </p>
                <div className="mt-4 space-y-2 text-xs text-[var(--ink-secondary)]">
                  <div className="flex items-start gap-2">
                    <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--leaf-text)]" />
                    <span>Server-only SARVAM_API_KEY and 10 MB upload cap</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--leaf-text)]" />
                    <span>Untrusted OCR fenced against prompt injection</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--leaf-text)]" />
                    <span>Text fallback on TTS errors and Vision timeouts</span>
                  </div>
                </div>
              </div>
              <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] lg:col-span-8">
                {ARCHITECTURE_LAYERS.map((item) => (
                  <div key={item.layer} className="grid gap-1 py-3.5 sm:grid-cols-12 sm:gap-4">
                    <div className="sm:col-span-4">
                      <h4 className="text-sm font-semibold text-[var(--ink-primary)]">
                        {item.layer}
                      </h4>
                      <p className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                        {item.tech}
                      </p>
                    </div>
                    <p className="text-sm text-[var(--ink-secondary)] sm:col-span-8">
                      {item.responsibility}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
