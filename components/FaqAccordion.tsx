"use client";

import { useState } from "react";
import { ChevronDownIcon } from "./Icons";

const FAQS = [
  {
    q: "What kinds of images work best?",
    a: "Clear photos of museum plaques, exhibition cards, printed signs, textbook pages, bills, or PDFs (PNG, JPEG, WebP, or PDF up to 10 MB). Large photos are resized in your browser before upload to stay under 4 MB.",
  },
  {
    q: "Can it describe an unlabeled statue or painting with no text?",
    a: "Not from pixels alone. Reading uses Sarvam Document AI (OCR), so if an image has no printed or handwritten text, Omni Guide says so honestly instead of guessing.",
  },
  {
    q: "Does switching styles or languages lose my context?",
    a: "No. One continuous session keeps your extracted text and recent conversation turns across Expert Guide, Simple Explainer, and Storyteller. Change language in one click or ask directly (for example, 'Explain more simply in Telugu').",
  },
  {
    q: "Which languages are supported?",
    a: "English, Hinglish, Hindi, Tamil, Telugu, Kannada, and Malayalam. All seven were tested live on Bulbul (bulbul:v4-pro) with zero warnings. Voices for Tamil, Telugu, Kannada, and Malayalam are currently cross-lingual speakers.",
  },
  {
    q: "What happens if audio fails or I am in a quiet museum?",
    a: "Turn on 'Text only' anytime, press Stop to cut playback immediately, or rely on automatic text-only fallback if speech synthesis fails. Voice changes happen strictly between replies, never mid-sentence.",
  },
  {
    q: "Are my uploaded photos or questions saved permanently?",
    a: "No. There are no accounts, ads, or permanent databases. Sessions expire after 30 minutes of inactivity (in memory by default, or optional Upstash Redis if configured). You can also click 'Clear context' or 'New session' anytime.",
  },
  {
    q: "Why did I see a rate-limit message?",
    a: "To keep API credits available for everyone trying the demo, live calls are limited per hour per IP (15 questions, 30 voice clips by default). You can still test the 3 pre-cached samples with zero API calls.",
  },
  {
    q: "Can I install Omni Guide on my phone?",
    a: "Yes. On Chrome/Edge Android, tap 'Install app' or use your browser menu's 'Add to Home screen'. On iOS Safari, tap Share and choose 'Add to Home Screen'. API calls are never cached offline.",
  },
];

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="below-fold mx-auto max-w-6xl px-4 pb-10 sm:px-8 sm:pb-14">
      <div className="rounded-[16px] border border-[var(--border-hairline)] bg-white px-5 py-6 sm:px-6 sm:py-8">
        <h2 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-2xl">
          Frequently asked questions
        </h2>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Quick answers about image reading, languages, privacy, and mobile use.
        </p>

        <div className="mt-6 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
          {FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-4 py-3.5 text-left text-sm font-medium text-[var(--ink-primary)] hover:text-[var(--sarvam-blue)]"
                >
                  <span>{item.q}</span>
                  <ChevronDownIcon
                    className={`h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform duration-200 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="max-w-[72ch] pb-4 text-sm leading-relaxed text-[var(--ink-secondary)]">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
