"use client";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-[60dvh] max-w-xl flex-col items-start justify-center px-6 py-16">
      <h1 className="text-2xl font-semibold text-[var(--ink-primary)]">
        Something went wrong
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
        {error.message || "An unexpected error interrupted this screen."}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 min-h-[44px] cursor-pointer rounded-full bg-[var(--ink-primary)] px-5 py-2.5 text-sm font-medium text-white hover:opacity-90"
      >
        Try again
      </button>
    </main>
  );
}
