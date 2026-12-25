import type { PersonaId, PersonaMeta } from "./types";

export const PERSONA_CONFIG_VERSION = "1.0.0";

/**
 * Internal persona IDs remain unchanged so /public/cache, routing, and
 * existing sessions continue to work seamlessly. Display names use Sutradhar roles.
 */
export const PERSONA_LIST: PersonaMeta[] = [
  {
    id: "expert_guide",
    displayName: "Acharya",
    label: "Acharya",
    nativeName: "आचार्य",
    subtitle: "The scholar",
    summary: "Precise, informative, structured context grounded strictly in visible evidence.",
    version: PERSONA_CONFIG_VERSION,
    theme: {
      accentColor: "#2B3A8C",
      accentBg: "#EEF0FA",
      accentBorder: "#C5CCE8",
      accentText: "#222E70",
      fontScale: "normal",
      spacingDensity: "tight",
      contrastMode: "high",
    },
    accentColor: "#2B3A8C",
    accentBg: "#EEF0FA",
    accentBorder: "#C5CCE8",
    routingCriteria:
      "Requests for technical, historical, architectural, analytical, or detailed factual explanation of an exhibit, inscription, document, bill, or page.",
    defaultLanguage: "en-IN",
    voiceDisplayName: "Ashok · Hindi",
  },
  {
    id: "simple_explainer",
    displayName: "Mitra",
    label: "Mitra",
    nativeName: "मित्र",
    subtitle: "The friend",
    summary: "Accessible, concise, jargon-free explanation anyone can grasp quickly.",
    version: PERSONA_CONFIG_VERSION,
    theme: {
      accentColor: "#2F6B4F",
      accentBg: "#EDF5F0",
      accentBorder: "#B7D5C5",
      accentText: "#22503A",
      fontScale: "comfortable",
      spacingDensity: "relaxed",
      contrastMode: "high",
    },
    accentColor: "#2F6B4F",
    accentBg: "#EDF5F0",
    accentBorder: "#B7D5C5",
    routingCriteria:
      "Requests to simplify, summarize briefly, explain like a beginner or child, remove jargon, or give quick plain-language takeaways.",
    defaultLanguage: "en-IN",
    voiceDisplayName: "Roopa · Hindi",
  },
  {
    id: "storyteller",
    displayName: "Kathakaar",
    label: "Kathakaar",
    nativeName: "कथाकार",
    subtitle: "The storyteller",
    summary: "Engaging narrative voice that brings details to life without inventing facts.",
    version: PERSONA_CONFIG_VERSION,
    theme: {
      accentColor: "#B23A2E",
      accentBg: "#FBF1EB",
      accentBorder: "#E5C69E",
      accentText: "#8B321F",
      fontScale: "comfortable",
      spacingDensity: "normal",
      contrastMode: "standard",
    },
    accentColor: "#B23A2E",
    accentBg: "#FBF1EB",
    accentBorder: "#E5C69E",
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
