"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRightIcon,
  CameraIcon,
  CloseIcon,
  FileDocIcon,
  HeadphonesIcon,
  UploadIcon,
} from "./Icons";
import { HeaderQuickLinks } from "./HeaderQuickLinks";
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
  window.dispatchEvent(new CustomEvent("sutradhar:pick-action", { detail: { action } }));
  document.getElementById("studio")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function dispatchDroppedFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type) && !/\.(png|jpe?g|webp|pdf)$/i.test(file.name)) {
    return "Please choose a PNG, JPG, WebP image or a PDF.";
  }
  if (file.size > MAX_FILE_BYTES) {
    return "File is larger than 10 MB. Try a smaller photo or PDF.";
  }
  window.dispatchEvent(new CustomEvent("sutradhar:drop-file", { detail: { file } }));
  document.getElementById("studio")?.scrollIntoView({ behavior: "smooth", block: "start" });
  return null;
}

function useSampleClickHandler() {
  const [loadingSampleId, setLoadingSampleId] = useState<string | null>(null);
  const [consumerReady, setConsumerReady] = useState(false);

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
      win.__sutradharPendingSample = {
        sampleId: story.id,
        personaId: story.personaId,
        languageId: story.lang,
        scrollToAnswer: true,
      };
      setLoadingSampleId(story.id);
    }
  }

  return { loadingSampleId, handleStoryClick };
}

