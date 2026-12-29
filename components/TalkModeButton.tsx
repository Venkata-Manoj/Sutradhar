"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  computeRmsLevel,
  MAX_EMPTY_CONVERSATION_TURNS,
  MAX_TALK_DURATION_MS,
  MIN_SPEECH_DURATION_MS,
  SILENCE_RMS_THRESHOLD,
  SILENCE_TIMEOUT_MS,
  transitionTalkState,
  type TalkState,
} from "@/lib/talk-mode";
import { isAllowedLanguageId, OUTPUT_LANGUAGES } from "@/lib/languages";
import { CloseIcon, MicIcon, PauseIcon, PlayIcon, StopIcon } from "./Icons";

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
  currentLanguageCode,
  onBargeIn,
  onStopAll,
  onTranscriptSubmit,
  onTranscriptDraft,
  onUnauthorized,
  relistenTrigger,
  disabledOffline = false,
}: {
  isThinking: boolean;
  isSpeaking: boolean;
  languageLocked: boolean;
  /** Current output language BCP-47 code (sent to /api/stt for lowConfidence check). */
  currentLanguageCode?: string;
  onBargeIn: () => void;
  onStopAll: () => void;
  onTranscriptSubmit: (transcript: string, detectedLanguageId?: string) => void;
  onTranscriptDraft?: (transcript: string, detectedLanguageId?: string) => void;
  onUnauthorized?: () => void;
  /** Incremented by parent when Bulbul playback finishes cleanly. */
  relistenTrigger: number;
  disabledOffline?: boolean;
}) {
  const [talkState, setTalkState] = useState<TalkState>("idle");
  const [level, setLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingTranscript, setPendingTranscript] = useState<string | null>(null);
  const [conversationMode, setConversationMode] = useState(false);
  // Auto-send is OFF by default and resets to OFF whenever voice mode turns off
  const [autoSend, setAutoSend] = useState(false);

  const talkStateRef = useRef<TalkState>("idle");
  const autoSendRef = useRef(false);
  const conversationModeRef = useRef(false);
  const currentLangRef = useRef(currentLanguageCode);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const maxTimerRef = useRef<number>(0);
  const elapsedBeforePauseRef = useRef<number>(0);
  const segmentStartRef = useRef<number>(0);
  const chunksRef = useRef<BlobPart[]>([]);
  const cancelledRef = useRef(false);
  const heardSpeechRef = useRef(false);
  const speechDurationMsRef = useRef(0);
  const lastFrameMsRef = useRef(0);
  const hasAnalyserRef = useRef(false);
  const emptyTurnsRef = useRef(0);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const lastRelistenRef = useRef(relistenTrigger);

  useEffect(() => {
    autoSendRef.current = autoSend;
  }, [autoSend]);

  useEffect(() => {
    conversationModeRef.current = conversationMode;
  }, [conversationMode]);

  useEffect(() => {
    currentLangRef.current = currentLanguageCode;
  }, [currentLanguageCode]);

  const setState = useCallback((next: TalkState) => {
    talkStateRef.current = next;
    setTalkState(next);
  }, []);

  const resetAutoSendOff = useCallback(() => {
    autoSendRef.current = false;
    setAutoSend(false);
  }, []);

  const clearMaxTimer = useCallback(() => {
    if (maxTimerRef.current) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = 0;
    }
  }, []);

  const cleanupMedia = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    clearMaxTimer();
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    recorderRef.current = null;
    elapsedBeforePauseRef.current = 0;
    segmentStartRef.current = 0;
    setLevel(0);
  }, [clearMaxTimer]);

  const stopRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    } else {
      cleanupMedia();
    }
  }, [cleanupMedia]);

  const armMaxDurationTimer = useCallback(() => {
    clearMaxTimer();
    segmentStartRef.current = Date.now();
    const remaining = Math.max(250, MAX_TALK_DURATION_MS - elapsedBeforePauseRef.current);
    maxTimerRef.current = window.setTimeout(() => {
      if (talkStateRef.current === "listening") {
        setState(transitionTalkState(talkStateRef.current, "MAX_DURATION"));
        stopRecording();
      }
    }, remaining);
  }, [clearMaxTimer, setState, stopRecording]);

  const cancelAll = useCallback(() => {
    cancelledRef.current = true;
    stopRecording();
    cleanupMedia();
    setErrorMsg(null);
    setPendingTranscript(null);
    setConversationMode(false);
    conversationModeRef.current = false;
    // Reset auto-send OFF when voice mode is turned off
    resetAutoSendOff();
    setState(transitionTalkState(talkStateRef.current, "CANCEL"));
    onStopAll();
  }, [cleanupMedia, onStopAll, resetAutoSendOff, setState, stopRecording]);

  const togglePause = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec) return;

    if (talkStateRef.current === "listening" && rec.state === "recording") {
      elapsedBeforePauseRef.current += Date.now() - segmentStartRef.current;
      clearMaxTimer();
      try {
        rec.pause();
      } catch {
        // Browser may not support MediaRecorder.pause
      }
      setLevel(0);
      setState(transitionTalkState(talkStateRef.current, "PAUSE"));
      return;
    }

    if (talkStateRef.current === "paused") {
      try {
        if (rec.state === "paused") rec.resume();
      } catch {
        // Ignore resume failure
      }
      lastFrameMsRef.current = Date.now();
      setState(transitionTalkState(talkStateRef.current, "RESUME"));
      armMaxDurationTimer();
    }
  }, [armMaxDurationTimer, clearMaxTimer, setState]);

  const handleNoSpeech = useCallback(
    (message = "No speech heard. Tap Hands-free conversation to try again, or type below.") => {
      emptyTurnsRef.current += 1;
      setErrorMsg(message);
      setState("error");
      if (emptyTurnsRef.current >= MAX_EMPTY_CONVERSATION_TURNS) {
        setConversationMode(false);
        conversationModeRef.current = false;
        resetAutoSendOff();
      }
    },
    [resetAutoSendOff, setState]
  );

  const startListening = useCallback(async () => {
    setErrorMsg(null);
    setPendingTranscript(null);
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setErrorMsg("Offline right now. Voice needs internet, so please type your question below.");
      setState("error");
      resetAutoSendOff();
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg("Voice is unavailable in this browser. You can still type your question below.");
      setState("error");
      resetAutoSendOff();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      cancelledRef.current = false;
      heardSpeechRef.current = false;
      speechDurationMsRef.current = 0;
      hasAnalyserRef.current = false;
      elapsedBeforePauseRef.current = 0;
      lastFrameMsRef.current = Date.now();
      setState("listening");

      // Web Audio RMS detector tracks heardSpeech + speech duration across EVERY stop path
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        const buf = new Float32Array(analyser.fftSize);
        let lastLoudMs = Date.now();
        hasAnalyserRef.current = true;

        const monitor = () => {
          if (talkStateRef.current !== "listening" && talkStateRef.current !== "paused") {
            return;
          }
          const now = Date.now();
          if (talkStateRef.current === "paused") {
            // Reset frame & silence clocks while paused so resuming never inflates speech time
            lastLoudMs = now;
            lastFrameMsRef.current = now;
            setLevel(0);
            rafRef.current = window.requestAnimationFrame(monitor);
            return;
          }
          const deltaMs = Math.min(100, Math.max(0, now - lastFrameMsRef.current));
          lastFrameMsRef.current = now;

          analyser.getFloatTimeDomainData(buf);
          const rms = computeRmsLevel(buf);
          setLevel(Math.min(1, rms * 10));

          if (rms >= SILENCE_RMS_THRESHOLD) {
            heardSpeechRef.current = true;
            speechDurationMsRef.current += deltaMs;
            lastLoudMs = now;
          } else if (
            autoSendRef.current &&
            heardSpeechRef.current &&
            now - lastLoudMs >= SILENCE_TIMEOUT_MS
          ) {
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
        const shouldAutoSend = autoSendRef.current;
        const heardSpeech = heardSpeechRef.current;
        const speechMs = speechDurationMsRef.current;
        const hadAnalyser = hasAnalyserRef.current;
        cleanupMedia();
        if (wasCancelled) {
          resetAutoSendOff();
          setState("idle");
          return;
        }
        // Reject silent / ultra-short recordings on EVERY stop path before uploading
        if (blobParts.length === 0 || (hadAnalyser && (!heardSpeech || speechMs < MIN_SPEECH_DURATION_MS))) {
          handleNoSpeech();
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
            if (currentLangRef.current) {
              form.append("currentLanguage", currentLangRef.current);
            }

            const res = await fetch("/api/stt", { method: "POST", body: form });
            if (res.status === 401) {
              onUnauthorized?.();
              throw new Error("Enter the demo access passcode to use Talk mode.");
            }
            const data = (await res.json()) as {
              transcript?: string;
              languageCode?: string;
              lowConfidence?: boolean;
              noSpeech?: boolean;
              error?: string;
            };
            if (!res.ok) {
              if (data.noSpeech) {
                handleNoSpeech(data.error || "No speech heard. Tap Retry or type your question below.");
                return;
              }
              if (res.status === 429) {
                throw new Error("Daily voice limit reached. Saved stories and typing still work.");
              }
              throw new Error(data.error || "Could not transcribe audio. Try again or type below.");
            }
            if (cancelledRef.current) return;

            const transcript = (data.transcript || "").trim();
            if (!transcript) {
              handleNoSpeech("No speech heard. Tap Talk to try again.");
              return;
            }

            // Short cross-language transcripts are likely silence hallucinations:
            // never auto-send and never switch output language.
            if (data.lowConfidence) {
              setPendingTranscript(transcript);
              setErrorMsg(null);
              setState("idle");
              return;
            }

            emptyTurnsRef.current = 0;
            setErrorMsg(null);
            const detectedLang = languageLocked ? undefined : mapBcp47ToLangId(data.languageCode);

            if (shouldAutoSend || conversationModeRef.current) {
              setState(transitionTalkState(talkStateRef.current, "TRANSCRIPT_OK"));
              onTranscriptSubmit(transcript, detectedLang);
            } else {
              // Put transcript into composer for review without auto-sending
              if (onTranscriptDraft) {
                onTranscriptDraft(transcript, detectedLang);
              } else {
                onTranscriptSubmit(transcript, detectedLang);
              }
              resetAutoSendOff();
              setState("idle");
            }
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : "Speech recognition failed.");
            setState("error");
            resetAutoSendOff();
          }
        })();
      };

      recorder.start();
      armMaxDurationTimer();
    } catch {
      cleanupMedia();
      setErrorMsg(
        "Microphone permission was denied. Allow mic access to use voice, or type your question below."
      );
      setState("error");
      resetAutoSendOff();
    }
  }, [
    armMaxDurationTimer,
    cleanupMedia,
    handleNoSpeech,
    languageLocked,
    onTranscriptDraft,
    onTranscriptSubmit,
    onUnauthorized,
    resetAutoSendOff,
    setState,
    stopRecording,
  ]);

  // Sync external thinking/speaking states and turn off Auto-send when voice mode finishes idle
  useEffect(() => {
    if (isSpeaking && (talkStateRef.current === "thinking" || talkStateRef.current === "idle")) {
      setState("speaking");
    } else if (!isSpeaking && !isThinking && talkStateRef.current === "speaking") {
      setState("idle");
      if (!conversationMode) resetAutoSendOff();
    } else if (!isThinking && !isSpeaking && talkStateRef.current === "thinking") {
      setState("idle");
      if (!conversationMode) resetAutoSendOff();
    }
  }, [conversationMode, isSpeaking, isThinking, resetAutoSendOff, setState]);

  // Conversation mode auto-relisten after answer finishes playing
  useEffect(() => {
    if (relistenTrigger !== lastRelistenRef.current) {
      lastRelistenRef.current = relistenTrigger;
      if (conversationMode && emptyTurnsRef.current < MAX_EMPTY_CONVERSATION_TURNS) {
        void startListening();
      } else if (!conversationMode) {
        resetAutoSendOff();
      }
    }
  }, [conversationMode, relistenTrigger, resetAutoSendOff, startListening]);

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
    if (talkState === "listening" || talkState === "paused") {
      setState(transitionTalkState(talkState, "STOP"));
      stopRecording();
      return;
    }
    if (talkState === "idle" || talkState === "error") {
      void startListening();
    }
  }

  function handleSendPending() {
    if (!pendingTranscript) return;
    const text = pendingTranscript;
    setPendingTranscript(null);
    setErrorMsg(null);
    // Keep the current output language; never switch from a lowConfidence turn
    setState("thinking");
    onTranscriptSubmit(text, undefined);
  }

  const isRecordingPhase = talkState === "listening" || talkState === "paused";
  const activeBusy =
    isRecordingPhase ||
    talkState === "transcribing" ||
    talkState === "thinking" ||
    talkState === "speaking" ||
    isThinking ||
    isSpeaking;

  const statusLabel =
    talkState === "listening"
      ? autoSend
        ? "Listening… auto-sends on pause"
        : "Listening… tap Send when done"
      : talkState === "paused"
        ? "Paused · tap Resume or Send"
        : talkState === "transcribing"
          ? "Transcribing…"
          : isThinking || talkState === "thinking"
            ? "Thinking…"
            : isSpeaking || talkState === "speaking"
              ? "Speaking… tap to interrupt"
              : disabledOffline
                ? "Offline · voice unavailable (typing still works)"
                : "Hands-free conversation";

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
          disabled={disabledOffline}
          onClick={handleTapTalk}
          title={disabledOffline ? "Needs internet" : undefined}
          aria-label={
            disabledOffline
              ? "Hands-free conversation needs internet"
              : isRecordingPhase
                ? autoSend
                  ? "Stop listening and send"
                  : "Stop listening and put text in box"
                : "Hands-free conversation"
          }
          className={`relative flex h-16 w-16 min-h-[64px] min-w-[64px] shrink-0 cursor-pointer items-center justify-center rounded-full text-xs font-semibold shadow-sm transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
            talkState === "listening"
              ? "bg-[#b81514] text-white"
              : talkState === "paused"
                ? "bg-[#a5460f] text-white"
                : "bg-[#4250d5] text-white hover:bg-[#3340b8]"
          }`}
        >
          <span className="flex flex-col items-center gap-0.5 leading-none">
            <MicIcon className="h-5 w-5" />
            <span className="text-[11px]">
              {disabledOffline ? "Offline" : isRecordingPhase ? (autoSend ? "Send" : "Done") : "Converse"}
            </span>
          </span>
        </button>
      </div>

      <div className="min-w-[160px] flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-[var(--ink-primary)]" role="status" aria-live="polite">
            {statusLabel}
          </span>

          {isRecordingPhase && (
            <button
              type="button"
              onClick={togglePause}
              aria-label={talkState === "paused" ? "Resume voice recording" : "Pause voice recording"}
              className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-2.5 text-[11px] font-medium text-[var(--ink-primary)] hover:border-[var(--sarvam-blue)]"
            >
              {talkState === "paused" ? (
                <>
                  <PlayIcon className="h-2.5 w-2.5" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <PauseIcon className="h-2.5 w-2.5" />
                  <span>Pause</span>
                </>
              )}
            </button>
          )}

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
          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-[#b81514] transition-all duration-75"
              style={{ width: `${Math.max(8, Math.round(level * 100))}%` }}
            />
          </div>
        )}

        {/* User-controlled Pause/Auto-send & Conversation mode checkboxes */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
            <input
              type="checkbox"
              checked={autoSend}
              onChange={(e) => {
                autoSendRef.current = e.target.checked;
                setAutoSend(e.target.checked);
              }}
              className="h-3.5 w-3.5 accent-[var(--sarvam-blue)]"
            />
            <span>Send when I stop talking</span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
            <input
              type="checkbox"
              checked={conversationMode}
              onChange={(e) => {
                emptyTurnsRef.current = 0;
                conversationModeRef.current = e.target.checked;
                setConversationMode(e.target.checked);
              }}
              className="h-3.5 w-3.5 accent-[var(--sarvam-blue)]"
            />
            <span>Conversation mode</span>
          </label>
        </div>

        {pendingTranscript && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--kumkum-border)] bg-[var(--kumkum-soft)] px-3 py-2 text-[11px] text-[var(--turmeric-deep)]"
          >
            <span className="min-w-0 flex-1">
              Unclear short clip: &ldquo;{pendingTranscript}&rdquo; (language unchanged)
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleSendPending}
                className="btn-sutra-primary cursor-pointer rounded-full px-3 py-1 text-[11px] font-medium"
              >
                Send
              </button>
              <button
                type="button"
                onClick={() => setPendingTranscript(null)}
                aria-label="Dismiss uncertain transcript"
                className="cursor-pointer rounded-full border border-[var(--border-strong)] bg-[var(--surface-panel)] px-2.5 py-1 text-[11px] text-[var(--ink-secondary)]"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--error-border)] bg-[var(--error-soft)] px-3 py-2 text-sm font-medium text-[var(--error-text)]"
          >
            <span className="min-w-0 flex-1">{errorMsg}</span>
            <div className="flex shrink-0 items-center gap-1.5">
              {!disabledOffline && (
                <button
                  type="button"
                  onClick={() => void startListening()}
                  className="min-h-[36px] cursor-pointer rounded-full border border-[var(--error-accent)] bg-[var(--surface-panel)] px-3 text-sm font-medium text-[var(--error-text)]"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss microphone error"
                onClick={() => {
                  setErrorMsg(null);
                  setState("idle");
                }}
                className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-full p-1 text-[var(--error-text)] hover:bg-[var(--surface-panel)]/50"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
