"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  decodeChallengeHash,
  findMatchingSampleIdByTitle,
  type ChallengePayload,
} from "@/lib/challenge";
import { CheckIcon, GatewayMark } from "./Icons";

/**
 * Client renderer for `/c#<data>`.
 * Every text field is rendered through React JSX (auto-escaped) with zero HTML injection.
 * Note: Challenge links carry the correct indexes in the URL fragment, so this is a
 * friendly reading challenge rather than a proctored exam.
 */
export function ChallengePageClient() {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [payload, setPayload] = useState<ChallengePayload | null>(null);
  const [selected, setSelected] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let active = true;
    const readHash = () => {
      const hash = window.location.hash || "";
      setStatus("loading");
      setErrorMsg("");
      setPayload(null);
      setSelected({});
      setSubmitted(false);
      void decodeChallengeHash(hash).then((res) => {
        if (!active) return;
        if (!res.ok) {
          setErrorMsg(res.error);
          setStatus("error");
          return;
        }
        setPayload(res.data);
        setStatus("ready");
      });
    };
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => {
      active = false;
      window.removeEventListener("hashchange", readHash);
    };
  }, []);

  const total = payload?.qs.length ?? 0;
  const answered = Object.keys(selected).length;
  const friendScore =
    submitted && payload
      ? payload.qs.reduce((acc, q, idx) => acc + (selected[idx] === q.ci ? 1 : 0), 0)
      : 0;
  const matchedSampleId = payload ? findMatchingSampleIdByTitle(payload.title) : null;
  const readHref = matchedSampleId
    ? `/?sample=${encodeURIComponent(matchedSampleId)}#studio`
    : "/#studio";

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex items-center justify-between gap-3">
        <Link href="/" className="inline-flex items-center gap-2 text-[var(--ink-primary)]">
          <GatewayMark className="h-7 w-7" />
          <span className="font-serif text-lg font-bold tracking-tight">Sutradhar</span>
        </Link>
        <Link
          href="/#studio"
          className="btn-sutra-secondary inline-flex min-h-[36px] items-center rounded-full px-4 text-xs font-medium"
        >
          Open guide
        </Link>
      </div>

      {status === "loading" && (
        <div className="paper-card rounded-[16px] border border-[var(--border-hairline)] p-6 text-sm text-[var(--ink-secondary)]">
          Opening challenge…
        </div>
      )}

      {status === "error" && (
        <div
          role="alert"
          className="paper-card space-y-4 rounded-[16px] border border-[var(--error-border)] bg-[var(--error-soft)] p-6"
        >
          <h1 className="text-xl font-semibold text-[var(--error-text)]">
            Challenge link not valid
          </h1>
          <p className="text-sm text-[var(--ink-primary)]">{errorMsg}</p>
          <Link
            href="/"
            className="btn-sutra-primary inline-flex min-h-[42px] items-center rounded-full px-5 text-sm font-medium"
          >
            Go to Sutradhar
          </Link>
        </div>
      )}

      {status === "ready" && payload && (
        <div className="paper-card space-y-6 rounded-[18px] border border-[var(--border-strong)] p-5 sm:p-7">
          <div className="space-y-2">
            <span className="inline-flex items-center rounded-full bg-[var(--neel-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--neel-text)]">
              Friendly reading challenge
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Can you beat {payload.name ? `${payload.name}'s` : "my"} score?
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              {payload.title} · {payload.lang} · {payload.name ? `${payload.name} scored` : "Target score"}{" "}
              <span className="font-semibold text-[var(--ink-primary)]">
                {payload.score}/{total}
              </span>
            </p>
            <p className="text-sm text-[var(--ink-muted)]">
              Everything here opens directly from the link fragment. Nothing is sent to a server or stored publicly.
            </p>
          </div>

          <div className="space-y-5">
            {payload.qs.map((q, idx) => (
              <fieldset
                key={idx}
                className="space-y-2.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4"
              >
                <legend className="text-sm font-semibold text-[var(--ink-primary)]">
                  {idx + 1}. {q.q}
                </legend>
                <div className="space-y-2">
                  {q.opts.map((opt, optIdx) => {
                    const isPicked = selected[idx] === optIdx;
                    const isRight = optIdx === q.ci;
                    let cls =
                      "border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:border-[var(--sarvam-blue)]";
                    if (submitted && isRight) {
                      cls =
                        "border-[var(--leaf-border)] bg-[var(--leaf-soft)] text-[var(--leaf-text)] font-medium";
                    } else if (submitted && isPicked && !isRight) {
                      cls =
                        "border-[var(--error-border)] bg-[var(--error-soft)] text-[var(--error-text)]";
                    } else if (isPicked) {
                      cls =
                        "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] text-[var(--neel-text)] font-medium";
                    }
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={submitted}
                        onClick={() => setSelected((prev) => ({ ...prev, [idx]: optIdx }))}
                        className={`flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 rounded-[12px] border px-4 py-2.5 text-left text-base transition-colors disabled:cursor-default ${cls}`}
                      >
                        <span>{opt}</span>
                        {submitted && isRight && <CheckIcon className="h-4 w-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
                {submitted && q.line && (
                  <blockquote className="border-l-2 border-[var(--neel-border)] pl-3 text-xs italic text-[var(--ink-secondary)]">
                    &ldquo;{q.line}&rdquo;
                  </blockquote>
                )}
              </fieldset>
            ))}
          </div>

          {!submitted ? (
            <button
              type="button"
              disabled={answered < total}
              onClick={() => setSubmitted(true)}
              className="btn-sutra-primary inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-full px-5 text-sm font-semibold disabled:opacity-50 sm:w-auto"
            >
              Check answers ({answered}/{total})
            </button>
          ) : (
            <div className="space-y-4 rounded-[14px] border border-[var(--leaf-border)] bg-[var(--leaf-soft)]/55 p-4">
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] p-3">
                  <p className="text-[11px] font-medium text-[var(--ink-muted)]">
                    {payload.name || "Your friend"}
                  </p>
                  <p className="font-mono-data text-2xl font-bold text-[var(--ink-primary)]">
                    {payload.score}/{total}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[var(--neel-border)] bg-[var(--neel-soft)] p-3">
                  <p className="text-[11px] font-medium text-[var(--neel-text)]">You</p>
                  <p className="font-mono-data text-2xl font-bold text-[var(--neel-text)]">
                    {friendScore}/{total}
                  </p>
                </div>
              </div>
              <p className="text-sm font-medium text-[var(--ink-primary)]">
                {friendScore > payload.score
                  ? "Nice! You beat the score."
                  : friendScore === payload.score
                    ? "It's a tie! Read the page together next."
                    : "Good try! Read the page and take another shot."}
              </p>
              <Link
                href={readHref}
                className="btn-sutra-primary inline-flex min-h-[42px] items-center rounded-full px-5 text-sm font-medium"
              >
                Read this page in Sutradhar
              </Link>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
