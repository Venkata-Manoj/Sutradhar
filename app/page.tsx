import Link from "next/link";
import {
  ArrowDownIcon,
  ArrowRightIcon,
  EyeScanIcon,
  GatewayMark,
  RouteIcon,
  ShieldCheckIcon,
  SparkReasonIcon,
  VolumeIcon,
} from "@/components/Icons";
import { InteractiveGateway } from "@/components/InteractiveGateway";
import { OmniComposer } from "@/components/OmniComposer";
import { ScrollSpectrumBar } from "@/components/ScrollSpectrumBar";
import { TryPersonaButton } from "@/components/TryPersonaButton";
import { PERSONA_CONFIGS } from "@/config/personas";
import { OUTPUT_LANGUAGES } from "@/lib/languages";
import { PERSONA_LIST } from "@/lib/personas-meta";

const PIPELINE_STAGES = [
  {
    name: "Sarvam Vision",
    role: "On-Demand Reading",
    detail:
      "Runs only when a new image or PDF arrives, cached by SHA-256 hash. Returns extracted text, cues, and explicit uncertainty notes.",
    metric: "doc-ai/v1/job/parse",
    Icon: EyeScanIcon,
  },
  {
    name: "Controlled Router",
    role: "Rules Before Models",
    detail:
      "Applies user lock, then explicit style requests, then session rules with cooldown. Calls Sarvam Prism only when auto-routing needs it.",
    metric: "lib/persona-router.ts",
    Icon: RouteIcon,
  },
  {
    name: "Sarvam 105B",
    role: "One Call Per Turn",
    detail:
      "Streams answers while keeping full conversation history, cached image context, and chosen language across style switches.",
    metric: "sarvam-105b-conversations",
    Icon: SparkReasonIcon,
  },
  {
    name: "Sarvam's Latest TTS model + Eval",
    role: "Ordered Audio & Check",
    detail:
      "Plays sentence chunks in order and changes voices only between replies. Falls back to text on errors. Prism evaluation runs asynchronously.",
    metric: "/api/tts /api/evaluate",
    Icon: VolumeIcon,
  },
];

const PERSONA_ROWS = PERSONA_LIST.map((meta) => {
  const cfg = PERSONA_CONFIGS[meta.id];
  return {
    ...meta,
    voice: cfg.voicePreset.speaker,
    density: `${cfg.theme.fontScale} / ${cfg.theme.spacingDensity}`,
  };
});

