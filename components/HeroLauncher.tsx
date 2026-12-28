"use client";

import { CameraIcon, FileDocIcon, UploadIcon } from "./Icons";
import { JudgeTourButton } from "./JudgeTourButton";

const HERO_STORIES = [
  {
    id: "sample-premchand",
    title: "Idgah",
    subtitle: "Premchand · Easy story",
    tone: "var(--leaf-soft)",
    border: "var(--leaf-border)",
    text: "var(--leaf-text)",
  },
  {
    id: "sample-panchatantra",
    title: "The Lion & the Rabbit",
    subtitle: "Panchatantra · Classic tale",
    tone: "var(--kumkum-soft)",
    border: "var(--kumkum-border)",
    text: "var(--kumkum-text)",
  },
  {
    id: "sample-tagore",
    title: "Gitanjali 35",
    subtitle: "Tagore · Short poem",
    tone: "var(--neel-soft)",
    border: "var(--neel-border)",
    text: "var(--neel-text)",
  },
];

function openSample(sampleId: string) {
  window.dispatchEvent(
    new CustomEvent("omni:load-sample", {
      detail: { sampleId, scrollToAnswer: true },
    })
  );
  const el = document.getElementById("studio");
  el?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function triggerInputAction(action: "camera" | "upload" | "paste") {
  window.dispatchEvent(
    new CustomEvent("sutradhar:pick-action", { detail: { action } })
  );
  const el = document.getElementById("studio");
  el?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function HeroLauncher() {
  return (
    <div className="mt-6 grid gap-3 sm:grid-cols-3">
      {/* Choice 1: Try a story */}
      <div className="paper-card flex flex-col gap-2.5 rounded-[16px] border border-[var(--border-hairline)] p-4">
        <p className="text-xs font-semibold text-[var(--ink-primary)]">
          1. Try a story
        </p>
        <div className="flex flex-col gap-2">
          {HERO_STORIES.map((story) => (
            <button
              key={story.id}
              type="button"
              onClick={() => openSample(story.id)}
              className="flex min-h-[44px] w-full cursor-pointer flex-col items-start justify-center rounded-[12px] border px-3.5 py-2 text-left transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: story.tone,
                borderColor: story.border,
                color: story.text,
              }}
            >
              <span className="text-xs font-semibold leading-tight">
                Try {story.title}
              </span>
              <span className="text-[11px] opacity-85">{story.subtitle}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Choice 2: Use my page */}
      <div className="paper-card flex flex-col gap-2.5 rounded-[16px] border border-[var(--border-hairline)] p-4">
        <p className="text-xs font-semibold text-[var(--ink-primary)]">
          2. Use my page
        </p>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => triggerInputAction("camera")}
            className="btn-sutra-secondary flex min-h-[44px] w-full cursor-pointer items-center gap-2 rounded-[12px] px-3.5 text-left text-xs font-medium"
          >
            <CameraIcon className="h-4 w-4 shrink-0" />
            <span>Camera</span>
          </button>
          <button
            type="button"
            onClick={() => triggerInputAction("upload")}
            className="btn-sutra-secondary flex min-h-[44px] w-full cursor-pointer items-center gap-2 rounded-[12px] px-3.5 text-left text-xs font-medium"
          >
            <UploadIcon className="h-4 w-4 shrink-0" />
            <span>Upload file</span>
          </button>
          <button
            type="button"
            onClick={() => triggerInputAction("paste")}
            className="btn-sutra-secondary flex min-h-[44px] w-full cursor-pointer items-center gap-2 rounded-[12px] px-3.5 text-left text-xs font-medium"
          >
            <FileDocIcon className="h-4 w-4 shrink-0" />
            <span>Paste text</span>
          </button>
        </div>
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
