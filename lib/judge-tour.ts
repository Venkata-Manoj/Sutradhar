/**
 * Zero-credit, pre-cached 60-second judge tour data for Idgah (`sample-premchand`).
 * Every step uses only local static assets (`public/cache/samples.json`,
 * `public/cache/page-talk.json`) so judges can experience the full loop with 0 API calls.
 */

export const IDGAH_TOUR_QUIZ = [
  {
    question: "How much money did Hamid carry to the Eid fair?",
    options: ["Three paise", "Ten paise", "One rupee"],
    correctIndex: 0,
    sourceLine:
      "On the morning of Eid, young Hamid walks to the fair with three paise in his pocket while his grandmother Ameena stays home baking rotis.",
  },
  {
    question: "What did Hamid buy at the hardware stall?",
    options: ["A pair of iron chimta (tongs)", "Clay toys", "Sweet laddoos"],
    correctIndex: 0,
    sourceLine:
      "At the hardware stall he bargains politely and spends his three paise on a pair of iron chimta (tongs).",
  },
  {
    question: "Why did Hamid want iron tongs for Ameena?",
    options: [
      "She burns her fingers taking hot rotis off the iron pan",
      "To hang curtains inside the house",
      "To fix the wooden merry-go-round",
    ],
    correctIndex: 0,
    sourceLine:
      "Hamid remembers that Ameena burns her fingers every time she takes hot rotis off the iron pan because she has no tongs.",
  },
];

export const IDGAH_TOUR_PRESELECTED: Record<number, number> = {
  0: 0,
  1: 0,
  2: 0,
};

export const IDGAH_TOUR_REMEMBER_POINTS = [
  "Hamid went to the Eid fair with only three paise.",
  "Instead of sweets or toys, he bought iron chimta for Ameena.",
  "Ameena cried with pride when she learned he thought of her burnt fingers.",
];

export const JUDGE_TOUR_STEPS = [
  "Loaded Idgah from cache (0 credits)",
  "Read-along on 2 sentences",
  "Opened Page Talk (Acharya & Mitra)",
  "3-question quiz pre-picked — tap Check answers (not saved)",
  "Sample score card ready on Practice (not saved)",
  "5 Idgah starter words ready in memory — tap Play",
];

/**
 * Returns true only when all 6 tour steps and sample quiz/remember fixtures are complete.
 * Used to hide the tour launcher instead of starting a broken walkthrough.
 */
export function isJudgeTourComplete(): boolean {
  return (
    JUDGE_TOUR_STEPS.length === 6 &&
    IDGAH_TOUR_QUIZ.length === 3 &&
    IDGAH_TOUR_QUIZ.every(
      (q) =>
        Boolean(q.question?.trim()) &&
        Array.isArray(q.options) &&
        q.options.length >= 2 &&
        q.correctIndex >= 0 &&
        q.correctIndex < q.options.length &&
        Boolean(q.sourceLine?.trim())
    ) &&
    IDGAH_TOUR_REMEMBER_POINTS.length === 3
  );
}

/**
 * Waits until a matching target element is rendered and visible (non-zero rect),
 * then optionally scrolls it into view and focuses it.
 */
export async function waitForVisibleTourTarget(
  selector: string,
  opts?: { timeoutMs?: number; focus?: boolean; scroll?: boolean }
): Promise<HTMLElement | null> {
  if (typeof document === "undefined") return null;
  const timeoutMs = opts?.timeoutMs ?? 2_000;
  const start = Date.now();
  while (Date.now() - start <= timeoutMs) {
    const el = document.querySelector<HTMLElement>(selector);
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        if (opts?.scroll !== false) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        if (opts?.focus) {
          if (!el.hasAttribute("tabindex") && !["BUTTON", "A", "INPUT", "SELECT", "TEXTAREA"].includes(el.tagName)) {
            el.setAttribute("tabindex", "-1");
          }
          el.focus({ preventScroll: true });
        }
        return el;
      }
    }
    await new Promise((r) => window.setTimeout(r, 60));
  }
  return null;
}
