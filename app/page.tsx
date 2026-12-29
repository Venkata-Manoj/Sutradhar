import { readFileSync } from "node:fs";
import path from "node:path";
import Link from "next/link";
import { ArrowRightIcon, GatewayMark } from "@/components/Icons";
import { FaqAccordion } from "@/components/FaqAccordion";
import { FirstVisitTips } from "@/components/FirstVisitTips";
import { HeaderQuickLinks } from "@/components/HeaderQuickLinks";
import { HeaderReviewBadge } from "@/components/HeaderReviewBadge";
import { HeaderStreakBadge } from "@/components/HeaderStreakBadge";
import { HelpSheetButton } from "@/components/HelpSheetButton";
import { HeroLauncher, MoreStoriesSection } from "@/components/HeroLauncher";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { HowItsBuiltAccordion } from "@/components/HowItsBuiltAccordion";
import { NavHowItsBuiltLink } from "@/components/NavHowItsBuiltLink";
import { OmniComposer } from "@/components/OmniComposer";
import { ScrollSpectrumBar } from "@/components/ScrollSpectrumBar";
import { SutraThreadSteps, TempleDivider } from "@/components/SutradharMotifs";
import { OUTPUT_LANGUAGE_COUNT } from "@/lib/languages";
import { PERSONA_LIST } from "@/lib/personas-meta";
import { isReadingBuddyFeatureEnabled } from "@/lib/voice-agent";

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
  { value: "6", label: "Saved stories & plaques ready right away" },
  { value: String(OUTPUT_LANGUAGE_COUNT), label: "Indian languages across 3 voices" },
  ...(REAL_TEST_COUNT
    ? [{ value: REAL_TEST_COUNT, label: "Automated safety & flow checks" }]
    : [{ value: "3", label: "Voices sharing one reading session" }]),
  { value: "0", label: "Logins required, raw images never saved" },
];

const FEATURE_CARDS = [
  {
    title: "Your score card",
    body: "After every quiz, see what you got right, missed, and mixed up, with exact page lines you can translate.",
    meta: "Got it · Missed · Mixed up",
  },
  {
    title: "Explain it in your words",
    body: "Retell the page by voice or typing. Get friendly feedback on recall, accuracy, and clarity out of 10.",
    meta: "Voice or typed practice",
  },
  {
    title: "Practice reading aloud",
    body: "Read a short passage aloud. See skipped or misread words, tap any word to hear it slowly, and save it.",
    meta: "Accuracy · Pace · Save word",
  },
  {
    title: "Two languages side by side",
    body: "Read each sentence with your language right underneath and play both back to back.",
    meta: "Easy bilingual reading",
  },
  {
    title: "PDF chapters & notes",
    body: "Pick up to 10 pages from a PDF or paste your notes directly. Every answer points back to the page.",
    meta: "Chapters and notes",
  },
  {
    title: "Revise later & streak",
    body: "Missed quiz questions come back on day 1, 3, 7, and 14 so you actually remember them.",
    meta: "No login needed",
  },
];

