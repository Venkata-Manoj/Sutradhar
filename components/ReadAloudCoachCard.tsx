"use client";

import { useEffect, useRef, useState } from "react";
import {
  alignReadAloud,
  buildCoachEncouragement,
  computeWpm,
  MAX_COACH_WORDS,
  selectCoachPassage,
  tokenizeCoachPassage,
  type CoachAlignmentResult,
  type ReadAloudAttempt,
} from "@/lib/read-aloud-coach";
import { splitReadAlongSentences } from "@/lib/read-along";
import { MIN_SPEECH_DURATION_MS, SILENCE_RMS_THRESHOLD } from "@/lib/talk-mode";
import { MicIcon, StopIcon, VolumeIcon } from "./Icons";

export function ReadAloudCoachCard({
  sourceText,
  pageLanguageCode,
  sourceTitle,
  kidMode = false,
  history = [],
  onCompleteAttempt,
  onSaveWord,
  onUnauthorized,
  onClose,
}: {
  sourceText: string;
  pageLanguageCode: string;
  sourceTitle: string;
  kidMode?: boolean;
  history?: ReadAloudAttempt[];
  onCompleteAttempt: (attempt: ReadAloudAttempt) => void;
  onSaveWord: (word: string, example: string) => void;
  onUnauthorized?: () => void;
  onClose: () => void;
}) {
  const sentences = splitReadAlongSentences(sourceText);
  const [rangeMode, setRangeMode] = useState<"whole" | "range">("whole");
  const [startIdx, setStartIdx] = useState(0);
  const [endIdx, setEndIdx] = useState(Math.min(Math.max(0, sentences.length - 1), 2));

  const [status, setStatus] = useState<"idle" | "recording" | "transcribing">("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    alignment: CoachAlignmentResult;
    transcript: string;
    wpm: number;
    durationSec: number;
  } | null>(null);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [speakingWord, setSpeakingWord] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const startedAtRef = useRef(0);
  const heardSpeechRef = useRef(false);
  const speechMsRef = useRef(0);
  const lastFrameRef = useRef(0);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const passage =
    rangeMode === "whole"
      ? selectCoachPassage(sentences, 0, Math.max(0, sentences.length - 1), MAX_COACH_WORDS)
      : selectCoachPassage(sentences, startIdx, endIdx, MAX_COACH_WORDS);
  const wordCount = tokenizeCoachPassage(passage).length;

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioCtxRef.current?.close().catch(() => {});
      audioElRef.current?.pause();
    };
  }, []);

  function cleanupAudioMonitor() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
  }

  async function startRecording() {
    setError(null);
    setResult(null);
    setSelectedWord(null);

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Microphone recording is not available in this browser.");
      return;
    }
    if (!passage.trim()) {
      setError("No readable passage selected.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      heardSpeechRef.current = false;
      speechMsRef.current = 0;
      startedAtRef.current = Date.now();
      lastFrameRef.current = Date.now();

      // Track speech RMS to reuse Phase L silence & too-short guards
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        source.connect(analyser);
        const data = new Float32Array(analyser.fftSize);
        const tick = () => {
          const now = Date.now();
          const dt = Math.min(200, now - lastFrameRef.current);
          lastFrameRef.current = now;
          analyser.getFloatTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
          const rms = Math.sqrt(sum / data.length);
          if (rms >= SILENCE_RMS_THRESHOLD) {
            heardSpeechRef.current = true;
            speechMsRef.current += dt;
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        // Fallback: allow server-side guard if AudioContext is unavailable
        heardSpeechRef.current = true;
        speechMsRef.current = MIN_SPEECH_DURATION_MS + 100;
      }

      const mimeType =
        typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const durationMs = Math.max(1, Date.now() - startedAtRef.current);
        const blob = new Blob(chunksRef.current, { type: mimeType || "audio/webm" });
        const heard = heardSpeechRef.current;
        const speechMs = speechMsRef.current;
        cleanupAudioMonitor();

        if (!heard || speechMs < MIN_SPEECH_DURATION_MS) {
          setStatus("idle");
          setError("No speech heard. Read the passage a little louder and closer to the mic.");
          return;
        }
        void submitRecording(blob, durationMs);
      };
      rec.start();
      setStatus("recording");
    } catch (err) {
      cleanupAudioMonitor();
      setStatus("idle");
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setError("Microphone access was denied. Allow mic permission in your browser and try again.");
      } else {
        setError("Could not start the microphone. Check that a mic is connected.");
      }
    }
  }

  function stopRecording() {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    } else {
      cleanupAudioMonitor();
      setStatus("idle");
    }
  }

  async function submitRecording(blob: Blob, durationMs: number) {
    setStatus("transcribing");
    setError(null);
    try {
      const form = new FormData();
      form.append("file", new File([blob], "coach.webm", { type: blob.type || "audio/webm" }));
      form.append("languageCode", pageLanguageCode || "en-IN");
      form.append("currentLanguage", pageLanguageCode || "en-IN");
      form.append("mode", "verbatim");

      const res = await fetch("/api/stt", { method: "POST", body: form });
      if (res.status === 401) {
        onUnauthorized?.();
        throw new Error("Enter the demo access passcode to use voice coaching.");
      }
      const data = (await res.json()) as { transcript?: string; error?: string; noSpeech?: boolean };
      if (!res.ok) {
        throw new Error(data.error || "Could not transcribe your reading.");
      }
      const transcript = (data.transcript || "").trim();
      if (!transcript) {
        setError("No speech heard. Try reading the passage again.");
        setStatus("idle");
        return;
      }

      const alignment = alignReadAloud(passage, transcript);
      const spokenTokens = tokenizeCoachPassage(transcript).length;
      const wpm = computeWpm(spokenTokens, durationMs);
      setResult({
        alignment,
        transcript,
        wpm,
        durationSec: Math.round(durationMs / 100) / 10,
      });
      onCompleteAttempt({
        accuracyPct: alignment.accuracyPct,
        wpm,
        date: new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check your reading.");
    } finally {
      setStatus("idle");
    }
  }

  async function speakWordSlowly(word: string) {
    setSpeakingWord(true);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: word,
          personaId: "simple_explainer",
          languageCode: pageLanguageCode || "en-IN",
          pace: 0.75,
          codec: "mp3",
        }),
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = audioElRef.current ?? new Audio();
      audioElRef.current = audio;
      audio.src = url;
      audio.onended = () => {
        URL.revokeObjectURL(url);
        setSpeakingWord(false);
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        setSpeakingWord(false);
      };
      await audio.play();
    } catch {
      setSpeakingWord(false);
    }
  }

  const recentTries = history.slice(-5);

  return (
    <section
      aria-label="Read-aloud coach"
      className="paper-card space-y-3 rounded-[14px] border border-[var(--neel-border)] bg-[var(--surface-panel)] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-[var(--ink-primary)]">
            Read it yourself
          </h4>
          <p className="text-[11px] text-[var(--ink-secondary)]">
            {sourceTitle} · max {MAX_COACH_WORDS} words · checked in {pageLanguageCode} (verbatim, no translation)
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] text-[var(--ink-secondary)]"
        >
          Close
        </button>
      </div>

      {/* Passage selector */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => setRangeMode("whole")}
          className={`cursor-pointer rounded-full border px-3 py-1 font-medium ${
            rangeMode === "whole"
              ? "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] text-[var(--neel-text)]"
              : "border-[var(--border-hairline)] text-[var(--ink-secondary)]"
          }`}
        >
          Whole page (up to {MAX_COACH_WORDS}w)
        </button>
        {sentences.length > 1 && (
          <button
            type="button"
            onClick={() => setRangeMode("range")}
            className={`cursor-pointer rounded-full border px-3 py-1 font-medium ${
              rangeMode === "range"
                ? "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] text-[var(--neel-text)]"
                : "border-[var(--border-hairline)] text-[var(--ink-secondary)]"
            }`}
          >
            Sentence range
          </button>
        )}
        {rangeMode === "range" && sentences.length > 1 && (
          <div className="flex items-center gap-1.5 text-[11px]">
            <label>
              From{" "}
              <select
                value={startIdx}
                onChange={(e) => setStartIdx(Number(e.target.value))}
                className="rounded border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-1.5 py-0.5"
              >
                {sentences.map((_, i) => (
                  <option key={i} value={i}>
                    S{i + 1}
                  </option>
                ))}
              </select>
            </label>
            <label>
              to{" "}
              <select
                value={endIdx}
                onChange={(e) => setEndIdx(Number(e.target.value))}
                className="rounded border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-1.5 py-0.5"
              >
                {sentences.map((_, i) => (
                  <option key={i} value={i}>
                    S{i + 1}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <span className="font-mono-data text-[11px] text-[var(--ink-muted)]">
          {wordCount} words
        </span>
      </div>

      {/* Passage box (plain or diff-highlighted) */}
      <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3 text-sm leading-relaxed text-[var(--ink-primary)]">
        {result ? (
          <div className="flex flex-wrap gap-x-1.5 gap-y-1.5">
            {result.alignment.words.map((w, idx) => {
              const cleanWord =
                w.text.replace(/^[^\p{L}\p{N}\p{M}]+|[^\p{L}\p{N}\p{M}]+$/gu, "") || w.text;
              if (w.status === "correct") {
                return (
                  <span key={idx} className="text-[var(--ink-primary)]">
                    {w.text}
                  </span>
                );
              }
              if (w.status === "close") {
                return (
                  <span
                    key={idx}
                    title={`Close match (heard "${w.spoken}") — counted as right`}
                    className="text-[var(--ink-primary)] underline decoration-[var(--ink-muted)] decoration-dotted underline-offset-4"
                  >
                    {w.text}
                  </span>
                );
              }
              const isSkipped = w.status === "skipped";
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setSelectedWord(cleanWord);
                    void speakWordSlowly(cleanWord);
                  }}
                  title={
                    isSkipped
                      ? "Skipped word — tap to hear slowly"
                      : `Heard "${w.spoken}" — tap to hear slowly`
                  }
                  className={`cursor-pointer rounded px-1 py-0.5 transition-colors ${
                    isSkipped
                      ? "bg-[#fef3c7] text-[#92400e] dark:bg-[#451a03] dark:text-[#fcd34d]"
                      : "text-[var(--kumkum-text)] underline decoration-[var(--kumkum-text)] decoration-wavy underline-offset-4"
                  }`}
                >
                  {w.text}
                </button>
              );
            })}
          </div>
        ) : (
          <p>{passage}</p>
        )}
      </div>

      {/* Selected marked word quick coach */}
      {selectedWord && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--neel-border)] bg-[var(--neel-soft)] px-3 py-2 text-xs">
          <div className="flex items-center gap-2">
            <VolumeIcon className="h-3.5 w-3.5 text-[var(--neel-text)]" />
            <span className="font-semibold text-[var(--ink-primary)]">{selectedWord}</span>
            <span className="text-[11px] text-[var(--ink-secondary)]">
              {speakingWord ? "Playing slowly…" : "Tap Hear slowly to repeat"}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={speakingWord}
              onClick={() => void speakWordSlowly(selectedWord)}
              className="cursor-pointer rounded-full border border-[var(--border-strong)] bg-[var(--surface-panel)] px-2.5 py-1 text-[11px] font-medium"
            >
              Hear slowly
            </button>
            <button
              type="button"
              onClick={() => onSaveWord(selectedWord, passage.slice(0, 140))}
              className="cursor-pointer rounded-full bg-[var(--sarvam-blue)] px-2.5 py-1 text-[11px] font-medium text-white"
            >
              Save word
            </button>
          </div>
        </div>
      )}

      {/* Record controls */}
      <div className="flex flex-wrap items-center gap-2">
        {status === "recording" ? (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--kumkum-text)] px-4 text-xs font-medium text-white"
          >
            <StopIcon className="h-3.5 w-3.5" />
            <span>Stop and check</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={status === "transcribing"}
            onClick={() => void startRecording()}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--sarvam-blue)] px-4 text-xs font-medium text-white disabled:opacity-55"
          >
            <MicIcon className="h-3.5 w-3.5" />
            <span>
              {status === "transcribing"
                ? "Listening carefully…"
                : result
                  ? "Try reading again"
                  : "Start reading aloud"}
            </span>
          </button>
        )}
        {result && (
          <span className="text-[11px] text-[var(--ink-muted)]">
            Dotted = close · Amber = skipped · Wavy = misread
          </span>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 rounded-[10px] border border-[var(--kumkum-border)] bg-[var(--kumkum-soft)] px-3 py-2 text-xs text-[var(--kumkum-text)]"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss coach message"
            className="cursor-pointer font-semibold"
          >
            ×
          </button>
        </div>
      )}

      {/* Results summary */}
      {result && (
        <div className="space-y-2 rounded-[10px] border border-[var(--leaf-border)] bg-[var(--leaf-soft)]/55 p-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 font-medium text-[var(--ink-primary)]">
            <span>Accuracy {result.alignment.accuracyPct}%</span>
            <span>{result.wpm} wpm</span>
            <span className="text-[var(--ink-secondary)]">
              {result.alignment.skippedCount} skipped · {result.alignment.misreadCount} misread
              {result.alignment.extraCount > 0 ? ` · ${result.alignment.extraCount} extra` : ""}
            </span>
          </div>
          <p className="font-medium text-[var(--leaf-text)]">
            {buildCoachEncouragement({
              accuracyPct: result.alignment.accuracyPct,
              practiceCount: result.alignment.practiceWords.length,
              kidMode,
            })}
          </p>
        </div>
      )}

      {/* Last 5 tries sparkline */}
      {recentTries.length > 0 && (
        <div className="flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-2.5">
          <span className="text-[11px] text-[var(--ink-secondary)]">
            Last {recentTries.length} {recentTries.length === 1 ? "try" : "tries"}
          </span>
          <div className="flex items-end gap-1.5" aria-label="Recent read-aloud accuracy">
            {recentTries.map((t, i) => (
              <div key={i} className="flex flex-col items-center gap-0.5">
                <div
                  className="w-5 rounded-t bg-[var(--sarvam-blue)]/80"
                  style={{ height: `${Math.max(8, Math.round((t.accuracyPct / 100) * 32))}px` }}
                  title={`${t.accuracyPct}% · ${t.wpm} wpm`}
                />
                <span className="font-mono-data text-[9px] text-[var(--ink-muted)]">
                  {t.accuracyPct}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
