import type { PersonaId, PersonaMeta } from "./types";

export const PERSONA_LIST: PersonaMeta[] = [
  {
    id: "socratic_debater",
    label: "Socratic Debater",
    subtitle: "Footnote Radio",
    track: "Read More Books",
    accentColor: "#1d4ed8",
    accentBg: "#eff6ff",
    accentBorder: "#bfdbfe",
    routingCriteria:
      "Non-fiction book page, essay excerpt, chapter highlight, philosophy, psychology, economics, or intellectual argument/claim to debate or critique.",
    defaultLanguage: "en-IN",
  },
  {
    id: "fineprint_auditor",
    label: "FinePrint Auditor",
    subtitle: "FinePrint Sniffer",
    track: "Save More Money",
    accentColor: "#b45309",
    accentBg: "#fffbeb",
    accentBorder: "#fde68a",
    routingCriteria:
      "Restaurant bill, utility bill, electricity/water/broadband invoice, rent receipt, tax invoice, itemized charges, warranty card, fees, GST, or terms & conditions.",
    defaultLanguage: "en-IN",
  },
  {
    id: "interrupt_coach",
    label: "Interrupt Coach",
    subtitle: "Micro-Interrupt",
    track: "Stop Procrastinating",
    accentColor: "#be123c",
    accentBg: "#fff1f2",
    accentBorder: "#fecdd3",
    routingCriteria:
      "Procrastination rant, stalling, doomscrolling, distractions, task list, study/work avoidance, Hinglish/Tanglish venting about not getting things done.",
    defaultLanguage: "hi-IN",
  },
  {
    id: "family_bridge",
    label: "Family Bridge",
    subtitle: "Grandma Dispatch",
    track: "Call Family More",
    accentColor: "#047857",
    accentBg: "#ecfdf5",
    accentBorder: "#a7f3d0",
    routingCriteria:
      "Personal life update, message meant for parents, grandparents, or elders, family check-in, warm greeting, or casual update to turn into a respectful native-language message.",
    defaultLanguage: "hi-IN",
  },
  {
    id: "speaking_coach",
    label: "Speaking Coach",
    subtitle: "Shadowing Lab",
    track: "Learn a New Skill",
    accentColor: "#6d28d9",
    accentBg: "#f5f3ff",
    accentBorder: "#ddd6fe",
    routingCriteria:
      "Language learning phrase, pronunciation practice, regional-language snippet to shadow or repeat, grammar/phrasing coaching, or translation practice.",
    defaultLanguage: "en-IN",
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