const INTEGRATIONS = [
  { name: "Document AI", role: "Reads scanned pages and PDFs" },
  { name: "Sarvam 105B", role: "Answers, quizzes, and feedback" },
  { name: "Prism", role: "Voice routing and quality checks" },
  { name: "Bulbul", role: "Clear voice in Indian languages" },
  { name: "Saaras", role: "Speech-to-text for Talk mode" },
  { name: "Mayura", role: "Translation side by side" },
  { name: "Transliterate API", role: "Sound hints in your script" },
  ...(isReadingBuddyFeatureEnabled()
    ? [{ name: "Voice Agents", role: "Optional Reading Buddy call" }]
    : []),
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
      <a
        href="/listen?s=sample_sample-premchand&lang=en-IN&lv=easy"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-16 focus:z-50 focus:rounded-full focus:bg-[#141414] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[#fcfcfc]"
      >
        Skip to Listen mode — plain voice reading page for blind and low-vision readers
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
            <a href="#studio" className="transition-colors hover:text-[var(--sarvam-blue)]">
              Guide
            </a>
            <a href="#stories" className="transition-colors hover:text-[var(--sarvam-blue)]">
              Stories
            </a>
            <a href="#features" className="transition-colors hover:text-[var(--sarvam-blue)]">
              Features
            </a>
            <NavHowItsBuiltLink className="transition-colors hover:text-[var(--sarvam-blue)]">
              How it&apos;s built
            </NavHowItsBuiltLink>
            <a href="#faq" className="transition-colors hover:text-[var(--sarvam-blue)]">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <HeaderQuickLinks />
            <HeaderReviewBadge />
            <HeaderStreakBadge />
            <HelpSheetButton />
            <ThemeSwitcher />
          </div>
        </div>
        <ScrollSpectrumBar />
      </header>

      <main id="top">
        {/* Compact first-screen hero = the tool */}
        <section className="kolam-bg mx-auto max-w-6xl px-4 pb-5 pt-5 sm:px-8 sm:pb-8 sm:pt-10">
          <div className="relative z-10 max-w-2xl">
            <h1 className="text-[2rem] font-semibold leading-[1.12] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[2.75rem]">
              Read one page. Remember it.
            </h1>
            <p className="mt-2.5 text-base leading-relaxed text-[var(--ink-secondary)] sm:text-lg">
              Hear it in your language and check what you understood.
            </p>
          </div>
          <div className="relative z-10 mt-3 max-w-2xl">
            <FirstVisitTips />
          </div>
          <div className="relative z-10">
            <HeroLauncher />
          </div>
        </section>

        {/* The guide sits directly under the hero */}
        <section id="studio" className="scroll-mt-20 mx-auto max-w-6xl px-4 pb-10 pt-2 sm:px-8 sm:pb-14">
          <OmniComposer />
        </section>

        {/* Additional saved stories & guided tour moved below the primary action */}
        <MoreStoriesSection />

        {/* Temple border divider 1 of 3 */}
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <TempleDivider />
        </div>

        {/* Marketing / explanation sections moved below the guide */}
        <section
          id="features"
          className="below-fold scroll-mt-20 mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12"
        >
          <div className="mb-6 max-w-[60ch]">
            <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-3xl">
              How Sutradhar helps you remember
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-[15px]">
              Reads it once. Explains it {TOTAL_WAYS} ways across {PERSONA_LIST.length} voices and {OUTPUT_LANGUAGE_COUNT} languages. Testing yourself beats rereading (Roediger and Karpicke, 2006).
            </p>
          </div>

          <div className="mb-8">
            <SutraThreadSteps />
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

          {/* Proof strip */}
          <div
            aria-label="Product facts"
            className="mt-8 grid grid-cols-2 gap-3 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] p-4 sm:grid-cols-4 sm:gap-6 sm:p-5"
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
        </section>

        {/* Temple border divider 2 of 3 */}
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <TempleDivider />
        </div>

        {/* Powered by Sarvam AI */}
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
                Every model runs on our server with safety checks and clear text fallbacks.
              </p>
            </div>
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

        {/* Bottom single CTA */}
        <section className="mx-auto max-w-6xl px-4 pb-10 sm:px-8 sm:pb-14">
          <div className="flex flex-col items-start justify-between gap-5 rounded-[16px] border border-[var(--neel-border)] bg-[var(--neel-soft)] px-6 py-7 sm:flex-row sm:items-center sm:px-8 sm:py-8">
            <div className="max-w-[52ch]">
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-2xl">
                Pick one page and test yourself today
              </h2>
              <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
                Start with a saved story or upload your own chapter. No sign-up needed.
              </p>
            </div>
            <a
              href="#studio"
              className="btn-sutra-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-colors duration-150 active:scale-[0.98]"
            >
              <span>Try the guide</span>
              <ArrowRightIcon className="h-4 w-4" />
            </a>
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
