import type { PersonaId, PersonaMeta } from "./types";

export const PERSONA_CONFIG_VERSION = "1.0.0";

export const PERSONA_LIST: PersonaMeta[] = [
  {
    id: "expert_guide",
    displayName: "Expert Guide",
    label: "Expert Guide",
    subtitle: "Curator Notes",
    summary: "Precise, informative, structured context grounded strictly in visible evidence.",
    version: PERSONA_CONFIG_VERSION,
    theme: {
      accentColor: "#1d4ed8",
      accentBg: "#eff6ff",
      accentBorder: "#bfdbfe",
      accentText: "#1e3a8a",
      fontScale: "normal",
      spacingDensity: "tight",
      contrastMode: "high",
    },
    accentColor: "#1d4ed8",
    accentBg: "#eff6ff",
    accentBorder: "#bfdbfe",
    routingCriteria:
      "Requests for technical, historical, architectural, analytical, or detailed factual explanation of an exhibit, inscription, document, bill, or page.",
    defaultLanguage: "en-IN",
    voiceDisplayName: "Ashok · Hindi",
  },
  {
    id: "simple_explainer",
    displayName: "Simple Explainer",
    label: "Simple Explainer",
    subtitle: "Plain Words",
    summary: "Accessible, concise, jargon-free explanation anyone can grasp quickly.",
    version: PERSONA_CONFIG_VERSION,
    theme: {
      accentColor: "#047857",
      accentBg: "#ecfdf5",
      accentBorder: "#a7f3d0",
      accentText: "#065f46",
      fontScale: "comfortable",
      spacingDensity: "relaxed",
      contrastMode: "high",
    },
    accentColor: "#047857",
    accentBg: "#ecfdf5",
    accentBorder: "#a7f3d0",
    routingCriteria:
      "Requests to simplify, summarize briefly, explain like a beginner or child, remove jargon, or give quick plain-language takeaways.",
    defaultLanguage: "en-IN",
    voiceDisplayName: "Roopa · Hindi",
  },
  {
    id: "storyteller",
    displayName: "Storyteller",
    label: "Storyteller",
    subtitle: "Living Heritage",
    summary: "Engaging narrative voice that brings details to life without inventing facts.",
    version: PERSONA_CONFIG_VERSION,
    theme: {
      accentColor: "#b45309",
      accentBg: "#fffbeb",
      accentBorder: "#fde68a",
      accentText: "#92400e",
      fontScale: "comfortable",
      spacingDensity: "normal",
      contrastMode: "standard",
    },
    accentColor: "#b45309",
    accentBg: "#fffbeb",
    accentBorder: "#fde68a",
    routingCriteria:
      "Requests for a story, narrative walkthrough, vivid scene-setting, evocative cultural context, or engaging tour-guide style.",
    defaultLanguage: "en-IN",
    voiceDisplayName: "Dev · English",
  },
];

export const PERSONAS_BY_ID: Record<PersonaId, PersonaMeta> = PERSONA_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<PersonaId, PersonaMeta>
);

export const PRISM_PERSONA_CRITERIA: Record<PersonaId, string> = PERSONA_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item.routingCriteria;
    return acc;
  },
  {} as Record<PersonaId, string>
);

export function isValidPersonaId(value: unknown): value is PersonaId {
  return typeof value === "string" && value in PERSONAS_BY_ID;
}
