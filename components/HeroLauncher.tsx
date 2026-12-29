"use client";

import { useEffect, useRef, useState } from "react";
import { CameraIcon, FileDocIcon, UploadIcon } from "./Icons";
import { JudgeTourButton } from "./JudgeTourButton";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"];

export const HERO_STORIES = [
  {
    id: "sample-premchand",
    personaId: "simple_explainer",
    lang: "en-IN",
    href: "/?sample=sample-premchand&persona=simple_explainer&lang=en-IN",
    title: "Idgah",
    subtitle: "Premchand · Easy story",
    tone: "var(--leaf-soft)",
    border: "var(--leaf-border)",
    text: "var(--leaf-text)",
  },
  {
    id: "sample-panchatantra",
    personaId: "storyteller",
    lang: "en-IN",
    href: "/?sample=sample-panchatantra&persona=storyteller&lang=en-IN",
    title: "The Lion & the Rabbit",
    subtitle: "Panchatantra · Classic tale",
    tone: "var(--kumkum-soft)",
    border: "var(--kumkum-border)",
    text: "var(--kumkum-text)",
  },
  {
    id: "sample-tagore",
    personaId: "expert_guide",
    lang: "en-IN",
    href: "/?sample=sample-tagore&persona=expert_guide&lang=en-IN",
    title: "Gitanjali 35",
    subtitle: "Tagore · Short poem",
    tone: "var(--neel-soft)",
    border: "var(--neel-border)",
    text: "var(--neel-text)",
  },
] as const;

type PendingSampleDetail = {
  sampleId: string;
  personaId?: string;
  languageId?: string;
  scrollToAnswer: boolean;
  handled?: boolean;
};

type SutradharWindow = Window & {
  __sutradharReady?: boolean;
  __sutradharPendingSample?: PendingSampleDetail;
};

function isModifiedClick(e: React.MouseEvent<HTMLAnchorElement>): boolean {
  return e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
}

function triggerInputAction(action: "camera" | "upload" | "paste") {
  window.dispatchEvent(
    new CustomEvent("sutradhar:pick-action", { detail: { action } })
  );
  document.getElementById("studio")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function dispatchDroppedFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type) && !/\.(png|jpe?g|webp|pdf)$/i.test(file.name)) {
    return "Please drop a PNG, JPG, WebP image or a PDF.";
  }
  if (file.size > MAX_FILE_BYTES) {
    return "File is larger than 10 MB. Try a smaller photo or PDF.";
  }
  window.dispatchEvent(
    new CustomEvent("sutradhar:drop-file", { detail: { file } })
  );
  document.getElementById("studio")?.scrollIntoView({ behavior: "smooth", block: "start" });
  return null;
}