const ARCHITECTURE_LAYERS = [
  {
    layer: "Versioned Personas",
    tech: "config/personas.ts (v1.0.0)",
    responsibility:
      "Three versioned configs store instructions, constraints, style examples, voices for Sarvam's Latest TTS model, allowlisted theme tokens, and Prism rubrics.",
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
    layer: "Bounded Sessions",
    tech: "lib/session-store.ts (memory)",
    responsibility:
      "Stores cross-persona history, language preference, lock state, and SHA-256 visual cache with TTL and size limits.",
  },
  {
    layer: "Ordered Audio Queue",
    tech: "lib/audio-queue.ts + /api/tts",
    responsibility:
      "Sequence-numbered chunks, instant abort on interrupt or switch, Play/Pause/Resume/Stop/Replay, FIFO server lock, and text fallback.",
  },
  {
    layer: "Async Prism Eval",
    tech: "lib/evaluator.ts + /api/evaluate",
    responsibility:
      "Checks persona consistency, tone, instruction adherence, and safety after the reply completes. Never alters prompts automatically.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-dvh bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      <a
        href="#studio"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[var(--ink-primary)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to guide
      </a>

      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-8">
          <a
            href="#top"
            className="inline-flex min-h-[44px] items-center gap-2 text-[var(--ink-primary)]"
          >
            <GatewayMark className="h-6 w-6 shrink-0 sm:h-7 sm:w-7" />
            <span className="font-[family-name:var(--font-display)] text-[15px] font-semibold tracking-tight sm:text-[16px]">
              Omni Guide
            </span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-sm text-[var(--ink-secondary)] md:flex"
          >
            <a href="#studio" className="transition-colors hover:text-[var(--ink-primary)]">
              Guide
            </a>
            <a href="#pipeline" className="transition-colors hover:text-[var(--ink-primary)]">
              Pipeline
            </a>
            <a href="#personas" className="transition-colors hover:text-[var(--ink-primary)]">
              Personas
            </a>
            <a href="#architecture" className="transition-colors hover:text-[var(--ink-primary)]">
              Safety
            </a>
          </nav>

          <a
            href="#studio"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--ink-primary)] px-4 py-2 text-xs font-medium text-white transition-opacity duration-150 hover:opacity-88 active:scale-[0.98]"
          >
            <span>Open guide</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </a>
        </div>
        <ScrollSpectrumBar />
      </header>

      <main id="top">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-10 pt-8 sm:px-8 sm:pb-12 sm:pt-14">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h1 className="max-w-[16ch] text-[2.25rem] font-semibold leading-[1.06] tracking-[-0.03em] text-[var(--ink-primary)] sm:text-5xl lg:text-[3.4rem]">
                One guide. Three voices. Same context.
              </h1>
              <p className="mt-4 max-w-[54ch] text-base leading-[1.6] text-[var(--ink-secondary)] sm:text-lg">
                Upload a museum plaque, printed sign, or document page. Switch between detailed
                notes, plain language, and short stories in 7 Indian languages without starting over.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <a
                  href="#studio"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--ink-primary)] px-5 py-2.5 text-sm font-medium text-white transition-opacity duration-150 hover:opacity-88 active:scale-[0.98]"
                >
                  <span>Try live guide</span>
                  <ArrowDownIcon className="h-4 w-4" />
                </a>
                <a
                  href="#personas"
                  className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--border-strong)] bg-white px-5 py-2.5 text-sm font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[var(--surface-subtle)] active:scale-[0.98]"
                >
                  <span>See 3 personas</span>
                </a>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[var(--border-hairline)] pt-4 text-xs text-[var(--ink-secondary)]">
                <span>
                  <strong className="font-mono-data text-[var(--ink-primary)]">3</strong> versioned
                  personas
                </span>
                <span>
                  <strong className="font-mono-data text-[var(--ink-primary)]">
                    {OUTPUT_LANGUAGES.length}
                  </strong>{" "}
                  verified languages
                </span>
                <span>
                  <strong className="font-mono-data text-[var(--ink-primary)]">1</strong> 105B call
                  per turn
                </span>
              </div>
            </div>

            <div className="flex justify-center lg:col-span-5 lg:justify-end">
              <InteractiveGateway />
            </div>
          </div>
          <div className="spectrum-rule mt-10 opacity-80" />
        </section>

        {/* Live Studio */}
        <section id="studio" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
          <div className="mb-6">
            <h2 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--ink-primary)] sm:text-3xl">
              Plaque, sign &amp; document guide
            </h2>
            <p className="mt-1.5 max-w-[62ch] text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-[15px]">
              Reads printed text via Sarvam Vision OCR (not unlabeled photo captioning). Ask a
              question, then change style or language while keeping the same subject in memory.
            </p>
          </div>

          <OmniComposer />
        </section>

        {/* Pipeline */}
        <section
          id="pipeline"
          className="below-fold scroll-mt-20 border-y border-[var(--border-hairline)] bg-white"
        >
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-8 sm:py-16">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--ink-primary)] sm:text-3xl">
                How routing and speech stay predictable
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-[15px]">
                Every step runs through clear rules, untrusted-data boundaries, and utterance-level
                audio switching instead of three disconnected prompts.
              </p>
            </div>

            <div className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
              {PIPELINE_STAGES.map(({ name, role, detail, metric, Icon }) => (
                <div
                  key={name}
                  className="flex flex-col border-t border-[var(--border-strong)] pt-4 transition-colors duration-200 hover:border-[var(--sarvam-blue)]"
                >
                  <Icon className="h-5 w-5 text-[var(--sarvam-blue)]" />
                  <h3 className="mt-3 text-base font-semibold text-[var(--ink-primary)]">{name}</h3>
                  <p className="mt-0.5 text-xs font-medium text-[var(--ink-muted)]">{role}</p>
                  <p className="mt-2.5 flex-1 text-sm leading-relaxed text-[var(--ink-secondary)]">
                    {detail}
                  </p>
                  <p className="font-mono-data mt-3 text-[11px] text-[var(--ink-muted)]">
                    {metric}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Three Versioned Personas */}
        <section
          id="personas"
          className="below-fold scroll-mt-20 mx-auto max-w-6xl px-4 py-12 sm:px-8 sm:py-16"
        >
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--ink-primary)] sm:text-3xl">
              Three versioned personas
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-[15px]">
              Stored as config (v1.0.0) with allowlisted colors, typography scale, voice presets for
              Sarvam&apos;s Latest TTS model, and Prism evaluation rubrics. Models cannot inject CSS or UI code.
            </p>
          </div>

          <div className="mt-8 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
            {PERSONA_ROWS.map((p) => (
              <div
                key={p.id}
                className="grid items-start gap-3 px-1 py-5 transition-colors hover:bg-white/75 sm:grid-cols-12 sm:items-center sm:px-3"
              >
                <div className="sm:col-span-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: p.theme.accentColor }}
                    />
                    <span className="font-[family-name:var(--font-display)] text-base font-semibold text-[var(--ink-primary)]">
                      {p.displayName}
                    </span>
                  </div>
                  <p className="mt-0.5 pl-5 text-xs text-[var(--ink-muted)]">
                    {p.subtitle}, v{p.version}
                  </p>
                </div>

                <p className="text-sm leading-relaxed text-[var(--ink-secondary)] sm:col-span-5">
                  {p.summary}
                </p>

                <div className="sm:col-span-2">
                  <p className="font-mono-data text-[11px] text-[var(--ink-primary)]">
                    {p.voice}
                  </p>
                  <p className="font-mono-data mt-0.5 text-[10px] text-[var(--ink-muted)]">
                    {p.density}
                  </p>
                </div>

                <div className="sm:col-span-2 sm:text-right">
                  <TryPersonaButton personaId={p.id} accentColor={p.theme.accentColor} />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Safety & Architecture */}
        <section
          id="architecture"
          className="below-fold scroll-mt-20 border-y border-[var(--border-hairline)] bg-[var(--surface-subtle)]/65"
        >
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-8 sm:py-16">
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <h2 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--ink-primary)] sm:text-3xl">
                  Built on Next.js with no extra infra
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-[15px]">
                  Uses server-side route handlers and bounded in-memory sessions. No Redis, no
                  database, no WebSockets, and no browser-exposed API keys.
                </p>

                <div className="mt-5 space-y-2.5 text-sm text-[var(--ink-secondary)]">
                  <div className="flex items-start gap-2">
                    <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <span>Server-only SARVAM_API_KEY and 10 MB upload cap</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <span>Untrusted OCR fenced against prompt injection</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <span>Text fallback on TTS errors and Vision timeouts</span>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-white px-5 lg:col-span-8 sm:px-6">
                {ARCHITECTURE_LAYERS.map((item) => (
                  <div key={item.layer} className="grid gap-1.5 py-4 sm:grid-cols-12 sm:gap-4 sm:py-5">
                    <div className="sm:col-span-4">
                      <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                        {item.layer}
                      </h3>
                      <p className="font-mono-data mt-0.5 text-[11px] text-[var(--ink-muted)]">
                        {item.tech}
                      </p>
                    </div>
                    <p className="text-sm leading-relaxed text-[var(--ink-secondary)] sm:col-span-8">
                      {item.responsibility}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-hairline)] bg-white">
        <div className="spectrum-rule opacity-75" />
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-7 text-xs text-[var(--ink-secondary)] sm:flex-row sm:items-center sm:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-2 font-medium text-[var(--ink-primary)]">
              <GatewayMark className="h-5 w-5" />
              Omni Guide
            </span>
            <span className="text-[var(--ink-muted)]">/ Adaptive Visual Guide</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[var(--ink-muted)]">
            <Link href="/privacy" className="hover:text-[var(--ink-primary)] hover:underline">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-[var(--ink-primary)] hover:underline">
              Terms &amp; Conditions
            </Link>
            <Link href="/ai-ethics" className="hover:text-[var(--ink-primary)] hover:underline">
              AI Ethics &amp; Limitations
            </Link>
            <span>Sarvam Vision, Prism, 105B, and Sarvam&apos;s Latest TTS model</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
