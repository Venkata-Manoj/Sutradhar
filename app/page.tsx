import Link from "next/link";
import { ArrowDownIcon, ArrowRightIcon, GatewayMark } from "@/components/Icons";
import { FaqAccordion } from "@/components/FaqAccordion";
import { HeaderReviewBadge } from "@/components/HeaderReviewBadge";
import { HeaderStreakBadge } from "@/components/HeaderStreakBadge";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { HeroDemo } from "@/components/HeroDemo";
import { HowItsBuiltAccordion } from "@/components/HowItsBuiltAccordion";
import { NavHowItsBuiltLink } from "@/components/NavHowItsBuiltLink";
import { OmniComposer } from "@/components/OmniComposer";
import { ScrollSpectrumBar } from "@/components/ScrollSpectrumBar";
import { SutraThreadSteps, TempleDivider } from "@/components/SutradharMotifs";
import { OUTPUT_LANGUAGE_COUNT } from "@/lib/languages";
import { PERSONA_LIST } from "@/lib/personas-meta";

const TOTAL_WAYS = PERSONA_LIST.length * OUTPUT_LANGUAGE_COUNT;

export default function HomePage() {
  return (
    <div className="min-h-dvh bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      <a
        href="#studio"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[#141414] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[#fcfcfc]"
      >
        Skip to guide
      </a>

      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-8">
          <a
            href="#top"
            className="inline-flex min-h-[44px] items-center gap-2.5 text-[var(--ink-primary)]"
          >
            <GatewayMark className="h-7 w-7 shrink-0 sm:h-8 sm:w-8" />
            <span className="flex flex-col leading-none">
              <span className="font-[family-name:var(--font-display)] text-[16px] font-semibold tracking-tight sm:text-[18px]">
                Sutradhar
              </span>
              <span
                lang="hi"
                className="mt-0.5 text-[10px] font-medium tracking-wide text-[var(--turmeric-text)]"
              >
                सूत्रधार
              </span>
            </span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-sm text-[var(--ink-secondary)] md:flex"
          >
            <a href="#studio" className="transition-colors hover:text-[var(--sarvam-blue)]">
              Guide
            </a>
            <NavHowItsBuiltLink className="transition-colors hover:text-[var(--sarvam-blue)]">
              How it&apos;s built
            </NavHowItsBuiltLink>
            <a href="#faq" className="transition-colors hover:text-[var(--sarvam-blue)]">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <HeaderReviewBadge />
            <HeaderStreakBadge />
            <ThemeSwitcher />
            <a
              href="#studio"
              className="btn-sutra-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-colors duration-150 active:scale-[0.98]"
            >
              <span>Try live guide</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
        <ScrollSpectrumBar />
      </header>

      <main id="top">
        {/* Hero with subtle kolam dot-grid */}
        <section className="kolam-bg mx-auto max-w-6xl px-4 pb-10 pt-10 sm:px-8 sm:pb-14 sm:pt-16">
          <div className="relative z-10 grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              <h1 className="max-w-[18ch] text-[2.2rem] font-semibold leading-[1.08] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[3.05rem] lg:text-[3.35rem]">
                Read any page in your language. Then actually remember it.
              </h1>
              <p className="mt-4 max-w-[52ch] text-base leading-[1.65] text-[var(--ink-secondary)] sm:text-[1.0625rem]">
                Snap a book page, PDF chapter or notes. Hear it explained, then quiz yourself,
                teach it back and review.
              </p>

              <p className="mt-5 text-sm font-medium text-[var(--sarvam-blue)]">
                <span>Reads it once. Explains it {TOTAL_WAYS} ways.</span>
                <span className="ml-2 font-normal text-[var(--ink-muted)]">
                  · {PERSONA_LIST.length} voices × {OUTPUT_LANGUAGE_COUNT} languages
                </span>
              </p>

              <p className="mt-3 max-w-[52ch] text-xs text-[var(--ink-secondary)]">
                Testing yourself beats rereading for remembering (Roediger and Karpicke, 2006).
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[var(--ink-primary)]">
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2.5 py-1">
                  1. Snap or paste a page
                </span>
                <span aria-hidden="true" className="text-[var(--ink-muted)]">→</span>
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2.5 py-1">
                  2. Listen and read in your language
                </span>
                <span aria-hidden="true" className="text-[var(--ink-muted)]">→</span>
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2.5 py-1">
                  3. Quiz, teach it back and review
                </span>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <a
                  href="#studio"
                  className="btn-sutra-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-colors duration-150 active:scale-[0.98]"
                >
                  <span>Try live guide</span>
                  <ArrowDownIcon className="h-4 w-4" />
                </a>
                <NavHowItsBuiltLink className="btn-sutra-secondary inline-flex min-h-[44px] items-center rounded-full px-5 py-2.5 text-sm font-medium transition-colors duration-150 active:scale-[0.98]">
                  <span>How it&apos;s built</span>
                </NavHowItsBuiltLink>
              </div>
            </div>

            <div className="flex justify-center lg:col-span-5 lg:justify-end">
              <HeroDemo />
            </div>
          </div>

          <div className="relative z-10 mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="paper-card rounded-[14px] border border-[var(--border-hairline)] p-4">
              <p className="text-xs font-semibold text-[var(--ink-primary)]">Reading receipt</p>
              <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">
                Shows what you got right, missed, and mixed up with the exact page line.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px] font-medium">
                <span className="rounded-full bg-[var(--leaf-soft)] px-2 py-0.5 text-[var(--leaf-text)]">
                  Got it 3
                </span>
                <span className="rounded-full bg-[var(--error-soft)] px-2 py-0.5 text-[var(--error-text)]">
                  Missed 1
                </span>
                <span className="rounded-full bg-[var(--kumkum-soft)] px-2 py-0.5 text-[var(--kumkum-text)]">
                  Mixed up 1
                </span>
              </div>
            </div>

            <div className="paper-card rounded-[14px] border border-[var(--border-hairline)] p-4">
              <p className="text-xs font-semibold text-[var(--ink-primary)]">Teach it back</p>
              <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">
                Explain the page by voice or text and get checked against the source.
              </p>
              <div className="mt-2.5 space-y-1.5 text-[10px] font-medium text-[var(--ink-secondary)]">
                <div className="flex items-center gap-2">
                  <span className="w-14">Recall</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                    <span className="block h-full w-4/5 rounded-full bg-[#4250d5]" />
                  </span>
                  <span className="font-mono-data">8/10</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-14">Accuracy</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                    <span className="block h-full w-[90%] rounded-full bg-[#496d21]" />
                  </span>
                  <span className="font-mono-data">9/10</span>
                </div>
              </div>
            </div>

            <div className="paper-card rounded-[14px] border border-[var(--border-hairline)] p-4">
              <p className="text-xs font-semibold text-[var(--ink-primary)]">Review deck</p>
              <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">
                Missed quiz answers return in boxes over 1, 3, 7 and 14 days.
              </p>
              <div className="mt-2.5 flex items-center gap-1 text-[10px] font-mono-data font-medium text-[var(--neel-text)]">
                <span className="rounded bg-[var(--neel-soft)] px-1.5 py-0.5">1d</span>
                <span aria-hidden="true">→</span>
                <span className="rounded bg-[var(--neel-soft)] px-1.5 py-0.5">3d</span>
                <span aria-hidden="true">→</span>
                <span className="rounded bg-[var(--neel-soft)] px-1.5 py-0.5">7d</span>
                <span aria-hidden="true">→</span>
                <span className="rounded bg-[var(--neel-soft)] px-1.5 py-0.5">14d</span>
              </div>
            </div>

            <div className="paper-card rounded-[14px] border border-[var(--border-hairline)] p-4">
              <p className="text-xs font-semibold text-[var(--ink-primary)]">Local streak</p>
              <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">
                Tracks your daily reading, quizzes and reviews in your own browser.
              </p>
              <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--neel-border)] bg-[var(--neel-soft)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--neel-text)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--sarvam-blue)]" aria-hidden="true" />
                <span>3 day streak · no login</span>
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-10">
            <SutraThreadSteps />
          </div>
        </section>

        {/* Temple border divider 1 of 3 */}
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <TempleDivider />
        </div>

        {/* Live Studio */}
        <section id="studio" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
          <div className="mb-6">
            <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-3xl">
              Book page, chapter &amp; notes guide
            </h2>
            <p className="mt-1.5 max-w-[62ch] text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-[15px]">
              Upload a page, pick a PDF chapter, or paste notes. Switch between Acharya, Mitra
              and Kathakaar in any language while keeping the same passage in memory.
            </p>
          </div>

          <OmniComposer />
        </section>

        {/* Temple border divider 2 of 3 */}
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <TempleDivider />
        </div>

        {/* Single collapsed "How it's built" accordion */}
        <HowItsBuiltAccordion />

        {/* Frequently Asked Questions */}
        <FaqAccordion />
      </main>

      <footer className="mt-8 bg-[var(--surface-panel)]">
        {/* Temple border divider 3 of 3 */}
        <TempleDivider />
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-[var(--ink-secondary)] sm:flex-row sm:items-center sm:px-8">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-2 font-semibold text-[var(--ink-primary)]">
                <GatewayMark className="h-5 w-5" />
                <span>Sutradhar</span>
                <span lang="hi" className="text-[11px] font-medium text-[var(--turmeric-text)]">
                  सूत्रधार
                </span>
              </span>
              <span className="text-[var(--ink-muted)]">· Built with Sarvam AI · Made in India</span>
            </div>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Sutradhar: the narrator who holds the threads of the story.
            </p>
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
          </div>
        </div>
      </footer>
    </div>
  );
}
