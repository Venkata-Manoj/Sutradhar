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
      "Catalog #GM-214 identifies a standing bronze oil lamp (Deepa) with multi-tiered wick trays, acquired in 1968. Exact foundry and casting date remain unconfirmed in the ledger.",
  },
  {
    personaId: "simple_explainer",
    languageId: "te-IN",
    langBadge: "తెలుగు",
    fallbackText:
      "ఇది 1968లో సేకరించిన పాత ఇత్తడి దీపం. దీనికి పలు వరుసల ఒత్తులు ఉన్నాయి. కానీ ఎక్కడ, ఎప్పుడు చేశారో ఈ పలకపై స్పష్టంగా లేదు.",
  },
  {
    personaId: "storyteller",
    languageId: "hi-IN",
    langBadge: "हिन्दी",
    fallbackText:
      "कल्पना कीजिए, शाम के समय इस दीप की कई बातियां धीरे-धीरे जलती होंगी। यह किसने ढाला, यह पक्का नहीं है, पर 1968 से यह शांत गवाही दे रहा है।",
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
        const entry = bundle?.samples?.["sample-exhibit"];
        if (!entry) return;
        setCachedTexts(
          DEMO_FRAMES.map((f) => {
            const raw = entry.answers[`${f.personaId}:${f.languageId}`]?.replyText;
            if (!raw) return f.fallbackText;
            return raw.length > 220 ? `${raw.slice(0, 217).trim()}...` : raw;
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
      className="w-full max-w-[420px] rounded-[16px] border bg-white p-4 transition-colors duration-200"
      style={{ borderColor: meta.theme.accentBorder }}
      aria-label="Muted autoplaying sample demo cycling through three personas"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
          Gallery 3 · Plaque #GM-214
        </span>
        <button
          type="button"
          onClick={() => setPaused((v) => !v)}
          aria-label={paused ? "Play preview demo" : "Pause preview demo"}
          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
        >
          {paused ? <PlayIcon className="h-2.5 w-2.5" /> : <PauseIcon className="h-2.5 w-2.5" />}
          <span>{paused ? "Play" : "Pause"}</span>
        </button>
      </div>

      <div className="rounded-[10px] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
        Bronze Lamp (Deepa), acquired 1968. Foundry and casting date unconfirmed.
      </div>

      <div
        className="mt-3 min-h-[126px] rounded-[12px] border p-3.5 transition-colors duration-200"
        style={{
          borderColor: meta.theme.accentBorder,
          backgroundColor: meta.theme.accentBg,
        }}
      >
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold" style={{ color: meta.theme.accentText }}>
            {meta.displayName} · {meta.voiceDisplayName}
          </span>
          <span
            className="rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-medium"
            style={{ color: meta.theme.accentText }}
          >
            {frame.langBadge}
          </span>
        </div>
        <p className="text-sm leading-relaxed text-[var(--ink-primary)]">
          {fullText.slice(0, typedLen)}
          {!paused && typedLen < fullText.length && (
            <span
              className="streaming-caret"
              style={{ backgroundColor: meta.theme.accentColor }}
            />
          )}
        </p>
      </div>

      <div className="mt-3 flex items-center gap-1.5" role="tablist" aria-label="Demo persona preview">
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
              className={`min-h-[30px] flex-1 cursor-pointer rounded-full border text-[11px] font-medium transition-colors ${
                active
                  ? "border-transparent text-white"
                  : "border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)]"
              }`}
              style={active ? { backgroundColor: m.theme.accentColor } : undefined}
            >
              {m.displayName.split(" ")[0]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
