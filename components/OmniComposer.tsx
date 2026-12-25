"use client";

import { useEffect, useRef, useState } from "react";
import { AudioWaveform } from "./AudioWaveform";
import {
  ArrowRightIcon,
  CameraIcon,
  CloseIcon,
  FileDocIcon,
  GlobeIcon,
  LockIcon,
  MicIcon,
  PauseIcon,
  PlayIcon,
  ReplayIcon,
  StopIcon,
  UnlockIcon,
  UploadIcon,
  VolumeIcon,
  VolumeOffIcon,
} from "./Icons";
import { BookQuizCard, type QuizQuestionItem } from "./BookQuizCard";
import { MessageList, type MessageItem } from "./MessageList";
import { ReadingTrail } from "./ReadingTrail";
import { TracePanel } from "./TracePanel";
import { WhatIReadPanel, findBestMatchingLineIndex } from "./WhatIReadPanel";
import {
  guessPageTitle,
  READING_TRAIL_KEY,
  upsertTrailEntry,
  type ReadingTrailEntry,
} from "@/lib/reading-trail";
import {
  AudioPlaybackController,
  type AudioPlaybackStatus,
} from "@/lib/audio-queue";
import { getOutputLanguage, OUTPUT_LANGUAGES } from "@/lib/languages";
import { PERSONA_LIST, PERSONAS_BY_ID } from "@/lib/personas-meta";
import {
  lookupCachedSampleAnswer,
  type SampleCacheBundle,
} from "@/lib/sample-cache";
import { SAMPLE_INPUTS, type SampleInput } from "@/lib/sample-inputs";
import { chunkTextForTts } from "@/lib/tts-utils";
import type {
  ConversationTurn,
  EvaluationResult,
  IngestResponse,
  PersonaId,
  PersonaThemeTokens,
  RoutingDecision,
  TurnLatencyStats,
  VisionStatus,
  VisualContext,
} from "@/lib/types";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const TARGET_UPLOAD_BYTES = 4 * 1024 * 1024; // stay safely under 4.5 MB host body limits
const MAX_IMAGE_DIM = 2000;
const SESSION_STORAGE_KEY = "omni_guide_session_id";

interface StreamMetaPayload {
  sessionId: string;
  interactionId: string;
  personaId: PersonaId;
  personaConfigVersion: string;
  label: string;
  subtitle: string;
  languageId: string;
  languageLabel: string;
  ttsLanguageCode: string;
  voicePreset: string;
  theme: PersonaThemeTokens;
  routing: RoutingDecision;
  visualContextUsed: boolean;
  visionStatus: VisionStatus;
  visionCached: boolean;
  untrustedWarning: boolean;
  model: string;
}

interface StreamDonePayload extends StreamMetaPayload {
  replyText: string;
  ttftMs: number;
  totalMs: number;
}

async function compressImageIfNeeded(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  if (typeof createImageBitmap !== "function") return file;

  try {
    const bitmap = await createImageBitmap(file);
    const maxEdge = Math.max(bitmap.width, bitmap.height);
    // Keep images already <= 2000px and <= 4 MB untouched
    if (maxEdge <= MAX_IMAGE_DIM && file.size <= TARGET_UPLOAD_BYTES) {
      bitmap.close();
      return file;
    }

    const scaleSteps = [1, 0.85, 0.7].map((factor) =>
      Math.min(1, (MAX_IMAGE_DIM * factor) / maxEdge)
    );
    const qualitySteps = [0.85, 0.74, 0.62, 0.5];
    let bestBlob: Blob | null = null;

    for (const scale of scaleSteps) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (const quality of qualitySteps) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", quality)
        );
        if (!blob) continue;
        bestBlob = blob;
        if (blob.size <= TARGET_UPLOAD_BYTES) {
          bitmap.close();
          const cleanName = file.name.replace(/\.[^.]+$/, "") + ".jpg";
          return new File([blob], cleanName, { type: "image/jpeg" });
        }
      }
    }

    bitmap.close();
    if (!bestBlob || bestBlob.size >= file.size) return file;
    const cleanName = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([bestBlob], cleanName, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

async function computeFileHash(file: File): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    return `${file.name}_${file.size}_${file.lastModified}`;
  }
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 24);
}

