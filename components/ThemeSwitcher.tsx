"use client";

import { useEffect, useState } from "react";

type ThemePref = "light" | "dark" | "system";
const STORAGE_KEY = "sutradhar_theme";

function applyTheme(pref: ThemePref) {
  const root = document.documentElement;
  const resolvedDark =
    pref === "dark" ||
    (pref === "system" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches);

  root.dataset.theme = pref === "system" ? (resolvedDark ? "dark" : "light") : pref;
  root.dataset.themePref = pref;

  // Update <meta name="theme-color"> dynamically
  const color = resolvedDark ? "#1d2248" : "#4250d5";
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  if (metas.length > 0) {
    metas.forEach((m) => m.setAttribute("content", color));
  } else {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = color;
    document.head.appendChild(meta);
  }
}

export function ThemeSwitcher() {
  const [pref, setPref] = useState<ThemePref>("system");

  useEffect(() => {
    let saved: ThemePref = "system";
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw === "light" || raw === "dark" || raw === "system") saved = raw;
    } catch {
      // Ignore storage access errors
    }
    setPref(saved);
    applyTheme(saved);

    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onChange = () => {
      try {
        const cur = window.localStorage.getItem(STORAGE_KEY) as ThemePref | null;
        if (!cur || cur === "system") applyTheme("system");
      } catch {
        applyTheme("system");
      }
    };
    mq?.addEventListener("change", onChange);
    return () => mq?.removeEventListener("change", onChange);
  }, []);

  function select(next: ThemePref) {
    setPref(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
    applyTheme(next);
  }

  const options: Array<{ id: ThemePref; label: string; icon: React.ReactNode }> = [
    {
      id: "light",
      label: "Light theme",
      icon: (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" />
        </svg>
      ),
    },
    {
      id: "dark",
      label: "Dark theme",
      icon: (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" />
        </svg>
      ),
    },
    {
      id: "system",
      label: "System theme",
      icon: (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="3" width="20" height="14" rx="2" />
          <path d="M8 21h8m-4-4v4" />
        </svg>
      ),
    },
  ];

  return (
    <div
      role="group"
      aria-label="Theme preference"
      className="sarvam-segment-track inline-flex items-center rounded-full p-0.5"
    >
      {options.map((opt) => {
        const active = pref === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            title={opt.label}
            aria-label={opt.label}
            aria-pressed={active}
            onClick={() => select(opt.id)}
            className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors ${
              active
                ? "sarvam-segment-active"
                : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            }`}
          >
            {opt.icon}
          </button>
        );
      })}
    </div>
  );
}
