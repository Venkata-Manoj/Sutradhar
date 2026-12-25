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
            a question, your message, extracted text, and recent conversation turns are sent to
            Sarvam 105B. If you use voice input, your recording is sent to Saaras for transcription.
            If you translate extracted text, it is sent to Mayura. If voice output is enabled, the
            reply text is sent to Bulbul (bulbul:v4-pro) to produce audio. Asynchronous quality
            checks send the turn text and active persona rubric to Sarvam Prism.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">2. Temporary In-Memory Storage Only</h2>
          <p className="text-[var(--ink-secondary)]">
            This app does not use a persistent database, user accounts, advertising trackers, or
            third-party analytics scripts. Sessions use random 128-bit IDs stored in bounded server
            memory (up to 50 sessions, 24 turns per session, 5 cached image extractions per session)
            and expire automatically after 30 minutes of inactivity or whenever the server restarts.
            Your browser stores only the anonymous session ID in local storage.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">3. Uploaded Images &amp; Sensitive Data</h2>
          <p className="text-[var(--ink-secondary)]">
            Do not upload government IDs, private medical records, payment cards, passwords, or
            photos of people without consent. Large images are resized in your browser before
            upload. Raw image bytes are never logged by our server or written to disk by the app.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">4. Third-Party Processors</h2>
          <p className="text-[var(--ink-secondary)]">
            API calls are transmitted over HTTPS to Sarvam AI (`api.sarvam.ai`). When temporary
            testing links are shared publicly, network traffic may transit encrypted HTTPS relay
            infrastructure. Your use of those services is also subject to their respective privacy
            terms.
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
