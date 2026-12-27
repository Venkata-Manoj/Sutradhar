"use client";

import { useEffect } from "react";

/**
 * Root error boundary catching layout/hydration cold-start failures that escape
 * route-level error.tsx, logging the digest so Vercel logs show the exact root cause.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[global-error]", error.digest || "no-digest", error.message);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-[#fcfcfc] p-6 text-[#141414]">
        <div className="max-w-md space-y-3 rounded-[16px] border border-[#e6e6e6] bg-white p-6 text-center">
          <h1 className="text-lg font-semibold">Something went wrong loading Sutradhar</h1>
          <p className="text-sm text-[#555555]">
            Please reload the page to try again.
            {error.digest ? ` (ref: ${error.digest})` : ""}
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => reset()}
              className="cursor-pointer rounded-full bg-[#4250d5] px-4 py-2 text-xs font-medium text-white"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="cursor-pointer rounded-full border border-[#d4d4d4] px-4 py-2 text-xs font-medium text-[#141414]"
            >
              Reload page
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
