export default function Loading() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-14 sm:px-8">
      <div className="h-8 w-56 animate-pulse rounded-lg bg-[var(--surface-subtle)]" />
      <div className="mt-4 h-4 w-96 max-w-full animate-pulse rounded bg-[var(--surface-subtle)]" />
      <div className="mt-8 h-64 w-full animate-pulse rounded-2xl bg-[var(--surface-subtle)]" />
    </main>
  );
}
