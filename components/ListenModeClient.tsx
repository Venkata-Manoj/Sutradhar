"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getOutputLanguage } from "@/lib/languages";
import {
  getListenStrings,
  mapListenShortcutKey,
  parseListenSearchParams,
} from "@/lib/listen-mode";
import { splitReadAlongSentences } from "@/lib/read-along";
import { SAMPLE_INPUTS } from "@/lib/sample-inputs";

const POS_KEY_PREFIX = "sutradhar_listen_pos_";

type ListenPhase = "loading" | "expired" | "ready" | "playing" | "paused" | "synthesizing";

export function ListenModeClient() {
  const searchParams = useSearchParams();
  const parsed = useMemo(
    () => parseListenSearchParams(searchParams),
    [searchParams]
  );
  const langOpt = useMemo(
    () => getOutputLanguage(parsed.languageId),
    [parsed.languageId]
  );
  const strings = useMemo(
    () => getListenStrings(parsed.languageId),
    [parsed.languageId]
  );

  const [phase, setPhase] = useState<ListenPhase>("loading");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [sentences, setSentences] = useState<string[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [statusMsg, setStatusMsg] = useState("Loading listening page…");
  const [introSpoken, setIntroSpoken] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const playingSeqRef = useRef(0);
  const currentIdxRef = useRef(0);
  const phaseRef = useRef<ListenPhase>("loading");
  const sentencesRef = useRef<string[]>([]);

  useEffect(() => {
    currentIdxRef.current = currentIdx;
  }, [currentIdx]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    sentencesRef.current = sentences;
  }, [sentences]);

  const stopAudio = useCallback(() => {
    playingSeqRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute("src");
      audioRef.current.load();
    }
  }, []);

  const announce = useCallback((msg: string) => {
    setStatusMsg(msg);
  }, []);

  const speakOne = useCallback(
    async (line: string, mySeq: number): Promise<boolean> => {
      if (!line.trim() || mySeq !== playingSeqRef.current) return false;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: line,
          personaId: "simple_explainer",
          languageCode: langOpt.ttsLanguageCode,
          sequence: 1,
          pace: 0.95,
          codec: "mp3",
        }),
        signal: controller.signal,
      });
      if (mySeq !== playingSeqRef.current) return false;
      if (!res.ok) {
        throw new Error("Voice could not be played right now.");
      }
      const blob = await res.blob();
      if (mySeq !== playingSeqRef.current) return false;
      const url = URL.createObjectURL(blob);
      return new Promise<boolean>((resolve, reject) => {
        const audio = audioRef.current ?? new Audio();
        audioRef.current = audio;
        const cleanup = () => {
          audio.onended = null;
          audio.onerror = null;
          controller.signal.removeEventListener("abort", onAbort);
          URL.revokeObjectURL(url);
        };
        const onAbort = () => {
          audio.pause();
          cleanup();
          resolve(false);
        };
        controller.signal.addEventListener("abort", onAbort, { once: true });
        audio.src = url;
        audio.onended = () => {
          cleanup();
          resolve(mySeq === playingSeqRef.current);
        };
        audio.onerror = () => {
          cleanup();
          reject(new Error("Audio playback failed."));
        };
        audio.play().catch((err) => {
          cleanup();
          reject(err);
        });
      });
    },
    [langOpt.ttsLanguageCode]
  );

  const persistPos = useCallback(
    (idx: number) => {
      if (!parsed.sourceId) return;
      try {
        window.localStorage.setItem(`${POS_KEY_PREFIX}${parsed.sourceId}`, String(idx));
      } catch {
        // ignore storage errors
      }
    },
    [parsed.sourceId]
  );

  const playFromIndex = useCallback(
    async (startIdx: number) => {
      const list = sentencesRef.current;
      if (list.length === 0) return;
      stopAudio();
      const mySeq = playingSeqRef.current;
      const safeStart = Math.max(0, Math.min(startIdx, list.length - 1));
      setCurrentIdx(safeStart);
      persistPos(safeStart);

      try {
        for (let i = safeStart; i < list.length; i++) {
          if (mySeq !== playingSeqRef.current) return;
          setCurrentIdx(i);
          persistPos(i);
          setPhase("synthesizing");
          announce(`Reading sentence ${i + 1} of ${list.length}`);
          const played = await speakOne(list[i], mySeq);
          if (!played || mySeq !== playingSeqRef.current) return;
          setPhase("playing");
        }
        if (mySeq === playingSeqRef.current) {
          setPhase("ready");
          setCurrentIdx(0);
          persistPos(0);
          announce("Finished reading the page. Tap Play to listen again.");
        }
      } catch (err) {
        if (mySeq !== playingSeqRef.current) return;
        const msg = err instanceof Error ? err.message : "Could not play audio.";
        setPhase("paused");
        announce(msg);
      }
    },
    [announce, persistPos, speakOne, stopAudio]
  );

  const handleTogglePlay = useCallback(() => {
    if (phaseRef.current === "expired" || phaseRef.current === "loading") return;
    if (phaseRef.current === "playing" || phaseRef.current === "synthesizing") {
      stopAudio();
      setPhase("paused");
      announce("Paused");
      return;
    }
    void playFromIndex(currentIdxRef.current);
  }, [announce, playFromIndex, stopAudio]);

  const handleRepeat = useCallback(() => {
    if (sentencesRef.current.length === 0) return;
    void playFromIndex(currentIdxRef.current);
  }, [playFromIndex]);

  const handleStop = useCallback(() => {
    stopAudio();
    if (phaseRef.current !== "expired" && phaseRef.current !== "loading") {
      setPhase("paused");
    }
    announce("Stopped");
  }, [announce, stopAudio]);

  // Load source text (offline-ready for curated book samples)
  useEffect(() => {
    let active = true;
    stopAudio();

    const sourceId = parsed.sourceId;
    if (!sourceId) {
      setPhase("expired");
      announce(strings.expired);
      return;
    }

    const load = async () => {
      try {
        // Offline / instant sample fallback if server fetch fails
        const trySampleFallback = () => {
          if (!sourceId.startsWith("sample_")) return false;
          const rawId = sourceId.slice("sample_".length);
          const match = SAMPLE_INPUTS.find((s) => s.id === rawId);
          if (!match) return false;
          setTitle(match.title);
          setText(match.text);
          const sents = splitReadAlongSentences(match.text);
          setSentences(sents);
          const saved = Number(window.localStorage.getItem(`${POS_KEY_PREFIX}${sourceId}`) || "0");
          setCurrentIdx(Number.isFinite(saved) && saved >= 0 && saved < sents.length ? saved : 0);
          setPhase("ready");
          announce(`${match.title}. ${strings.guideIntro}`);
          return true;
        };

        const res = await fetch(`/api/listen-source?s=${encodeURIComponent(sourceId)}`, {
          cache: "no-store",
        });
        if (!active) return;
        if (!res.ok) {
          if (trySampleFallback()) return;
          setPhase("expired");
          announce(strings.expired);
          return;
        }
        const data = (await res.json()) as {
          ok?: boolean;
          title?: string;
          text?: string;
        };
        if (!active) return;
        if (!data.ok || !data.text?.trim()) {
          if (trySampleFallback()) return;
          setPhase("expired");
          announce(strings.expired);
          return;
        }
        setTitle(data.title || "Reading page");
        setText(data.text);
        const sents = splitReadAlongSentences(data.text);
        setSentences(sents);
        try {
          const saved = Number(window.localStorage.getItem(`${POS_KEY_PREFIX}${parsed.sourceId}`) || "0");
          setCurrentIdx(Number.isFinite(saved) && saved >= 0 && saved < sents.length ? saved : 0);
        } catch {
          setCurrentIdx(0);
        }
        setPhase("ready");
        announce(`${data.title || "Reading page"}. ${strings.guideIntro}`);
      } catch {
        if (!active) return;
        if (parsed.sourceId?.startsWith("sample_")) {
          const rawId = parsed.sourceId.slice("sample_".length);
          const match = SAMPLE_INPUTS.find((s) => s.id === rawId);
          if (match) {
            setTitle(match.title);
            setText(match.text);
            setSentences(splitReadAlongSentences(match.text));
            setPhase("ready");
            announce(`${match.title}. ${strings.guideIntro}`);
            return;
          }
        }
        setPhase("expired");
        announce(strings.expired);
      }
    };
    void load();
    return () => {
      active = false;
      stopAudio();
    };
  }, [parsed.sourceId, strings.expired, strings.guideIntro, announce, stopAudio]);

  // Speak one short intro on open (or expired message); respects browser autoplay policies
  useEffect(() => {
    if (introSpoken) return;
    if (phase === "expired") {
      setIntroSpoken(true);
      const mySeq = ++playingSeqRef.current;
      void speakOne(strings.expired, mySeq).catch(() => {});
    } else if (phase === "ready" && title) {
      setIntroSpoken(true);
      const mySeq = ++playingSeqRef.current;
      const introLine = `${title}. ${strings.guideIntro} ${strings.photoDisclaimer}`;
      void speakOne(introLine, mySeq).catch(() => {});
    }
  }, [introSpoken, phase, speakOne, strings.expired, strings.guideIntro, strings.photoDisclaimer, title]);

  // Keyboard shortcuts: Space = Play/Pause, R = Repeat, Esc = Stop (A/Q wired in L3/L4)
  useEffect(() => {
    const onKeyDown = (evt: KeyboardEvent) => {
      const target = evt.target as HTMLElement | null;
      const action = mapListenShortcutKey(evt.key, target?.tagName);
      if (!action) return;
      if (action === "toggle_play") {
        evt.preventDefault();
        handleTogglePlay();
      } else if (action === "repeat") {
        evt.preventDefault();
        handleRepeat();
      } else if (action === "stop") {
        evt.preventDefault();
        handleStop();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleRepeat, handleStop, handleTogglePlay]);

  if (phase === "expired") {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-black p-6 text-center text-white">
        <h1 className="text-2xl font-bold leading-snug sm:text-3xl">
          Listening link expired
        </h1>
        <p role="alert" aria-live="assertive" className="max-w-md text-xl leading-relaxed text-yellow-200">
          {strings.expired}
        </p>
      </main>
    );
  }

  const isReading = phase === "playing" || phase === "synthesizing";

  return (
    <main className="flex min-h-dvh flex-col bg-black text-white">
      <h1 className="sr-only">{title ? `Listen to ${title}` : "Sutradhar Listen mode"}</h1>

      {/* Always-live screen reader status region */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="border-b border-white/25 bg-zinc-950 px-4 py-3 text-center text-base font-medium text-white"
      >
        <p className="truncate font-bold">{title || "Loading page…"}</p>
        <p className="mt-0.5 text-sm text-yellow-200">{statusMsg}</p>
      </div>

      {/* Three huge plain stacked buttons (no hold or double-tap gestures for TalkBack/VoiceOver) */}
      <div className="grid flex-1 grid-rows-3 gap-3 p-3">
        <button
          type="button"
          onClick={handleTogglePlay}
          aria-pressed={isReading}
          aria-label={
            isReading
              ? `Pause reading sentence ${currentIdx + 1} of ${sentences.length}`
              : `Play reading from sentence ${currentIdx + 1} of ${sentences.length}`
          }
          className="flex min-h-[120px] w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-4 border-white bg-blue-800 px-6 py-8 text-center text-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-yellow-300"
        >
          <span className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            {isReading ? "Pause" : "Play"}
          </span>
          <span className="mt-2 text-lg font-medium text-blue-100">
            {sentences.length > 0
              ? `Sentence ${currentIdx + 1} of ${sentences.length}`
              : "Loading page"}
          </span>
        </button>

        <button
          type="button"
          disabled
          aria-label="Ask a question by voice"
          className="flex min-h-[120px] w-full flex-col items-center justify-center rounded-2xl border-4 border-white bg-emerald-800 px-6 py-8 text-center text-white opacity-95 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-yellow-300"
        >
          <span className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Ask a question
          </span>
          <span className="mt-2 text-lg font-medium text-emerald-100">
            {text ? "Voice question ready in next step" : "Loading page"}
          </span>
        </button>

        <button
          type="button"
          disabled
          aria-label="Quiz me by voice"
          className="flex min-h-[120px] w-full flex-col items-center justify-center rounded-2xl border-4 border-white bg-amber-800 px-6 py-8 text-center text-white opacity-95 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-yellow-300"
        >
          <span className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Quiz me
          </span>
          <span className="mt-2 text-lg font-medium text-amber-100">
            3 questions by voice
          </span>
        </button>
      </div>
    </main>
  );
}
