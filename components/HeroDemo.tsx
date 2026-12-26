"use client";

import { useEffect, useState } from "react";
import { PauseIcon, PlayIcon } from "./Icons";
import { PERSONAS_BY_ID } from "@/lib/personas-meta";
import type { SampleCacheBundle } from "@/lib/sample-cache";
import type { PersonaId } from "@/lib/types";

interface DemoFrame {
  personaId: PersonaId;
  languageId: string;
  langBadge: string;
  fallbackText: string;
}

const DEMO_FRAMES: DemoFrame[] = [
  {
    personaId: "expert_guide",
    languageId: "en-IN",
    langBadge: "English",
    fallbackText:
      "This Panchatantra fable contrasts Bhasuraka's brute strength with the rabbit's wit. Rather than fighting, the rabbit tricks the lion into attacking his own reflection inside a deep stone well.",
  },
  {
    personaId: "simple_explainer",
    languageId: "te-IN",
    langBadge: "తెలుగు",
    fallbackText:
      "భసురక అనే సింహాన్ని ఒక తెలివైన కుందేలు బావి దగ్గరికి తీసుకెళ్ళింది. నీటిలో తన నీడనే మరో సింహం అనుకుని భసురక బావిలో దూకేసింది.",
  },
  {
    personaId: "storyteller",
    languageId: "hi-IN",
    langBadge: "हिन्दी",
    fallbackText:
      "चतुर खरगोश धीरे-धीरे चलते हुए गुस्से में बैठे भसुरक के पास पहुँचा और उसे गहरे पत्थर के कुएँ में झांकने को कहा। पानी में अपनी ही परछाई देखकर भसुरक दहाड़ा और कूद पड़ा।",
  },
];

export function HeroDemo() {
  const [frameIndex, setFrameIndex] = useState(0);
  const [typedLen, setTypedLen] = useState(0);
  const [paused, setPaused] = useState(false);
  const [cachedTexts, setCachedTexts] = useState<string[]>(
    DEMO_FRAMES.map((f) => f.fallbackText)
  );

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (mq?.matches) {
      setPaused(true);
      setTypedLen(999);
    }

    fetch("/cache/samples.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((bundle: SampleCacheBundle | null) => {
        const entry = bundle?.samples?.["sample-panchatantra"];
        if (!entry) return;
        setCachedTexts(
          DEMO_FRAMES.map((f) => {
            const raw = entry.answers[`${f.personaId}:${f.languageId}`]?.replyText;
            if (!raw) return f.fallbackText;
            return raw.length > 215 ? `${raw.slice(0, 212).trim()}...` : raw;
          })
        );
      })
      .catch(() => {});
  }, []);

  const frame = DEMO_FRAMES[frameIndex];
  const fullText = cachedTexts[frameIndex] || frame.fallbackText;
  const meta = PERSONAS_BY_ID[frame.personaId];

  useEffect(() => {
    if (paused) {
      setTypedLen(fullText.length);
      return;
    }

    if (typedLen < fullText.length) {
      const t = window.setTimeout(() => {
        setTypedLen((n) => Math.min(fullText.length, n + 3));
      }, 28);
      return () => window.clearTimeout(t);
    }

    const hold = window.setTimeout(() => {
      setTypedLen(0);
      setFrameIndex((i) => (i + 1) % DEMO_FRAMES.length);
    }, 2600);
    return () => window.clearTimeout(hold);
  }, [paused, typedLen, fullText]);

  return (
    <div
      className="w-full max-w-[440px] overflow-hidden rounded-[16px] border border-[var(--border-hairline)] bg-[var(--surface-panel)]"
      aria-label="Muted autoplaying sample demo cycling through Acharya, Mitra and Kathakaar"
    >
      {/* Top chrome modeled on Sarvam Playground */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--surface-rail)] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: meta.theme.accentColor }}
          />
          <span className="truncate font-mono-data text-[11px] font-medium text-[var(--ink-secondary)]">
            The Lion &amp; the Rabbit · Panchatantra
          </span>
        </div>
        <button
          type="button"
          onClick={() => setPaused((v) => !v)}
          aria-label={paused ? "Play preview demo" : "Pause preview demo"}
          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2.5 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
        >
          {paused ? <PlayIcon className="h-2.5 w-2.5" /> : <PauseIcon className="h-2.5 w-2.5" />}
          <span>{paused ? "Play" : "Pause"}</span>
        </button>
      </div>

      {/* Extracted book page line */}
      <div className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]/60 px-4 py-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
        The rabbit led Bhasuraka to a deep stone well and pointed into the water. Wisdom defeats blind strength.
      </div>

      {/* Live voice output preview */}
      <div className="p-4">
        <div className="mb-2 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-baseline gap-1.5">
            <span data-persona={meta.id} className="persona-text font-semibold">
              {meta.displayName}
            </span>
            {meta.nativeName && (
              <span lang="hi" className="text-[11px] text-[var(--ink-muted)]">
                {meta.nativeName}
              </span>
            )}
            <span className="text-[11px] text-[var(--ink-muted)]">· {meta.subtitle}</span>
          </div>
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
            {frame.langBadge}
          </span>
        </div>

        <p className="min-h-[104px] text-[14px] leading-[1.65] text-[var(--ink-primary)]">
          {fullText.slice(0, typedLen)}
          {!paused && typedLen < fullText.length && (
            <span
              className="streaming-caret"
              style={{ backgroundColor: meta.theme.accentColor }}
            />
          )}
        </p>

        {/* Segmented voice switcher */}
        <div
          className="sarvam-segment-track mt-4 grid grid-cols-3 gap-1 rounded-full p-1"
          role="tablist"
          aria-label="Demo voice preview"
        >
          {DEMO_FRAMES.map((f, idx) => {
            const m = PERSONAS_BY_ID[f.personaId];
            const active = idx === frameIndex;
            return (
              <button
                key={`${f.personaId}-${f.languageId}`}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setFrameIndex(idx);
                  setTypedLen(0);
                }}
                className={`min-h-[32px] cursor-pointer rounded-full text-[11px] font-medium transition-all duration-150 ${
                  active
                    ? "sarvam-segment-active font-semibold"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor: m.theme.accentColor,
                      opacity: active ? 1 : 0.45,
                    }}
                  />
                  {m.displayName}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