export function HeroLauncher() {
  const { loadingSampleId, handleStoryClick } = useSampleClickHandler();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const primaryStory = HERO_STORIES[0];
  const isLoadingPrimary = loadingSampleId === primaryStory.id;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!sheetOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => {
      dialogRef.current
        ?.querySelector<HTMLElement>("button:not([disabled]), [href]")
        ?.focus({ preventScroll: true });
    }, 20);
    const onKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === "Escape") {
        setSheetOpen(false);
        return;
      }
      if (evt.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (evt.shiftKey && document.activeElement === first) {
          evt.preventDefault();
          last.focus();
        } else if (!evt.shiftKey && document.activeElement === last) {
          evt.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      triggerRef.current?.focus?.();
    };
  }, [sheetOpen]);

  const useMyPageSheet = sheetOpen ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Use my page"
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setSheetOpen(false);
      }}
    >
      <div
        ref={dialogRef}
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
          const err = dispatchDroppedFile(file);
          if (err) setDropError(err);
          else {
            setDropError(null);
            setSheetOpen(false);
          }
        }}
        className={`max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-[20px] border border-[var(--border-strong)] bg-[var(--surface-panel)] p-5 shadow-xl sm:rounded-[18px] ${
          dragOver ? "ring-2 ring-[var(--sarvam-blue)]" : ""
        }`}
        style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--ink-primary)]">Use my page</h2>
            <p className="mt-0.5 text-sm text-[var(--ink-secondary)]">
              Choose a photo, a PDF chapter, or paste text. Nothing is stored without your action.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSheetOpen(false)}
            aria-label="Close Use my page"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSheetOpen(false);
              triggerInputAction("camera");
            }}
            className="btn-sutra-secondary flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] px-4 py-3 text-left"
          >
            <span className="inline-flex items-center gap-3">
              <CameraIcon className="h-5 w-5 shrink-0 text-[var(--sarvam-blue)]" />
              <span>
                <span className="block text-sm font-semibold text-[var(--ink-primary)]">Photo</span>
                <span className="block text-sm text-[var(--ink-secondary)]">
                  Take a photo with your camera
                </span>
              </span>
            </span>
            <ArrowRightIcon className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-sutra-secondary flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] px-4 py-3 text-left"
          >
            <span className="inline-flex items-center gap-3">
              <UploadIcon className="h-5 w-5 shrink-0 text-[var(--sarvam-blue)]" />
              <span>
                <span className="block text-sm font-semibold text-[var(--ink-primary)]">
                  Upload photo
                </span>
                <span className="block text-sm text-[var(--ink-secondary)]">
                  PNG, JPG, or WebP up to 10 MB
                </span>
              </span>
            </span>
            <ArrowRightIcon className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
          </button>

          <button
            type="button"
            onClick={() => pdfInputRef.current?.click()}
            className="btn-sutra-secondary flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] px-4 py-3 text-left"
          >
            <span className="inline-flex items-center gap-3">
              <FileDocIcon className="h-5 w-5 shrink-0 text-[var(--sarvam-blue)]" />
              <span>
                <span className="block text-sm font-semibold text-[var(--ink-primary)]">PDF</span>
                <span className="block text-sm text-[var(--ink-secondary)]">
                  Pick up to 10 pages to review before reading
                </span>
              </span>
            </span>
            <ArrowRightIcon className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
          </button>

          <button
            type="button"
            onClick={() => {
              setSheetOpen(false);
              triggerInputAction("paste");
            }}
            className="btn-sutra-secondary flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] px-4 py-3 text-left"
          >
            <span className="inline-flex items-center gap-3">
              <FileDocIcon className="h-5 w-5 shrink-0 text-[var(--leaf)]" />
              <span>
                <span className="block text-sm font-semibold text-[var(--ink-primary)]">Paste</span>
                <span className="block text-sm text-[var(--ink-secondary)]">
                  Paste notes or an excerpt directly (skips scanning)
                </span>
              </span>
            </span>
            <ArrowRightIcon className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.currentTarget.value = "";
            if (!file) return;
            const err = dispatchDroppedFile(file);
            if (err) setDropError(err);
            else {
              setDropError(null);
              setSheetOpen(false);
            }
          }}
        />

        <input
          ref={pdfInputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.currentTarget.value = "";
            if (!file) return;
            const err = dispatchDroppedFile(file);
            if (err) setDropError(err);
            else {
              setDropError(null);
              setSheetOpen(false);
            }
          }}
        />

        <p className="text-center text-sm text-[var(--ink-muted)]">
          You can also drop a photo or PDF anywhere on the page.
        </p>

        {dropError && (
          <p role="alert" className="rounded-[10px] border border-[var(--error-border)] bg-[var(--error-soft)] px-3 py-2 text-sm text-[var(--error-text)]">
            {dropError}
          </p>
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className="mt-5 max-w-2xl space-y-3">
      {/* Primary first action: real deep link to Idgah */}
      <a
        href={primaryStory.href}
        aria-busy={isLoadingPrimary || undefined}
        onClick={(e) => handleStoryClick(e, primaryStory)}
        className="flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-4 rounded-[14px] bg-[var(--neel)] px-5 py-3.5 text-left text-white no-underline transition-colors hover:bg-[#3340b8] active:scale-[0.99]"
      >
        <span className="flex flex-col">
          <span className="text-base font-semibold leading-snug">
            {isLoadingPrimary ? "Opening Idgah…" : "Try Idgah"}
          </span>
          <span className="text-sm text-white/90">Saved example · about a minute</span>
        </span>
        <ArrowRightIcon className="h-5 w-5 shrink-0" />
      </a>

      {/* Secondary alternatives (unnumbered) */}
      <div className="grid gap-2.5 sm:grid-cols-2">
        <button
          ref={triggerRef}
          type="button"
          onClick={() => {
            setDropError(null);
            setSheetOpen(true);
          }}
          className="btn-sutra-secondary flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] px-4 py-3 text-left"
        >
          <span className="inline-flex items-center gap-2.5">
            <UploadIcon className="h-4 w-4 shrink-0 text-[var(--sarvam-blue)]" />
            <span>
              <span className="block text-sm font-semibold text-[var(--ink-primary)]">
                Use my page
              </span>
              <span className="block text-sm text-[var(--ink-secondary)]">Photo, PDF, or Paste</span>
            </span>
          </span>
          <ArrowRightIcon className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
        </button>

        <Link
          href="/listen?s=sample_sample-premchand&lang=en-IN&lv=easy"
          className="btn-sutra-secondary flex min-h-[52px] w-full items-center justify-between gap-3 rounded-[14px] px-4 py-3 text-left no-underline"
        >
          <span className="inline-flex items-center gap-2.5">
            <HeadphonesIcon className="h-4 w-4 shrink-0 text-[var(--sarvam-blue)]" />
            <span>
              <span className="block text-sm font-semibold text-[var(--ink-primary)]">
                Listen mode
              </span>
              <span className="block text-sm text-[var(--ink-secondary)]">
                Plain voice reader example
              </span>
            </span>
          </span>
          <ArrowRightIcon className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
        </Link>
      </div>

      {/* Mobile-visible shelf & settings shortcuts (header carries these on sm+) */}
      <div className="flex flex-wrap items-center gap-2 pt-1 sm:hidden">
        <HeaderQuickLinks compact />
      </div>

      {mounted && useMyPageSheet ? createPortal(useMyPageSheet, document.body) : null}
    </div>
  );
}

export function MoreStoriesSection() {
  const { loadingSampleId, handleStoryClick } = useSampleClickHandler();
  const otherStories = HERO_STORIES.slice(1);

  return (
    <section
      id="stories"
      className="scroll-mt-20 mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-[58ch]">
          <h2 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-2xl">
            More saved stories
          </h2>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Try another example right away, or take a short guided walkthrough of Idgah.
          </p>
        </div>
        <JudgeTourButton />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {otherStories.map((story) => {
          const isLoading = loadingSampleId === story.id;
          return (
            <a
              key={story.id}
              href={story.href}
              aria-busy={isLoading || undefined}
              onClick={(e) => handleStoryClick(e, story)}
              className="flex min-h-[60px] cursor-pointer items-center justify-between gap-3 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-4 py-3 text-left no-underline transition-colors hover:border-[var(--sarvam-blue)]"
            >
              <span>
                <span className="block text-base font-semibold text-[var(--ink-primary)]">
                  {isLoading ? `Opening ${story.title}…` : story.title}
                </span>
                <span className="block text-sm text-[var(--ink-secondary)]">
                  {story.subtitle} · Saved example
                </span>
              </span>
              <ArrowRightIcon className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
            </a>
          );
        })}
      </div>
    </section>
  );
}
