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
import { PERSONA_LIST } from "@/lib/personas-meta";

const PIPELINE_STAGES = [
  {
    name: "Sarvam Vision",
    role: "Multimodal Ingestion",
    detail:
      "Parses book pages, scanned bills, receipts, and multi-page PDFs into clean reading-order Markdown across 22 Indian languages and English.",
    metric: "doc-ai/v1/job/parse",
    Icon: EyeScanIcon,
  },
  {
    name: "Sarvam Prism",
    role: "Calibrated Routing & Eval",
    detail:
      "Returns structured probability distributions across all five persona modes in a single synchronous pass—no brittle prompt parsing required.",
    metric: "POST /v2/systemone",
    Icon: RouteIcon,
  },
  {
    name: "Sarvam 105B",
    role: "Dynamic Persona Reasoning",
    detail:
      "Streams grounded, code-mixed responses in Hinglish, Tanglish, or native Indic scripts alongside UI-adaptation headers and dialogue cues.",
    metric: "sarvam-105b-conversations",
    Icon: SparkReasonIcon,
  },
  {
    name: "Sarvam's latest TTS model",
    role: "Expressive Voice Output",
    detail:
      "Synthesizes sentence-chunked replies with distinct voices, natural pacing, and emotion tags—including two-voice podcast debates.",
    metric: "POST /text-to-speech/stream",
    Icon: VolumeIcon,
  },
];

const PERSONA_ROWS = PERSONA_LIST.map((meta) => {
  const cfg = PERSONA_CONFIGS[meta.id];
  const voices = cfg.secondaryVoicePreset
    ? `${cfg.voicePreset.speaker} + ${cfg.secondaryVoicePreset.speaker}`
    : cfg.voicePreset.speaker;
  return { ...meta, voices };
});

const ARCHITECTURE_LAYERS = [
  {
    layer: "Client Workspace",
    tech: "Next.js 15 App Router · React 19",
    responsibility:
      "Drag-and-drop file composer, schema-driven persona theming, live SSE token stream, and sequential audio playback with text-only fallback.",
  },
  {
    layer: "API Gateway",
    tech: "Server-only Node.js Route Handlers",
    responsibility:
      "Enforces 10 MB upload caps, correlation IDs, exponential retry/backoff, and strict isolation of SARVAM_API_KEY off the client bundle.",
  },
  {
    layer: "Vision Ingestion",
    tech: "Sarvam Vision (Document AI Parse)",
    responsibility:
      "Creates async parse jobs, polls terminal status, and extracts structured Markdown/text from printed or scanned documents.",
  },
  {
    layer: "Routing & Guardrails",
    tech: "Sarvam Prism (Decisions API)",
    responsibility:
      "Pre-generation persona selection with a 0.90 probability flag threshold; Phase 3 adds post-turn adherence, tone, and grounding scoring.",
  },
  {
    layer: "Reasoning Core",
    tech: "Sarvam 105B (V2 Chat Completions)",
    responsibility:
      "Hydrates recent session turns, injects persona rules, strips internal OMNI_META directives, and streams spoken-ready text tokens.",
  },
  {
    layer: "Speech Synthesis",
    tech: "Sarvam's latest TTS model",
    responsibility:
      "Sanitizes to the 12 supported tags, chunks replies under 500 characters per call, and serializes in-flight synthesis to avoid 429 limits.",
  },
];

