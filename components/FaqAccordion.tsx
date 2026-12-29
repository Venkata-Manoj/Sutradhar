"use client";

import { useEffect, useState } from "react";
import { OUTPUT_LANGUAGE_COUNT } from "@/lib/languages";
import { ChevronDownIcon } from "./Icons";

function slugifyFaq(q: string): string {
  return "faq-" + q.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}

const FAQS = [
  {
    q: "Why the name Sutradhar?",
    a: "In classical Sanskrit theatre, the Sutradhar (सूत्रधार) is the narrator who literally 'holds the threads' of a story and introduces each scene to the audience. Here, Sutradhar holds one shared thread of context from your page or plaque and narrates it through three voices: Acharya, Mitra and Kathakaar.",
  },
  {
    q: "Is my photo stored?",
    a: "Raw image bytes and voice recordings are never saved to disk or logged by our app server. Uploaded images/PDFs are sent to Sarvam AI for OCR, and extracted text is cached in session state (30-minute TTL) and a global OCR cache (7-day TTL) in server memory or optional Upstash Redis. Your Reading Trail, saved words, review deck, and shelf search vectors stay in browser localStorage. Vercel Web Analytics tracks aggregate page views. Click 'Clear context' or 'New chat' anytime to clear active session state.",
  },
  {
    q: "What kinds of images work best?",
    a: "Clear photos of museum plaques, temple notices, exhibition cards, textbook pages, bills, or PDFs (PNG, JPEG, WebP, or PDF up to 10 MB). Large photos are resized in your browser before upload to stay under 4 MB.",
  },
  {
    q: "Can it describe an unlabeled statue or painting with no text?",
    a: "Not from pixels alone. Reading uses Sarvam Document AI (OCR), so if an image has no printed or handwritten text, Sutradhar says so honestly instead of guessing.",
  },
  {
    q: "Does switching voices or languages lose my context?",
    a: "No. One continuous session keeps your extracted text and recent conversation turns across Acharya, Mitra and Kathakaar. Change language in one click or ask directly (for example, 'Explain more simply in Telugu').",
  },
  {
    q: "Which languages are supported?",
    a: `All ${OUTPUT_LANGUAGE_COUNT} modes: English, Hinglish, Hindi, Bengali, Marathi, Gujarati, Punjabi, Odia, Tamil, Telugu, Tenglish, Kannada, and Malayalam. All are supported across Sarvam 105B, Bulbul, Mayura, and Saaras per docs.sarvam.ai. The 6 featured samples (3 book passages and 3 plaques) include instant pre-cached answers in English, Hindi, and Telugu.`,
  },
  {
    q: "What happens if audio fails or I am in a quiet museum?",
    a: "Turn on 'Text only' anytime, press Stop to cut playback immediately, or rely on automatic text-only fallback if speech synthesis fails. Voice changes happen strictly between replies, never mid-sentence.",
  },
  {
    q: "Why did I see a rate-limit message?",
    a: "To keep API credits available for everyone trying the demo, live calls are limited per hour per IP (15 questions, 30 voice clips by default) with a daily cap. You can still test the 6 pre-cached samples with zero API calls.",
  },
  {
    q: "Can I install Sutradhar on my phone?",
    a: "Yes. On Chrome/Edge Android, tap 'Install app' or use your browser menu's 'Add to Home screen'. On iOS Safari, tap Share and choose 'Add to Home Screen'. API calls are never cached offline.",
  },
];

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  useEffect(() => {
    const syncHash = () => {
      const hash = window.location.hash.replace(/^#/, "");
      if (!hash.startsWith("faq-")) return;
      const idx = FAQS.findIndex((item) => slugifyFaq(item.q) === hash);
      if (idx >= 0) {
        setOpenIndex(idx);
        window.setTimeout(() => {
          document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 60);
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  return (
    <section id="faq" className="below-fold mx-auto max-w-6xl px-4 pb-10 sm:px-8 sm:pb-14">
      <div className="paper-card rounded-[16px] border border-[var(--border-hairline)] px-5 py-6 sm:px-6 sm:py-8">
        <h2 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-2xl">
          Frequently asked questions
        </h2>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Quick answers about the name, image privacy, languages, and mobile use.
        </p>

        <div className="mt-6 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
          {FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            const slug = slugifyFaq(item.q);
            return (
              <div key={item.q} id={slug}>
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