export function HeroLauncher() {
  const [dragOver, setDragOver] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);
  const [loadingSampleId, setLoadingSampleId] = useState<string | null>(null);
  const [consumerReady, setConsumerReady] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const win = window as SutradharWindow;
    if (win.__sutradharReady) {
      setConsumerReady(true);
    }
    const onReady = () => setConsumerReady(true);
    window.addEventListener("sutradhar:ready", onReady);
    const onLoaded = () => setLoadingSampleId(null);
    window.addEventListener("sutradhar:sample-loaded", onLoaded);
    return () => {
      window.removeEventListener("sutradhar:ready", onReady);
      window.removeEventListener("sutradhar:sample-loaded", onLoaded);
    };
  }, []);

  function handleStoryClick(
    e: React.MouseEvent<HTMLAnchorElement>,
    story: (typeof HERO_STORIES)[number]
  ) {
    if (isModifiedClick(e)) return;

    const win = window as SutradharWindow;
    // Before OmniComposer is ready, let the real deep-link <a> navigate natively
    if (!consumerReady && !win.__sutradharReady) {
      setLoadingSampleId(story.id);
      return;
    }

    const detail: PendingSampleDetail = {
      sampleId: story.id,
      personaId: story.personaId,
      languageId: story.lang,
      scrollToAnswer: true,
      handled: false,
    };
    window.dispatchEvent(new CustomEvent("omni:load-sample", { detail }));
    if (detail.handled) {
      e.preventDefault();
      setLoadingSampleId(story.id);
      window.setTimeout(() => setLoadingSampleId((cur) => (cur === story.id ? null : cur)), 2500);
    } else {
      // Fallback: queue once and allow native deep link navigation if listener was absent
      win.__sutradharPendingSample = {
        sampleId: story.id,
        personaId: story.personaId,
        languageId: story.lang,
        scrollToAnswer: true,
      };
      setLoadingSampleId(story.id);
    }
  }

  return (
    <div className="mt-6 grid gap-3 sm:grid-cols-3">
      {/* Choice 1: Try a story (real sample deep links, enhanced once consumer is ready) */}
      <div className="paper-card flex flex-col gap-2.5 rounded-[16px] border border-[var(--border-hairline)] p-4">
        <p className="text-xs font-semibold text-[var(--ink-primary)]">
          1. Try a story
        </p>
        <div className="flex flex-col gap-2">
          {HERO_STORIES.map((story) => {
            const isLoading = loadingSampleId === story.id;
            return (
              <a
                key={story.id}
                href={story.href}
                aria-busy={isLoading || undefined}
                onClick={(e) => handleStoryClick(e, story)}
                className="flex min-h-[44px] w-full cursor-pointer flex-col items-start justify-center rounded-[12px] border px-3.5 py-2 text-left no-underline transition-transform active:scale-[0.98]"
                style={{
                  backgroundColor: story.tone,
                  borderColor: story.border,
                  color: story.text,
                }}
              >
                <span className="text-xs font-semibold leading-tight">
                  {isLoading ? `Opening ${story.title}…` : `Try ${story.title}`}
                </span>
                <span className="text-[11px] opacity-85">{story.subtitle}</span>
              </a>
            );
          })}
        </div>
      </div>

      {/* Choice 2: Use my page (with visible Drag & Drop zone) */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragOver(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragOver(false);
          const file = e.dataTransfer?.files?.[0];
          if (!file) return;
          setDropError(dispatchDroppedFile(file));
        }}
        className={`paper-card flex flex-col gap-2.5 rounded-[16px] border p-4 transition-colors ${
          dragOver
            ? "border-[var(--sarvam-blue)] bg-[var(--neel-soft)]/50"
            : "border-[var(--border-hairline)]"
        }`}
      >
        <p className="text-xs font-semibold text-[var(--ink-primary)]">
          2. Use my page
        </p>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={`flex min-h-[58px] w-full cursor-pointer flex-col items-center justify-center rounded-[12px] border border-dashed px-3 py-2 text-center transition-colors ${
            dragOver
              ? "border-[var(--sarvam-blue)] bg-[var(--surface-panel)] text-[var(--neel-text)]"
              : "border-[var(--border-strong)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:border-[var(--sarvam-blue)]"
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-primary)]">
            <UploadIcon className="h-4 w-4 shrink-0 text-[var(--sarvam-blue)]" />
            <span>{dragOver ? "Release to read" : "Drop photo or PDF here"}</span>
          </span>
          <span className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
            or tap to browse (PNG, JPG, WebP, PDF · 10 MB)
          </span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.currentTarget.value = "";
            if (!file) return;
            setDropError(dispatchDroppedFile(file));
          }}
        />

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => triggerInputAction("camera")}
            className="btn-sutra-secondary flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[12px] px-2.5 text-xs font-medium"
          >
            <CameraIcon className="h-4 w-4 shrink-0" />
            <span>Camera</span>
          </button>
          <button
            type="button"
            onClick={() => triggerInputAction("paste")}
            className="btn-sutra-secondary flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[12px] px-2.5 text-xs font-medium"
          >
            <FileDocIcon className="h-4 w-4 shrink-0" />
            <span>Paste text</span>
          </button>
        </div>

        {dropError && (
          <p role="alert" className="text-[11px] text-[var(--error-text)]">
            {dropError}
          </p>
        )}
      </div>

      {/* Choice 3: 60-second tour */}
      <div className="paper-card flex flex-col justify-between gap-3 rounded-[16px] border border-[var(--neel-border)] bg-[var(--neel-soft)]/50 p-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[var(--neel-text)]">
            3. 60-second tour
          </p>
          <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
            Walk through Idgah from reading to quiz, score card, and word game.
            Uses saved copy only.
          </p>
        </div>
        <JudgeTourButton />
      </div>
    </div>
  );
}
