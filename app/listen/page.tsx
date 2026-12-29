import type { Metadata } from "next";
import { Suspense } from "react";
import { ListenModeClient } from "@/components/ListenModeClient";

export const metadata: Metadata = {
  title: "Listen mode",
  description:
    "Plain, high-contrast voice reading page for blind and low-vision readers. Use Play to listen or resume, Ask a question to speak, and Quiz me for voice questions.",
};

export default function ListenPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-dvh items-center justify-center bg-black p-6 text-white">
          <p className="text-xl font-semibold">Loading listening page…</p>
        </main>
      }
    >
      <ListenModeClient />
    </Suspense>
  );
}
