"use client";

import { useEffect } from "react";

function isChunkLoadFailure(err: Error): boolean {
  const name = err?.name || "";
  const msg = err?.message || "";
  return (
    name === "ChunkLoadError" ||
    /loading chunk|dynamically imported module|failed to fetch|networkerror/i.test(msg)
  );
}

/**
 * Root error boundary catching layout/hydration/chunk-load failures that escape
 * route-level error.tsx, offering an honest reconnect path without leaking secrets.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const chunkFailed = isChunkLoadFailure(error);

  useEffect(() => {
    console.error(
      "[global-error]",
      error.digest || "no-digest",
      chunkFailed ? "chunk_or_network_error" : error.name || "Error"
    );
  }, [chunkFailed, error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-[#fcfcfc] p-6 text-[#141414]">
        <div className="max-w-md space-y-3 rounded-[16px] border border-[#e6e6e6] bg-white p-6 text-center">
          <h1 className="text-lg font-semibold">
            {chunkFailed
              ? "Reconnect to finish loading Sutradhar"
              : "Something went wrong loading Sutradhar"}
          </h1>
          <p className="text-sm text-[#555555]">
            {chunkFailed
              ? "Part of the app could not be loaded while offline or during an update. Check your connection and reload."
              : "Please reload the page to try again."}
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
              {chunkFailed ? "Reconnect & reload" : "Reload page"}
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
