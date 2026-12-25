"use client";

import { useEffect, useRef, useState } from "react";
import { AudioWaveform } from "./AudioWaveform";
import {
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  FileDocIcon,
  GlobeIcon,
  PlayIcon,
  StopIcon,
  UploadIcon,
  VolumeIcon,
  VolumeOffIcon,
} from "./Icons";
import { getOutputLanguage, OUTPUT_LANGUAGES } from "@/lib/languages";
import { PERSONA_LIST } from "@/lib/personas-meta";
import { SAMPLE_INPUTS, type SampleInput } from "@/lib/sample-inputs";
import { buildTtsSegments, type TtsSegment } from "@/lib/tts-utils";
import type { IngestResponse, PersonaId, RoutePersonaResponse } from "@/lib/types";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const SESSION_STORAGE_KEY = "omni_session_id";

interface MetaEventPayload {
  active_persona: PersonaId;
  language: string;
  voice_preset: string;
  label: string;
  subtitle: string;
  accentColor: string;
  accentBg: string;
  accentBorder: string;
  secondaryVoicePreset?: string | null;
  ttsModel?: string;
}

interface DoneEventPayload {
  sessionId: string;
  personaId: PersonaId;
  replyText: string;
  ttftMs: number;
  totalMs: number;
}

export function OmniComposer() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playbackAbortRef = useRef<AbortController | null>(null);
  const activeObjectUrlsRef = useRef<string[]>([]);

  const [sessionId, setSessionId] = useState<string>("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [ocrLanguage, setOcrLanguage] = useState("en-IN");
  const [outputLanguageId, setOutputLanguageId] = useState("auto");
  const [overridePersona, setOverridePersona] = useState<PersonaId | "auto">("auto");
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [dragActive, setDragActive] = useState(false);
  const [sampleFlashKey, setSampleFlashKey] = useState(0);
  const [copied, setCopied] = useState(false);

  const [stage, setStage] = useState<"idle" | "ingesting" | "routing" | "reasoning">("idle");
  const [error, setError] = useState<string | null>(null);

  const [ingestResult, setIngestResult] = useState<IngestResponse | null>(null);
  const [routeResult, setRouteResult] = useState<RoutePersonaResponse | null>(null);
  const [chatMeta, setChatMeta] = useState<MetaEventPayload | null>(null);
  const [replyText, setReplyText] = useState("");
  const [chatStats, setChatStats] = useState<{ ttftMs: number; totalMs: number } | null>(null);

  const [ttsStatus, setTtsStatus] = useState<
    "idle" | "synthesizing" | "playing" | "fallback" | "done"
  >("idle");
  const [ttsProgress, setTtsProgress] = useState<{
    current: number;
    total: number;
    label?: string;
  }>({ current: 0, total: 0 });
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [ttsFirstAudioMs, setTtsFirstAudioMs] = useState<number | null>(null);
  const [activeSpeaker, setActiveSpeaker] = useState<string | null>(null);

  function loadSample(sample: SampleInput) {
    setError(null);
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setText(sample.text);
    setOcrLanguage(sample.language);
    setOutputLanguageId("auto");
    setOverridePersona("auto");
    setSampleFlashKey((k) => k + 1);
    window.setTimeout(() => {
      textareaRef.current?.focus({ preventScroll: true });
    }, 120);
  }

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) setSessionId(saved);
    } catch {
      // Ignore storage restrictions
    }

    const onLoadSample = (evt: Event) => {
      const custom = evt as CustomEvent<{ personaId?: PersonaId }>;
      const match = SAMPLE_INPUTS.find((s) => s.personaId === custom.detail?.personaId);
      if (match) loadSample(match);
    };
    window.addEventListener("omni:load-sample", onLoadSample);

    return () => {
      window.removeEventListener("omni:load-sample", onLoadSample);
      stopAudioPlayback();
    };
  }, []);

  function persistSessionId(id: string) {
    setSessionId(id);
    try {
      window.localStorage.setItem(SESSION_STORAGE_KEY, id);
    } catch {
      // Ignore storage restrictions
    }
  }

  function revokeObjectUrls() {
    for (const url of activeObjectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    activeObjectUrlsRef.current = [];
  }

  function stopAudioPlayback() {
    if (playbackAbortRef.current) {
      playbackAbortRef.current.abort();
      playbackAbortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute("src");
      audioRef.current.load();
    }
    revokeObjectUrls();
    setTtsStatus("idle");
    setTtsProgress({ current: 0, total: 0 });
    setActiveSpeaker(null);
  }

  function handleFileSelected(selected: File | null) {
    if (!selected) return;
    setError(null);

    if (selected.size > MAX_FILE_BYTES) {
      setError("File exceeds the 10 MB limit. Choose a smaller PNG, JPG, or PDF.");
      return;
    }

    const ok =
      ["image/png", "image/jpeg", "image/jpg", "application/pdf"].includes(selected.type) ||
      /\.(png|jpe?g|pdf)$/i.test(selected.name);
    if (!ok) {
      setError("Unsupported format. Upload a PNG, JPG, or PDF file.");
      return;
    }

    setFile(selected);
  }

  async function fetchSegmentAudio(
    seg: TtsSegment,
    personaId: PersonaId,
    explicitLangCode: string,
    signal: AbortSignal
  ): Promise<{ url: string; speaker: string; ttfbMs: number }> {
    // When explicit output language is chosen, use it for both voices so 2-voice debates stay aligned
    const resolvedLang =
      explicitLangCode || (seg.speakerKey === "secondary" ? "hi-IN" : undefined);

    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: seg.text,
        personaId,
        speakerKey: seg.speakerKey,
        languageCode: resolvedLang,
        codec: "mp3",
      }),
      signal,
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({ error: `TTS HTTP ${res.status}` }));
      throw new Error(errBody.error || "Voice synthesis failed.");
    }

    const speaker = res.headers.get("x-omni-speaker") || "default";
    const ttfbMs = Number(res.headers.get("x-omni-ttfb-ms") || "0");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    activeObjectUrlsRef.current.push(url);
    return { url, speaker, ttfbMs };
  }

  function playAudioUrl(url: string, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;

      const cleanup = () => {
        audio.onended = null;
        audio.onerror = null;
        signal.removeEventListener("abort", onAbort);
      };

      const onAbort = () => {
        audio.pause();
        cleanup();
        reject(new DOMException("Aborted", "AbortError"));
      };

      signal.addEventListener("abort", onAbort, { once: true });

      audio.src = url;
      audio.onended = () => {
        cleanup();
        resolve();
      };
      audio.onerror = () => {
        cleanup();
        reject(new Error("Browser failed to decode the synthesized audio clip."));
      };

      audio.play().catch((err) => {
        cleanup();
        reject(err);
      });
    });
  }

  async function speakReply(fullText: string, personaId: PersonaId, langCode: string) {
    stopAudioPlayback();
    setTtsError(null);
    setTtsFirstAudioMs(null);

    const segments = buildTtsSegments(fullText, personaId);
    if (segments.length === 0) {
      setTtsStatus("fallback");
      setTtsError("No speakable text was generated. Showing text-only response.");
      return;
    }

    const controller = new AbortController();
    playbackAbortRef.current = controller;
    setTtsProgress({ current: 0, total: segments.length });

    try {
      const overallStart = performance.now();

      for (let i = 0; i < segments.length; i++) {
        if (controller.signal.aborted) return;
        const seg = segments[i];
        setTtsStatus("synthesizing");
        setTtsProgress({ current: i + 1, total: segments.length, label: seg.label });

        const { url, speaker } = await fetchSegmentAudio(
          seg,
          personaId,
          langCode,
          controller.signal
        );
        if (controller.signal.aborted) return;

        if (i === 0) {
          setTtsFirstAudioMs(Math.round(performance.now() - overallStart));
        }

        setActiveSpeaker(speaker);
        setTtsStatus("playing");
        await playAudioUrl(url, controller.signal);
      }

      if (!controller.signal.aborted) {
        setTtsStatus("done");
        setActiveSpeaker(null);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      const msg = err instanceof Error ? err.message : "Audio playback failed.";
      setTtsStatus("fallback");
      setTtsError(`Text-only fallback active: ${msg}`);
      setActiveSpeaker(null);
    }
  }

  async function runChatStream(
    ingest: IngestResponse,
    route: RoutePersonaResponse
  ): Promise<DoneEventPayload> {
    setReplyText("");
    setChatStats(null);
    setChatMeta(null);

    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: ingest.sessionId,
        personaId: route.personaId,
        extractedText: ingest.extractedText,
        sourceType: ingest.sourceType,
        outputLanguageId,
      }),
    });

    if (!res.ok || !res.body) {
      const errBody = await res.json().catch(() => ({ error: `Chat HTTP ${res.status}` }));
      throw new Error(errBody.error || "Sarvam 105B chat failed.");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let accumulated = "";
    let donePayload: DoneEventPayload | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop() ?? "";

      for (const block of blocks) {
        let eventName = "message";
        let dataLine = "";
        for (const line of block.split(/\r?\n/)) {
          if (line.startsWith("event:")) eventName = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLine += line.slice(5).trim();
        }
        if (!dataLine) continue;

        const parsed = JSON.parse(dataLine);
        if (eventName === "meta") {
          setChatMeta(parsed as MetaEventPayload);
        } else if (eventName === "token") {
          accumulated += parsed.text ?? "";
          setReplyText(accumulated);
        } else if (eventName === "done") {
          donePayload = parsed as DoneEventPayload;
          setReplyText(donePayload.replyText);
          setChatStats({ ttftMs: donePayload.ttftMs, totalMs: donePayload.totalMs });
        } else if (eventName === "error") {
          throw new Error(parsed.error || "Streaming error.");
        }
      }
    }

    if (!donePayload) {
      return {
        sessionId: ingest.sessionId,
        personaId: route.personaId,
        replyText: accumulated.trim(),
        ttftMs: 0,
        totalMs: 0,
      };
    }
    return donePayload;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setTtsError(null);
    setCopied(false);
    stopAudioPlayback();

    if (!file && !text.trim()) {
      setError("Pick a sample above, paste text, or upload a PNG, JPG, or PDF first.");
      return;
    }

    try {
      setStage("ingesting");

      let ingestJson: IngestResponse;
      if (file) {
        const form = new FormData();
        form.append("file", file);
        form.append("language", ocrLanguage);
        if (sessionId) form.append("sessionId", sessionId);

        const res = await fetch("/api/ingest", { method: "POST", body: form });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Document ingestion failed.");
        ingestJson = data as IngestResponse;
      } else {
        const res = await fetch("/api/ingest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: text.trim(),
            sessionId: sessionId || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Text ingestion failed.");
        ingestJson = data as IngestResponse;
      }

      persistSessionId(ingestJson.sessionId);
      setIngestResult(ingestJson);

      setStage("routing");
      const routeRes = await fetch("/api/route-persona", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: ingestJson.extractedText,
          sessionId: ingestJson.sessionId,
          overridePersonaId: overridePersona === "auto" ? undefined : overridePersona,
        }),
      });
      const routeData = await routeRes.json();
      if (!routeRes.ok) throw new Error(routeData.error || "Persona routing failed.");
      const routeJson = routeData as RoutePersonaResponse;
      setRouteResult(routeJson);

      setStage("reasoning");
      const done = await runChatStream(ingestJson, routeJson);
      setStage("idle");

      if (voiceEnabled && done.replyText) {
        const explicitCode = getOutputLanguage(outputLanguageId).ttsLanguageCode;
        void speakReply(done.replyText, done.personaId, explicitCode);
      } else if (!voiceEnabled) {
        setTtsStatus("fallback");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pipeline run failed. Try again.");
      setStage("idle");
    }
  }

  async function handleCopyReply() {
    if (!replyText) return;
    try {
      await navigator.clipboard.writeText(replyText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  }

  const activeAccent = chatMeta?.accentColor ?? routeResult?.accentColor ?? "#1d4ed8";
  const activeBg = chatMeta?.accentBg ?? routeResult?.accentBg ?? "#f3f1ec";
  const activeBorder = chatMeta?.accentBorder ?? routeResult?.accentBorder ?? "#e4e1d9";
  const activeLabel = chatMeta?.label ?? routeResult?.label;
  const activeSubtitle = chatMeta?.subtitle ?? routeResult?.subtitle;
  const activePersonaId = chatMeta?.active_persona ?? routeResult?.personaId;
  const selectedOutLang = getOutputLanguage(outputLanguageId);

  const isRunning =
    stage !== "idle" || ttsStatus === "synthesizing" || ttsStatus === "playing";
  const hasOutput = Boolean(replyText || stage === "reasoning" || ingestResult || routeResult);

  // Live 4-step pipeline indicator
  const steps = [
    {
      id: "ingest",
      label: "Vision",
      state:
        stage === "ingesting"
          ? "active"
          : ingestResult
            ? "done"
            : "idle",
      stat: ingestResult ? `${ingestResult.latencyMs}ms` : "",
    },
    {
      id: "route",
      label: "Prism",
      state:
        stage === "routing"
          ? "active"
          : routeResult
            ? "done"
            : "idle",
      stat: routeResult
        ? routeResult.manualOverride
          ? "manual"
          : `${routeResult.latencyMs}ms`
        : "",
    },
    {
      id: "reason",
      label: "105B",
      state:
        stage === "reasoning"
          ? "active"
          : replyText && stage === "idle"
            ? "done"
            : "idle",
      stat: chatStats ? `${chatStats.ttftMs}ms` : "",
    },
    {
      id: "speak",
      label: "Voice",
      state:
        ttsStatus === "synthesizing" || ttsStatus === "playing"
          ? "active"
          : ttsStatus === "done"
            ? "done"
            : ttsStatus === "fallback"
              ? "muted"
              : "idle",
      stat:
        ttsFirstAudioMs !== null
          ? `${ttsFirstAudioMs}ms`
          : ttsStatus === "fallback"
            ? "text"
            : "",
    },
  ];

  return (
    <div className="space-y-6">
      <audio ref={audioRef} playsInline className="hidden" />

      {/* Main Interactive Studio Sheet */}
      <form
        onSubmit={handleSubmit}
        className="overflow-hidden rounded-[16px] bg-white shadow-[0_18px_50px_-24px_rgba(20,20,19,0.16),0_2px_8px_-2px_rgba(20,20,19,0.06)] transition-shadow duration-300"
      >
        <div className={isRunning ? "spectrum-rule-active" : "spectrum-rule"} />

        {/* Quick Sample Selector Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[#fcfbf9] px-5 py-3 sm:px-7">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            Try a ready sample:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_INPUTS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => loadSample(sample)}
                className="interactive-pill cursor-pointer rounded-full border border-[var(--border-hairline)] bg-white px-3 py-1 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
              >
                <span className="pill-inner">{sample.title}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 sm:p-7">
          {/* Active persona + Live 4-step rail + Voice toggle */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {steps.map((s, idx) => (
                <div key={s.id} className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all duration-300 ${
                      s.state === "active"
                        ? "border-transparent text-white"
                        : s.state === "done"
                          ? "border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--ink-primary)]"
                          : "border-[var(--border-hairline)] bg-white text-[var(--ink-muted)]"
                    }`}
                    style={
                      s.state === "active"
                        ? { backgroundColor: activeAccent }
                        : undefined
                    }
                  >
                    {s.state === "active" && (
                      <span className="animate-live-dot h-1.5 w-1.5 rounded-full bg-white" />
                    )}
                    {s.state === "done" && (
                      <CheckIcon className="h-3 w-3 text-emerald-700" />
                    )}
                    <span>{s.label}</span>
                    {s.stat && (
                      <span className="font-mono-data text-[10px] opacity-80">
                        {s.stat}
                      </span>
                    )}
                  </span>
                  {idx < steps.length - 1 && (
                    <span className="h-[1px] w-2.5 bg-[var(--border-strong)]" />
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !voiceEnabled;
                setVoiceEnabled(next);
                if (!next) {
                  stopAudioPlayback();
                  setTtsStatus("fallback");
                } else {
                  setTtsStatus("idle");
                }
              }}
              className={`interactive-pill cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                voiceEnabled
                  ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-white"
                  : "border-[var(--border-strong)] bg-white text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <span className="pill-inner">
                {voiceEnabled ? (
                  <VolumeIcon className="h-3.5 w-3.5" />
                ) : (
                  <VolumeOffIcon className="h-3.5 w-3.5" />
                )}
                <span>{voiceEnabled ? "Voice reply on" : "Text-only mode"}</span>
              </span>
            </button>
          </div>

          {/* Drop zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleFileSelected(e.dataTransfer.files?.[0] ?? null);
            }}
            className={`flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-dashed px-4 py-4 transition-all duration-200 ${
              dragActive
                ? "scale-[1.005] border-[var(--sarvam-blue)] bg-[#eff4ff]"
                : "border-[var(--border-strong)] bg-[var(--surface-subtle)]/70"
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(20,20,19,0.08)]">
                {file ? (
                  <FileDocIcon className="h-4 w-4 text-[var(--sarvam-blue)]" />
                ) : (
                  <UploadIcon className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0 text-sm">
                {file ? (
                  <p className="truncate font-medium text-[var(--ink-primary)]">
                    {file.name}{" "}
                    <span className="font-mono-data text-xs font-normal text-[var(--ink-muted)]">
                      ({(file.size / 1024).toFixed(0)} KB)
                    </span>
                  </p>
                ) : (
                  <>
                    <p className="font-medium text-[var(--ink-primary)]">
                      Drop a book page, bill, or PDF
                    </p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      Sarvam Vision OCR across 22 Indian languages + English · max 10 MB
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor="ocr-language">
                Document OCR language
              </label>
              <select
                id="ocr-language"
                title="Document OCR language for Sarvam Vision"
                value={ocrLanguage}
                onChange={(e) => setOcrLanguage(e.target.value)}
                className="cursor-pointer rounded-full border border-[var(--border-strong)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--ink-primary)]"
              >
                <option value="en-IN">OCR: en-IN</option>
                <option value="hi-IN">OCR: hi-IN</option>
                <option value="ta-IN">OCR: ta-IN</option>
                <option value="te-IN">OCR: te-IN</option>
                <option value="kn-IN">OCR: kn-IN</option>
                <option value="ml-IN">OCR: ml-IN</option>
                <option value="mr-IN">OCR: mr-IN</option>
                <option value="bn-IN">OCR: bn-IN</option>
                <option value="gu-IN">OCR: gu-IN</option>
                <option value="pa-IN">OCR: pa-IN</option>
                <option value="od-IN">OCR: od-IN</option>
              </select>

              <input
                ref={fileInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.pdf"
                className="hidden"
                onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="interactive-pill cursor-pointer rounded-full border border-[var(--border-strong)] bg-white px-3.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
              >
                <span className="pill-inner">{file ? "Replace" : "Choose file"}</span>
              </button>
              {file && (
                <button
                  type="button"
                  aria-label="Remove uploaded file"
                  onClick={() => {
                    setFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="cursor-pointer rounded-full p-1.5 text-[var(--ink-muted)] transition-colors hover:bg-white hover:text-[var(--ink-primary)]"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Text composer */}
          <label
            htmlFor="omni-text-input"
            className="mt-5 block text-sm font-medium text-[var(--ink-primary)]"
          >
            Or paste text directly
          </label>
          <textarea
            key={sampleFlashKey}
            ref={textareaRef}
            id="omni-text-input"
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste a book excerpt, itemized bill, Hinglish/Tanglish procrastination rant, family update, or language phrase..."
            className={`mt-2 w-full resize-y rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-4 py-3 text-[15px] leading-relaxed text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] transition-colors focus:border-[var(--sarvam-blue)] focus:bg-white focus:outline-none ${
              sampleFlashKey > 0 ? "animate-sample-flash" : ""
            }`}
          />

          {/* Explicit Output Language Selector */}
          <div className="mt-5 rounded-[12px] border border-[var(--border-hairline)] bg-[#fcfbf9] p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                <GlobeIcon className="h-3.5 w-3.5 text-[var(--sarvam-blue)]" />
                <span>Output language</span>
              </div>
              <span className="text-[11px] text-[var(--ink-muted)]">
                {outputLanguageId === "auto"
                  ? "Adapts to each persona automatically"
                  : `Replies & speaks in ${selectedOutLang.label} (${selectedOutLang.ttsLanguageCode})`}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {OUTPUT_LANGUAGES.map((lang) => {
                const active = outputLanguageId === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setOutputLanguageId(lang.id)}
                    aria-pressed={active}
                    className={`interactive-pill cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors duration-200 ${
                      active
                        ? "border-[var(--sarvam-blue)] bg-[#eff4ff] text-[var(--sarvam-blue)]"
                        : "border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    <span className="pill-inner gap-1.5">
                      <span>{lang.label}</span>
                      {lang.id !== "auto" && lang.id !== "en-IN" && (
                        <span className="text-[11px] opacity-75">{lang.nativeLabel}</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Manual persona override */}
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <span className="mr-1.5 text-xs font-medium text-[var(--ink-secondary)]">
              Routing:
            </span>
            <button
              type="button"
              onClick={() => setOverridePersona("auto")}
              className={`interactive-pill cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                overridePersona === "auto"
                  ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-white"
                  : "border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
              }`}
            >
              <span className="pill-inner">Auto via Prism</span>
            </button>
            {PERSONA_LIST.map((p) => {
              const selected = overridePersona === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setOverridePersona(p.id)}
                  className="interactive-pill cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors"
                  style={
                    selected
                      ? {
                          borderColor: p.accentColor,
                          backgroundColor: p.accentBg,
                          color: p.accentColor,
                        }
                      : {
                          borderColor: "var(--border-hairline)",
                          backgroundColor: "#ffffff",
                          color: "var(--ink-secondary)",
                        }
                  }
                >
                  <span className="pill-inner gap-1.5">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: p.accentColor }}
                    />
                    {p.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Submit bar */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-hairline)] pt-5">
            <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              {stage !== "idle" && (
                <span
                  className="animate-live-dot h-2 w-2 rounded-full"
                  style={{ backgroundColor: activeAccent }}
                />
              )}
              {stage === "ingesting" &&
                (file ? "Parsing document with Sarvam Vision…" : "Normalizing input…")}
              {stage === "routing" && "Classifying intent with Sarvam Prism…"}
              {stage === "reasoning" &&
                `Streaming response from Sarvam 105B in ${
                  outputLanguageId === "auto" ? "persona language" : selectedOutLang.label
                }…`}
              {stage === "idle" &&
                (sessionId ? (
                  <span className="font-mono-data text-[var(--ink-muted)]">
                    session {sessionId}
                  </span>
                ) : (
                  <span>Anonymous session · API keys stay server-side</span>
                ))}
            </div>

            <button
              type="submit"
              disabled={stage !== "idle"}
              className="interactive-pill cursor-pointer rounded-full px-6 py-2.5 text-sm font-medium text-white transition-all duration-200 hover:opacity-92 disabled:cursor-not-allowed disabled:opacity-55"
              style={{
                backgroundColor: routeResult ? activeAccent : "var(--ink-primary)",
              }}
            >
              <span className="pill-inner">
                <span>{stage === "idle" ? "Run pipeline" : "Running…"}</span>
                {stage === "idle" && <ArrowRightIcon className="h-4 w-4" />}
              </span>
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="animate-stage-enter mt-4 rounded-[10px] border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-900"
            >
              {error}
            </div>
          )}
        </div>
      </form>

      {/* Live Response & Diagnostics */}
      {hasOutput && (
        <div className="space-y-5">
          {(replyText || stage === "reasoning") && (
            <section
              className="animate-stage-enter rounded-[16px] border bg-white p-6 transition-colors duration-300 sm:p-7"
              style={{ borderColor: activeBorder }}
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
                <div>
                  <h3 className="text-lg font-semibold" style={{ color: activeAccent }}>
                    {activeLabel || "Active Persona"}
                    {activeSubtitle ? (
                      <span className="ml-2 font-normal text-[var(--ink-muted)]">
                        / {activeSubtitle}
                      </span>
                    ) : null}
                  </h3>
                  <p className="font-mono-data mt-1 text-xs text-[var(--ink-muted)]">
                    Sarvam 105B
                    {chatMeta ? ` · ${chatMeta.language} · ${chatMeta.voice_preset}` : ""}
                    {chatMeta?.secondaryVoicePreset ? ` + ${chatMeta.secondaryVoicePreset}` : ""}
                    {chatStats
                      ? ` · TTFT ${chatStats.ttftMs}ms · total ${chatStats.totalMs}ms`
                      : ""}
                  </p>
                </div>

                {activePersonaId && replyText && stage === "idle" && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyReply}
                      className="interactive-pill cursor-pointer rounded-full border border-[var(--border-hairline)] bg-white px-3.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                    >
                      <span className="pill-inner gap-1.5">
                        {copied ? (
                          <CheckIcon className="h-3.5 w-3.5 text-emerald-700" />
                        ) : (
                          <CopyIcon className="h-3.5 w-3.5" />
                        )}
                        <span>{copied ? "Copied" : "Copy"}</span>
                      </span>
                    </button>

                    {ttsStatus === "playing" || ttsStatus === "synthesizing" ? (
                      <button
                        type="button"
                        onClick={stopAudioPlayback}
                        className="interactive-pill cursor-pointer rounded-full border border-[var(--border-strong)] bg-white px-4 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
                      >
                        <span className="pill-inner gap-1.5">
                          <StopIcon className="h-3 w-3" />
                          <span>Stop</span>
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const explicitCode =
                            getOutputLanguage(outputLanguageId).ttsLanguageCode;
                          void speakReply(replyText, activePersonaId, explicitCode);
                        }}
                        className="interactive-pill cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium text-white hover:opacity-90"
                        style={{ backgroundColor: activeAccent }}
                      >
                        <span className="pill-inner gap-1.5">
                          <PlayIcon className="h-3 w-3" />
                          <span>Play voice</span>
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Audio player telemetry strip with live waveform */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] bg-[var(--surface-subtle)] px-4 py-2.5 text-xs text-[var(--ink-secondary)]">
                <div className="flex flex-wrap items-center gap-3">
                  <AudioWaveform
                    active={ttsStatus === "playing"}
                    synthesizing={ttsStatus === "synthesizing"}
                    color={activeAccent}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--ink-primary)]">
                      Sarvam&apos;s latest TTS model
                    </span>
                    <span className="text-[var(--border-strong)]">·</span>
                    {ttsStatus === "idle" && <span>Ready to synthesize</span>}
                    {ttsStatus === "synthesizing" && (
                      <span>
                        Synthesizing {ttsProgress.current}/{ttsProgress.total}
                        {ttsProgress.label ? ` (${ttsProgress.label})` : ""}…
                      </span>
                    )}
                    {ttsStatus === "playing" && (
                      <span className="font-medium" style={{ color: activeAccent }}>
                        Speaking {ttsProgress.current}/{ttsProgress.total}
                        {ttsProgress.label ? ` · ${ttsProgress.label}` : ""}
                        {activeSpeaker ? ` · ${activeSpeaker}` : ""}
                      </span>
                    )}
                    {ttsStatus === "done" && <span>Playback complete</span>}
                    {ttsStatus === "fallback" && (
                      <span className="font-medium text-amber-900">
                        Text-only fallback active
                      </span>
                    )}
                  </div>
                </div>

                {ttsFirstAudioMs !== null && (
                  <span className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                    first audio {ttsFirstAudioMs}ms
                  </span>
                )}
              </div>

              {ttsError && <p className="mt-2.5 text-xs text-amber-900">{ttsError}</p>}

              <div className="mt-5 max-w-[70ch] whitespace-pre-wrap text-[16px] leading-[1.7] text-[var(--ink-primary)]">
                {replyText || (
                  <span className="text-sm text-[var(--ink-muted)]">
                    Streaming first token…
                  </span>
                )}
                {stage === "reasoning" && (
                  <span
                    className="streaming-caret"
                    style={{ backgroundColor: activeAccent }}
                  />
                )}
              </div>
            </section>
          )}

          {/* Diagnostics: Extracted Source + Prism Probabilities */}
          {(ingestResult || routeResult) && (
            <div className="grid gap-5 lg:grid-cols-5">
              <section className="animate-stage-enter rounded-[14px] border border-[var(--border-hairline)] bg-white p-5 lg:col-span-3">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                  <h4 className="text-sm font-semibold text-[var(--ink-primary)]">
                    {ingestResult?.sourceType === "text"
                      ? "Normalized Input"
                      : "Sarvam Vision Extraction"}
                  </h4>
                  {ingestResult && (
                    <span className="font-mono-data text-xs text-[var(--ink-muted)]">
                      {ingestResult.sourceType} · {ingestResult.latencyMs}ms
                      {ingestResult.jobId ? ` · ${ingestResult.jobId.slice(0, 8)}` : ""}
                    </span>
                  )}
                </div>
                <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {ingestResult?.extractedText}
                </pre>
              </section>

              <section className="animate-stage-enter rounded-[14px] border border-[var(--border-hairline)] bg-white p-5 lg:col-span-2">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                  <h4 className="text-sm font-semibold text-[var(--ink-primary)]">
                    Sarvam Prism Routing
                  </h4>
                  {routeResult && (
                    <span className="font-mono-data text-xs text-[var(--ink-muted)]">
                      {routeResult.manualOverride ? "manual" : `${routeResult.latencyMs}ms`}
                    </span>
                  )}
                </div>

                {routeResult && (
                  <div className="mt-4 space-y-3">
                    {routeResult.flagged && !routeResult.manualOverride && (
                      <p className="rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                        Below 90% confidence threshold — confirm or override manually.
                      </p>
                    )}

                    {PERSONA_LIST.map((p) => {
                      const prob = routeResult.probabilities[p.id] ?? 0;
                      const isActive = routeResult.personaId === p.id;
                      return (
                        <div key={p.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span
                              className={
                                isActive
                                  ? "font-semibold text-[var(--ink-primary)]"
                                  : "text-[var(--ink-secondary)]"
                              }
                            >
                              {p.label}
                            </span>
                            <span className="font-mono-data text-[var(--ink-muted)]">
                              {(prob * 100).toFixed(1)}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                            <div
                              className="h-full origin-left rounded-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                              style={{
                                transform: `scaleX(${Math.max(prob, 0)})`,
                                backgroundColor: isActive ? p.accentColor : "#c9c4b8",
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
