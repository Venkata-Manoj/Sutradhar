/**
 * Canonical character/name spellings per sample and language, plus removal
 * of parenthetical Latin glosses inside Indic-script responses.
 * Pure and browser-safe so both API routes and client UI (Bridge / cached samples)
 * apply the exact same normalization rules.
 */

export interface SampleNameRule {
  canonical: string;
  variants: string[];
}

export const SAMPLE_NAME_MAPS: Record<string, Record<string, SampleNameRule[]>> = {
  "sample-panchatantra": {
    "en-IN": [
      {
        canonical: "Bhasuraka",
        variants: ["Bhasurak", "Bhusuraka", "Bisurka", "Bhasuraka"],
      },
    ],
    "hi-IN": [
      {
        canonical: "भसुरक",
        variants: ["भासुरक", "भासुरकुडु", "भसूरक", "बिसूर्क", "भसुरक"],
      },
    ],
    "te-IN": [
      {
        canonical: "భసురక",
        variants: ["భాసురకుడు", "భాసురకుడి", "భాసురక", "బిసూర్క", "భసురకుడు", "భసురకుడి", "భసురక"],
      },
    ],
    tenglish: [
      {
        canonical: "Bhasuraka",
        variants: ["Bhasurak", "Bhusuraka", "Bisurka", "భాసురక", "భాసురకుడు", "బిసూర్క"],
      },
    ],
  },
  "sample-premchand": {
    "en-IN": [
      { canonical: "Hamid", variants: ["Hameed", "Hamid"] },
      { canonical: "Ameena", variants: ["Amina", "Amena", "Ameena"] },
    ],
    "hi-IN": [
      { canonical: "हामिद", variants: ["हमिद", "हमीद", "हामीदी", "हामिद"] },
      { canonical: "अमीना", variants: ["अमिना", "आमिना", "अमीना"] },
    ],
    "te-IN": [
      { canonical: "హమీద్", variants: ["హామిద్", "హమిద్", "హామీద్", "హమీద్"] },
      { canonical: "అమీనా", variants: ["అమినా", "ఆమీనా", "అమీనా"] },
    ],
  },
};

const INDIC_LANG_IDS = new Set([
  "hi-IN",
  "bn-IN",
  "mr-IN",
  "gu-IN",
  "pa-IN",
  "od-IN",
  "ta-IN",
  "te-IN",
  "kn-IN",
  "ml-IN",
]);

/**
 * Removes parenthetical Latin-only glosses inside Indic-script text, e.g.:
 * `"భసురక (Bhasuraka)"` -> `"భసురక"`, `"चिमटा (tongs)"` -> `"चिमटा"`.
 * Leaves English/Hinglish/Tenglish text untouched.
 */
export function stripIndicLatinGlosses(text: string, languageId?: string): string {
  if (!text) return "";
  const isIndic =
    (languageId && INDIC_LANG_IDS.has(languageId)) ||
    (!languageId && /[\u0900-\u0D7F]/.test(text));
  if (!isIndic) return text;
  // Remove `(Bhasuraka)` / `(iron tongs)` only when right after an Indic character or space
  return text
    .replace(/\s*\(\s*[A-Za-z][A-Za-z\s'-]{0,40}\s*\)/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * Replaces variant spellings of sample character names with the single canonical
 * spelling for that `(sampleId, languageId)` pair, and strips Indic Latin glosses.
 */
export function applySampleNameMap(
  text: string,
  sampleId?: string | null,
  languageId?: string | null
): string {
  if (!text) return "";
  let out = stripIndicLatinGlosses(text, languageId ?? undefined);
  if (!sampleId || !languageId) return out;

  const rules = SAMPLE_NAME_MAPS[sampleId]?.[languageId];
  if (!rules || rules.length === 0) return out;

  for (const rule of rules) {
    // Sort longer variants first so "భాసురకుడు" replaces before "భాసురక"
    const sorted = [...new Set(rule.variants)]
      .filter((v) => v && v !== rule.canonical)
      .sort((a, b) => b.length - a.length);
    for (const variant of sorted) {
      if (/[A-Za-z]/.test(variant)) {
        const re = new RegExp(`\\b${variant.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g");
        out = out.replace(re, rule.canonical);
      } else {
        out = out.split(variant).join(rule.canonical);
      }
    }
  }

  return out;
}

/**
 * Normalizes a sample's canonical name list into a short system prompt hint.
 */
export function buildSampleNamePromptRule(
  sampleId?: string | null,
  languageId?: string | null
): string {
  if (!sampleId || !languageId) return "";
  const rules = SAMPLE_NAME_MAPS[sampleId]?.[languageId];
  if (!rules || rules.length === 0) return "";
  const pairs = rules.map((r) => r.canonical).join(", ");
  const noGloss = INDIC_LANG_IDS.has(languageId)
    ? " Do not add English names in parentheses."
    : "";
  return `Always spell these names consistently: ${pairs}.${noGloss}`;
}
