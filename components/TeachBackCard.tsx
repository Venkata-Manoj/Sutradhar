"use client";

import { useRef, useState } from "react";
import { extractVocabularyKeyterms } from "@/lib/embeddings";
import { getTeachBackPrompt, validateTeachBackInput, type TeachBackResult } from "@/lib/teach-back";
import type { ReadingLevel } from "@/lib/reading-level";
import type { PersonaId } from "@/lib/types";
import { CloseIcon, MicIcon, StopIcon, VolumeIcon } from "./Icons";

export function TeachBackCard({
  personaId,
  readingLevel,
  sourceHash,
  sessionId,
  sampleId,
  pageText = "",
  languageId,
  ttsLanguageCode,
  onComplete,
  onListenFeedback,
  onShareCard,
  onClose,
}: {
  personaId: PersonaId;
  readingLevel: ReadingLevel;
  sourceHash: string;
  sessionId: string;
  sampleId: string | null;
  pageText?: string;
  languageId: string;
  ttsLanguageCode: string;
  onComplete: (result: TeachBackResult) => void;
  onListenFeedback: (text: string) => void;
  onShareCard?: (result: TeachBackResult) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [dictateMeta, setDictateMeta] = useState<{ raw: string; cleaned: string; via: "Dictate" | "Saaras" } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TeachBackResult | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number>(0);
  const recordStartedRef = useRef(0);

  const promptText = getTeachBackPrompt(personaId, readingLevel);

  function stopMic() {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = 0;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setRecording(false);
  }

  async function toggleRecord() {
    setError(null);
    if (recording) {
      stopMic();
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Microphone is not supported in this browser. You can type your explanation below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const rec = new MediaRecorder(stream);
      recorderRef.current = rec;
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const elapsedMs = Math.max(0, Date.now() - recordStartedRef.current);
        const blobParts = [...chunksRef.current];
        const mime = rec.mimeType || "audio/webm";
        if (blobParts.length === 0) return;
        setTranscribing(true);
        void (async () => {
          try {
            const clip = new Blob(blobParts, { type: mime });
            // Use Dictate (POST /v2/dictate) for clips <= 30 s with page keyterms; Saaras for longer clips
            if (elapsedMs <= 30_000) {
              const form = new FormData();
              form.append("file", clip, "teach-back.webm");
              form.append("languageCode", ttsLanguageCode);
              const keyterms = extractVocabularyKeyterms(pageText);
              if (keyterms.length > 0) {
                form.append("keyterms", JSON.stringify(keyterms));
              }
              const res = await fetch("/api/dictate", { method: "POST", body: form });
              if (res.ok) {
                const data = (await res.json()) as {
                  transcript?: string;
                  text?: string;
                  noSpeech?: boolean;
                };
                if (data.noSpeech) {
                  setError("Didn't catch that. Try again.");
                  return;
                }
                const cleaned = (data.text || data.transcript || "").trim();
                const raw = (data.transcript || cleaned).trim();
                if (cleaned) {
                  setDictateMeta({ raw, cleaned, via: "Dictate" });
                  setText((prev) => (prev.trim() ? `${prev.trim()} ${cleaned}` : cleaned));
                  return;
                }
                setError("Didn't catch that. Try again.");
                return;
              }
            }

            const form = new FormData();
            form.append("file", clip, "teach-back.webm");
            form.append("languageCode", ttsLanguageCode);
            form.append("currentLanguage", ttsLanguageCode);
            form.append("mode", languageId === "hinglish" || languageId === "tenglish" ? "codemix" : "transcribe");
            const res = await fetch("/api/stt", { method: "POST", body: form });
            const data = (await res.json()) as { transcript?: string; noSpeech?: boolean; error?: string };
            if (data.noSpeech) {
              setError("Didn't catch that. Try again.");
              return;
            }
            if (!res.ok) throw new Error(data.error || "Could not transcribe.");
            if (data.transcript?.trim()) {
              const tr = data.transcript.trim();
              setDictateMeta({ raw: tr, cleaned: tr, via: "Saaras" });
              setText((prev) => (prev.trim() ? `${prev.trim()} ${tr}` : tr));
            } else {
              setError("Didn't catch that. Try again.");
            }
          } catch (err) {
            setError(err instanceof Error ? err.message : "Voice input failed.");
          } finally {
            setTranscribing(false);
          }
        })();
      };
      recordStartedRef.current = Date.now();
      rec.start();
      setRecording(true);
      // Max 90 s for Teach it back retelling
      timerRef.current = window.setTimeout(stopMic, 90_000);
    } catch {
      setError("Microphone access was denied. You can still type your explanation below.");
    }
  }

  async function handleSubmit() {
    setError(null);
    const checked = validateTeachBackInput(text);
    if (!checked.ok) {
      setError(checked.message);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/teach-back", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          explanation: checked.text,
          sourceHash,
          sessionId: sessionId || undefined,
          sampleId: sampleId ?? undefined,
          languageId,
          readingLevel,
        }),
      });
      const data = (await res.json()) as { result?: TeachBackResult; error?: string };
      if (!res.ok || !data.result) {
        throw new Error(data.error || "Could not grade explanation.");
      }
      setResult(data.result);
      if (!data.result.offTopic && !data.result.differentLanguage) {
        onComplete(data.result);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Grading failed.");
    } finally {
      setSubmitting(false);
    }
  }

  function renderBar(label: string, val: number) {
    return (
      <div className="space-y-1">
        <div className="flex justify-between text-[11px] font-medium text-[var(--ink-primary)]">
          <span>{label}</span>
          <span className="font-mono-data">{val}/10</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
          <div
            className="h-full rounded-full bg-[#4250d5] transition-all duration-300"
            style={{ width: `${val * 10}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Teach it back"
      className="paper-card animate-stage-enter space-y-4 rounded-[16px] border border-[var(--border-strong)] p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Explain it in your words</h3>
          <p className="text-xs text-[var(--ink-secondary)]">{promptText}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Teach it back"
          className="cursor-pointer rounded-full p-1 text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>

      {!result || result.offTopic || result.differentLanguage ? (
        <div className="space-y-3">
          {result?.kindMessage && (
            <p className="rounded-[10px] border border-[var(--kumkum-border)] bg-[var(--kumkum-soft)] px-3 py-2 text-xs text-[var(--kumkum-text)]">
              {result.kindMessage}
            </p>
          )}
          <textarea
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Explain what you read in your own words, or tap the mic (up to 90 s)…"
            className="w-full resize-y rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--sarvam-blue)] focus:outline-none"
          />

          {dictateMeta && (
            <div className="space-y-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-[11px]">
              <p className="font-semibold text-[var(--ink-secondary)]">
                Transcribed with {dictateMeta.via} (grading the finished text)
              </p>
              {dictateMeta.via === "Dictate" && dictateMeta.raw !== dictateMeta.cleaned && (
                <p className="text-[var(--ink-muted)]">Raw: {dictateMeta.raw}</p>
              )}
              <p className="text-[var(--ink-primary)]">Finished: {dictateMeta.cleaned}</p>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-[10px] border border-[var(--error-border)] bg-[var(--error-soft)] px-3 py-2 text-xs text-[var(--error-text)]"
            >
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={transcribing || submitting}
              onClick={() => void toggleRecord()}
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-4 text-xs font-medium disabled:opacity-55 ${
                recording
                  ? "border-[#b81514] bg-[#b81514] text-white"
                  : "border-[var(--border-strong)] bg-[var(--surface-panel)] text-[var(--ink-primary)]"
              }`}
            >
              {recording ? <StopIcon className="h-3 w-3" /> : <MicIcon className="h-3.5 w-3.5" />}
              <span>
                {recording
                  ? "Stop recording"
                  : transcribing
                    ? "Transcribing…"
                    : "Record voice"}
              </span>
            </button>
            <button
              type="button"
              disabled={submitting || recording || transcribing}
              onClick={() => void handleSubmit()}
              className="btn-sutra-primary min-h-[38px] cursor-pointer rounded-full px-5 text-xs font-medium disabled:opacity-55"
            >
              {submitting ? "Checking…" : "Check my explanation"}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-base font-semibold text-[var(--ink-primary)]">
              Taught back {result.overallScore}/10
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onListenFeedback(
                    [
                      `You scored ${result.overallScore} out of 10.`,
                      result.tip,
                      result.missedLine ? `One detail you missed: ${result.missedLine}` : "",
                    ]
                      .filter(Boolean)
                      .join(" ")
                  )
                }
                className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-full bg-[#4250d5] px-3 text-[11px] font-medium text-white"
              >
                <VolumeIcon className="h-3 w-3" />
                <span>Listen</span>
              </button>
              {onShareCard && (
                <button
                  type="button"
                  onClick={() => onShareCard(result)}
                  className="btn-sutra-secondary min-h-[32px] cursor-pointer rounded-full px-3 text-[11px] font-medium"
                >
                  Share card
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5">
            {renderBar("Recall", result.recall)}
            {renderBar("Accuracy", result.accuracy)}
            {renderBar("Clarity", result.clarity)}
          </div>

          {result.gotLine && (
            <div className="rounded-[10px] border border-[var(--leaf-border)] bg-[var(--leaf-soft)] p-3 text-xs text-[var(--leaf-text)]">
              <p className="mb-0.5 font-semibold">You got this</p>
              <p>&ldquo;{result.gotLine}&rdquo;</p>
            </div>
          )}

          {result.missedLine && (
            <div className="rounded-[10px] border border-[var(--error-border)] bg-[var(--error-soft)] p-3 text-xs text-[var(--error-text)]">
              <p className="mb-0.5 font-semibold">You missed this (added to review deck)</p>
              <p>&ldquo;{result.missedLine}&rdquo;</p>
            </div>
          )}

          {result.tip && (
            <p className="text-xs text-[var(--ink-secondary)]">
              <span className="font-semibold text-[var(--ink-primary)]">Tip: </span>
              {result.tip}
            </p>
          )}

          <button
            type="button"
            onClick={() => setResult(null)}
            className="btn-sutra-secondary min-h-[36px] cursor-pointer rounded-full px-4 text-xs font-medium"
          >
            Try again
          </button>
        </div>
      )}
    </section>
  );
}
