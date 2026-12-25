"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  computeRmsLevel,
  MAX_EMPTY_CONVERSATION_TURNS,
  MAX_TALK_DURATION_MS,
  SILENCE_RMS_THRESHOLD,
  SILENCE_TIMEOUT_MS,
  transitionTalkState,
  type TalkState,
} from "@/lib/talk-mode";
import { isAllowedLanguageId, OUTPUT_LANGUAGES } from "@/lib/languages";
import { MicIcon, StopIcon } from "./Icons";

function mapBcp47ToLangId(code?: string): string | undefined {
  if (!code) return undefined;
  if (isAllowedLanguageId(code)) return code;
  const match = OUTPUT_LANGUAGES.find((l) => l.ttsLanguageCode === code);
  return match?.id;
}

export function TalkModeButton({
  isThinking,
  isSpeaking,
  languageLocked,
  onBargeIn,
  onStopAll,
  onTranscriptSubmit,
  onUnauthorized,
  relistenTrigger,
}: {
  isThinking: boolean;
  isSpeaking: boolean;
  languageLocked: boolean;
  onBargeIn: () => void;
  onStopAll: () => void;
  onTranscriptSubmit: (transcript: string, detectedLanguageId?: string) => void;
  onUnauthorized?: () => void;
  /** Incremented by parent when Bulbul playback finishes cleanly. */
  relistenTrigger: number;
}) {
  const [talkState, setTalkState] = useState<TalkState>("idle");
  const [level, setLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [conversationMode, setConversationMode] = useState(false);

  const talkStateRef = useRef<TalkState>("idle");
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const maxTimerRef = useRef<number>(0);
  const chunksRef = useRef<BlobPart[]>([]);
  const cancelledRef = useRef(false);
  const emptyTurnsRef = useRef(0);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const lastRelistenRef = useRef(relistenTrigger);

  const setState = useCallback((next: TalkState) => {
    talkStateRef.current = next;
    setTalkState(next);
  }, []);

  const cleanupMedia = useCallback(() => {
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
    setLevel(0);
  }, []);

  const stopRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    } else {
      cleanupMedia();
    }
  }, [cleanupMedia]);

  const cancelAll = useCallback(() => {
    cancelledRef.current = true;
    stopRecording();
    cleanupMedia();
    setErrorMsg(null);
    setState(transitionTalkState(talkStateRef.current, "CANCEL"));
    onStopAll();
  }, [cleanupMedia, onStopAll, setState, stopRecording]);

  const startListening = useCallback(async () => {
    setErrorMsg(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg("Microphone is not supported in this browser.");
      setState("error");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      cancelledRef.current = false;
      setState("listening");

      // Web Audio RMS silence detector (1.5s silence auto-stop)
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        const buf = new Float32Array(analyser.fftSize);
        let heardSpeech = false;
        let lastLoudMs = Date.now();

        const monitor = () => {
          if (talkStateRef.current !== "listening") return;
          analyser.getFloatTimeDomainData(buf);
          const rms = computeRmsLevel(buf);
          setLevel(Math.min(1, rms * 10));
          const now = Date.now();
          if (rms >= SILENCE_RMS_THRESHOLD) {
            heardSpeech = true;
            lastLoudMs = now;
          } else if (heardSpeech && now - lastLoudMs >= SILENCE_TIMEOUT_MS) {
            setState(transitionTalkState(talkStateRef.current, "SILENCE"));
            stopRecording();
            return;
          }
          rafRef.current = window.requestAnimationFrame(monitor);
        };
        rafRef.current = window.requestAnimationFrame(monitor);
      }

      const mimeType =
        typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) chunksRef.current.push(evt.data);
      };

      recorder.onstop = () => {
        const blobParts = [...chunksRef.current];
        const wasCancelled = cancelledRef.current;
        const usedMime = recorder.mimeType || "audio/webm";
        cleanupMedia();
        if (wasCancelled) {
          setState("idle");
          return;
        }
        if (blobParts.length === 0) {
          emptyTurnsRef.current += 1;
          setErrorMsg("No speech heard. Tap Talk and speak clearly.");
          setState("error");
          if (emptyTurnsRef.current >= MAX_EMPTY_CONVERSATION_TURNS) {
            setConversationMode(false);
          }
          return;
        }

        setState("transcribing");
        void (async () => {
          try {
            const form = new FormData();
            form.append("file", new Blob(blobParts, { type: usedMime }), "talk.webm");
            // Verified per docs.sarvam.ai: saaras:v4 auto-detects language with "unknown"
            form.append("languageCode", "unknown");
            form.append("mode", "transcribe");

            const res = await fetch("/api/stt", { method: "POST", body: form });
            if (res.status === 401) {
              onUnauthorized?.();
              throw new Error("Enter the demo access passcode to use Talk mode.");
            }
            const data = (await res.json()) as {
              transcript?: string;
              languageCode?: string;
              error?: string;
            };
            if (!res.ok) throw new Error(data.error || "Could not transcribe audio.");
            if (cancelledRef.current) return;

            const transcript = (data.transcript || "").trim();
            if (!transcript) {
              emptyTurnsRef.current += 1;
              setErrorMsg("No speech heard. Tap Talk to try again.");
              setState("error");
              if (emptyTurnsRef.current >= MAX_EMPTY_CONVERSATION_TURNS) {
                setConversationMode(false);
              }
              return;
            }

            emptyTurnsRef.current = 0;
            setState(transitionTalkState(talkStateRef.current, "TRANSCRIPT_OK"));
            const detectedLang = languageLocked ? undefined : mapBcp47ToLangId(data.languageCode);
            onTranscriptSubmit(transcript, detectedLang);
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : "Speech recognition failed.");
            setState("error");
          }
        })();
      };

      recorder.start();
      maxTimerRef.current = window.setTimeout(() => {
        if (talkStateRef.current === "listening") {
          setState(transitionTalkState(talkStateRef.current, "MAX_DURATION"));
          stopRecording();
        }
      }, MAX_TALK_DURATION_MS);
    } catch {
      cleanupMedia();
      setErrorMsg("Microphone access was denied. Allow mic permission and tap Talk to retry.");
      setState("error");
    }
  }, [cleanupMedia, languageLocked, onTranscriptSubmit, onUnauthorized, setState, stopRecording]);

  // Sync external thinking/speaking states cleanly
  useEffect(() => {
    if (isSpeaking && (talkStateRef.current === "thinking" || talkStateRef.current === "idle")) {
      setState("speaking");
    } else if (!isSpeaking && !isThinking && talkStateRef.current === "speaking") {
      setState("idle");
    } else if (!isThinking && !isSpeaking && talkStateRef.current === "thinking") {
      setState("idle");
    }
  }, [isSpeaking, isThinking, setState]);

  // Conversation mode auto-relisten after answer finishes playing
  useEffect(() => {
    if (relistenTrigger !== lastRelistenRef.current) {
      lastRelistenRef.current = relistenTrigger;
      if (conversationMode && emptyTurnsRef.current < MAX_EMPTY_CONVERSATION_TURNS) {
        void startListening();
      }
    }
  }, [conversationMode, relistenTrigger, startListening]);

  // Wake Lock API while conversation mode is active
  useEffect(() => {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
    };
    if (conversationMode && nav.wakeLock?.request) {
      nav.wakeLock
        .request("screen")
        .then((lock) => {
          wakeLockRef.current = lock;
        })
        .catch(() => {});
    } else if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
    return () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [conversationMode]);

  function handleTapTalk() {
    if (isSpeaking) {
      onBargeIn();
      void startListening();
      return;
    }
    if (talkState === "listening") {
      setState(transitionTalkState(talkState, "STOP"));
      stopRecording();
      return;
    }
    if (talkState === "idle" || talkState === "error") {
      void startListening();
    }
  }

  const activeBusy =
    talkState === "listening" ||
    talkState === "transcribing" ||
    talkState === "thinking" ||
    talkState === "speaking" ||
    isThinking ||
    isSpeaking;

  const statusLabel =
    talkState === "listening"
      ? "Listening… tap to send"
      : talkState === "transcribing"
        ? "Transcribing…"
        : isThinking || talkState === "thinking"
          ? "Thinking…"
          : isSpeaking || talkState === "speaking"
            ? "Speaking… tap Talk to interrupt"
            : "Hands-free Talk";

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] p-3">
      <div className="relative flex shrink-0 items-center justify-center">
        {talkState === "listening" && (
          <span
            aria-hidden="true"
            className="animate-live-dot pointer-events-none absolute inset-[-6px] rounded-full border-2 border-[#b81514]/50"
            style={{ transform: `scale(${1 + level * 0.25})` }}
          />
        )}
        <button
          type="button"
          onClick={handleTapTalk}
          aria-label={talkState === "listening" ? "Stop listening and send" : "Start hands-free Talk mode"}
          className={`relative flex h-16 w-16 cursor-pointer items-center justify-center rounded-full text-xs font-semibold shadow-sm transition-transform active:scale-95 ${
            talkState === "listening"
              ? "bg-[#b81514] text-white"
              : "bg-[#4250d5] text-white hover:bg-[#3333cc]"
          }`}
        >
          <span className="flex flex-col items-center gap-0.5 leading-none">
            <MicIcon className="h-5 w-5" />
            <span className="text-[10px]">{talkState === "listening" ? "Send" : "Talk"}</span>
          </span>
        </button>
      </div>

      <div className="min-w-[160px] flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[var(--ink-primary)]" aria-live="polite">
            {statusLabel}
          </span>
          {activeBusy && (
            <button
              type="button"
              onClick={cancelAll}
              className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-2.5 text-[11px] font-medium text-[var(--ink-primary)]"
            >
              <StopIcon className="h-2.5 w-2.5" />
              <span>Stop</span>
            </button>
          )}
        </div>

        {/* Live mic level meter while listening */}
        {talkState === "listening" && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]" aria-hidden="true">
            <div
              className="h-full rounded-full bg-[#b81514] transition-all duration-75"
              style={{ width: `${Math.max(8, Math.round(level * 100))}%` }}
            />
          </div>
        )}

        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
          <input
            type="checkbox"
            checked={conversationMode}
            onChange={(e) => {
              emptyTurnsRef.current = 0;
              setConversationMode(e.target.checked);
            }}
            className="h-3.5 w-3.5 accent-[var(--sarvam-blue)]"
          />
          <span>Conversation mode (auto-listen after reply)</span>
        </label>

        {errorMsg && (
          <p className="text-[11px] font-medium text-[var(--error-text)]">{errorMsg}</p>
        )}
      </div>
    </div>
  );
}
