import type { Metadata } from "next";
import Link from "next/link";
import { GatewayMark } from "@/components/Icons";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How Sutradhar handles uploaded images, text, temporary sessions, and third-party Sarvam AI API calls.",
};

export default function PrivacyPage() {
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
          <h1 className="text-3xl font-semibold tracking-[-0.025em]">Privacy Policy</h1>
          <p className="mt-2 text-sm text-[var(--ink-muted)]">
            Last updated: December 25, 2026
          </p>
          <p className="mt-4 text-[var(--ink-secondary)]">
            Sutradhar is a demonstration web application built on Sarvam AI APIs. This page
            describes exactly what data is processed when you use it and what is not stored.
          </p>
        </div>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">1. What We Process</h2>
          <p className="text-[var(--ink-secondary)]">
            When you upload an image or PDF (maximum 10 MB), the file is validated using real file
            signatures (PNG, JPEG, WebP, or PDF), hashed with SHA-256 to avoid duplicate processing,
            and sent from our server to Sarvam Vision Document AI for text extraction. When you ask
            a question, generate a quiz, Page Talk, or family card, your message, extracted text,
            and recent conversation turns are sent to Sarvam 105B. Family card requests do not
            include a child&apos;s name. If you use voice input, Read-aloud coach, Teach it back,
            or Listen mode, your audio clip is sent over HTTPS to Sarvam AI cloud speech services
            (Saaras or Dictate) for transcription. If you translate or transliterate text, it is
            sent to Mayura. If voice output is enabled, the reply text is sent to Bulbul
            (bulbul:v4-pro) to produce audio. When you use &ldquo;Search my shelf&rdquo; or claim
            matching in &ldquo;Page says&rdquo;, text snippets may be sent to Sarvam embeddings
            (<code>POST /v2/embeddings</code>). Optional family voice cloning sends the recorded
            clip and signed family card text to Sarvam AI only after explicit consent. Optional
            live voice calls (Reading Buddy, when enabled) connect your browser microphone to
            Sarvam Voice Agents over encrypted WebSocket. Asynchronous quality checks send the turn
            text and active persona rubric to Sarvam Prism.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">2. Storage, Optional Redis, Browser Data &amp; Analytics</h2>
          <p className="text-[var(--ink-secondary)]">
            This app has no user accounts, login database, or advertising trackers. Temporary
            sessions use random 128-bit IDs with a 30-minute TTL stored in server memory by default,
            or in <strong>optional Upstash Redis</strong> when <code>UPSTASH_REDIS_REST_URL</code>{" "}
            and <code>UPSTASH_REDIS_REST_TOKEN</code> are configured. To avoid repeat OCR charges,
            extracted text may also be stored in a global OCR cache with a 7-day TTL in optional
            Upstash Redis (or in-memory fallback). Custom Listen mode links created by a helper
            store edited page text under a random share ID with a 7-day TTL. Your browser&apos;s{" "}
            <code>localStorage</code> stores your anonymous session ID, language/theme/reading
            preferences, Reading Trail history, saved words (&ldquo;My words&rdquo;), review deck,
            Listen mode playback position, and browser-only embedding vectors for &ldquo;Search my
            shelf&rdquo;. We also use <strong>Vercel Web Analytics</strong> for aggregate traffic
            and performance measurement.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">3. Uploaded Images &amp; Sensitive Data</h2>
          <p className="text-[var(--ink-secondary)]">
            Do not upload government IDs, private medical records, payment cards, passwords, or
            photos of people without consent. Large images are resized in your browser before
            upload. Raw image bytes and voice recordings are never written to disk or logged by our
            app server.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">4. Third-Party Processors &amp; Retention</h2>
          <p className="text-[var(--ink-secondary)]">
            API calls and cloud voice processing are transmitted over HTTPS to Sarvam AI (
            <code>api.sarvam.ai</code> and, when Reading Buddy is enabled,{" "}
            <code>apps.sarvam.ai</code>). Hosting and aggregate analytics are provided by Vercel
            (and Upstash Redis when configured). While our app expires sessions after 30 minutes
            and cached OCR or custom Listen links after 7 days, retention of data transmitted to
            third-party providers is governed by each provider&apos;s own privacy policy and terms.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">5. Your Controls</h2>
          <p className="text-[var(--ink-secondary)]">
            You can clear the active plaque or document context at any time using{" "}
            <strong>Clear context</strong>, or start fresh with <strong>New session</strong>. You can
            disable voice synthesis with <strong>Text only</strong> and stop playback immediately
            with <strong>Stop</strong>.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">6. Notice for Shared Test Deployments</h2>
          <p className="text-[var(--ink-secondary)]">
            Rate limiting is applied per client IP to protect service availability. No formal legal
            data-controller entity is operated behind this hackathon prototype. For removal or
            questions, contact the repository owner directly.
          </p>
        </section>
      </main>
    </div>
  );
}
