import Link from "next/link";
import { ArrowDownIcon, ArrowRightIcon, GatewayMark } from "@/components/Icons";
import { FaqAccordion } from "@/components/FaqAccordion";
import { HeroDemo } from "@/components/HeroDemo";
import { HowItsBuiltAccordion } from "@/components/HowItsBuiltAccordion";
import { OmniComposer } from "@/components/OmniComposer";
import { ScrollSpectrumBar } from "@/components/ScrollSpectrumBar";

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
            <a href="#how-its-built" className="transition-colors hover:text-[var(--ink-primary)]">
              How it&apos;s built
            </a>
            <a href="#faq" className="transition-colors hover:text-[var(--ink-primary)]">
              FAQ
            </a>
          </nav>

          <a
            href="#studio"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--ink-primary)] px-4 py-2 text-xs font-medium text-white transition-opacity duration-150 hover:opacity-88 active:scale-[0.98]"
          >
            <span>Try live guide</span>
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

              <p className="mt-5 text-sm font-semibold text-[var(--sarvam-blue)]">
                Reads it once. Explains it 21 ways.{" "}
                <span className="font-normal text-[var(--ink-muted)]">
                  (3 personas x 7 languages)
                </span>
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
                  href="#how-its-built"
                  className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--border-strong)] bg-white px-5 py-2.5 text-sm font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[var(--surface-subtle)] active:scale-[0.98]"
                >
                  <span>How it&apos;s built</span>
                </a>
              </div>
            </div>

            <div className="flex justify-center lg:col-span-5 lg:justify-end">
              <HeroDemo />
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
              Reads printed text via Document AI OCR (not unlabeled photo captioning). Ask a
              question, then change style or language while keeping the same subject in memory.
            </p>
          </div>

          <OmniComposer />
        </section>

        {/* Single collapsed "How it's built" accordion */}
        <HowItsBuiltAccordion />

        {/* Frequently Asked Questions */}
        <FaqAccordion />
      </main>

      <footer className="mt-10 border-t border-[var(--border-hairline)] bg-white">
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
            <span>Document AI, Prism, Sarvam 105B, Bulbul, Saaras, Mayura</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
