export type ReadingLevel = "easy" | "standard" | "deep";

export const READING_LEVEL_KEY = "sutradhar_reading_level";

export interface ReadingLevelOption {
  id: ReadingLevel;
  label: string;
  shortHint: string;
}

export const READING_LEVELS: ReadingLevelOption[] = [
  { id: "easy", label: "Easy", shortHint: "Age 8 to 10" },
  { id: "standard", label: "Standard", shortHint: "Clear & balanced" },
  { id: "deep", label: "Deep", shortHint: "College level" },
];

export function isValidReadingLevel(value?: string | null): value is ReadingLevel {
  return value === "easy" || value === "standard" || value === "deep";
}

export function normalizeReadingLevel(value?: string | null): ReadingLevel {
  return isValidReadingLevel(value) ? value : "standard";
}

export function getReadingLevelLabel(level?: ReadingLevel): string {
  if (level === "easy") return "Easy";
  if (level === "deep") return "Deep";
  return "Standard";
}

export function stepReadingLevel(
  current: ReadingLevel,
  direction: "simpler" | "deeper"
): ReadingLevel | null {
  if (direction === "simpler") {
    if (current === "deep") return "standard";
    if (current === "standard") return "easy";
    return null;
  }
  if (current === "easy") return "standard";
  if (current === "standard") return "deep";
  return null;
}

export function getReadingLevelPromptInstruction(level: ReadingLevel): string {
  if (level === "easy") {
    return "READING LEVEL — EASY (age 8 to 10): Use short sentences and everyday words. Keep who did what exactly as written on the page (do not switch who gave, took, or said something). Do NOT write a 'For example' sentence or invent any example that is not written on the page.";
  }
  if (level === "deep") {
    return "READING LEVEL — DEEP (college): Focus on themes, the author's choices, structure, and broader context grounded strictly in the text.";
  }
  return "READING LEVEL — STANDARD: Give a clear, balanced explanation using accurate terms from the text.";
}

export function getQuizLevelInstruction(level: ReadingLevel): string {
  if (level === "easy") {
    return "READING LEVEL — EASY: Ask simple 'who' and 'what' questions directly stated on the page, using short everyday language.";
  }
  if (level === "deep") {
    return "READING LEVEL — DEEP: Ask 'why' questions about motive, cause, theme, or the author's choices, strictly supported by the page text.";
  }
  return "READING LEVEL — STANDARD: Mix clear factual recall with one straightforward meaning question grounded in the text.";
}
