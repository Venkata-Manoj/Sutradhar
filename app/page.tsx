import { readFileSync } from "node:fs";
import path from "node:path";
import Link from "next/link";
import { ArrowDownIcon, ArrowRightIcon, GatewayMark } from "@/components/Icons";
import { FaqAccordion } from "@/components/FaqAccordion";
import { HeaderReviewBadge } from "@/components/HeaderReviewBadge";
import { HeaderStreakBadge } from "@/components/HeaderStreakBadge";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { HeroDemo } from "@/components/HeroDemo";
import { JudgeTourButton } from "@/components/JudgeTourButton";
import { HowItsBuiltAccordion } from "@/components/HowItsBuiltAccordion";
import { NavHowItsBuiltLink } from "@/components/NavHowItsBuiltLink";
import { OmniComposer } from "@/components/OmniComposer";
import { ScrollSpectrumBar } from "@/components/ScrollSpectrumBar";
import { SutraThreadSteps, TempleDivider } from "@/components/SutradharMotifs";
import { OUTPUT_LANGUAGE_COUNT } from "@/lib/languages";
import { PERSONA_LIST } from "@/lib/personas-meta";

const TOTAL_WAYS = PERSONA_LIST.length * OUTPUT_LANGUAGE_COUNT;

function readRealTestCount(): string | null {
  try {
    const testPath = path.join(process.cwd(), "tests", "orchestration.test.mjs");
    const src = readFileSync(testPath, "utf8");
    const matches = src.match(/^test\(/gm);
    return matches && matches.length > 0 ? String(matches.length) : null;
  } catch {
    return null;
  }
}

const REAL_TEST_COUNT = readRealTestCount();

const PROOF_ITEMS = [
  { value: "6", label: "Pre-cached book & plaque samples (0 API calls)" },
  { value: String(OUTPUT_LANGUAGE_COUNT), label: "Indian language modes across 3 voices" },
  ...(REAL_TEST_COUNT
    ? [{ value: REAL_TEST_COUNT, label: "Automated orchestration & safety checks" }]
    : [{ value: "3", label: "Grounded voices keeping one shared context" }]),
  { value: "0", label: "Logins required, raw images never saved" },
];

const FEATURE_CARDS = [
  {
    title: "Reading receipt",
    body: "After every quiz, see Got it, Missed, and Mixed up lines with exact page quotes and a cached Translate this line toggle.",
    meta: "Got it · Missed · Mixed up",
  },
  {
    title: "Teach it back",
    body: "Explain the page in your own words by voice or typing. Get Recall, Accuracy, and Clarity scored out of 10 against the source.",
    meta: "Voice or typed recall",
  },
  {
    title: "Read-aloud coach",
    body: "Read up to 120 words aloud. Saaras verbatim STT spots skipped and misread words; tap any word to hear Bulbul say it slowly.",
    meta: "Accuracy · WPM · Save word",
  },
  {
    title: "Bridge mode",
    body: "Read original sentences with your language right underneath, plus optional English-Indic transliteration and back-to-back audio.",
    meta: "Bilingual read-along",
  },
  {
    title: "PDF chapters & notes",
    body: "Pick up to 10 pages from a PDF (text pages extract free in your browser) or paste up to 20,000 characters of notes directly.",
    meta: "Hybrid OCR + [p.N] citations",
  },
  {
    title: "Review deck & streak",
    body: "Missed quiz answers return on a 1, 3, 7, and 14-day schedule in localStorage with JSON export/import and a local day streak.",
    meta: "No database · no login",
  },
];

const INTEGRATIONS = [
  { name: "Document AI", role: "OCR & PDF parsing" },
  { name: "Sarvam 105B", role: "Grounded answers, quizzes & grading" },
  { name: "Prism", role: "Intent routing & async evaluation" },
  { name: "Bulbul", role: "Ordered Indic speech & slow coaching" },
  { name: "Saaras", role: "Talk mode & verbatim read-aloud STT" },
  { name: "Mayura", role: "Batched translation & Bridge view" },
  { name: "Transliterate API", role: "English-Indic script rendering" },
  { name: "Upstash Redis", role: "Optional durable cache & rate limits" },
];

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
            className="hidden items-center gap-6 text-sm text-[var(--ink-secondary)] md:flex"
          >
            <a href="#features" className="transition-colors hover:text-[var(--sarvam-blue)]">
              Features
            </a>
            <a href="#studio" className="transition-colors hover:text-[var(--sarvam-blue)]">
              Guide
            </a>
            <a href="#integrations" className="transition-colors hover:text-[var(--sarvam-blue)]">
              Integrations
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
                <JudgeTourButton />
                <NavHowItsBuiltLink className="btn-sutra-secondary inline-flex min-h-[44px] items-center rounded-full px-5 py-2.5 text-sm font-medium transition-colors duration-150 active:scale-[0.98]">
                  <span>How it&apos;s built</span>
                </NavHowItsBuiltLink>
              </div>
            </div>

            <div className="flex justify-center lg:col-span-5 lg:justify-end">
              <HeroDemo />
            </div>
          </div>

          {/* Proof strip: verifiable product facts only */}
          <div
            aria-label="Product facts"
            className="relative z-10 mt-10 grid grid-cols-2 gap-3 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] p-4 sm:grid-cols-4 sm:gap-6 sm:p-5"
          >
            {PROOF_ITEMS.map((item) => (
              <div key={item.label} className="space-y-0.5">
                <p className="font-mono-data text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
                  {item.value}
                </p>
                <p className="text-xs leading-snug text-[var(--ink-secondary)]">
                  {item.label}
                </p>
              </div>
            ))}
          </div>

          <div className="relative z-10 mt-10">
            <SutraThreadSteps />
          </div>
        </section>

        {/* Features section */}
        <section
          id="features"
          className="below-fold scroll-mt-20 mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12"
        >
          <div className="mb-6 max-w-[60ch]">
            <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-3xl">
              Built to help you remember what you read
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-[15px]">
              One continuous session connects reading, listening, self-testing, and spaced review
              across every supported Indian language.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_CARDS.map((card) => (
              <article
                key={card.title}
                className="paper-card flex flex-col rounded-[14px] border border-[var(--border-hairline)] p-5"
              >
                <h3 className="text-sm font-semibold text-[var(--ink-primary)]">{card.title}</h3>
                <p className="mt-1.5 flex-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {card.body}
                </p>
                <p className="mt-3 text-[11px] font-medium text-[var(--neel-text)]">{card.meta}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Temple border divider 1 of 3 */}
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <TempleDivider />
        </div>

        {/* Live Studio / Showcase */}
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

        {/* Integrations strip */}
        <section
          id="integrations"
          className="below-fold scroll-mt-20 mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10"
        >
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div className="max-w-[58ch]">
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-2xl">
                Powered by Sarvam AI
              </h2>
              <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                Every model runs server-side behind rate limits, origin checks, and safe text fallbacks.
              </p>
            </div>
            <NavHowItsBuiltLink className="text-xs font-medium text-[var(--sarvam-blue)] hover:underline">
              Inspect architecture →
            </NavHowItsBuiltLink>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {INTEGRATIONS.map((intg) => (
              <div
                key={intg.name}
                className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-4 py-3"
              >
                <p className="text-xs font-semibold text-[var(--ink-primary)]">{intg.name}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-secondary)]">
                  {intg.role}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Single collapsed "How it's built" accordion */}
        <HowItsBuiltAccordion />

        {/* Frequently Asked Questions */}
        <FaqAccordion />

        {/* Bottom Call to Action */}
        <section className="mx-auto max-w-6xl px-4 pb-10 sm:px-8 sm:pb-14">
          <div className="flex flex-col items-start justify-between gap-5 rounded-[16px] border border-[var(--neel-border)] bg-[var(--neel-soft)] px-6 py-7 sm:flex-row sm:items-center sm:px-8 sm:py-8">
            <div className="max-w-[52ch]">
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-2xl">
                Pick one page and test yourself today
              </h2>
              <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
                Start with a pre-cached public-domain Indian story or upload your own chapter. No sign-up needed.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="#studio"
                className="btn-sutra-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-colors duration-150 active:scale-[0.98]"
              >
                <span>Try live guide</span>
                <ArrowRightIcon className="h-4 w-4" />
              </a>
              <NavHowItsBuiltLink className="btn-sutra-secondary inline-flex min-h-[44px] items-center rounded-full px-5 py-2.5 text-sm font-medium transition-colors duration-150 active:scale-[0.98]">
                <span>How it&apos;s built</span>
              </NavHowItsBuiltLink>
            </div>
          </div>
        </section>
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