const GATE_BENCHMARKS = [
  {
    fixture: "non-fiction-1.jpeg",
    persona: "Socratic Debater",
    accent: "#1d4ed8",
    prob: "91.0%",
    vision: "2,864 ms",
    prism: "135 ms",
    ttft: "217 ms",
    tts: "210 ms / 199 ms",
  },
  {
    fixture: "utility_bill.png",
    persona: "FinePrint Auditor",
    accent: "#b45309",
    prob: "97.5%",
    vision: "6,756 ms",
    prism: "223 ms",
    ttft: "325 ms",
    tts: "195 ms",
  },
  {
    fixture: "procrastination_rant.txt",
    persona: "Interrupt Coach",
    accent: "#be123c",
    prob: "96.1%",
    vision: "Text (1 ms)",
    prism: "114 ms",
    ttft: "153 ms",
    tts: "196 ms",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      {/* Top navigation */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <a href="#top" className="inline-flex items-center gap-2.5 text-[var(--ink-primary)]">
            <GatewayMark className="h-7 w-7" />
            <span className="font-[family-name:var(--font-display)] text-[16px] font-semibold tracking-tight">
              Omni-Persona Engine
            </span>
          </a>

          <nav aria-label="Primary navigation" className="hidden items-center gap-7 text-sm text-[var(--ink-secondary)] md:flex">
            <a href="#studio" className="transition-colors hover:text-[var(--ink-primary)]">
              Studio
            </a>
            <a href="#pipeline" className="transition-colors hover:text-[var(--ink-primary)]">
              Pipeline
            </a>
            <a href="#personas" className="transition-colors hover:text-[var(--ink-primary)]">
              Personas
            </a>
            <a href="#architecture" className="transition-colors hover:text-[var(--ink-primary)]">
              Architecture
            </a>
            <a href="#benchmarks" className="transition-colors hover:text-[var(--ink-primary)]">
              Benchmarks
            </a>
          </nav>

          <a
            href="#studio"
            className="interactive-pill rounded-full bg-[var(--ink-primary)] px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-88"
          >
            <span className="pill-inner gap-1.5">
              <span>Try studio</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </span>
          </a>
        </div>
        <ScrollSpectrumBar />
      </header>

      <main id="top">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-5 pb-14 pt-12 sm:px-8 sm:pt-16 lg:pt-20">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h1 className="max-w-[16ch] text-4xl font-semibold leading-[1.05] tracking-[-0.03em] text-[var(--ink-primary)] sm:text-5xl lg:text-[3.75rem]">
                One pipeline. Five voices. Built for how India speaks.
              </h1>
              <p className="mt-6 max-w-[54ch] text-lg leading-[1.6] text-[var(--ink-secondary)]">
                Upload a dense book page, a confusing restaurant bill, or a late-night Hinglish
                rant. Omni-Persona Engine reads the input with Sarvam Vision, routes intent with
                Sarvam Prism, reasons through Sarvam 105B, and answers aloud with Sarvam&apos;s
                latest TTS model.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <a
                  href="#studio"
                  className="interactive-pill rounded-full bg-[var(--ink-primary)] px-6 py-3 text-sm font-medium text-white transition-opacity hover:opacity-88"
                >
                  <span className="pill-inner">
                    <span>Open live studio</span>
                    <ArrowDownIcon className="h-4 w-4" />
                  </span>
                </a>
                <a
                  href="#personas"
                  className="interactive-pill rounded-full border border-[var(--border-strong)] bg-white px-5 py-3 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  <span className="pill-inner">
                    <span>Explore five personas</span>
                  </span>
                </a>
              </div>

              <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-[var(--border-hairline)] pt-6 text-sm text-[var(--ink-secondary)]">
                <div>
                  <span className="font-mono-data font-semibold text-[var(--ink-primary)]">
                    114 ms
                  </span>{" "}
                  warm Prism routing
                </div>
                <div>
                  <span className="font-mono-data font-semibold text-[var(--ink-primary)]">
                    153 ms
                  </span>{" "}
                  fastest 105B TTFT
                </div>
                <div>
                  <span className="font-mono-data font-semibold text-[var(--ink-primary)]">
                    195 ms
                  </span>{" "}
                  first-audio TTFB
                </div>
              </div>
            </div>

            <div className="flex justify-center lg:col-span-5 lg:justify-end">
              <InteractiveGateway />
            </div>
          </div>
          <div className="spectrum-rule mt-14 opacity-80" />
        </section>

        {/* Live Studio */}
        <section id="studio" className="scroll-mt-20 mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[var(--ink-primary)]">
                Live multimodal studio
              </h2>
              <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-[var(--ink-secondary)]">
                Drop a real PNG, JPG, or PDF, pick a sample preset, or type directly. The theme,
                reasoning persona, and spoken voice adapt on the fly without reloading the page.
              </p>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-white px-3.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)]">
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              Phase 2 live · Phase 3 Prism eval drawer next
            </span>
          </div>

          <OmniComposer />
        </section>

        {/* Four-Model Pipeline */}
        <section
          id="pipeline"
          className="scroll-mt-20 border-y border-[var(--border-hairline)] bg-white"
        >
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[var(--ink-primary)]">
                Four Sarvam models, one continuous loop
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[var(--ink-secondary)]">
                Instead of shipping disconnected single-purpose wrappers, every input crosses the
                same orchestration threshold and leaves as a grounded, spoken response.
              </p>
            </div>

            <div className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {PIPELINE_STAGES.map(({ name, role, detail, metric, Icon }) => (
                <div
                  key={name}
                  className="pipeline-col flex flex-col border-t border-[var(--border-strong)] pt-5 transition-colors hover:border-[var(--sarvam-blue)]"
                >
                  <span className="col-icon inline-flex w-fit">
                    <Icon className="h-5 w-5 text-[var(--sarvam-blue)]" />
                  </span>
                  <h3 className="mt-4 text-lg font-semibold text-[var(--ink-primary)]">{name}</h3>
                  <p className="mt-0.5 text-xs font-medium text-[var(--ink-muted)]">{role}</p>
                  <p className="mt-3 flex-1 text-sm leading-relaxed text-[var(--ink-secondary)]">
                    {detail}
                  </p>
                  <p className="font-mono-data mt-4 text-[11px] text-[var(--ink-muted)]">
                    {metric}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Five Personas Matrix */}
        <section id="personas" className="scroll-mt-20 mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[var(--ink-primary)]">
                Dynamic persona matrix
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[var(--ink-secondary)]">
                Every persona binds its own system prompt, cultural phrasing rules, accent palette,
                and verified voice preset on Sarvam&apos;s latest TTS model. Select any row to load
                its sample directly into the studio.
              </p>
            </div>
          </div>

          <div className="mt-10 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
            {PERSONA_ROWS.map((p) => (
              <div
                key={p.id}
                className="interactive-row grid items-start gap-4 px-2 py-6 transition-colors hover:bg-white/75 sm:grid-cols-12 sm:items-center sm:px-3"
              >
                <div className="row-shift sm:col-span-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: p.accentColor }}
                    />
                    <span className="font-[family-name:var(--font-display)] text-base font-semibold text-[var(--ink-primary)]">
                      {p.label}
                    </span>
                  </div>
                  <p className="mt-0.5 pl-5 text-xs text-[var(--ink-muted)]">
                    {p.subtitle} · {p.track}
                  </p>
                </div>

                <p className="text-sm leading-relaxed text-[var(--ink-secondary)] sm:col-span-5">
                  {p.routingCriteria}
                </p>

                <div className="sm:col-span-2">
                  <p className="font-mono-data break-words text-[11px] leading-relaxed text-[var(--ink-muted)]">
                    {p.voices}
                  </p>
                </div>

                <div className="sm:col-span-2 sm:text-right">
                  <TryPersonaButton personaId={p.id} accentColor={p.accentColor} />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Architecture & Security */}
        <section
          id="architecture"
          className="scroll-mt-20 border-y border-[var(--border-hairline)] bg-[var(--surface-subtle)]/65"
        >
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
            <div className="grid gap-12 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[var(--ink-primary)]">
                  Decoupled for low-latency streaming
                </h2>
                <p className="mt-3 text-[15px] leading-relaxed text-[var(--ink-secondary)]">
                  Every Sarvam API key lives strictly inside server-side route handlers. Built for
                  a 3-day hackathon sprint without unnecessary auth boilerplate, heavy ORMs, or
                  fragile client-side secrets.
                </p>

                <div className="mt-6 space-y-2.5 text-sm text-[var(--ink-secondary)]">
                  <div className="flex items-start gap-2">
                    <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <span>Zero client exposure of SARVAM_API_KEY</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <span>Strict 10 MB upload cap &amp; PNG/JPG/PDF validation</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <span>FIFO concurrency queue prevents TTS 429 spikes</span>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-white px-6 lg:col-span-8">
                {ARCHITECTURE_LAYERS.map((item) => (
                  <div key={item.layer} className="grid gap-2 py-5 sm:grid-cols-12 sm:gap-4">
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

        {/* Measured Benchmarks */}
        <section
          id="benchmarks"
          className="scroll-mt-20 mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20"
        >
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[var(--ink-primary)]">
              Measured gate timings
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-[var(--ink-secondary)]">
              Recorded locally on 25 December 2026 via{" "}
              <code className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-xs">
                scripts/test-phase2-gate.mjs
              </code>{" "}
              against real test fixtures. First-audio timings reflect Sarvam&apos;s latest TTS model
              over HTTP streaming with zero synthesis warnings.
            </p>
          </div>

          <div className="mt-8 overflow-x-auto border-y border-[var(--border-hairline)]">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)]">
                  <th className="py-3.5 pr-4">Fixture</th>
                  <th className="py-3.5 pr-4">Routed Persona</th>
                  <th className="py-3.5 pr-4 text-right">Prism Prob.</th>
                  <th className="py-3.5 pr-4 text-right">Ingest</th>
                  <th className="py-3.5 pr-4 text-right">Prism</th>
                  <th className="py-3.5 pr-4 text-right">105B TTFT</th>
                  <th className="py-3.5 text-right">TTS TTFB</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] tabular-nums">
                {GATE_BENCHMARKS.map((row) => (
                  <tr key={row.fixture} className="hover:bg-white/70">
                    <td className="font-mono-data py-4 pr-4 text-xs text-[var(--ink-primary)]">
                      {row.fixture}
                    </td>
                    <td className="py-4 pr-4 font-medium" style={{ color: row.accent }}>
                      {row.persona}
                    </td>
                    <td className="font-mono-data py-4 pr-4 text-right text-xs">{row.prob}</td>
                    <td className="font-mono-data py-4 pr-4 text-right text-xs text-[var(--ink-secondary)]">
                      {row.vision}
                    </td>
                    <td className="font-mono-data py-4 pr-4 text-right text-xs">{row.prism}</td>
                    <td className="font-mono-data py-4 pr-4 text-right text-xs">{row.ttft}</td>
                    <td className="font-mono-data py-4 text-right text-xs">{row.tts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--border-hairline)] bg-white">
        <div className="spectrum-rule opacity-75" />
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-5 py-8 text-xs text-[var(--ink-secondary)] sm:flex-row sm:items-center sm:px-8">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap font-medium text-[var(--ink-primary)]">
              <GatewayMark className="h-5 w-5" />
              Omni-Persona Engine
            </span>
            <span className="hidden text-[var(--border-strong)] sm:inline">·</span>
            <span>Sarvam AI Year-End Hackathon (Dec 25–28, 2026)</span>
          </div>
          <p className="text-[var(--ink-muted)]">
            Powered by Sarvam Vision · Sarvam Prism · Sarvam 105B · Sarvam&apos;s latest TTS model
          </p>
        </div>
      </footer>
    </div>
  );
}
