import Link from "next/link";
import { ArrowRightIcon, GatewayMark } from "@/components/Icons";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:h-16 sm:px-8">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <GatewayMark className="h-7 w-7" />
            <span className="flex flex-col leading-none">
              <span className="font-[family-name:var(--font-display)] text-[16px] font-semibold">
                Sutradhar
              </span>
              <span lang="hi" className="mt-0.5 text-[10px] font-medium text-[var(--turmeric-text)]">
                सूत्रधार
              </span>
            </span>
          </Link>
        </div>
      </header>

      <main className="kolam-bg mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <div className="relative z-10 space-y-4">
          <p className="font-mono-data text-xs font-semibold text-[var(--sarvam-blue)]">404</p>
          <h1 className="text-3xl font-semibold tracking-[-0.02em] sm:text-4xl">
            That thread wasn&apos;t found.
          </h1>
          <p className="mx-auto max-w-[46ch] text-sm leading-relaxed text-[var(--ink-secondary)]">
            The page or exhibit link you opened does not exist. Head back to Sutradhar to read a
            plaque, sign or book page.
          </p>
          <div className="pt-2">
            <Link
              href="/"
              className="btn-sutra-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium"
            >
              <span>Back to Sutradhar</span>
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