export function OmniComposer() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioControllerRef = useRef<AudioPlaybackController | null>(null);
  const requestAbortRef = useRef<AbortController | null>(null);
  const evalAbortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const lastPreviewUrlRef = useRef<string | null>(null);
  const lastProcessedFileHashRef = useRef<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const [sessionId, setSessionId] = useState("");
  const [question, setQuestion] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [fileHash, setFileHash] = useState<string | null>(null);
  const [ocrLanguage, setOcrLanguage] = useState("en-IN");
  const [outputLanguageId, setOutputLanguageId] = useState("en-IN");

  const [selectedPersona, setSelectedPersona] = useState<PersonaId>("expert_guide");
  const [personaLocked, setPersonaLocked] = useState(false);
  const [languageLocked, setLanguageLocked] = useState(false);
  const [autoRoutingEnabled, setAutoRoutingEnabled] = useState(true);
  const [manualOverridePending, setManualOverridePending] = useState<PersonaId | null>(null);
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);
  const pendingSampleResetRef = useRef(false);
  const sampleCacheRef = useRef<SampleCacheBundle | null>(null);

  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [dragActive, setDragActive] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [stage, setStage] = useState<"idle" | "ingesting" | "generating">("idle");
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const [lastSubmitText, setLastSubmitText] = useState("");

  const [visualContext, setVisualContext] = useState<VisualContext | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [streamingText, setStreamingText] = useState("");
  const [activeMeta, setActiveMeta] = useState<StreamMetaPayload | null>(null);
  const [lastRouting, setLastRouting] = useState<RoutingDecision | null>(null);
  const [lastStats, setLastStats] = useState<TurnLatencyStats | null>(null);
  const [lastEval, setLastEval] = useState<EvaluationResult | null>(null);
  const [apiStatus, setApiStatus] = useState<
    "idle" | "ingesting" | "generating" | "ok" | "partial_fallback" | "error"
  >("idle");

  const [ttsStatus, setTtsStatus] = useState<AudioPlaybackStatus>("idle");
  const [ttsProgress, setTtsProgress] = useState({ current: 0, total: 0 });
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [ttsFirstAudioMs, setTtsFirstAudioMs] = useState<number | null>(null);
  const [activeSpeaker, setActiveSpeaker] = useState<string | null>(null);
  const [canReplay, setCanReplay] = useState(false);
  const [needsUnlock, setNeedsUnlock] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [sttStatus, setSttStatus] = useState<"idle" | "recording" | "transcribing">("idle");
  const [sttLatencyMs, setSttLatencyMs] = useState<number | null>(null);
  const [translateLatencyMs, setTranslateLatencyMs] = useState<number | null>(null);
  const [highlightedLineIndex, setHighlightedLineIndex] = useState<number | null>(null);
  const [whatIReadOpenKey, setWhatIReadOpenKey] = useState(0);
  const [compareResults, setCompareResults] = useState<
    Array<{ personaId: PersonaId; label: string; text: string; cached: boolean; error?: string }>
  >([]);
  const [comparing, setComparing] = useState(false);
  const [guideMode, setGuideMode] = useState<"plaque" | "book">("plaque");
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestionItem[]>([]);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [activeQuizHash, setActiveQuizHash] = useState<string | null>(null);
  const [readingTrail, setReadingTrail] = useState<ReadingTrailEntry[]>([]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const sttCancelledRef = useRef(false);
  const sttChunksRef = useRef<BlobPart[]>([]);

  useEffect(() => {
    let savedId = "";
    try {
      savedId = window.localStorage.getItem(SESSION_STORAGE_KEY) || "";
      if (savedId) setSessionId(savedId);
    } catch {
      // Ignore storage restrictions
    }

    // Load localStorage Reading Trail (no DB / no login)
    try {
      const rawTrail = window.localStorage.getItem(READING_TRAIL_KEY);
      if (rawTrail) {
        const parsed = JSON.parse(rawTrail) as ReadingTrailEntry[];
        if (Array.isArray(parsed)) setReadingTrail(parsed);
      }
    } catch {
      // Ignore storage restrictions
    }

    // Load static sample cache once (zero API calls for default sample demos)
    fetch("/cache/samples.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((bundle: SampleCacheBundle | null) => {
        if (bundle && bundle.samples) sampleCacheRef.current = bundle;
      })
      .catch(() => {});

    // Check optional demo passcode status & hydrate saved server session on reload
    void (async () => {
      try {
        const unlockRes = await fetch("/api/unlock");
        if (unlockRes.ok) {
          const u = (await unlockRes.json()) as { required: boolean; unlocked: boolean };
          if (u.required && !u.unlocked) {
            setNeedsUnlock(true);
            return;
          }
        }
        if (savedId && /^sess_[a-f0-9]{32}$/.test(savedId)) {
          const sessRes = await fetch(
            `/api/session?sessionId=${encodeURIComponent(savedId)}`
          );
          if (sessRes.status === 401) {
            setNeedsUnlock(true);
            return;
          }
          if (sessRes.ok) {
            const s = (await sessRes.json()) as {
              found: boolean;
              activePersonaId?: PersonaId;
              personaLocked?: boolean;
              languageLocked?: boolean;
              autoRoutingEnabled?: boolean;
              preferredLanguageId?: string;
              activeVisualContext?: VisualContext | null;
              turns?: ConversationTurn[];
            };
            if (s.found) {
              if (s.activePersonaId) setSelectedPersona(s.activePersonaId);
              if (typeof s.personaLocked === "boolean") setPersonaLocked(s.personaLocked);
              if (typeof s.languageLocked === "boolean") setLanguageLocked(s.languageLocked);
              if (typeof s.autoRoutingEnabled === "boolean") {
                setAutoRoutingEnabled(s.autoRoutingEnabled);
              }
              if (s.preferredLanguageId) setOutputLanguageId(s.preferredLanguageId);
              if (s.activeVisualContext) {
                setVisualContext(s.activeVisualContext);
                if (
                  s.activeVisualContext.visionStatus === "ok" ||
                  s.activeVisualContext.visionStatus === "partial_ok" ||
                  s.activeVisualContext.visionStatus === "empty"
                ) {
                  lastProcessedFileHashRef.current = s.activeVisualContext.imageHash;
                }
              }
              if (Array.isArray(s.turns) && s.turns.length > 0) {
                const hydrated: MessageItem[] = s.turns.map((t) => {
                  const pMeta = PERSONAS_BY_ID[t.personaId] ?? PERSONAS_BY_ID.expert_guide;
                  const lOpt = getOutputLanguage(t.language);
                  return {
                    id: t.id,
                    interactionId: t.interactionId,
                    role: t.role,
                    text: t.text,
                    personaId: pMeta.id,
                    personaLabel: pMeta.displayName,
                    personaVersion: t.personaConfigVersion,
                    languageId: lOpt.id,
                    languageLabel: lOpt.label,
                    theme: pMeta.theme,
                    routing: t.routing,
                    visualContextUsed: t.visualContextUsed,
                    visionStatus: t.visionStatus,
                    stats: t.stats,
                    evaluation: t.evaluation ?? null,
                  };
                });
                setMessages(hydrated);
                const lastAssistant = [...s.turns].reverse().find((t) => t.role === "assistant");
                if (lastAssistant?.routing) setLastRouting(lastAssistant.routing);
                if (lastAssistant?.stats) setLastStats(lastAssistant.stats);
                if (lastAssistant?.evaluation) setLastEval(lastAssistant.evaluation);
              }
            }
          }
        }
      } catch {
        // Ignore offline hydration errors
      }
    })();

    // Create single audio playback controller bound to one <audio> element
    const controller = new AudioPlaybackController({
      player: {
        play(url: string, signal: AbortSignal) {
          return new Promise<void>((resolve, reject) => {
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
              reject(new Error("Browser failed to decode synthesized audio."));
            };
            audio.play().catch((err) => {
              cleanup();
              reject(err);
            });
          });
        },
        pause() {
          audioRef.current?.pause();
        },
        async resume() {
          if (audioRef.current) {
            await audioRef.current.play();
          }
        },
        stop() {
          if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.removeAttribute("src");
            audioRef.current.load();
          }
        },
      },
      synthesize: async (chunk, signal) => {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: chunk.text,
            personaId: chunk.personaId,
            languageCode: chunk.languageCode,
            sequence: chunk.sequence,
            codec: "mp3",
          }),
          signal,
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({ error: `TTS HTTP ${res.status}` }));
          throw new Error(errBody.error || "Voice synthesis failed.");
        }
        const speaker = res.headers.get("x-omni-speaker") || chunk.speaker;
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        return { url, speaker };
      },
      onStatus: (state) => {
        setTtsStatus(state.status);
        setTtsProgress({ current: state.currentSequence, total: state.totalChunks });
        setCanReplay(controller.canReplay());
        if (state.speaker) setActiveSpeaker(state.speaker);
        if (typeof state.firstAudioMs === "number") {
          setTtsFirstAudioMs(state.firstAudioMs);
          setLastStats((prev) =>
            prev ? { ...prev, ttsFirstAudioMs: state.firstAudioMs } : prev
          );
        }
        if (state.error) setTtsError(state.error);
        else if (state.status === "synthesizing" || state.status === "playing") {
          setTtsError(null);
        }
      },
    });
    audioControllerRef.current = controller;

    const onLoadSample = (evt: Event) => {
      const custom = evt as CustomEvent<{ personaId?: PersonaId }>;
      const match = SAMPLE_INPUTS.find((s) => s.personaId === custom.detail?.personaId);
      if (match) applySample(match);
    };
    window.addEventListener("omni:load-sample", onLoadSample);

    return () => {
      window.removeEventListener("omni:load-sample", onLoadSample);
      requestAbortRef.current?.abort();
      evalAbortRef.current?.abort();
      controller.dispose();
      if (lastPreviewUrlRef.current) URL.revokeObjectURL(lastPreviewUrlRef.current);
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

  function clearFile() {
    setSelectedFile(null);
    setFileHash(null);
    setActiveSampleId(null);
    lastProcessedFileHashRef.current = null;
    if (lastPreviewUrlRef.current) {
      URL.revokeObjectURL(lastPreviewUrlRef.current);
      lastPreviewUrlRef.current = null;
    }
    setFilePreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function clearContextOnly() {
    clearFile();
    setVisualContext(null);
    pendingSampleResetRef.current = false;
    if (sessionId) {
      await fetch("/api/ingest", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      }).catch(() => {});
    }
  }

  function resetConversation() {
    requestSeqRef.current += 1;
    requestAbortRef.current?.abort();
    evalAbortRef.current?.abort();
    audioControllerRef.current?.cancel("idle");
    clearFile();
    setVisualContext(null);
    setMessages([]);
    setStreamingText("");
    setActiveMeta(null);
    setLastRouting(null);
    setLastStats(null);
    setLastEval(null);
    setError(null);
    setWarning(null);
    setTtsError(null);
    setTtsFirstAudioMs(null);
    setStage("idle");
    setApiStatus("idle");
    const freshId = `sess_${crypto.randomUUID().slice(0, 8)}`;
    persistSessionId(freshId);
  }

  async function handleFileSelected(raw: File | null) {
    if (!raw) return;
    setError(null);
    setWarning(null);

    if (raw.size > MAX_FILE_BYTES) {
      setError("File exceeds the 10 MB upload limit. Choose a smaller PNG, JPG, WebP, or PDF.");
      return;
    }

    const ok =
      ["image/png", "image/jpeg", "image/jpg", "image/webp", "application/pdf"].includes(
        raw.type
      ) || /\.(png|jpe?g|webp|pdf)$/i.test(raw.name);
    if (!ok) {
      setError("Unsupported format. Upload a PNG, JPG, WebP, or PDF file.");
      return;
    }

    const processed = await compressImageIfNeeded(raw);
    const hash = await computeFileHash(processed);

    if (lastPreviewUrlRef.current) {
      URL.revokeObjectURL(lastPreviewUrlRef.current);
      lastPreviewUrlRef.current = null;
    }

    setSelectedFile(processed);
    setFileHash(hash);
    setActiveSampleId(null);

    if (processed.type.startsWith("image/")) {
      const url = URL.createObjectURL(processed);
      lastPreviewUrlRef.current = url;
      setFilePreviewUrl(url);
    } else {
      setFilePreviewUrl(null);
    }

    if (processed.size < raw.size) {
      setWarning(
        `Optimized image from ${(raw.size / 1024).toFixed(0)} KB to ${(processed.size / 1024).toFixed(0)} KB before Vision upload.`
      );
    }
  }

  function applySample(sample: SampleInput) {
    audioControllerRef.current?.cancel("cancelled");
    clearFile();
    setError(null);
    setWarning(null);
    setMessages([]);
    setStreamingText("");
    setActiveMeta(null);
    setLastRouting(null);
    setLastStats(null);
    setLastEval(null);
    setActiveSampleId(sample.id);
    pendingSampleResetRef.current = true;
    setQuestion(sample.defaultQuery);
    setManualOverridePending(sample.personaId);
    setSelectedPersona(sample.personaId);
    const sampleCtx: VisualContext = {
      imageHash: `sample_${sample.id}`,
      fileName: `${sample.title} (demo fixture)`,
      sourceType: "text",
      ocrText: sample.text,
      sceneSummary: `Demo plaque/card fixture: ${sample.title}`,
      visibleCues: ["Sample text fixture (not live camera/image OCR)"],
      uncertainty: [
        "This is a curated text sample fixture for demo convenience; upload a real image/PDF to run Sarvam Vision.",
      ],
      untrustedWarning: false,
      untrustedPatterns: [],
      visionStatus: "text_only",
      processedAt: new Date().toISOString(),
      latencyMs: 0,
      cached: false,
    };
    setVisualContext(sampleCtx);
    window.setTimeout(() => textareaRef.current?.focus({ preventScroll: true }), 100);
  }

  function handleSelectPersona(personaId: PersonaId) {
    setSelectedPersona(personaId);
    setManualOverridePending(personaId);
    // Cancel obsolete speech immediately when user switches persona
    audioControllerRef.current?.cancel("cancelled");
  }

  function runAsyncEvaluation(done: StreamDonePayload, userQuery: string) {
    evalAbortRef.current?.abort();
    const controller = new AbortController();
    evalAbortRef.current = controller;

    const pendingEval: EvaluationResult = {
      interactionId: done.interactionId,
      sessionId: done.sessionId,
      personaId: done.personaId,
      personaConfigVersion: done.personaConfigVersion,
      status: "pending",
      source: "prism_live",
      flagged: false,
      flags: [],
      note: "Running asynchronously after response completion…",
    };
    setLastEval(pendingEval);
    setMessages((prev) =>
      prev.map((m) =>
        m.role === "assistant" && m.interactionId === done.interactionId
          ? { ...m, evaluation: pendingEval }
          : m
      )
    );

    fetch("/api/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: done.sessionId,
        interactionId: done.interactionId,
      }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as EvaluationResult;
      })
      .then((result) => {
        if (controller.signal.aborted) return;
        setLastEval(result);
        setMessages((prev) =>
          prev.map((m) =>
            m.role === "assistant" && m.interactionId === done.interactionId
              ? { ...m, evaluation: result }
              : m
          )
        );
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        const msg = err instanceof Error ? err.message : "Eval request failed.";
        const fallback: EvaluationResult = {
          interactionId: done.interactionId,
          sessionId: done.sessionId,
          personaId: done.personaId,
          personaConfigVersion: done.personaConfigVersion,
          status: "error",
          source: "unavailable",
          flagged: false,
          flags: ["eval_unavailable"],
          note: `Prism evaluation unavailable (${msg}). No local score fabricated.`,
        };
        setLastEval(fallback);
        setMessages((prev) =>
          prev.map((m) =>
            m.role === "assistant" && m.interactionId === done.interactionId
              ? { ...m, evaluation: fallback }
              : m
          )
        );
      });
  }

  async function submitTurn(
    rawQuery: string,
    isRetry = false,
    options: { forceAutoRoute?: boolean } = {}
  ) {
    const trimmed = rawQuery.trim();
    if (!trimmed && !selectedFile && !visualContext) {
      setError("Upload an image/PDF, pick a sample, or ask a question first.");
      return;
    }

    // Cancel any previous in-flight request or obsolete audio playback
    const seq = ++requestSeqRef.current;
    requestAbortRef.current?.abort();
    const controller = new AbortController();
    requestAbortRef.current = controller;
    audioControllerRef.current?.cancel("cancelled");

    setError(null);
    setTtsError(null);
    setTtsFirstAudioMs(null);
    setCanRetry(false);
    setStreamingText("");
    setLastSubmitText(trimmed);

    let activeCtx: VisualContext | null = visualContext;
    let ingestMs: number | undefined;
    let isFirstTurnWithImage = false;
    let turnHadFallback = false;
    const effectiveOverride = options.forceAutoRoute ? null : manualOverridePending;
    if (options.forceAutoRoute && manualOverridePending) {
      setManualOverridePending(null);
    }
    const shouldResetServerHistory = pendingSampleResetRef.current;
    pendingSampleResetRef.current = false;

    // Serve pre-cached sample default first question with ZERO Sarvam API calls
    if (
      !selectedFile &&
      !isRetry &&
      activeSampleId &&
      messages.length === 0
    ) {
      const sampleMeta = SAMPLE_INPUTS.find((s) => s.id === activeSampleId);
      const isDefaultQuery =
        sampleMeta &&
        trimmed.toLowerCase() === sampleMeta.defaultQuery.trim().toLowerCase();
      if (isDefaultQuery) {
        const cachedPersona: PersonaId = effectiveOverride ?? selectedPersona;
        const cachedAnswer = lookupCachedSampleAnswer(
          sampleCacheRef.current,
          activeSampleId,
          cachedPersona,
          outputLanguageId
        );
        if (cachedAnswer) {
          const pMeta = PERSONAS_BY_ID[cachedPersona];
          const lOpt = getOutputLanguage(cachedAnswer.languageId);
          const ixId = `cache_${crypto.randomUUID().slice(0, 8)}`;
          const decision: RoutingDecision = {
            personaId: pMeta.id,
            label: pMeta.displayName,
            subtitle: pMeta.subtitle,
            version: pMeta.version,
            theme: pMeta.theme,
            source: "session_rule",
            reason: "Served from pre-cached sample bundle (0 API calls).",
            locked: personaLocked,
            switched: false,
            flagged: false,
            latencyMs: 0,
          };
          const userItem: MessageItem = {
            id: `u_${ixId}`,
            interactionId: ixId,
            role: "user",
            text: trimmed,
            personaId: pMeta.id,
            personaLabel: pMeta.displayName,
            personaVersion: pMeta.version,
            languageId: lOpt.id,
            languageLabel: lOpt.label,
            theme: pMeta.theme,
            visualContextUsed: true,
            visionStatus: "text_only",
          };
          const assistantItem: MessageItem = {
            id: `a_${ixId}`,
            interactionId: ixId,
            role: "assistant",
            text: cachedAnswer.replyText,
            personaId: pMeta.id,
            personaLabel: pMeta.displayName,
            personaVersion: pMeta.version,
            languageId: lOpt.id,
            languageLabel: lOpt.label,
            voicePreset: cachedAnswer.voicePreset,
            theme: pMeta.theme,
            routing: decision,
            visualContextUsed: true,
            visionStatus: "text_only",
            stats: { ingestMs: 0, routeMs: 0, ttftMs: 0, totalMs: 0 },
          };
          setMessages([userItem, assistantItem]);
          setLastRouting(decision);
          setLastStats({ ingestMs: 0, routeMs: 0, ttftMs: 0, totalMs: 0 });
          setActiveMeta({
            sessionId: sessionId || "cached",
            interactionId: ixId,
            personaId: pMeta.id,
            personaConfigVersion: pMeta.version,
            label: pMeta.displayName,
            subtitle: pMeta.subtitle,
            languageId: lOpt.id,
            languageLabel: lOpt.label,
            ttsLanguageCode: cachedAnswer.ttsLanguageCode,
            voicePreset: cachedAnswer.voicePreset,
            theme: pMeta.theme,
            routing: decision,
            visualContextUsed: true,
            visionStatus: "text_only",
            visionCached: true,
            untrustedWarning: false,
            model: "static-cache",
          });
          setLastEval(null);
          setQuestion("");
          setManualOverridePending(null);
          setApiStatus("ok");
          if (voiceEnabled && cachedAnswer.audioUrl) {
            const audio = audioRef.current ?? new Audio();
            audioRef.current = audio;
            audio.src = cachedAnswer.audioUrl;
            setTtsStatus("playing");
            audio.onended = () => setTtsStatus("done");
            audio.onerror = () => setTtsStatus("fallback");
            audio.play().catch(() => setTtsStatus("idle"));
          } else if (voiceEnabled) {
            const chunks = chunkTextForTts(cachedAnswer.replyText);
            void audioControllerRef.current?.start({
              chunks,
              personaId: pMeta.id,
              languageCode: cachedAnswer.ttsLanguageCode,
              speaker: cachedAnswer.voicePreset,
            });
          }
          return;
        }
      }
    }

    try {
      // Only call Vision when a NEW/CHANGED file is supplied (never re-process identical frames)
      if (selectedFile && (isRetry || fileHash !== lastProcessedFileHashRef.current)) {
        setStage("ingesting");
        setApiStatus("ingesting");
        const form = new FormData();
        form.append("file", selectedFile);
        form.append("language", ocrLanguage);
        if (sessionId) form.append("sessionId", sessionId);

        const ingestRes = await fetch("/api/ingest", {
          method: "POST",
          body: form,
          signal: controller.signal,
        });
        if (ingestRes.status === 401) {
          setNeedsUnlock(true);
          throw new Error("Enter the demo access passcode to continue.");
        }
        const ingestJson = (await ingestRes.json()) as IngestResponse & { error?: string };
        if (seq !== requestSeqRef.current) return;
        if (!ingestRes.ok) {
          throw new Error(ingestJson.error || "Image ingestion failed.");
        }

        persistSessionId(ingestJson.sessionId);
        activeCtx = ingestJson.visualContext;
        ingestMs = ingestJson.latencyMs;
        // Do NOT cache failed/timed-out attempts so subsequent retries re-run Vision
        if (
          ingestJson.visionStatus === "ok" ||
          ingestJson.visionStatus === "partial_ok" ||
          ingestJson.visionStatus === "cached" ||
          ingestJson.visionStatus === "empty"
        ) {
          lastProcessedFileHashRef.current = ingestJson.imageHash;
        }
        setVisualContext(ingestJson.visualContext);
        isFirstTurnWithImage = true;

        if (ingestJson.warning) {
          setWarning(ingestJson.warning);
        }
        if (
          ingestJson.visionStatus === "timeout" ||
          ingestJson.visionStatus === "error" ||
          ingestJson.visionStatus === "partial_ok"
        ) {
          turnHadFallback = true;
          setApiStatus("partial_fallback");
        }
      }

      const displayQuery =
        trimmed ||
        (activeCtx && activeCtx.sourceType !== "text"
          ? "Explain what is in this uploaded image."
          : "Explain this exhibit context.");

      setStage("generating");
      if (!turnHadFallback) setApiStatus("generating");

      const chatRes = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sessionId || undefined,
          userMessage: displayQuery,
          sampleId: activeSampleId ?? undefined,
          resetHistory: shouldResetServerHistory,
          overridePersonaId: effectiveOverride ?? undefined,
          personaLocked,
          languageLocked,
          autoRoutingEnabled,
          outputLanguageId,
          guideMode,
          isFirstTurnWithImage,
        }),
        signal: controller.signal,
      });

      if (seq !== requestSeqRef.current) return;
      if (chatRes.status === 401) {
        setNeedsUnlock(true);
        throw new Error("Enter the demo access passcode to continue.");
      }
      if (!chatRes.ok || !chatRes.body) {
        const errBody = await chatRes.json().catch(() => ({ error: `Chat HTTP ${chatRes.status}` }));
        throw new Error(errBody.error || "Response generation failed.");
      }

      const reader = chatRes.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";
      let metaPayload: StreamMetaPayload | null = null;
      let donePayload: StreamDonePayload | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done || seq !== requestSeqRef.current) break;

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

          let parsed: Record<string, unknown>;
          try {
            parsed = JSON.parse(dataLine) as Record<string, unknown>;
          } catch {
            continue;
          }
          if (eventName === "meta") {
            metaPayload = parsed as unknown as StreamMetaPayload;
            persistSessionId(metaPayload.sessionId);
            setActiveMeta(metaPayload);
            setLastRouting(metaPayload.routing);
            setSelectedPersona(metaPayload.personaId);
            setOutputLanguageId(metaPayload.languageId);
          } else if (eventName === "token") {
            accumulated += typeof parsed.text === "string" ? parsed.text : "";
            setStreamingText(accumulated);
          } else if (eventName === "done") {
            donePayload = parsed as unknown as StreamDonePayload;
          } else if (eventName === "error") {
            throw new Error(
              typeof parsed.error === "string" ? parsed.error : "Streaming error."
            );
          }
        }
      }

      if (seq !== requestSeqRef.current) return;
      if (!donePayload) {
        throw new Error("Stream ended before completion.");
      }

      const stats: TurnLatencyStats = {
        ingestMs: ingestMs ?? activeCtx?.latencyMs,
        routeMs: donePayload.routing.latencyMs,
        ttftMs: donePayload.ttftMs,
        totalMs: donePayload.totalMs,
      };

      const userItem: MessageItem = {
        id: `u_${donePayload.interactionId}`,
        interactionId: donePayload.interactionId,
        role: "user",
        text: displayQuery,
        personaId: donePayload.personaId,
        personaLabel: donePayload.label,
        personaVersion: donePayload.personaConfigVersion,
        languageId: donePayload.languageId,
        languageLabel: donePayload.languageLabel,
        theme: donePayload.theme,
        visualContextUsed: donePayload.visualContextUsed,
        visionStatus: donePayload.visionStatus,
      };

      const assistantItem: MessageItem = {
        id: `a_${donePayload.interactionId}`,
        interactionId: donePayload.interactionId,
        role: "assistant",
        text: donePayload.replyText,
        personaId: donePayload.personaId,
        personaLabel: donePayload.label,
        personaVersion: donePayload.personaConfigVersion,
        languageId: donePayload.languageId,
        languageLabel: donePayload.languageLabel,
        voicePreset: donePayload.voicePreset,
        theme: donePayload.theme,
        routing: donePayload.routing,
        visualContextUsed: donePayload.visualContextUsed,
        visionStatus: donePayload.visionStatus,
        stats,
      };

      setMessages((prev) => [...prev, userItem, assistantItem].slice(-24));
      setStreamingText("");
      setQuestion("");
      setManualOverridePending(null);
      setLastStats(stats);
      setLastRouting(donePayload.routing);
      setActiveMeta(donePayload);
      setSelectedPersona(donePayload.personaId);
      setOutputLanguageId(donePayload.languageId);
      setStage("idle");
      setApiStatus(
        donePayload.visionStatus === "timeout" ||
          donePayload.visionStatus === "error" ||
          donePayload.visionStatus === "partial_ok"
          ? "partial_fallback"
          : "ok"
      );

      // 1. Trigger asynchronous Prism evaluation OUTSIDE the blocking path
      runAsyncEvaluation(donePayload, displayQuery);

      // Save Book Page scans to localStorage Reading Trail
      if (guideMode === "book" && activeCtx?.ocrText?.trim()) {
        saveToTrail({
          id: `rt_${activeCtx.imageHash.slice(0, 12)}`,
          imageHash: activeCtx.imageHash,
          titleGuess: guessPageTitle(activeCtx.ocrText, activeCtx.fileName || "Scanned page"),
          ocrText: activeCtx.ocrText.slice(0, 4_000),
          languageId: donePayload.languageId,
          createdAt: new Date().toISOString(),
        });
      }

      // 2. Start Bulbul (bulbul:v4-pro) playback strictly at the completed response boundary
      if (voiceEnabled && donePayload.replyText) {
        const chunks = chunkTextForTts(donePayload.replyText);
        void audioControllerRef.current?.start({
          chunks,
          personaId: donePayload.personaId,
          languageCode: donePayload.ttsLanguageCode,
          speaker: donePayload.voicePreset,
        });
      } else {
        setTtsStatus("idle");
      }

      // Only auto-scroll when the user is already near the bottom of the page
      window.setTimeout(() => {
        const distFromBottom =
          document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
        if (distFromBottom < 320) {
          messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      }, 60);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      if (err instanceof DOMException && err.name === "AbortError") return;
      const msg = err instanceof Error ? err.message : "Pipeline request failed.";
      setError(msg);
      setCanRetry(true);
      setStage("idle");
      setApiStatus("error");
    }
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    await submitTurn(question);
  }

  async function handleCopy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      // Clipboard blocked
    }
  }

  function handleSpeakMessage(item: MessageItem) {
    const lang = getOutputLanguage(item.languageId);
    const chunks = chunkTextForTts(item.text);
    void audioControllerRef.current?.start({
      chunks,
      personaId: item.personaId,
      languageCode: lang.ttsLanguageCode,
      speaker: item.voicePreset || "ashok_hi_news",
    });
  }

  const activeTheme =
    activeMeta?.theme ?? PERSONAS_BY_ID[selectedPersona].theme;
  const activePersonaMeta = PERSONAS_BY_ID[selectedPersona];
  const isBusy = stage !== "idle";
  const selectedLangOption = getOutputLanguage(outputLanguageId);

  function cleanupRecorder() {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    sttChunksRef.current = [];
  }

  function cancelRecording() {
    sttCancelledRef.current = true;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    } else {
      cleanupRecorder();
    }
    setSttStatus("idle");
  }

  async function toggleMicRecording() {
    setError(null);
    if (sttStatus === "recording") {
      const rec = mediaRecorderRef.current;
      if (rec && rec.state !== "inactive") rec.stop();
      return;
    }
    if (sttStatus === "transcribing") return;

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Voice recording is not supported in this browser.");
      return;
    }

    try {
      audioControllerRef.current?.cancel("cancelled");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      sttChunksRef.current = [];
      sttCancelledRef.current = false;

      const mimeType =
        typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) sttChunksRef.current.push(evt.data);
      };

      recorder.onstop = () => {
        const chunks = [...sttChunksRef.current];
        const cancelled = sttCancelledRef.current;
        const usedMime = recorder.mimeType || "audio/webm";
        cleanupRecorder();
        if (cancelled || chunks.length === 0) {
          setSttStatus("idle");
          return;
        }

        setSttStatus("transcribing");
        void (async () => {
          try {
            const blob = new Blob(chunks, { type: usedMime });
            const form = new FormData();
            form.append("file", blob, "question.webm");
            const langOpt = getOutputLanguage(outputLanguageId);
            form.append("languageCode", langOpt.ttsLanguageCode);
            form.append("mode", outputLanguageId === "hinglish" ? "codemix" : "transcribe");

            const res = await fetch("/api/stt", { method: "POST", body: form });
            if (res.status === 401) {
              setNeedsUnlock(true);
              throw new Error("Enter the demo access passcode to use voice input.");
            }
            const data = (await res.json()) as {
              transcript?: string;
              latencyMs?: number;
              error?: string;
            };
            if (!res.ok) throw new Error(data.error || "Transcription failed.");
            if (typeof data.latencyMs === "number") setSttLatencyMs(data.latencyMs);
            if (data.transcript) {
              setQuestion((prev) => (prev.trim() ? `${prev.trim()} ${data.transcript}` : data.transcript || ""));
              textareaRef.current?.focus({ preventScroll: true });
            } else {
              setWarning("Saaras heard no clear speech. Try speaking closer to the mic.");
            }
          } catch (err) {
            setError(err instanceof Error ? err.message : "Voice transcription failed.");
          } finally {
            setSttStatus("idle");
          }
        })();
      };

      recorder.start();
      setSttStatus("recording");
    } catch {
      cleanupRecorder();
      setSttStatus("idle");
      setError("Microphone access was denied or unavailable.");
    }
  }

  function saveToTrail(entry: ReadingTrailEntry) {
    setReadingTrail((prev) => {
      const next = upsertTrailEntry(prev, entry);
      try {
        window.localStorage.setItem(READING_TRAIL_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
      return next;
    });
  }

  function handleClearTrail() {
    setReadingTrail([]);
    try {
      window.localStorage.removeItem(READING_TRAIL_KEY);
    } catch {
      // Ignore storage restrictions
    }
  }

  async function handleStartQuiz(options?: { savedPageText?: string; hash?: string; languageId?: string }) {
    const targetHash = options?.hash ?? visualContext?.imageHash ?? null;
    const targetLang = options?.languageId ?? outputLanguageId;
    setActiveQuizHash(targetHash);
    setQuizError(null);
    setQuizQuestions([]);
    setQuizLoading(true);
    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sessionId || undefined,
          languageId: targetLang,
          savedPageText: options?.savedPageText,
        }),
      });
      if (res.status === 401) {
        setNeedsUnlock(true);
        throw new Error("Enter the demo access passcode to run a quiz.");
      }
      const data = (await res.json()) as { questions?: QuizQuestionItem[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not generate quiz.");
      setQuizQuestions(data.questions || []);
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : "Could not generate quiz.");
    } finally {
      setQuizLoading(false);
    }
  }

  function handleQuizComplete(score: number, total: number) {
    if (!activeQuizHash) return;
    setReadingTrail((prev) => {
      const next = prev.map((e) =>
        e.imageHash === activeQuizHash
          ? { ...e, quizScore: { score, total }, lastReviewedAt: new Date().toISOString() }
          : e
      );
      try {
        window.localStorage.setItem(READING_TRAIL_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
      return next;
    });
  }

  function handleHighlightSentence(sentence: string) {
    if (!visualContext?.ocrText) return;
    const idx = findBestMatchingLineIndex(visualContext.ocrText, sentence);
    setHighlightedLineIndex(idx);
    setWhatIReadOpenKey((k) => k + 1);
  }

  async function handleCompareAll3() {
    const query =
      question.trim() ||
      lastSubmitText.trim() ||
      (visualContext?.sourceType !== "text" && visualContext
        ? "Explain what is in this uploaded item."
        : "");
    if (!query && !visualContext) {
      setError("Pick a sample, upload a plaque/document, or type a question first.");
      return;
    }

    setError(null);
    setComparing(true);
    setCompareResults(
      PERSONA_LIST.map((p) => ({
        personaId: p.id,
        label: p.displayName,
        text: "",
        cached: false,
      }))
    );

    const effectiveQuery = query || "Explain this plaque.";
    await Promise.all(
      PERSONA_LIST.map(async (p) => {
        // 1. Reuse static sample cache whenever possible (0 API calls)
        if (activeSampleId) {
          const sampleMeta = SAMPLE_INPUTS.find((s) => s.id === activeSampleId);
          const isDefault =
            sampleMeta &&
            effectiveQuery.trim().toLowerCase() === sampleMeta.defaultQuery.trim().toLowerCase();
          if (isDefault) {
            const hit = lookupCachedSampleAnswer(
              sampleCacheRef.current,
              activeSampleId,
              p.id,
              outputLanguageId
            );
            if (hit) {
              setCompareResults((prev) =>
                prev.map((item) =>
                  item.personaId === p.id
                    ? { ...item, text: hit.replyText, cached: true }
                    : item
                )
              );
              return;
            }
          }
        }

        // 2. Otherwise make one live call per persona (at most 3 calls total)
        try {
          const res = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sessionId: sessionId || undefined,
              userMessage: effectiveQuery,
              sampleId: activeSampleId ?? undefined,
              overridePersonaId: p.id,
              personaLocked: true,
              languageLocked: true,
              outputLanguageId,
            }),
          });
          if (res.status === 401) {
            setNeedsUnlock(true);
            throw new Error("Enter the demo passcode first.");
          }
          if (!res.ok || !res.body) {
            const errJson = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
            throw new Error(errJson.error || "Request failed.");
          }
          const text = await res.text();
          let reply = "";
          for (const block of text.split("\n\n")) {
            let ev = "";
            let dataLine = "";
            for (const line of block.split(/\r?\n/)) {
              if (line.startsWith("event:")) ev = line.slice(6).trim();
              else if (line.startsWith("data:")) dataLine += line.slice(5).trim();
            }
            if (ev === "done" && dataLine) {
              try {
                const d = JSON.parse(dataLine) as { replyText?: string };
                reply = d.replyText || "";
              } catch {
                // ignore
              }
            }
          }
          setCompareResults((prev) =>
            prev.map((item) =>
              item.personaId === p.id ? { ...item, text: reply, cached: false } : item
            )
          );
        } catch (err) {
          setCompareResults((prev) =>
            prev.map((item) =>
              item.personaId === p.id
                ? {
                    ...item,
                    error: err instanceof Error ? err.message : "Could not generate answer.",
                  }
                : item
            )
          );
        }
      })
    );
    setComparing(false);
  }

  async function handleUnlockSubmit(e: React.FormEvent) {
    e.preventDefault();
    setUnlockError(null);
    const res = await fetch("/api/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode: passcodeInput.trim() }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Invalid passcode." }));
      setUnlockError(data.error || "Invalid passcode.");
      return;
    }
    setNeedsUnlock(false);
    setPasscodeInput("");
    setError(null);
  }

  return (
    <div className="space-y-5">
      <audio ref={audioRef} playsInline className="hidden" />

      {needsUnlock && (
        <form
          onSubmit={handleUnlockSubmit}
          className="flex flex-wrap items-end gap-3 rounded-[14px] border border-[var(--border-strong)] bg-white p-4"
        >
          <div className="min-w-[200px] flex-1">
            <label
              htmlFor="demo-passcode"
              className="block text-xs font-semibold text-[var(--ink-primary)]"
            >
              Demo access passcode required
            </label>
            <input
              id="demo-passcode"
              type="password"
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder="Enter passcode"
              className="mt-1.5 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-base text-[var(--ink-primary)] sm:text-sm"
            />
            {unlockError && (
              <p className="mt-1 text-xs text-rose-800">{unlockError}</p>
            )}
          </div>
          <button
            type="submit"
            className="min-h-[42px] cursor-pointer rounded-full bg-[var(--ink-primary)] px-5 py-2 text-xs font-medium text-white hover:opacity-90"
          >
            Unlock
          </button>
        </form>
      )}

      {/* Greeting chip that adapts to the selected language in its own script */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink-primary)]"
          aria-live="polite"
        >
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full bg-[var(--turmeric)]"
          />
          <span lang={selectedLangOption.id === "hinglish" ? "hi" : selectedLangOption.id}>
            {selectedLangOption.greeting}
          </span>
          <span className="text-[var(--ink-muted)]">
            · Ready in {selectedLangOption.label}
          </span>
        </span>
      </div>

      {/* Main Studio Card: soft paper surface, persona changes allowlisted tokens only */}
      <form
        onSubmit={handleFormSubmit}
        className="paper-card overflow-hidden rounded-[16px] border transition-colors duration-200"
        style={{ borderColor: activeTheme.accentBorder }}
      >
        <div
          className="h-[3px] transition-colors duration-300"
          style={{ backgroundColor: activeTheme.accentColor }}
        />

        {/* Mode switch: Plaque / Sign vs Book Page */}
        <div
          role="tablist"
          aria-label="Guide mode"
          className="flex flex-wrap items-center gap-2 border-b border-[var(--border-hairline)] bg-[var(--surface-panel)] px-4 py-2.5 sm:px-6"
        >
          <button
            type="button"
            role="tab"
            aria-selected={guideMode === "plaque"}
            onClick={() => setGuideMode("plaque")}
            className={`min-h-[38px] cursor-pointer rounded-full border px-4 py-1 text-xs font-medium transition-colors sm:min-h-[32px] ${
              guideMode === "plaque"
                ? "border-[#2B3A8C] bg-[#2B3A8C] text-[#FBF7EE]"
                : "border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)]"
            }`}
          >
            Plaque / Sign
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={guideMode === "book"}
            onClick={() => setGuideMode("book")}
            className={`min-h-[38px] cursor-pointer rounded-full border px-4 py-1 text-xs font-medium transition-colors sm:min-h-[32px] ${
              guideMode === "book"
                ? "border-[#2B3A8C] bg-[#2B3A8C] text-[#FBF7EE]"
                : "border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)]"
            }`}
          >
            Book Page
          </button>
          {guideMode === "book" && (
            <span className="text-xs text-[var(--ink-muted)]">
              Adds recall quiz and saves your reading trail in this browser.
            </span>
          )}
        </div>

        {/* Sample presets + New Session */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)]/55 px-4 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-[var(--ink-secondary)]">
              Samples:
            </span>
            {SAMPLE_INPUTS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => applySample(s)}
                className="min-h-[38px] cursor-pointer rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-3.5 py-1 text-xs font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--sarvam-blue)] active:scale-[0.98] sm:min-h-[32px]"
              >
                {s.title}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !voiceEnabled;
                setVoiceEnabled(next);
                if (!next) {
                  audioControllerRef.current?.cancel("fallback");
                }
              }}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                voiceEnabled
                  ? "border-[#2B3A8C] bg-[#2B3A8C] text-[#FBF7EE]"
                  : "border-[var(--border-strong)] bg-[var(--surface-panel)] text-[var(--ink-secondary)]"
              }`}
            >
              {voiceEnabled ? (
                <VolumeIcon className="h-3.5 w-3.5" />
              ) : (
                <VolumeOffIcon className="h-3.5 w-3.5" />
              )}
              <span>{voiceEnabled ? "Voice on" : "Text only"}</span>
            </button>

            {(messages.length > 0 || visualContext) && (
              <button
                type="button"
                onClick={resetConversation}
                className="cursor-pointer rounded-full border border-[var(--border-hairline)] bg-white px-3 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
              >
                New session
              </button>
            )}
          </div>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          {/* Active Persona Indicator + Routing Mode */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                data-persona={activePersonaMeta.id}
                className="persona-bubble persona-text inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition-colors duration-300"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: activeTheme.accentColor }}
                />
                <span>{activePersonaMeta.displayName}</span>
                {activePersonaMeta.nativeName && (
                  <span lang="hi" className="text-[11px] font-medium opacity-80">
                    {activePersonaMeta.nativeName}
                  </span>
                )}
                <span className="font-mono-data text-[10px] opacity-75">
                  v{activePersonaMeta.version}
                </span>
              </span>
              <span className="text-xs text-[var(--ink-secondary)]">
                {lastRouting
                  ? `${lastRouting.source.replace(/_/g, " ")} · ${lastRouting.reason}`
                  : "Upload an exhibit image or pick a demo fixture to begin."}
              </span>
            </div>

            <details className="w-full sm:w-auto">
              <summary className="cursor-pointer list-none rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]">
                Advanced
              </summary>
              <div className="mt-2 flex flex-wrap gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] p-3">
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setPersonaLocked((v) => !v)}
                    aria-pressed={personaLocked}
                    title="Keep the selected style even if you ask for a different one."
                    className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      personaLocked
                        ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-white"
                        : "border-[var(--border-strong)] bg-white text-[var(--ink-secondary)]"
                    }`}
                  >
                    {personaLocked ? (
                      <LockIcon className="h-3.5 w-3.5" />
                    ) : (
                      <UnlockIcon className="h-3.5 w-3.5" />
                    )}
                    <span>{personaLocked ? "Persona locked" : "Lock persona"}</span>
                  </button>
                  <p className="max-w-[20ch] text-[10px] text-[var(--ink-muted)]">
                    Keeps your chosen style fixed on every reply.
                  </p>
                </div>

                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setLanguageLocked((v) => !v)}
                    aria-pressed={languageLocked}
                    title="Stop the reply language from changing when you mention another language."
                    className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      languageLocked
                        ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-white"
                        : "border-[var(--border-strong)] bg-white text-[var(--ink-secondary)]"
                    }`}
                  >
                    {languageLocked ? (
                      <LockIcon className="h-3.5 w-3.5" />
                    ) : (
                      <UnlockIcon className="h-3.5 w-3.5" />
                    )}
                    <span>{languageLocked ? "Lang locked" : "Lock lang"}</span>
                  </button>
                  <p className="max-w-[20ch] text-[10px] text-[var(--ink-muted)]">
                    Stops the output language from switching automatically.
                  </p>
                </div>

                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setAutoRoutingEnabled((v) => !v)}
                    aria-pressed={autoRoutingEnabled}
                    title="Let Prism suggest a better style when your question fits one."
                    className={`min-h-[36px] cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      autoRoutingEnabled
                        ? "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] text-[var(--neel-text)]"
                        : "border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-muted)]"
                    }`}
                  >
                    Auto-route: {autoRoutingEnabled ? "On" : "Off"}
                  </button>
                  <p className="max-w-[22ch] text-[10px] text-[var(--ink-muted)]">
                    Lets Prism pick a style when your intent changes.
                  </p>
                </div>
              </div>
            </details>
          </div>

          {/* Image Upload & Preview Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              void handleFileSelected(e.dataTransfer.files?.[0] ?? null);
            }}
            className={`flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-dashed px-4 py-3.5 transition-colors ${
              dragActive
                ? "border-[var(--sarvam-blue)] bg-[var(--neel-soft)]"
                : "border-[var(--border-strong)] bg-[var(--surface-subtle)]/60"
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              {filePreviewUrl ? (
                <img
                  src={filePreviewUrl}
                  alt={selectedFile?.name || "Uploaded exhibit preview"}
                  width={56}
                  height={56}
                  className="h-14 w-14 shrink-0 rounded-[8px] border border-[var(--border-hairline)] object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(20,20,19,0.08)]">
                  {selectedFile ? (
                    <FileDocIcon className="h-4 w-4 text-[var(--sarvam-blue)]" />
                  ) : (
                    <UploadIcon className="h-4 w-4" />
                  )}
                </div>
              )}

              <div className="min-w-0 text-sm">
                {selectedFile ? (
                  <>
                    <p className="truncate font-medium text-[var(--ink-primary)]">
                      {selectedFile.name}{" "}
                      <span className="font-mono-data text-xs font-normal text-[var(--ink-muted)]">
                        ({(selectedFile.size / 1024).toFixed(0)} KB)
                      </span>
                    </p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {fileHash && fileHash === lastProcessedFileHashRef.current
                        ? "Cached. Follow-ups reuse this context without re-calling Vision."
                        : "Ready for on-demand Sarvam Vision reading."}
                    </p>
                  </>
                ) : visualContext ? (
                  <>
                    <p className="truncate font-medium text-[var(--ink-primary)]">
                      {visualContext.fileName || "Active context"}
                    </p>
                    <p className="truncate text-xs text-[var(--ink-muted)]">
                      {visualContext.sceneSummary}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-medium text-[var(--ink-primary)]">
                      Upload an exhibit photo, plaque, or document
                    </p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      PNG, JPG, WebP, or PDF · max 10 MB · processed once per unique file
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="ocr-language">
                OCR language
              </label>
              <select
                id="ocr-language"
                aria-label="Document OCR language"
                value={ocrLanguage}
                onChange={(e) => setOcrLanguage(e.target.value)}
                className="min-h-[40px] cursor-pointer rounded-full border border-[var(--border-strong)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] sm:min-h-[34px]"
              >
                {OUTPUT_LANGUAGES.filter((l) => l.id !== "hinglish").map((l) => (
                  <option key={l.id} value={l.ttsLanguageCode}>
                    OCR: {l.ttsLanguageCode}
                  </option>
                ))}
              </select>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                aria-label="Upload image or PDF file"
                onChange={(e) => void handleFileSelected(e.target.files?.[0] ?? null)}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                aria-label="Capture photo using camera"
                onChange={(e) => void handleFileSelected(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                aria-label="Use camera to scan plaque or page"
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white px-3.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] sm:min-h-[34px]"
              >
                <CameraIcon className="h-3.5 w-3.5" />
                <span>Use camera</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label={selectedFile ? "Replace uploaded file" : "Choose image or PDF file"}
                className="min-h-[40px] cursor-pointer rounded-full border border-[var(--border-strong)] bg-white px-3.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] sm:min-h-[34px]"
              >
                {selectedFile ? "Replace" : "Choose file"}
              </button>
              {visualContext && !selectedFile && (
                <button
                  type="button"
                  onClick={() => void clearContextOnly()}
                  className="min-h-[38px] cursor-pointer rounded-full border border-[var(--border-hairline)] bg-white px-3 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] sm:min-h-[32px]"
                >
                  Clear context
                </button>
              )}
              {selectedFile && (
                <button
                  type="button"
                  aria-label="Remove uploaded file"
                  onClick={clearFile}
                  className="cursor-pointer rounded-full p-1.5 text-[var(--ink-muted)] hover:bg-white hover:text-[var(--ink-primary)]"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Persona Selector (3 versioned Sutradhar voices) */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-medium text-[var(--ink-secondary)]">
              Voice:
            </span>
            {PERSONA_LIST.map((p) => {
              const active = selectedPersona === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectPersona(p.id)}
                  data-persona={active ? p.id : undefined}
                  className={`inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-[14px] border px-3.5 py-1.5 text-left text-xs transition-colors duration-150 active:scale-[0.98] ${
                    active
                      ? "persona-bubble persona-text font-semibold"
                      : "border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: p.theme.accentColor }}
                  />
                  <span className="flex flex-col leading-tight">
                    <span className="flex items-baseline gap-1.5">
                      <span className="font-semibold">{p.displayName}</span>
                      <span className="text-[10px] font-normal opacity-80">
                        · {p.subtitle}
                      </span>
                    </span>
                    {p.nativeName && (
                      <span lang="hi" className="text-[10px] font-normal opacity-75">
                        {p.nativeName}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Language Selector (only configured & live-verified languages) */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3.5 py-2.5">
            <span className="mr-1.5 inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              <GlobeIcon className="h-3.5 w-3.5 text-[var(--sarvam-blue)]" />
              Language:
            </span>
            {OUTPUT_LANGUAGES.map((lang) => {
              const active = outputLanguageId === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setOutputLanguageId(lang.id);
                    audioControllerRef.current?.cancel("cancelled");
                  }}
                  className={`min-h-[38px] cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-150 active:scale-[0.98] sm:min-h-[32px] ${
                    active
                      ? "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] text-[var(--neel-text)]"
                      : "border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {lang.label}
                  {lang.id !== "en-IN" ? (
                    <span className="ml-1 opacity-75">{lang.nativeLabel}</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Conversation Prompt Input + Saaras Voice Input */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="guide-question" className="block text-sm font-medium text-[var(--ink-primary)]">
                Ask a question or switch style mid-conversation
              </label>
              <div className="flex items-center gap-1.5">
                {sttStatus === "recording" && (
                  <button
                    type="button"
                    onClick={cancelRecording}
                    className="min-h-[36px] cursor-pointer rounded-full border border-[var(--border-strong)] bg-white px-3 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void toggleMicRecording()}
                  disabled={sttStatus === "transcribing" || isBusy}
                  aria-label={
                    sttStatus === "recording"
                      ? "Stop recording question"
                      : "Record question with Saaras voice input"
                  }
                  className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-55 ${
                    sttStatus === "recording"
                      ? "border-rose-600 bg-rose-600 text-white"
                      : "border-[var(--border-strong)] bg-white text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
                  }`}
                >
                  <MicIcon className="h-3.5 w-3.5" />
                  <span>
                    {sttStatus === "recording"
                      ? "Recording... Stop"
                      : sttStatus === "transcribing"
                        ? "Transcribing..."
                        : "Voice input"}
                  </span>
                </button>
              </div>
            </div>
            <textarea
              ref={textareaRef}
              id="guide-question"
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !isBusy) {
                  e.preventDefault();
                  void submitTurn(question);
                }
              }}
              placeholder='Ask about this exhibit, or say "Explain more simply in Telugu."'
              className="mt-2 w-full resize-y rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-4 py-3 text-base leading-relaxed text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--sarvam-blue)] focus:bg-white focus:outline-none sm:text-[15px]"
            />
            <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
              Press Enter to send, Shift+Enter for a new line.
            </p>
          </div>

          {/* Audio Status & Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] bg-[var(--surface-subtle)] px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <AudioWaveform
                active={ttsStatus === "playing"}
                synthesizing={ttsStatus === "synthesizing"}
                color={activeTheme.accentColor}
              />
              <span className="font-medium text-[var(--ink-primary)]">
                {ttsStatus === "idle" && "Audio ready (switches only between responses)"}
                {ttsStatus === "synthesizing" &&
                  `Synthesizing chunk ${ttsProgress.current}/${ttsProgress.total}…`}
                {ttsStatus === "playing" &&
                  `Playing ${ttsProgress.current}/${ttsProgress.total}${activeSpeaker ? ` · ${activeSpeaker}` : ""}`}
                {ttsStatus === "paused" && "Playback paused"}
                {ttsStatus === "done" && "Playback complete"}
                {ttsStatus === "cancelled" && "Playback stopped"}
                {ttsStatus === "fallback" && "Text-only fallback active"}
              </span>
              {ttsFirstAudioMs !== null && (
                <span className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                  first audio {ttsFirstAudioMs}ms
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {ttsStatus === "playing" && (
                <button
                  type="button"
                  onClick={() => audioControllerRef.current?.pause()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-strong)] bg-white px-3 py-1 font-medium text-[var(--ink-primary)]"
                >
                  <PauseIcon className="h-3 w-3" />
                  <span>Pause</span>
                </button>
              )}
              {ttsStatus === "paused" && (
                <button
                  type="button"
                  onClick={() => void audioControllerRef.current?.resume()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-strong)] bg-white px-3 py-1 font-medium text-[var(--ink-primary)]"
                >
                  <PlayIcon className="h-3 w-3" />
                  <span>Resume</span>
                </button>
              )}
              {(ttsStatus === "playing" ||
                ttsStatus === "synthesizing" ||
                ttsStatus === "paused") && (
                <button
                  type="button"
                  onClick={() => audioControllerRef.current?.cancel("cancelled")}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-strong)] bg-white px-3 py-1 font-medium text-[var(--ink-primary)]"
                >
                  <StopIcon className="h-3 w-3" />
                  <span>Stop</span>
                </button>
              )}
              {canReplay &&
                ttsStatus !== "playing" &&
                ttsStatus !== "synthesizing" && (
                  <button
                    type="button"
                    onClick={() => void audioControllerRef.current?.replay()}
                    className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-full border border-[var(--border-strong)] bg-white px-3 py-1 font-medium text-[var(--ink-primary)] active:scale-[0.98] sm:min-h-[32px]"
                  >
                    <ReplayIcon className="h-3 w-3" />
                    <span>Replay</span>
                  </button>
                )}
            </div>
          </div>

          {warning && (
            <div className="rounded-[10px] border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
              {warning}
            </div>
          )}

          {ttsError && (
            <div className="rounded-[10px] border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
              {ttsError}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-900"
            >
              <span>{error}</span>
              {canRetry && (
                <button
                  type="button"
                  onClick={() => void submitTurn(lastSubmitText || question, true)}
                  className="cursor-pointer rounded-full border border-rose-300 bg-white px-3 py-1 text-xs font-medium text-rose-900 hover:bg-rose-100"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {/* Submit Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
            <p className="text-xs text-[var(--ink-secondary)]">
              {stage === "ingesting" && "Reading the inscription…"}
              {stage === "generating" && "Gathering the threads…"}
              {stage === "idle" && (
                <span>{activePersonaMeta.voiceDisplayName} · {selectedLangOption.label}</span>
              )}
            </p>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <button
                type="button"
                disabled={isBusy || comparing}
                onClick={() => void handleCompareAll3()}
                className="btn-sutra-secondary inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center rounded-full px-4 py-2 text-xs font-medium transition-colors disabled:opacity-55 sm:flex-initial"
              >
                {comparing ? "Comparing…" : "Compare all 3"}
              </button>
              <button
                type="submit"
                disabled={isBusy || comparing}
                className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium text-[#FBF7EE] transition-all duration-150 hover:opacity-92 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 sm:flex-initial"
                style={{ backgroundColor: activeTheme.accentColor }}
              >
                <span>{isBusy ? "Working…" : messages.length > 0 ? "Send follow-up" : "Ask Sutradhar"}</span>
                {!isBusy && <ArrowRightIcon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Side-by-side "Compare all 3" view (stacked on mobile) */}
      {compareResults.length > 0 && (
        <section className="paper-card space-y-3 rounded-[16px] border border-[var(--border-hairline)] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
              Compare all 3 voices ({selectedLangOption.label})
            </h3>
            <button
              type="button"
              onClick={() => setCompareResults([])}
              className="cursor-pointer rounded-full border border-[var(--border-hairline)] px-3 py-1 text-xs text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
            >
              Close
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {compareResults.map((res) => {
              const pMeta = PERSONAS_BY_ID[res.personaId];
              return (
                <div
                  key={res.personaId}
                  data-persona={pMeta.id}
                  className="persona-bubble rounded-[12px] border p-3.5"
                >
                  <div className="mb-2 flex items-start justify-between gap-2 text-xs">
                    <div className="flex flex-col leading-tight">
                      <span data-persona={pMeta.id} className="persona-text font-semibold">
                        {pMeta.displayName}{" "}
                        <span className="text-[10px] font-normal opacity-80">
                          · {pMeta.subtitle}
                        </span>
                      </span>
                      {pMeta.nativeName && (
                        <span lang="hi" className="text-[10px] text-[var(--ink-muted)]">
                          {pMeta.nativeName}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-[var(--ink-muted)]">
                      {res.cached ? "Cached" : pMeta.voiceDisplayName}
                    </span>
                  </div>
                  {res.error ? (
                    <p className="text-xs text-rose-800">{res.error}</p>
                  ) : res.text ? (
                    <p className="text-sm leading-relaxed text-[var(--ink-primary)]">{res.text}</p>
                  ) : (
                    <div className="space-y-2 py-1" aria-label={`Loading ${pMeta.displayName}`}>
                      <div className="h-3 w-11/12 animate-pulse rounded bg-white/80" />
                      <div className="h-3 w-4/5 animate-pulse rounded bg-white/80" />
                      <div className="h-3 w-3/5 animate-pulse rounded bg-white/80" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Multi-turn Context-Preserving Thread */}
      <MessageList
        messages={messages}
        streamingText={streamingText}
        isGenerating={stage === "generating"}
        isIngesting={stage === "ingesting"}
        activeTheme={activeTheme}
        activeLabel={activeMeta?.label || activePersonaMeta.displayName}
        copiedId={copiedId}
        isBusy={isBusy}
        canHighlightSource={Boolean(visualContext?.ocrText?.trim())}
        onCopy={(id, text) => void handleCopy(id, text)}
        onSpeak={handleSpeakMessage}
        onQuickSwitch={(prompt) => void submitTurn(prompt, false, { forceAutoRoute: true })}
        onHighlightSentence={handleHighlightSentence}
        endRef={messagesEndRef}
      />

      {/* Book Page mode: Quiz me button + Recall Quiz card */}
      {guideMode === "book" &&
        messages.some((m) => m.role === "assistant") &&
        visualContext?.ocrText?.trim() &&
        !isBusy && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleStartQuiz()}
              disabled={quizLoading}
              className="btn-sutra-secondary min-h-[42px] cursor-pointer rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-55"
            >
              {quizLoading ? "Building 3 questions..." : "Quiz me on this page"}
            </button>
          </div>
        )}

      <BookQuizCard
        questions={quizQuestions}
        loading={quizLoading}
        error={quizError}
        onClose={() => {
          setQuizQuestions([]);
          setQuizError(null);
        }}
        onComplete={handleQuizComplete}
      />

      {/* Reading Trail (localStorage only, no DB/login) */}
      <ReadingTrail
        entries={readingTrail}
        onQuizAgain={(entry) => {
          setGuideMode("book");
          void handleStartQuiz({
            savedPageText: entry.ocrText,
            hash: entry.imageHash,
            languageId: entry.languageId,
          });
        }}
        onClearTrail={handleClearTrail}
      />

      {/* Collapsible "What I read" Panel with Mayura Translation & Source Highlight */}
      <WhatIReadPanel
        visualContext={visualContext}
        outputLanguageId={outputLanguageId}
        highlightedLineIndex={highlightedLineIndex}
        forceOpenKey={whatIReadOpenKey}
        onClearHighlight={() => setHighlightedLineIndex(null)}
        onTranslated={(ms) => setTranslateLatencyMs(ms)}
        onUnauthorized={() => setNeedsUnlock(true)}
      />

      {/* Collapsible Developer / Trace Panel */}
      <TracePanel
        sessionId={sessionId}
        turnCount={Math.floor(messages.length / 2)}
        interactionId={activeMeta?.interactionId}
        routing={lastRouting}
        activeLanguageLabel={selectedLangOption.label}
        voicePreset={activeMeta?.voicePreset}
        modelName={activeMeta?.model}
        apiStatus={apiStatus}
        visualContextUsed={Boolean(visualContext)}
        visionStatus={visualContext?.visionStatus ?? "text_only"}
        visionCached={Boolean(visualContext?.cached)}
        untrustedWarning={Boolean(visualContext?.untrustedWarning)}
        visionUncertainty={visualContext?.uncertainty ?? []}
        stats={lastStats}
        ttsStatus={ttsStatus}
        sttLatencyMs={sttLatencyMs}
        translateLatencyMs={translateLatencyMs}
        evaluation={lastEval}
      />

      {/* Sticky mini audio player on mobile while audio is active */}
      {(ttsStatus === "synthesizing" || ttsStatus === "playing" || ttsStatus === "paused") && (
        <div
          role="region"
          aria-label="Audio playback controls"
          className="fixed inset-x-3 bottom-3 z-40 flex items-center justify-between gap-3 rounded-full border bg-[var(--surface-panel)]/95 px-4 py-2.5 shadow-sm backdrop-blur-sm md:hidden"
          style={{
            borderColor: activeTheme.accentBorder,
            paddingBottom: "max(0.625rem, env(safe-area-inset-bottom))",
          }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <AudioWaveform
              active={ttsStatus === "playing"}
              synthesizing={ttsStatus === "synthesizing"}
              color={activeTheme.accentColor}
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                {activePersonaMeta.displayName}
              </p>
              <p className="truncate text-[10px] text-[var(--ink-muted)]">
                {ttsStatus === "synthesizing"
                  ? `Preparing ${ttsProgress.current}/${ttsProgress.total}...`
                  : ttsStatus === "paused"
                    ? "Paused"
                    : `${activePersonaMeta.voiceDisplayName} · ${ttsProgress.current}/${ttsProgress.total}`}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {ttsStatus === "playing" && (
              <button
                type="button"
                aria-label="Pause audio playback"
                onClick={() => audioControllerRef.current?.pause()}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--border-strong)] bg-white text-[var(--ink-primary)]"
              >
                <PauseIcon className="h-3.5 w-3.5" />
              </button>
            )}
            {ttsStatus === "paused" && (
              <button
                type="button"
                aria-label="Resume audio playback"
                onClick={() => void audioControllerRef.current?.resume()}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-white"
                style={{ backgroundColor: activeTheme.accentColor }}
              >
                <PlayIcon className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              aria-label="Stop audio playback"
              onClick={() => audioControllerRef.current?.cancel("cancelled")}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--border-strong)] bg-white text-[var(--ink-primary)]"
            >
              <StopIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
