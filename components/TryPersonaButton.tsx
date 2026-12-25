"use client";

import { ArrowRightIcon } from "./Icons";
import type { PersonaId } from "@/lib/types";

export function TryPersonaButton({
  personaId,
  accentColor,
}: {
  personaId: PersonaId;
  accentColor: string;
}) {
  function handleClick() {
    window.dispatchEvent(
      new CustomEvent("omni:load-sample", { detail: { personaId } })
    );
    const el = document.getElementById("studio");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex items-center gap-1.5 text-sm font-medium transition-opacity hover:opacity-75 cursor-pointer"
      style={{ color: accentColor }}
    >
      <span>Load sample</span>
      <ArrowRightIcon className="h-3.5 w-3.5" />
    </button>
  );
}
