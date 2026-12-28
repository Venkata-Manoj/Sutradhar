"use client";

import { useEffect, useRef, useState } from "react";
import {
  buildFamilyShareText,
  DEFAULT_FAMILY_LANGUAGE_ID,
  FAMILY_LANG_STORAGE_KEY,
  type FamilyCardContent,
} from "@/lib/family-card";
import { getOutputLanguage, OUTPUT_LANGUAGES } from "@/lib/languages";
import { wrapTextWithEllipsis } from "@/lib/share-card";
import {
  encodeMonoPcm16Wav,
  validateVoiceCloneInput,
  VOICE_CLONE_CONSENT_LABEL,
  VOICE_CLONE_MAX_DURATION_SEC,
  VOICE_CLONE_MAX_TEXT_CHARS,
  VOICE_CLONE_PRODUCT_LABEL,
} from "@/lib/voice-clone";
import { MicIcon, PlayIcon, StopIcon, VolumeIcon } from "./Icons";

export function FamilyCardPanel({
  title,
  sourceHash,
  sampleId,
  sessionId,
  quizScoreLabel,
  practicedWords = [],
  wpmTrend = [],
  kidMode = false,
  disabledOffline = false,
  onUnauthorized,
  onClose,
}: {
  title: string;
  sourceHash?: string;
  sampleId?: string | null;
  sessionId?: string;
  quizScoreLabel?: string;
  practicedWords?: string[];
  wpmTrend?: number[];
  kidMode?: boolean;
  disabledOffline?: boolean;
  onUnauthorized?: () => void;
  onClose: () => void;
}) {
  const [familyLangId, setFamilyLangId] = useState(DEFAULT_FAMILY_LANGUAGE_ID);
  const [childName, setChildName] = useState("");
  const [content, setContent] = useState<
    (FamilyCardContent & {
      cardText?: string;
      cardToken?: string;
      cardExpiry?: number;
      sourceHash?: string;
    }) | null
  >(null);
  const [loading, setLoading] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [cloneConsent, setCloneConsent] = useState(false);
  const [cloneRecording, setCloneRecording] = useState(false);
  const [cloneSeconds, setCloneSeconds] = useState(0);
  const [cloneClipBytes, setCloneClipBytes] = useState<Uint8Array | null>(null);
  const [cloneClipDurationSec, setCloneClipDurationSec] = useState(0);
  const [cloneLoading, setCloneLoading] = useState(false);
  const [cloneAudioLabel, setCloneAudioLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const cloneCtxRef = useRef<AudioContext | null>(null);
  const cloneStreamRef = useRef<MediaStream | null>(null);
  const cloneProcRef = useRef<ScriptProcessorNode | null>(null);
  const cloneChunksRef = useRef<Float32Array[]>([]);
  const cloneTimerRef = useRef<number | null>(null);
  const cloneStartedAtRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(FAMILY_LANG_STORAGE_KEY);
      if (saved) setFamilyLangId(saved);
    } catch {
      // ignore
    }
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      audioRef.current?.pause();
      if (cloneTimerRef.current !== null) window.clearInterval(cloneTimerRef.current);
      cloneProcRef.current?.disconnect();
      cloneStreamRef.current?.getTracks().forEach((t) => t.stop());
      void cloneCtxRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function clearVoiceClipMemory() {
    if (cloneTimerRef.current !== null) {
      window.clearInterval(cloneTimerRef.current);
      cloneTimerRef.current = null;
    }
    cloneProcRef.current?.disconnect();
    cloneProcRef.current = null;
    cloneStreamRef.current?.getTracks().forEach((t) => t.stop());
    cloneStreamRef.current = null;
    if (cloneCtxRef.current) {
      void cloneCtxRef.current.close();
      cloneCtxRef.current = null;
    }
    cloneChunksRef.current = [];
    setCloneRecording(false);
    setCloneSeconds(0);
    setCloneClipBytes(null);
    setCloneClipDurationSec(0);
    if (cloneAudioLabel) {
      audioRef.current?.pause();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
      setAudioBlob(null);
      setCloneAudioLabel(null);
    }
    setStatusMsg("Voice clip cleared from memory.");
  }

  function stopCloneRecording() {
    if (cloneTimerRef.current !== null) {
      window.clearInterval(cloneTimerRef.current);
      cloneTimerRef.current = null;
    }
    const sampleRate = cloneCtxRef.current?.sampleRate || 44100;
    const chunks = [...cloneChunksRef.current];
    cloneChunksRef.current = [];
    cloneProcRef.current?.disconnect();
    cloneProcRef.current = null;
    cloneStreamRef.current?.getTracks().forEach((t) => t.stop());
    cloneStreamRef.current = null;
    if (cloneCtxRef.current) {
      void cloneCtxRef.current.close();
      cloneCtxRef.current = null;
    }
    setCloneRecording(false);
    if (chunks.length === 0) {
      setError("Didn't catch your voice. Record 10 to 15 seconds.");
      return;
    }
    const wavBytes = encodeMonoPcm16Wav(chunks, sampleRate, 16000);
    const check = validateVoiceCloneInput({
      consent: cloneConsent,
      text: (content?.summary || "Hello").slice(0, VOICE_CLONE_MAX_TEXT_CHARS),
      bytes: wavBytes,
    });
    if (!check.ok) {
      setCloneClipBytes(null);
      setCloneClipDurationSec(0);
      setError(check.error || "Please record 8 to 15 seconds clearly.");
      return;
    }
    setError(null);
    setCloneClipBytes(wavBytes);
    setCloneClipDurationSec(Math.round((check.durationSec || 0) * 10) / 10);
    setStatusMsg(`Clip ready (${(check.durationSec || 0).toFixed(1)}s, memory only).`);
  }

  async function startCloneRecording() {
    if (disabledOffline) {
      setError("Needs internet to use voice cloning.");
      return;
    }
    if (!cloneConsent) {
      setError("Tick the consent box first.");
      return;
    }
    setError(null);
    setStatusMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      cloneChunksRef.current = [];
      proc.onaudioprocess = (evt) => {
        const input = evt.inputBuffer.getChannelData(0);
        cloneChunksRef.current.push(new Float32Array(input));
      };
      src.connect(proc);
      proc.connect(ctx.destination);
      cloneStreamRef.current = stream;
      cloneCtxRef.current = ctx;
      cloneProcRef.current = proc;
      cloneStartedAtRef.current = Date.now();
      setCloneRecording(true);
      setCloneSeconds(0);
      cloneTimerRef.current = window.setInterval(() => {
        const elapsed = (Date.now() - cloneStartedAtRef.current) / 1000;
        setCloneSeconds(Math.min(VOICE_CLONE_MAX_DURATION_SEC, elapsed));
        if (elapsed >= VOICE_CLONE_MAX_DURATION_SEC) {
          stopCloneRecording();
        }
      }, 150);
    } catch {
      setError("Microphone access was denied.");
    }
  }

  async function synthesizeInFamilyVoice() {
    if (!content || !cloneClipBytes || !cloneConsent) return;
    if (disabledOffline) {
      setError("Needs internet to use voice cloning.");
      return;
    }
    setError(null);
    setCloneLoading(true);
    try {
      const langOpt = getOutputLanguage(content.languageId || familyLangId);
      if (!content.cardToken || !content.cardExpiry || !content.cardText) {
        throw new Error("This card changed. Make the card again.");
      }
      const form = new FormData();
      form.append("consent", "true");
      form.append("cardText", content.cardText);
      form.append("cardToken", content.cardToken);
      form.append("cardExpiry", String(content.cardExpiry));
      form.append("sourceHash", content.sourceHash || sourceHash || sampleId || "none");
      form.append("languageId", content.languageId || familyLangId);
      form.append("languageCode", langOpt.ttsLanguageCode);
      form.append(
        "ref_audio",
        new Blob([cloneClipBytes.buffer.slice(cloneClipBytes.byteOffset, cloneClipBytes.byteOffset + cloneClipBytes.byteLength) as ArrayBuffer], {
          type: "audio/wav",
        }),
        "family-clip.wav"
      );
      const res = await fetch("/api/voice-clone", { method: "POST", body: form });
      if (res.status === 401) {
        onUnauthorized?.();
        throw new Error("Enter the demo passcode first.");
      }
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || "Could not read in your voice.");
      }
      const rawBin = atob(data.audioBase64);
      const outBytes = new Uint8Array(rawBin.length);
      for (let i = 0; i < rawBin.length; i++) outBytes[i] = rawBin.charCodeAt(i);
      const blob = new Blob([outBytes], { type: data.mimeType || "audio/wav" });
      const url = URL.createObjectURL(blob);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioBlob(blob);
      setAudioUrl(url);
      setCloneAudioLabel(VOICE_CLONE_PRODUCT_LABEL);
      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;
      audio.src = url;
      void audio.play().catch(() => {});
      setStatusMsg(`Playing in your voice (${VOICE_CLONE_PRODUCT_LABEL}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Voice cloning failed.");
    } finally {
      setCloneLoading(false);
    }
  }

  useEffect(() => {
    if (!content) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = 1080;
    canvas.height = 1350;
    ctx.fillStyle = "#FBF7EE";
    ctx.fillRect(0, 0, 1080, 1350);
    ctx.fillStyle = "#2B3A8C";
    ctx.fillRect(0, 0, 720, 16);
    ctx.fillStyle = "#D99A1E";
    ctx.fillRect(720, 0, 360, 16);

    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = "#e5dccb";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(64, 72, 952, 1206, 36);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#2B3A8C";
    ctx.font = "700 42px Georgia, serif";
    ctx.fillText("For family · Sutradhar", 120, 164);

    ctx.fillStyle = "#57534e";
    ctx.font = "500 26px sans-serif";
    ctx.fillText(`${title} · ${getOutputLanguage(content.languageId).label}`, 120, 218);

    let y = 300;
    if (quizScoreLabel) {
      ctx.fillStyle = "#e8effc";
      ctx.beginPath();
      ctx.roundRect(120, y - 48, 420, 74, 37);
      ctx.fill();
      ctx.fillStyle = "#2B3A8C";
      ctx.font = "700 32px sans-serif";
      ctx.fillText(quizScoreLabel, 152, y);
      y += 96;
    }

    ctx.fillStyle = "#1F1A17";
    ctx.font = '500 34px "Noto Sans", "Noto Sans Devanagari", "Noto Sans Telugu", sans-serif';
    const sumLines = wrapTextWithEllipsis((t) => ctx.measureText(t).width, content.summary, 840, 5);
    for (const line of sumLines) {
      ctx.fillText(line, 120, y);
      y += 50;
    }

    y += 30;
    if (practicedWords.length > 0) {
      ctx.fillStyle = "#57534e";
      ctx.font = "600 24px sans-serif";
      ctx.fillText(`Words practiced: ${practicedWords.slice(0, 6).join(", ")}`, 120, y);
      y += 44;
    }
    if (wpmTrend.length > 0) {
      const label =
        wpmTrend.length >= 2
          ? `Read-aloud pace: ${wpmTrend[0]} → ${wpmTrend[wpmTrend.length - 1]} wpm`
          : `Read-aloud pace: ${wpmTrend[0]} wpm`;
      ctx.fillStyle = "#496d21";
      ctx.font = "600 24px sans-serif";
      ctx.fillText(label, 120, y);
      y += 54;
    }

    ctx.fillStyle = "#f5efe2";
    ctx.beginPath();
    ctx.roundRect(120, Math.min(y + 10, 920), 840, 210, 22);
    ctx.fill();
    ctx.fillStyle = "#a5460f";
    ctx.font = "700 24px sans-serif";
    ctx.fillText("Ask at dinner", 156, Math.min(y + 62, 972));
    ctx.fillStyle = "#1F1A17";
    ctx.font = '500 30px "Noto Sans", "Noto Sans Devanagari", "Noto Sans Telugu", sans-serif';
    const qLines = wrapTextWithEllipsis(
      (t) => ctx.measureText(t).width,
      content.dinnerQuestion,
      768,
      3
    );
    let qy = Math.min(y + 114, 1024);
    for (const ql of qLines) {
      ctx.fillText(ql, 156, qy);
      qy += 42;
    }

    ctx.fillStyle = "#78716c";
    ctx.font = "400 22px sans-serif";
    ctx.fillText("Built locally · nothing stored on server · sutradhar-alpha.vercel.app", 120, 1226);
  }, [content, title, quizScoreLabel, practicedWords, wpmTrend]);

  async function generateCard() {
    setLoading(true);
    setError(null);
    setStatusMsg(null);
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
      setAudioBlob(null);
    }
    try {
      window.localStorage.setItem(FAMILY_LANG_STORAGE_KEY, familyLangId);
    } catch {
      // ignore
    }

    try {
      const res = await fetch("/api/family-card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          sourceHash,
          sampleId: sampleId ?? undefined,
          sessionId: sessionId || undefined,
          quizScoreLabel,
          practicedWords,
          wpmTrend,
          familyLanguageId: familyLangId,
          kidMode,
          childName: kidMode ? childName.trim() : "",
        }),
      });
      if (res.status === 401) {
        onUnauthorized?.();
        throw new Error("Enter the demo access passcode to create a family card.");
      }
      const data = (await res.json()) as FamilyCardContent & {
        cardText?: string;
        cardToken?: string;
        cardExpiry?: number;
        sourceHash?: string;
        error?: string;
      };
      if (!res.ok || !data.summary) {
        throw new Error(data.error || "Could not create the family card.");
      }
      setContent(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the family card.");
    } finally {
      setLoading(false);
    }
  }

  async function makeAudio() {
    if (!content) return;
    setAudioLoading(true);
    setError(null);
    try {
      const langOpt = getOutputLanguage(content.languageId);
      const speech = buildFamilyShareText({
        title,
        summary: content.summary,
        dinnerQuestion: content.dinnerQuestion,
        quizScoreLabel,
        wpmTrend,
      });
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: speech,
          personaId: "simple_explainer",
          languageCode: langOpt.ttsLanguageCode,
          codec: "mp3",
        }),
      });
      if (!res.ok) throw new Error("Could not synthesize family audio.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioBlob(blob);
      setAudioUrl(url);
      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;
      audio.src = url;
      void audio.play().catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Audio failed.");
    } finally {
      setAudioLoading(false);
    }
  }

  async function handleShare() {
    if (!content) return;
    const shareText = buildFamilyShareText({
      title,
      summary: content.summary,
      dinnerQuestion: content.dinnerQuestion,
      quizScoreLabel,
      wpmTrend,
    });
    const canvas = canvasRef.current;
    const files: File[] = [];
    if (canvas) {
      const pngBlob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
      if (pngBlob) files.push(new File([pngBlob], "sutradhar-family-card.png", { type: "image/png" }));
    }
    if (audioBlob) {
      const ext = audioBlob.type.includes("wav") ? "wav" : "mp3";
      files.push(
        new File([audioBlob], `sutradhar-family-note.${ext}`, {
          type: audioBlob.type || "audio/mpeg",
        })
      );
    }

    if (typeof navigator !== "undefined" && files.length > 0 && navigator.canShare?.({ files })) {
      try {
        await navigator.share({ files, title: "Sutradhar · For family", text: shareText });
        setStatusMsg("Shared.");
        return;
      } catch {
        // fall through to download notice
      }
    }
    setStatusMsg("Use WhatsApp or Download PNG / MP3 below.");
  }

  function downloadPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "sutradhar-family-card.png";
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 5_000);
    }, "image/png");
  }

  const shareText = content
    ? buildFamilyShareText({
        title,
        summary: content.summary,
        dinnerQuestion: content.dinnerQuestion,
        quizScoreLabel,
        wpmTrend,
      })
    : "";
  const waHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  return (
    <section
      aria-label="For family"
      className="paper-card max-w-full space-y-3 overflow-hidden rounded-[16px] border border-[var(--leaf-border)] bg-[var(--surface-panel)] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-[var(--ink-primary)]">For family</h4>
          <p className="text-[11px] text-[var(--ink-secondary)]">
            Built from local Reading Trail data only. Nothing about the learner is stored on our server.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            clearVoiceClipMemory();
            onClose();
          }}
          className="cursor-pointer rounded-full border border-[var(--border-hairline)] px-3 py-1 text-[11px] text-[var(--ink-secondary)]"
        >
          Close
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <label className="flex max-w-full min-w-0 flex-wrap items-center gap-1.5">
          <span className="shrink-0 text-[var(--ink-secondary)]">Family language:</span>
          <select
            value={familyLangId}
            onChange={(e) => setFamilyLangId(e.target.value)}
            className="max-w-full min-w-0 cursor-pointer rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1 text-xs font-medium"
          >
            {OUTPUT_LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label} ({l.nativeLabel})
              </option>
            ))}
          </select>
        </label>
        {kidMode && (
          <input
            type="text"
            value={childName}
            onChange={(e) => setChildName(e.target.value.slice(0, 24))}
            placeholder="First name (stays local)"
            aria-label="First name (stays in your browser)"
            className="w-full min-w-0 max-w-full rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1 text-xs sm:w-auto"
          />
        )}
        <button
          type="button"
          disabled={loading}
          onClick={() => void generateCard()}
          className="btn-sutra-primary min-h-[34px] cursor-pointer rounded-full px-4 text-xs font-medium disabled:opacity-55"
        >
          {loading ? "Writing…" : content ? "Regenerate card" : "Create family card"}
        </button>
      </div>

      {error && (
        <p className="rounded-[8px] border border-[var(--error-border)] bg-[var(--error-soft)] px-3 py-2 text-xs text-[var(--error-text)]">
          {error}
        </p>
      )}

      {content && (
        <div className="space-y-3">
          <canvas
            ref={canvasRef}
            aria-label={`Family card for ${title}`}
            className="aspect-[4/5] w-full max-w-xs rounded-[12px] border border-[var(--border-hairline)]"
          />
          <div className="space-y-1.5 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3 text-xs">
            <p className="font-medium text-[var(--ink-primary)]">{content.summary}</p>
            {quizScoreLabel && (
              <p className="text-[11px] text-[var(--neel-text)]">{quizScoreLabel}</p>
            )}
            {wpmTrend.length > 0 && (
              <p className="text-[11px] text-[var(--leaf-text)]">
                Read-aloud pace:{" "}
                {wpmTrend.length >= 2
                  ? `${wpmTrend[0]} → ${wpmTrend[wpmTrend.length - 1]} wpm`
                  : `${wpmTrend[0]} wpm`}
              </p>
            )}
            <p className="text-[11px] font-medium text-[var(--turmeric-text)]">
              Ask at dinner: {content.dinnerQuestion}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={audioLoading}
              onClick={() => void makeAudio()}
              className="btn-sutra-secondary inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full px-3 text-xs font-medium disabled:opacity-55"
            >
              {audioUrl ? <PlayIcon className="h-3 w-3" /> : <VolumeIcon className="h-3 w-3" />}
              <span>{audioLoading ? "Preparing audio…" : audioUrl ? "Replay 30s audio" : "Make 30s audio"}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="btn-sutra-primary min-h-[34px] cursor-pointer rounded-full px-3 text-xs font-medium"
            >
              Share PNG + MP3
            </button>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[34px] items-center rounded-full border border-[var(--leaf-border)] bg-[var(--leaf-soft)] px-3 text-xs font-medium text-[var(--leaf-text)]"
            >
              WhatsApp
            </a>
            <button
              type="button"
              onClick={downloadPng}
              className="cursor-pointer rounded-full border border-[var(--border-hairline)] px-3 py-1.5 text-[11px] font-medium text-[var(--ink-secondary)]"
            >
              Download PNG
            </button>
            {audioUrl && (
              <a
                href={audioUrl}
                download={
                  audioBlob?.type.includes("wav")
                    ? "sutradhar-family-note.wav"
                    : "sutradhar-family-note.mp3"
                }
                className="cursor-pointer rounded-full border border-[var(--border-hairline)] px-3 py-1.5 text-[11px] font-medium text-[var(--ink-secondary)]"
              >
                {audioBlob?.type.includes("wav") ? "Download WAV" : "Download MP3"}
              </a>
            )}
          </div>

          <div className="space-y-2 overflow-hidden break-words rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--ink-primary)]">
                Read it in a family voice
              </p>
              <span className="max-w-full break-words text-[10px] font-medium text-[var(--ink-muted)]">
                {VOICE_CLONE_PRODUCT_LABEL}
              </span>
            </div>
            <label className="flex cursor-pointer items-start gap-2 text-[11px] text-[var(--ink-secondary)]">
              <input
                type="checkbox"
                checked={cloneConsent}
                onChange={(e) => setCloneConsent(e.target.checked)}
                className="mt-0.5 shrink-0 accent-[#4250d5]"
              />
              <span className="min-w-0 break-words">{VOICE_CLONE_CONSENT_LABEL}</span>
            </label>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Record 10 to 15 seconds (&ldquo;Hi, I&apos;m Amma, reading with you&rdquo;). Kept in memory only; never saved on any server.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {!cloneRecording ? (
                <button
                  type="button"
                  disabled={!cloneConsent || cloneLoading || disabledOffline}
                  onClick={() => void startCloneRecording()}
                  className="btn-sutra-secondary inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium disabled:opacity-50 sm:min-h-[34px] sm:w-auto"
                >
                  <MicIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{disabledOffline ? "Needs internet" : "Record 10–15s clip"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCloneRecording}
                  className="inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#b81514] px-3 text-xs font-medium text-white sm:min-h-[34px] sm:w-auto"
                >
                  <StopIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-mono-data">
                    Stop ({cloneSeconds.toFixed(1)}s / 15s)
                  </span>
                </button>
              )}

              {cloneClipBytes && !cloneRecording && (
                <>
                  <button
                    type="button"
                    disabled={cloneLoading || disabledOffline}
                    onClick={() => void synthesizeInFamilyVoice()}
                    className="btn-sutra-primary min-h-[38px] w-full cursor-pointer rounded-full px-3.5 text-xs font-medium disabled:opacity-55 sm:min-h-[34px] sm:w-auto"
                  >
                    {cloneLoading ? "Reading in your voice…" : `Read card (${cloneClipDurationSec}s clip)`}
                  </button>
                  <button
                    type="button"
                    onClick={clearVoiceClipMemory}
                    className="min-h-[36px] w-full cursor-pointer rounded-full border border-[var(--error-border)] px-3 py-1.5 text-[11px] font-medium text-[var(--error-text)] sm:min-h-[32px] sm:w-auto"
                  >
                    Delete my voice clip
                  </button>
                </>
              )}
            </div>
            {cloneAudioLabel && (
              <p className="text-[10px] text-[var(--leaf-text)]">{cloneAudioLabel}</p>
            )}
          </div>

          {statusMsg && <p className="text-[11px] text-[var(--leaf-text)]">{statusMsg}</p>}
        </div>
      )}
    </section>
  );
}
