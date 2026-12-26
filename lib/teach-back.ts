import { findExactPageLine } from "./reading-receipt.ts";
import type { ReadingLevel } from "./reading-level.ts";
import type { PersonaId } from "./types.ts";

export interface TeachBackResult {
  offTopic?: boolean;
  differentLanguage?: boolean;
  kindMessage?: string;
  recall: number;
  accuracy: number;
  clarity: number;
  overallScore: number;
  gotLine: string;
  missedLine: string;
  tip: string;
}

export function getTeachBackPrompt(personaId: PersonaId, level: ReadingLevel): string {
  const easy = level === "easy";
  if (personaId === "simple_explainer") {
    return easy
      ? "Tell a friend what happened in your own simple words."
      : "Tell me like you'd tell a friend.";
  }
  if (personaId === "storyteller") {
    return easy
      ? "Tell the short story back in your own words."
      : "Tell me the story back.";
  }
  return easy
    ? "Say what this page is mainly about."
    : "Explain the main idea in your own words.";
}

export function validateTeachBackInput(
  raw: string
): { ok: true; text: string } | { ok: false; message: string } {
  const text = (raw || "").replace(/\s+/g, " ").trim();
  if (!text) {
    return {
      ok: false,
      message: "Write or speak your explanation first so I can give feedback.",
    };
  }
  const words = text.split(/\s+/).filter(Boolean);
  if (text.length < 15 || words.length < 4) {
    return {
      ok: false,
      message: "Say a bit more (at least one short sentence) so I can check recall fairly.",
    };
  }
  if (text.length > 2_000) {
    return {
      ok: false,
      message: "Keep your explanation under 2,000 characters.",
    };
  }
  return { ok: true, text };
}

function clamp10(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(10, Math.round(n)));
}

export function parseTeachBackGrade(
  parsed: {
    offTopic?: boolean;
    differentLanguage?: boolean;
    kindMessage?: string;
    recall?: unknown;
    accuracy?: unknown;
    clarity?: unknown;
    gotLine?: unknown;
    missedLine?: unknown;
    tip?: unknown;
  },
  pageText: string
): TeachBackResult {
  if (parsed.offTopic) {
    return {
      offTopic: true,
      kindMessage:
        String(parsed.kindMessage || "").trim() ||
        "That sounded like a different topic from this page. Try retelling what is on this page and check again.",
      recall: 0,
      accuracy: 0,
      clarity: 0,
      overallScore: 0,
      gotLine: "",
      missedLine: "",
      tip: "",
    };
  }
  if (parsed.differentLanguage) {
    return {
      differentLanguage: true,
      kindMessage:
        String(parsed.kindMessage || "").trim() ||
        "I noticed a different language from the one selected. Switch the language selector or try again in your chosen language.",
      recall: 0,
      accuracy: 0,
      clarity: 0,
      overallScore: 0,
      gotLine: "",
      missedLine: "",
      tip: "",
    };
  }

  const recall = clamp10(parsed.recall);
  const accuracy = clamp10(parsed.accuracy);
  const clarity = clamp10(parsed.clarity);
  const overallScore = Math.round((recall + accuracy + clarity) / 3);

  const rawGot = typeof parsed.gotLine === "string" ? parsed.gotLine : "";
  const rawMissed = typeof parsed.missedLine === "string" ? parsed.missedLine : "";
  // Never show "You got this" when recall is under 3
  const gotLine = recall < 3 ? "" : findExactPageLine(rawGot, pageText) || "";
  const missedLine = findExactPageLine(rawMissed, pageText) || "";

  return {
    recall,
    accuracy,
    clarity,
    overallScore,
    gotLine,
    missedLine,
    tip:
      recall < 3
        ? "Let's read it once more"
        : String(parsed.tip || "").trim(),
  };
}
