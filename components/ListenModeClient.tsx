"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getOutputLanguage } from "@/lib/languages";
import {
  capListenAnswerSentences,
  getListenStrings,
  mapListenShortcutKey,
  parseListenSearchParams,
} from "@/lib/listen-mode";
import { splitReadAlongSentences } from "@/lib/read-along";
import { SAMPLE_INPUTS } from "@/lib/sample-inputs";
import {
  computeRmsLevel,
  MAX_TALK_DURATION_MS,
  MIN_SPEECH_DURATION_MS,
  SILENCE_RMS_THRESHOLD,
  SILENCE_TIMEOUT_MS,
} from "@/lib/talk-mode";

const POS_KEY_PREFIX = "sutradhar_listen_pos_";

type ListenPhase =
  | "loading"
  | "expired"
  | "ready"
  | "playing"
  | "paused"
  | "synthesizing"
  | "listening"
  | "transcribing"
  | "thinking";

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

  // Mic / silence detection refs (shared constants with Talk mode)
  const recorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);
  const maxTimerRef = useRef(0);
  const chunksRef = useRef<BlobPart[]>([]);
  const cancelledRecRef = useRef(false);
  const heardSpeechRef = useRef(false);
  const speechMsRef = useRef(0);
  const lastFrameMsRef = useRef(0);
  const recordIntentRef = useRef<"ask" | null>(null);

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

  const cleanupMic = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (maxTimerRef.current) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = 0;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    recorderRef.current = null;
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
      if (!res.ok) throw new Error("Voice could not be played right now.");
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

  const speakLines = useCallback(
    async (lines: string[]) => {
      stopAudio();
      const mySeq = playingSeqRef.current;
      try {
        for (const line of lines) {
          if (mySeq !== playingSeqRef.current) return;
          if (!line.trim()) continue;
          setPhase("synthesizing");
          const ok = await speakOne(line, mySeq);
          if (!ok || mySeq !== playingSeqRef.current) return;
        }
        if (mySeq === playingSeqRef.current) {
          setPhase("ready");
        }
      } catch (err) {
        if (mySeq !== playingSeqRef.current) return;
        setPhase("paused");
        announce(err instanceof Error ? err.message : "Could not play audio.");
      }
    },
    [announce, speakOne, stopAudio]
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
      cancelledRecRef.current = true;
      recorderRef.current?.stop();
      cleanupMic();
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
        setPhase("paused");
        announce(err instanceof Error ? err.message : "Could not play audio.");
      }
    },
    [announce, cleanupMic, persistPos, speakOne, stopAudio]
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
    cancelledRecRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    cleanupMic();
    stopAudio();
    if (phaseRef.current !== "expired" && phaseRef.current !== "loading") {
      setPhase("paused");
    }
    announce("Stopped");
  }, [announce, cleanupMic, stopAudio]);

  const answerVoiceQuestion = useCallback(
    async (question: string) => {
      if (!parsed.sourceId) return;
      setPhase("thinking");
      announce("Thinking");
      try {
        const isSample = parsed.sourceId.startsWith("sample_");
        const sampleId = isSample ? parsed.sourceId.slice("sample_".length) : undefined;
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userMessage: question,
            guideMode: "book",
            sampleId,
            activeSourceHash: isSample ? undefined : parsed.sourceId,
            outputLanguageId: parsed.languageId,
            readingLevel: parsed.level,
            overridePersonaId: "simple_explainer",
            personaLocked: true,
            languageLocked: true,
          }),
        });
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || "Could not answer right now.");
        }
        const raw = await res.text();
        let replyText = "";
        for (const chunk of raw.split("\n\n")) {
          if (chunk.includes("event: done")) {
            const dataLine = chunk
              .split(/\r?\n/)
              .find((l) => l.startsWith("data:"));
            if (dataLine) {
              try {
                const payload = JSON.parse(dataLine.slice(5).trim()) as { replyText?: string };
                if (payload.replyText) replyText = payload.replyText;
              } catch {
                // ignore malformed SSE frame
              }
            }
          }
        }
        const shortReply = capListenAnswerSentences(replyText, 3);
        if (!shortReply) {
          throw new Error("Could not build an answer from the page.");
        }
        announce(`Answer ready. ${shortReply}`);
        await speakLines([shortReply, strings.askEnd]);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not answer right now.";
        announce(msg);
        await speakLines([msg, strings.askEnd]);
      }
    },
    [announce, parsed.languageId, parsed.level, parsed.sourceId, speakLines, strings.askEnd]
  );

  const handleStopAndTranscribe = useCallback(
    async (blob: Blob) => {
      if (!heardSpeechRef.current || speechMsRef.current < MIN_SPEECH_DURATION_MS) {
        setPhase("ready");
        announce(strings.noSpeech);
        await speakLines([strings.noSpeech]);
        return;
      }
      setPhase("transcribing");
      announce("Listening stopped. Understanding your question.");
      try {
        const form = new FormData();
        form.append("audio", blob, "question.webm");
        form.append("languageCode", langOpt.ttsLanguageCode);
        const sttRes = await fetch("/api/stt", { method: "POST", body: form });
        const sttData = (await sttRes.json()) as {
          transcript?: string;
          noSpeech?: boolean;
          error?: string;
        };
        if (!sttRes.ok) {
          throw new Error(sttData.error || "Could not understand audio.");
        }
        const transcript = (sttData.transcript || "").trim();
        if (sttData.noSpeech || !transcript) {
          setPhase("ready");
          announce(strings.noSpeech);
          await speakLines([strings.noSpeech]);
          return;
        }
        if (recordIntentRef.current === "ask") {
          await answerVoiceQuestion(transcript);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not understand audio.";
        setPhase("ready");
        announce(msg);
        await speakLines([msg]);
      }
    },
    [announce, answerVoiceQuestion, langOpt.ttsLanguageCode, speakLines, strings.noSpeech]
  );

  const startVoiceAsk = useCallback(async () => {
    if (phaseRef.current === "expired" || phaseRef.current === "loading") return;
    if (phaseRef.current === "listening") {
      recorderRef.current?.stop();
      return;
    }
    stopAudio();
    cancelledRecRef.current = false;
    heardSpeechRef.current = false;
    speechMsRef.current = 0;
    chunksRef.current = [];
    recordIntentRef.current = "ask";

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (evt) => {
        if (evt.data.size > 0) chunksRef.current.push(evt.data);
      };
      recorder.onstop = () => {
        const wasCancelled = cancelledRecRef.current;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        cleanupMic();
        if (!wasCancelled) {
          void handleStopAndTranscribe(blob);
        }
      };

      // Silence detector using Talk mode RMS threshold and 1.5s timeout
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        source.connect(analyser);
        const samples = new Float32Array(analyser.fftSize);
        let silenceStart = 0;
        lastFrameMsRef.current = performance.now();

        const loop = () => {
          if (phaseRef.current !== "listening") return;
          const now = performance.now();
          const dt = now - lastFrameMsRef.current;
          lastFrameMsRef.current = now;
          analyser.getFloatTimeDomainData(samples);
          const rms = computeRmsLevel(samples);
          if (rms >= SILENCE_RMS_THRESHOLD) {
            heardSpeechRef.current = true;
            speechMsRef.current += dt;
            silenceStart = 0;
          } else if (heardSpeechRef.current) {
            if (!silenceStart) silenceStart = now;
            if (now - silenceStart >= SILENCE_TIMEOUT_MS) {
              recorderRef.current?.stop();
              return;
            }
          }
          rafRef.current = window.requestAnimationFrame(loop);
        };
        rafRef.current = window.requestAnimationFrame(loop);
      }

      recorder.start();
      setPhase("listening");
      announce("Listening. Speak your question, or tap Ask again to stop.");
      maxTimerRef.current = window.setTimeout(() => {
        if (recorderRef.current && recorderRef.current.state !== "inactive") {
          recorderRef.current.stop();
        }
      }, MAX_TALK_DURATION_MS);
    } catch {
      cleanupMic();
      setPhase("ready");
      const msg = "Microphone is off. Allow it in your browser and try again.";
      announce(msg);
      await speakLines([msg]);
    }
  }, [announce, cleanupMic, handleStopAndTranscribe, speakLines, stopAudio]);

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
        const trySampleFallback = () => {
          if (!sourceId.startsWith("sample_")) return false;
          const rawId = sourceId.slice("sample_".length);
          const match = SAMPLE_INPUTS.find((s) => s.id === rawId);
          if (!match) return false;
          setTitle(match.title);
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
        const sents = splitReadAlongSentences(data.text);
        setSentences(sents);
        try {
          const saved = Number(window.localStorage.getItem(`${POS_KEY_PREFIX}${sourceId}`) || "0");
          setCurrentIdx(Number.isFinite(saved) && saved >= 0 && saved < sents.length ? saved : 0);
        } catch {
          setCurrentIdx(0);
        }
        setPhase("ready");
        announce(`${data.title || "Reading page"}. ${strings.guideIntro}`);
      } catch {
        if (!active) return;
        if (sourceId.startsWith("sample_")) {
          const rawId = sourceId.slice("sample_".length);
          const match = SAMPLE_INPUTS.find((s) => s.id === rawId);
          if (match) {
            setTitle(match.title);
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
      cleanupMic();
      stopAudio();
    };
  }, [announce, cleanupMic, parsed.sourceId, stopAudio, strings.expired, strings.guideIntro]);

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

  // Keyboard shortcuts: Space = Play/Pause, A = Ask, R = Repeat, Esc = Stop
  useEffect(() => {
    const onKeyDown = (evt: KeyboardEvent) => {
      const target = evt.target as HTMLElement | null;
      const action = mapListenShortcutKey(evt.key, target?.tagName);
      if (!action) return;
      if (action === "toggle_play") {
        evt.preventDefault();
        handleTogglePlay();
      } else if (action === "ask") {
        evt.preventDefault();
        void startVoiceAsk();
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
  }, [handleRepeat, handleStop, handleTogglePlay, startVoiceAsk]);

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
  const isListening = phase === "listening";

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
          onClick={() => void startVoiceAsk()}
          aria-pressed={isListening}
          aria-label={isListening ? "Stop recording your question" : "Ask a question by voice"}
          className={`flex min-h-[120px] w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-4 border-white px-6 py-8 text-center text-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-yellow-300 ${
            isListening ? "bg-red-800" : "bg-emerald-800"
          }`}
        >
          <span className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            {isListening ? "Listening…" : phase === "thinking" ? "Thinking…" : "Ask a question"}
          </span>
          <span className="mt-2 text-lg font-medium text-emerald-100">
            {isListening ? "Tap again to stop" : "Tap and speak"}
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
