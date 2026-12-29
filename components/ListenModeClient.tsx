"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { IDGAH_TOUR_QUIZ } from "@/lib/judge-tour";
import { getOutputLanguage } from "@/lib/languages";
import {
  buildListenIntroLine,
  capListenAnswerSentences,
  getListenStrings,
  mapListenShortcutKey,
  matchVoiceQuizOption,
  normalizeListenSourceKind,
  parseListenSearchParams,
  playListenCue,
  submitListenRecording,
  vibrateListenCue,
  type ListenRecordingIntent,
  type ListenSourceKind,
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
import { clampToLocalizedRefusal } from "@/lib/visual-context";
import { isReadingBuddyFeatureEnabled } from "@/lib/voice-agent";
import type { ReadingBuddyStatusConfig } from "./ReadingBuddyCard";

const ReadingBuddyCard = dynamic(
  () => import("./ReadingBuddyCard").then((m) => m.ReadingBuddyCard),
  { ssr: false }
);

const POS_KEY_PREFIX = "sutradhar_listen_pos_";

interface ListenQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  sourceLine: string;
}

type ListenPhase =
  | "loading"
  | "expired"
  | "ready"
  | "playing"
  | "paused"
  | "synthesizing"
  | "listening"
  | "transcribing"
  | "thinking"
  | "quiz_loading"
  | "quiz_speaking"
  | "quiz_listening";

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
  const [pageText, setPageText] = useState("");
  const [sourceKind, setSourceKind] = useState<ListenSourceKind>("photo");
  const [sentences, setSentences] = useState<string[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [statusMsg, setStatusMsg] = useState("Loading listening page…");
  const [introSpoken, setIntroSpoken] = useState(false);
  const [introBlocked, setIntroBlocked] = useState(false);

  // Voice quiz state (L4)
  const [quizQs, setQuizQs] = useState<ListenQuizQuestion[]>([]);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [buddyConfig, setBuddyConfig] = useState<ReadingBuddyStatusConfig | null>(null);
  const [buddyOpen, setBuddyOpen] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    intent: ListenRecordingIntent;
    transcript: string;
    languageCode: string;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const playingSeqRef = useRef(0);
  const currentIdxRef = useRef(0);
  const phaseRef = useRef<ListenPhase>("loading");
  const sentencesRef = useRef<string[]>([]);
  const quizQsRef = useRef<ListenQuizQuestion[]>([]);
  const quizIdxRef = useRef(0);
  const quizScoreRef = useRef(0);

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
  const recordIntentRef = useRef<"ask" | "quiz" | null>(null);

  useEffect(() => {
    currentIdxRef.current = currentIdx;
  }, [currentIdx]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    sentencesRef.current = sentences;
  }, [sentences]);
  useEffect(() => {
    quizQsRef.current = quizQs;
  }, [quizQs]);
  useEffect(() => {
    quizIdxRef.current = quizIdx;
  }, [quizIdx]);
  useEffect(() => {
    quizScoreRef.current = quizScore;
  }, [quizScore]);

  const thinkingTickRef = useRef<number | null>(null);

  const stopThinkingTick = useCallback(() => {
    if (thinkingTickRef.current !== null) {
      window.clearInterval(thinkingTickRef.current);
      thinkingTickRef.current = null;
    }
  }, []);

  const startThinkingTick = useCallback(() => {
    stopThinkingTick();
    playListenCue("thinking_tick");
    thinkingTickRef.current = window.setInterval(() => {
      playListenCue("thinking_tick");
    }, 1800);
  }, [stopThinkingTick]);

  const stopAudio = useCallback(() => {
    stopThinkingTick();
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

  const lastAnnouncedRef = useRef<string>("");
  const announce = useCallback((msg: string) => {
    const clean = msg.trim();
    if (!clean || lastAnnouncedRef.current === clean) return;
    lastAnnouncedRef.current = clean;
    setStatusMsg(clean);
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
      // Guard: stop any other HTMLAudioElement / SpeechSynthesis before starting (never two audios at once)
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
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
    async (lines: string[], targetPhase: ListenPhase = "synthesizing"): Promise<boolean> => {
      stopAudio();
      const mySeq = playingSeqRef.current;
      try {
        for (const line of lines) {
          if (mySeq !== playingSeqRef.current) return false;
          if (!line.trim()) continue;
          setPhase(targetPhase);
          const ok = await speakOne(line, mySeq);
          if (!ok || mySeq !== playingSeqRef.current) return false;
        }
        return mySeq === playingSeqRef.current;
      } catch (err) {
        if (mySeq !== playingSeqRef.current) return false;
        setPhase("ready");
        announce(err instanceof Error ? err.message : "Could not play audio.");
        return false;
      }
    },
    [announce, speakOne, stopAudio]
  );

  const speakFeedbackAndReset = useCallback(
    async (lines: string[]): Promise<void> => {
      const done = await speakLines(lines);
      if (done && phaseRef.current !== "expired" && phaseRef.current !== "loading") {
        setPhase("ready");
      }
    },
    [speakLines]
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
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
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
    setPendingConfirm(null);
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
    setPendingConfirm(null);
    void playFromIndex(currentIdxRef.current);
  }, [playFromIndex]);

  const handleStop = useCallback(() => {
    cancelledRecRef.current = true;
    setPendingConfirm(null);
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
      startThinkingTick();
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
        const clamped = clampToLocalizedRefusal(replyText, parsed.languageId);
        const shortReply = clamped.refused
          ? clamped.text
          : capListenAnswerSentences(clamped.text, 3);
        stopThinkingTick();
        if (!shortReply) throw new Error("Could not build an answer from the page.");
        announce(clamped.refused ? shortReply : `Answer ready. ${shortReply}`);
        await speakFeedbackAndReset(clamped.refused ? [shortReply] : [shortReply, strings.askEnd]);
      } catch (err) {
        stopThinkingTick();
        const msg = err instanceof Error ? err.message : "Could not answer right now.";
        announce(msg);
        await speakFeedbackAndReset([msg, strings.askEnd]);
      }
    },
    [announce, parsed.languageId, parsed.level, parsed.sourceId, speakFeedbackAndReset, startThinkingTick, stopThinkingTick, strings.askEnd]
  );

  const startRecording = useCallback(
    async (intent: ListenRecordingIntent) => {
      if (phaseRef.current === "expired" || phaseRef.current === "loading") return;
      stopAudio();
      setPendingConfirm(null);
      cancelledRecRef.current = false;
      heardSpeechRef.current = false;
      speechMsRef.current = 0;
      chunksRef.current = [];
      recordIntentRef.current = intent;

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
          playListenCue("mic_close");
          vibrateListenCue(40);
          if (!wasCancelled) {
            void onRecordingCompleteRef.current(blob, intent);
          }
        };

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
            if (phaseRef.current !== "listening" && phaseRef.current !== "quiz_listening") return;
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
        playListenCue("mic_open");
        vibrateListenCue([35, 30, 35]);
        setPhase(intent === "quiz" ? "quiz_listening" : "listening");
        announce(
          intent === "quiz"
            ? "Listening for your answer. Say the option number or words."
            : "Listening. Speak your question, or tap Ask again to stop."
        );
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
        await speakFeedbackAndReset([msg]);
      }
    },
    [announce, cleanupMic, speakFeedbackAndReset, stopAudio]
  );

  const askQuizQuestion = useCallback(
    async (qs: ListenQuizQuestion[], index: number) => {
      if (index >= qs.length) {
        const finalMsg = `${strings.scorePrefix} ${quizScoreRef.current} out of ${qs.length}. Tap Play to keep listening, or Quiz me to try again.`;
        announce(finalMsg);
        const ok = await speakLines([finalMsg], "quiz_speaking");
        if (ok) setPhase("ready");
        return;
      }
      const q = qs[index];
      setQuizIdx(index);
      const optionSpoken = q.options
        .map((opt, oi) => `${strings.optionWord} ${oi + 1}, ${opt}`)
        .join(". ");
      const prompt = `Question ${index + 1} of ${qs.length}. ${q.question} ${optionSpoken}. Say your answer.`;
      announce(`Question ${index + 1} of ${qs.length}: ${q.question}`);
      const ok = await speakLines([prompt], "quiz_speaking");
      if (ok) {
        await startRecording("quiz");
      } else if (phaseRef.current === "paused") {
        setPhase("ready");
      }
    },
    [announce, speakLines, startRecording, strings.optionWord, strings.scorePrefix]
  );

  const repeatCurrentQuizQuestion = useCallback(
    async (qs: ListenQuizQuestion[], idx: number) => {
      announce(strings.repeatQuizPrompt);
      const ok = await speakLines([strings.repeatQuizPrompt], "quiz_speaking");
      if (ok) {
        await askQuizQuestion(qs, idx);
      } else {
        setPhase("ready");
      }
    },
    [announce, askQuizQuestion, speakLines, strings.repeatQuizPrompt]
  );

  const gradeQuizVoiceAnswer = useCallback(
    async (transcript: string) => {
      const qs = quizQsRef.current;
      const idx = quizIdxRef.current;
      const q = qs[idx];
      if (!q) {
        setPhase("ready");
        return;
      }
      const picked = matchVoiceQuizOption(transcript, q.options);
      // Ambiguous or unclear answers repeat the SAME question without changing score
      if (picked === null) {
        await repeatCurrentQuizQuestion(qs, idx);
        return;
      }
      const isCorrect = picked === q.correctIndex;
      const nextScore = quizScoreRef.current + (isCorrect ? 1 : 0);
      setQuizScore(nextScore);
      quizScoreRef.current = nextScore;
      const feedback = isCorrect
        ? `${strings.rightPrefix} ${q.options[q.correctIndex]}.`
        : `${strings.wrongPrefix} ${q.options[q.correctIndex]}.`;
      const lineNote = q.sourceLine ? ` From the page: ${q.sourceLine}` : "";
      announce(`${feedback}${lineNote}`);
      const ok = await speakLines([`${feedback}${lineNote}`], "quiz_speaking");
      if (ok) {
        await askQuizQuestion(qs, idx + 1);
      } else {
        setPhase("ready");
      }
    },
    [announce, askQuizQuestion, repeatCurrentQuizQuestion, speakLines, strings.rightPrefix, strings.wrongPrefix]
  );

  const onRecordingComplete = useCallback(
    async (blob: Blob, intent: ListenRecordingIntent) => {
      if (!heardSpeechRef.current || speechMsRef.current < MIN_SPEECH_DURATION_MS) {
        if (intent === "quiz" && quizQsRef.current[quizIdxRef.current]) {
          await repeatCurrentQuizQuestion(quizQsRef.current, quizIdxRef.current);
          return;
        }
        setPhase("ready");
        announce(strings.noSpeech);
        await speakFeedbackAndReset([strings.noSpeech]);
        return;
      }
      setPhase("transcribing");
      announce("Understanding your voice…");
      try {
        const result = await submitListenRecording({
          blob,
          intent,
          languageCode: langOpt.ttsLanguageCode,
          currentLanguage: langOpt.ttsLanguageCode,
          mode: parsed.languageId === "hinglish" ? "codemix" : "transcribe",
          fileName: blob.type.includes("wav") ? "voice.wav" : "voice.webm",
          noSpeechMessage: strings.noSpeech,
        });

        if (result.status === "no_speech") {
          setPendingConfirm(null);
          if (intent === "quiz" && quizQsRef.current[quizIdxRef.current]) {
            await repeatCurrentQuizQuestion(quizQsRef.current, quizIdxRef.current);
            return;
          }
          setPhase("ready");
          announce(result.message);
          await speakFeedbackAndReset([result.message]);
          return;
        }
        if (result.status === "error") {
          setPendingConfirm(null);
          setPhase("ready");
          announce(result.message);
          await speakFeedbackAndReset([result.message]);
          return;
        }
        if (result.status === "low_confidence") {
          setPendingConfirm({
            intent: result.intent,
            transcript: result.transcript,
            languageCode: result.languageCode,
          });
          setPhase("ready");
          announce(result.message);
          await speakFeedbackAndReset([result.message]);
          return;
        }

        setPendingConfirm(null);
        if (result.intent === "ask") {
          await answerVoiceQuestion(result.transcript);
          return;
        }
        await gradeQuizVoiceAnswer(result.transcript);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not understand audio.";
        setPendingConfirm(null);
        setPhase("ready");
        announce(msg);
        await speakFeedbackAndReset([msg]);
      }
    },
    [
      announce,
      answerVoiceQuestion,
      gradeQuizVoiceAnswer,
      langOpt.ttsLanguageCode,
      parsed.languageId,
      repeatCurrentQuizQuestion,
      speakFeedbackAndReset,
      strings.noSpeech,
    ]
  );

  const confirmPendingTranscript = useCallback(() => {
    const pending = pendingConfirm;
    if (!pending) return;
    setPendingConfirm(null);
    if (pending.intent === "ask") {
      void answerVoiceQuestion(pending.transcript);
    } else {
      void gradeQuizVoiceAnswer(pending.transcript);
    }
  }, [answerVoiceQuestion, gradeQuizVoiceAnswer, pendingConfirm]);

  const retryPendingTranscript = useCallback(() => {
    const intent = pendingConfirm?.intent ?? "ask";
    setPendingConfirm(null);
    void startRecording(intent);
  }, [pendingConfirm, startRecording]);

  const onRecordingCompleteRef = useRef(onRecordingComplete);
  useEffect(() => {
    onRecordingCompleteRef.current = onRecordingComplete;
  }, [onRecordingComplete]);

  const startVoiceAsk = useCallback(() => {
    if (phaseRef.current === "listening") {
      recorderRef.current?.stop();
      return;
    }
    void startRecording("ask");
  }, [startRecording]);

  const startVoiceQuiz = useCallback(async () => {
    if (phaseRef.current === "expired" || phaseRef.current === "loading") return;
    if (phaseRef.current === "quiz_listening") {
      recorderRef.current?.stop();
      return;
    }
    stopAudio();
    setPhase("quiz_loading");
    setQuizScore(0);
    quizScoreRef.current = 0;
    setQuizIdx(0);
    announce("Building 3 quiz questions…");
    try {
      const sourceId = parsed.sourceId || "";
      const isSample = sourceId.startsWith("sample_");
      const sampleId = isSample ? sourceId.slice("sample_".length) : undefined;
      let loadedQs: ListenQuizQuestion[] = [];

      if (sampleId === "sample-premchand" && parsed.languageId === "en-IN") {
        loadedQs = IDGAH_TOUR_QUIZ.slice(0, 3);
      } else {
        const res = await fetch("/api/quiz", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            languageId: parsed.languageId,
            activeSourceHash: isSample ? undefined : sourceId,
            sampleId,
            questionCount: 3,
            readingLevel: parsed.level,
          }),
        });
        const data = (await res.json()) as { questions?: ListenQuizQuestion[]; error?: string };
        if (!res.ok || !data.questions?.length) {
          throw new Error(data.error || "Could not build quiz questions right now.");
        }
        loadedQs = data.questions.slice(0, 3);
      }
      setQuizQs(loadedQs);
      quizQsRef.current = loadedQs;
      await askQuizQuestion(loadedQs, 0);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not build quiz questions right now.";
      setPhase("ready");
      announce(msg);
      await speakFeedbackAndReset([msg]);
    }
  }, [announce, askQuizQuestion, parsed.languageId, parsed.level, parsed.sourceId, speakFeedbackAndReset, stopAudio]);

  // Load source text + optional Reading Buddy availability check
  useEffect(() => {
    let active = true;
    stopAudio();

    if (isReadingBuddyFeatureEnabled()) {
      void fetch("/api/voice-agent/status")
        .then((r) => (r.ok ? r.json() : null))
        .then((d: ReadingBuddyStatusConfig | null) => {
          if (active && d?.configured) setBuddyConfig(d);
        })
        .catch(() => {});
    }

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
          setPageText(match.text);
          setSourceKind("sample");
          const sents = splitReadAlongSentences(match.text);
          setSentences(sents);
          const saved = Number(window.localStorage.getItem(`${POS_KEY_PREFIX}${sourceId}`) || "0");
          setCurrentIdx(Number.isFinite(saved) && saved >= 0 && saved < sents.length ? saved : 0);
          setPhase("ready");
          announce(
            buildListenIntroLine({
              title: match.title,
              sourceKind: "sample",
              languageId: parsed.languageId,
            })
          );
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
          sourceKind?: string;
          isSample?: boolean;
        };
        if (!active) return;
        if (!data.ok || !data.text?.trim()) {
          if (trySampleFallback()) return;
          setPhase("expired");
          announce(strings.expired);
          return;
        }
        const resolvedKind = normalizeListenSourceKind(
          data.sourceKind,
          Boolean(data.isSample || sourceId.startsWith("sample_"))
        );
        const resolvedTitle = data.title || "Reading page";
        setTitle(resolvedTitle);
        setPageText(data.text);
        setSourceKind(resolvedKind);
        const sents = splitReadAlongSentences(data.text);
        setSentences(sents);
        try {
          const saved = Number(window.localStorage.getItem(`${POS_KEY_PREFIX}${sourceId}`) || "0");
          setCurrentIdx(Number.isFinite(saved) && saved >= 0 && saved < sents.length ? saved : 0);
        } catch {
          setCurrentIdx(0);
        }
        setPhase("ready");
        announce(
          buildListenIntroLine({
            title: resolvedTitle,
            sourceKind: resolvedKind,
            languageId: parsed.languageId,
          })
        );
      } catch {
        if (!active) return;
        if (sourceId.startsWith("sample_")) {
          const rawId = sourceId.slice("sample_".length);
          const match = SAMPLE_INPUTS.find((s) => s.id === rawId);
          if (match) {
            setTitle(match.title);
            setPageText(match.text);
            setSourceKind("sample");
            setSentences(splitReadAlongSentences(match.text));
            setPhase("ready");
            announce(
              buildListenIntroLine({
                title: match.title,
                sourceKind: "sample",
                languageId: parsed.languageId,
              })
            );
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
      stopThinkingTick();
      cleanupMic();
      stopAudio();
    };
  }, [announce, cleanupMic, parsed.languageId, parsed.sourceId, stopAudio, stopThinkingTick, strings.expired]);

  // Speak one short intro on open (or expired message); respects browser autoplay policies
  useEffect(() => {
    if (introSpoken) return;
    if (phase === "expired") {
      setIntroSpoken(true);
      const mySeq = ++playingSeqRef.current;
      void speakOne(strings.expired, mySeq).catch(() => {
        setIntroBlocked(true);
      });
    } else if (phase === "ready" && title) {
      setIntroSpoken(true);
      const mySeq = ++playingSeqRef.current;
      const introLine = buildListenIntroLine({
        title,
        sourceKind,
        languageId: parsed.languageId,
      });
      void speakOne(introLine, mySeq)
        .then(() => setIntroBlocked(false))
        .catch(() => setIntroBlocked(true));
    }
  }, [introSpoken, parsed.languageId, phase, sourceKind, speakOne, strings.expired, title]);

  const handleReplayInstructions = useCallback(() => {
    const line =
      phaseRef.current === "expired"
        ? strings.expired
        : buildListenIntroLine({
            title: title || "Reading page",
            sourceKind,
            languageId: parsed.languageId,
          });
    setIntroBlocked(false);
    stopAudio();
    const mySeq = playingSeqRef.current;
    void speakOne(line, mySeq)
      .then(() => {
        if (phaseRef.current !== "expired") setPhase("ready");
      })
      .catch(() => {
        setIntroBlocked(true);
      });
  }, [parsed.languageId, sourceKind, speakOne, stopAudio, strings.expired, title]);

  // Keyboard shortcuts: Space (when not on a button/link) = Play/Pause, A = Ask, Q = Quiz, R = Repeat, Esc = Stop
  useEffect(() => {
    const onKeyDown = (evt: KeyboardEvent) => {
      if (evt.metaKey || evt.ctrlKey || evt.altKey) return;
      const target = evt.target as HTMLElement | null;
      const action = mapListenShortcutKey(
        evt.key,
        target?.tagName,
        target?.getAttribute?.("role")
      );
      if (!action) return;
      if (action === "toggle_play") {
        evt.preventDefault();
        handleTogglePlay();
      } else if (action === "ask") {
        evt.preventDefault();
        startVoiceAsk();
      } else if (action === "quiz") {
        evt.preventDefault();
        void startVoiceQuiz();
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
  }, [handleRepeat, handleStop, handleTogglePlay, startVoiceAsk, startVoiceQuiz]);

  if (phase === "expired") {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-black p-6 text-center text-white">
        <h1 className="text-2xl font-bold leading-snug sm:text-3xl">
          Listening link expired
        </h1>
        <p role="alert" aria-live="assertive" className="max-w-md text-xl leading-relaxed text-yellow-200">
          {strings.expired}
        </p>
        <p className="max-w-md text-sm text-zinc-300">
          Testing note: human TalkBack and VoiceOver testing on physical devices has not yet been verified.
        </p>
      </main>
    );
  }

  const isReading = phase === "playing" || phase === "synthesizing";
  const isListening = phase === "listening";
  const isQuizBusy =
    phase === "quiz_loading" || phase === "quiz_speaking" || phase === "quiz_listening";

  return (
    <main className="flex min-h-dvh flex-col bg-black text-white">
      <h1 className="sr-only">{title ? `Listen to ${title}` : "Sutradhar Listen mode"}</h1>

      {/* Always-live screen reader status region */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/25 bg-zinc-950 px-4 py-3 text-center text-base font-medium text-white">
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="min-w-0 flex-1"
        >
          <p className="truncate font-bold">{title || "Loading page…"}</p>
          <p className="mt-0.5 text-sm text-yellow-200">{statusMsg}</p>
        </div>
        {(introBlocked || phase !== "loading") && (
          <button
            type="button"
            onClick={handleReplayInstructions}
            className="min-h-[44px] shrink-0 cursor-pointer rounded-xl border-2 border-white/80 bg-zinc-900 px-3.5 text-sm font-semibold text-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-yellow-300 motion-reduce:transition-none"
          >
            Replay instructions
          </button>
        )}
      </div>

      {/* Low-confidence transcript confirmation bar */}
      {pendingConfirm && (
        <div
          role="alert"
          aria-live="assertive"
          className="flex flex-wrap items-center justify-center gap-3 border-b border-yellow-400/50 bg-yellow-950 px-4 py-3 text-center text-white"
        >
          <p className="text-base font-semibold">
            I heard &ldquo;{pendingConfirm.transcript}&rdquo;. Use this?
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={confirmPendingTranscript}
              className="min-h-[44px] cursor-pointer rounded-xl border-2 border-white bg-emerald-700 px-5 text-base font-bold text-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-yellow-300"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={retryPendingTranscript}
              className="min-h-[44px] cursor-pointer rounded-xl border-2 border-white bg-zinc-800 px-5 text-base font-bold text-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-yellow-300"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Three huge plain stacked buttons (visible text = accessible name; hints linked via aria-describedby) */}
      <div className="grid flex-1 grid-rows-3 gap-3 p-3">
        <button
          type="button"
          onClick={handleTogglePlay}
          aria-pressed={isReading}
          aria-describedby="listen-play-hint"
          className="flex min-h-[120px] w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-4 border-white bg-blue-800 px-6 py-8 text-center text-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-yellow-300"
        >
          <span className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            {isReading ? "Pause" : "Play"}
          </span>
          <span id="listen-play-hint" className="mt-2 text-lg font-medium text-blue-100">
            {sentences.length > 0
              ? `Sentence ${currentIdx + 1} of ${sentences.length}. Use Play again to resume where you paused.`
              : "Loading page"}
          </span>
        </button>

        <button
          type="button"
          onClick={startVoiceAsk}
          aria-pressed={isListening}
          aria-describedby="listen-ask-hint"
          className={`flex min-h-[120px] w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-4 border-white px-6 py-8 text-center text-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-yellow-300 ${
            isListening ? "bg-red-800" : "bg-emerald-800"
          }`}
        >
          <span className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            {isListening ? "Stop asking" : phase === "thinking" ? "Thinking…" : "Ask a question"}
          </span>
          <span id="listen-ask-hint" className="mt-2 text-lg font-medium text-emerald-100">
            {isListening ? "Listening — tap again to stop" : "Tap and speak"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void startVoiceQuiz()}
          aria-pressed={isQuizBusy}
          aria-describedby="listen-quiz-hint"
          className={`flex min-h-[120px] w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-4 border-white px-6 py-8 text-center text-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-yellow-300 ${
            phase === "quiz_listening" ? "bg-red-800" : "bg-amber-800"
          }`}
        >
          <span className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            {phase === "quiz_loading"
              ? "Building quiz…"
              : phase === "quiz_listening"
                ? "Stop quiz"
                : "Quiz me"}
          </span>
          <span id="listen-quiz-hint" className="mt-2 text-lg font-medium text-amber-100">
            {quizQs.length > 0 && isQuizBusy
              ? `Question ${quizIdx + 1} of ${quizQs.length}`
              : "3 questions by voice"}
          </span>
        </button>
      </div>

      {/* Optional small 4th button only when Reading Buddy flag is on and configured */}
      {isReadingBuddyFeatureEnabled() && buddyConfig?.configured && (
        <div className="px-3 pb-3">
          {!buddyOpen ? (
            <button
              type="button"
              onClick={() => {
                handleStop();
                setBuddyOpen(true);
              }}
              className="min-h-[52px] w-full cursor-pointer rounded-xl border-2 border-white/60 bg-zinc-900 px-4 text-base font-semibold text-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-yellow-300"
            >
              Talk to Reading Buddy
            </button>
          ) : (
            <div className="rounded-xl bg-white p-2 text-black">
              <ReadingBuddyCard
                config={buddyConfig}
                pageTitle={title || "Book page"}
                pageText={pageText}
                questions={quizQs.slice(0, 3)}
                languageId={parsed.languageId}
                kidMode={parsed.level === "easy"}
                onOpenPageTalk={() => setBuddyOpen(false)}
                onCallEnded={() => setBuddyOpen(false)}
                onClose={() => setBuddyOpen(false)}
              />
            </div>
          )}
        </div>
      )}
      <footer className="border-t border-white/20 bg-zinc-950 px-4 py-3 text-center text-sm text-zinc-200">
        <p>
          Keyboard shortcuts: Space plays or pauses (outside buttons), A asks a question, Q starts Quiz me, R repeats the last sentence, Escape stops playback.
        </p>
        <p className="mt-1 text-yellow-200">
          Testing note: human TalkBack and VoiceOver testing on physical devices has not yet been verified.
        </p>
      </footer>
    </main>
  );
}
