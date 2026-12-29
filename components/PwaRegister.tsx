"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaRegister() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [offlineReady, setOfflineReady] = useState(false);

  useEffect(() => {
    const checkSwReadiness = (reg?: ServiceWorkerRegistration | null) => {
      const worker = reg?.active || navigator.serviceWorker?.controller;
      if (!worker || typeof MessageChannel === "undefined") {
        setOfflineReady(false);
        return;
      }
      const ch = new MessageChannel();
      ch.port1.onmessage = (evt) => {
        setOfflineReady(Boolean(evt.data?.ready));
      };
      try {
        worker.postMessage({ type: "CHECK_OFFLINE_READY" }, [ch.port2]);
      } catch {
        setOfflineReady(false);
      }
    };

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => checkSwReadiness(reg))
        .catch(() => {
          setOfflineReady(false);
        });
      navigator.serviceWorker.ready
        .then((reg) => checkSwReadiness(reg))
        .catch(() => setOfflineReady(false));
    }

    const syncOnline = () => {
      setIsOnline(navigator.onLine);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.getRegistration().then(checkSwReadiness).catch(() => {});
      }
    };
    syncOnline();

    const onBeforeInstall = (evt: Event) => {
      evt.preventDefault();
      setInstallPrompt(evt as BeforeInstallPromptEvent);
    };

    const onInstalled = () => setInstallPrompt(null);

    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (isOnline && !installPrompt) return null;

  return (
    <div className="fixed bottom-20 right-4 z-40 flex flex-col items-end gap-2 md:bottom-6 md:right-6">
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-full border border-[var(--kumkum-border)] bg-[var(--kumkum-soft)] px-3.5 py-1.5 text-xs font-medium text-[var(--kumkum-text)] shadow-sm"
        >
          {offlineReady
            ? "Offline · saved sample stories verified"
            : "You are offline · reconnect to load stories"}
        </div>
      )}
      {installPrompt && (
        <button
          type="button"
          onClick={() => {
            void installPrompt.prompt().then(() => setInstallPrompt(null));
          }}
          title="Install Sutradhar as an app"
          className="btn-sutra-primary min-h-[44px] cursor-pointer rounded-full px-4 py-2 text-xs font-medium shadow-sm"
        >
          Install app
        </button>
      )}
    </div>
  );
}
