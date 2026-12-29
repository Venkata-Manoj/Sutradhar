"use client";

import { isJudgeTourComplete } from "@/lib/judge-tour";

export function JudgeTourButton() {
  if (!isJudgeTourComplete()) return null;

  return (
    <button
      type="button"
      onClick={() => {
        document.getElementById("studio")?.scrollIntoView({ behavior: "smooth", block: "start" });
        window.dispatchEvent(new CustomEvent("sutradhar:start-judge-tour"));
      }}
      className="btn-sutra-secondary inline-flex min-h-[44px] cursor-pointer items-center rounded-full px-5 py-2.5 text-sm font-medium transition-colors duration-150 active:scale-[0.98]"
    >
      60 second tour
    </button>
  );
}
