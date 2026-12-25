import type { Metadata } from "next";
import Link from "next/link";
import { GatewayMark } from "@/components/Icons";

export const metadata: Metadata = {
  title: "AI Ethics & Limitations",
  description:
    "Safety guardrails, transparency commitments, and known limitations of Sutradhar.",
};

export default function AiEthicsPage() {
  return (
    <div className="min-h-dvh bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:h-16 sm:px-8">
          <Link href="/" className="inline-flex items-center gap-2 font-semibold">
            <GatewayMark className="h-6 w-6" />
            <span>Sutradhar</span>
            <span lang="hi" className="text-[11px] font-medium text-[var(--turmeric-text)]">सूत्रधार</span>
          </Link>
          <Link
            href="/"
            className="text-sm text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            Back to guide
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-8 px-4 py-12 text-[15px] leading-relaxed sm:px-8">
        <div>
          <h1 className="text-3xl font-semibold tracking-[-0.025em]">
            AI Ethics &amp; Limitations
          </h1>
          <p className="mt-2 text-sm text-[var(--ink-muted)]">
            Last updated: December 25, 2026
          </p>
          <p className="mt-4 text-[var(--ink-secondary)]">
            Sutradhar uses automated routing, text generation, speech synthesis, and quality
            checks. This page documents our design guardrails and the limits you should expect.
          </p>
        </div>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">1. User Control &amp; Transparency</h2>
          <p className="text-[var(--ink-secondary)]">
            The active persona, configuration version, routing source, and reason are visible on
            screen and in the collapsible Developer / Trace Panel. You can lock the persona, lock
            the language, disable auto-routing, switch to text-only mode, or stop audio playback at
            any moment. Models cannot alter UI layout, inject CSS, or override your locks.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">2. No Sensitive Identity Inference</h2>
          <p className="text-[var(--ink-secondary)]">
            System instructions explicitly prohibit inferring a person&apos;s religion, ethnicity,
            caste, nationality, or personal identity from faces, voices, clothing, or images.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">3. Untrusted Document Isolation</h2>
          <p className="text-[var(--ink-secondary)]">
            All OCR-extracted text is treated as untrusted data inside delimited tags, stripped of
            zero-width obfuscation characters, and checked for common English and Indic
            prompt-injection patterns. However, regex filtering is defense-in-depth only and cannot
            guarantee immunity against novel adversarial prompts.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">4. Honest Evaluation Signals</h2>
          <p className="text-[var(--ink-secondary)]">
            Post-turn evaluation via Sarvam Prism runs asynchronously and checks persona
            consistency, tone adherence, instruction adherence, and safety-concern signals. These
            scores do not prove factual correctness, eliminate hallucinations, or guarantee cultural
            accuracy. When Prism is disabled or unavailable, the UI reports it as unavailable rather
            than fabricating local scores. Evaluation never auto-modifies prompts or routing rules.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">5. Known Limitations</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-[var(--ink-secondary)]">
            <li>
              Document OCR cannot describe visual features of unlabeled sculptures, paintings, or
              architecture.
            </li>
            <li>
              Cross-lingual voices currently serve Tamil, Telugu, Kannada, and Malayalam; accent
              naturalness may vary compared to dedicated native-locale speakers.
            </li>
            <li>
              Kathakaar (Storyteller) mode frames narrative passages transparently, but readers should still
              verify historical details against museum or archival sources.
            </li>
          </ul>
        </section>
      </main>
    </div>
  );
}
