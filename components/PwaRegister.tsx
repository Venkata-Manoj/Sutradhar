"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaRegister() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore SW registration failures in unsupported environments
      });
    }

    const onBeforeInstall = (evt: Event) => {
      evt.preventDefault();
      setInstallPrompt(evt as BeforeInstallPromptEvent);
    };

    const onInstalled = () => setInstallPrompt(null);

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!installPrompt) return null;

  return (
    <button
      type="button"
      onClick={() => {
        void installPrompt.prompt().then(() => setInstallPrompt(null));
      }}
      aria-label="Install Omni Guide as an app"
      className="fixed bottom-4 right-4 z-40 min-h-[44px] cursor-pointer rounded-full bg-[var(--ink-primary)] px-4 py-2 text-xs font-medium text-white shadow-sm hover:opacity-90 md:bottom-6 md:right-6"
    >
      Install app
    </button>
  );
}
