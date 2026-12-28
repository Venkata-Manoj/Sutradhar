import type { Metadata } from "next";
import { ChallengePageClient } from "@/components/ChallengePageClient";

export const metadata: Metadata = {
  title: "Can you beat my score?",
  description:
    "Take a quick 3-question Sutradhar reading challenge and compare your score side by side.",
  openGraph: {
    title: "Can you beat my score? · Sutradhar",
    description:
      "Take a quick 3-question reading challenge and see how your score compares.",
  },
};

export default function ChallengePage() {
  return <ChallengePageClient />;
}
