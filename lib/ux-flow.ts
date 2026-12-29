/**
 * Pure UX flow helpers for Phase UX:
 * - 4-step guide stepper
 * - 5 persistent tabs (Read, Ask, Practice, My shelf, Share)
 * - `?dev=1` flag detection
 * - Plain student-friendly labels & voice descriptions
 * - Language persistence key
 */

export type StudioTab = "read" | "ask" | "practice" | "shelf" | "share";

export const LANGUAGE_STORAGE_KEY = "sutradhar_output_language_v1";
export const FIRST_VISIT_TIPS_KEY = "sutradhar_onboarding_tips_seen_v1";

export const GUIDE_STEPS = [
  { id: 1, label: "1 Pick a page" },
  { id: 2, label: "2 Listen and ask" },
  { id: 3, label: "3 Test yourself" },
  { id: 4, label: "4 Save and share" },
] as const;

export const STUDIO_TABS: ReadonlyArray<{ id: StudioTab; label: string }> = [
  { id: "read", label: "Read" },
  { id: "ask", label: "Ask" },
  { id: "practice", label: "Practise" },
  { id: "shelf", label: "My shelf" },
  { id: "share", label: "Share" },
];

export const PRIMARY_STUDIO_TABS: ReadonlyArray<{ id: StudioTab; label: string }> = [
  { id: "read", label: "Read" },
  { id: "ask", label: "Ask" },
  { id: "practice", label: "Practise" },
];

export function computeCurrentGuideStep(params: {
  hasSource: boolean;
  hasQuizOrPractice: boolean;
  hasReceiptOrShare: boolean;
}): 1 | 2 | 3 | 4 {
  if (!params.hasSource) return 1;
  if (params.hasReceiptOrShare) return 4;
  if (params.hasQuizOrPractice) return 3;
  return 2;
}

export function isDevModeEnabledFromSearch(search: string, settingValue: boolean): boolean {
  if (settingValue) return true;
  try {
    const params = new URLSearchParams(search || "");
    return params.get("dev") === "1";
  } catch {
    return false;
  }
}

export function getPlainVoiceLabel(personaId: string): {
  title: string;
  helper: string;
} {
  switch (personaId) {
    case "expert_guide":
      return {
        title: "Teacher (detailed)",
        helper: "Acharya · Careful, complete explanation from the page.",
      };
    case "simple_explainer":
      return {
        title: "Friend (simple)",
        helper: "Mitra · Short, everyday words anyone can follow.",
      };
    case "storyteller":
      return {
        title: "Storyteller",
        helper: "Kathakaar · Warm, story-style retelling using only facts from the page.",
      };
    default:
      return {
        title: "Friend (simple)",
        helper: "Easy to understand explanation.",
      };
  }
}

export function toStudentFriendlyError(rawMessage: string): string {
  const lower = (rawMessage || "").toLowerCase();
  if (/reading buddy|voice agent|auth|no_version|not_found/.test(lower)) {
    return "Reading Buddy is not available right now. Try Listen or Quiz me.";
  }
  if (/429|limit|cap|resting/.test(lower)) {
    return "Daily limit reached for live calls. Saved stories still work!";
  }
  if (/network|fetch|offline/.test(lower)) {
    return "Needs internet for this step. Try one of the saved stories.";
  }
  return rawMessage || "Something went wrong. Please try again.";
}
