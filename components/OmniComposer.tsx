"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { AudioWaveform } from "./AudioWaveform";
import {
  ArrowRightIcon,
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
import type { QuizQuestionItem } from "./BookQuizCard";
import { FullPageDropOverlay } from "./FullPageDropOverlay";
import { ChangePageModal } from "./ChangePageModal";
import { ListenLinkModal } from "./ListenLinkModal";
import { MessageList, type MessageItem } from "./MessageList";
import type { PreparedChapterPage } from "./PdfChapterPicker";
import { TalkModeButton } from "./TalkModeButton";

const BookQuizCard = dynamic(
  () => import("./BookQuizCard").then((m) => m.BookQuizCard),
  { ssr: false }
);
const ReadingTrail = dynamic(
  () => import("./ReadingTrail").then((m) => m.ReadingTrail),
  { ssr: false }
);
const TracePanel = dynamic(
  () => import("./TracePanel").then((m) => m.TracePanel),
  { ssr: false }
);
const WhatIReadPanel = dynamic(
  () => import("./WhatIReadPanel").then((m) => m.WhatIReadPanel),
  { ssr: false }
);
const WordHelpPopover = dynamic(
  () => import("./WordHelpPopover").then((m) => m.WordHelpPopover),
  { ssr: false }
);

// Lazy-load modals and secondary cards closed on initial paint to trim First Load JS
const CameraCaptureModal = dynamic(
  () => import("./CameraCaptureModal").then((m) => m.CameraCaptureModal),
  { ssr: false }
);
const ExhibitQrModal = dynamic(
  () => import("./ExhibitQrModal").then((m) => m.ExhibitQrModal),
  { ssr: false }
);
const PasteTextModal = dynamic(
  () => import("./PasteTextModal").then((m) => m.PasteTextModal),
  { ssr: false }
);
const PdfChapterPicker = dynamic(
  () => import("./PdfChapterPicker").then((m) => m.PdfChapterPicker),
  { ssr: false }
);
const ReadingReceiptCard = dynamic(
  () => import("./ReadingReceiptCard").then((m) => m.ReadingReceiptCard),
  { ssr: false }
);
const ShareCardModal = dynamic(
  () => import("./ShareCardModal").then((m) => m.ShareCardModal),
  { ssr: false }
);
const SettingsSheet = dynamic(
  () => import("./SettingsSheet").then((m) => m.SettingsSheet),
  { ssr: false }
);
const ReadAloudCoachCard = dynamic(
  () => import("./ReadAloudCoachCard").then((m) => m.ReadAloudCoachCard),
  { ssr: false }
);
const TeachBackCard = dynamic(
  () => import("./TeachBackCard").then((m) => m.TeachBackCard),
  { ssr: false }
);
const ReviewDeckCard = dynamic(
  () => import("./ReviewDeckCard").then((m) => m.ReviewDeckCard),
  { ssr: false }
);
const PageTalkCard = dynamic(
  () => import("./PageTalkCard").then((m) => m.PageTalkCard),
  { ssr: false }
);
const FamilyCardPanel = dynamic(
  () => import("./FamilyCardPanel").then((m) => m.FamilyCardPanel),
  { ssr: false }
);
const ReadingBuddyCard = dynamic(
  () => import("./ReadingBuddyCard").then((m) => m.ReadingBuddyCard),
  { ssr: false }
);
import { isReadingBuddyFeatureEnabled } from "@/lib/voice-agent";
import type { ReadingBuddyStatusConfig } from "./ReadingBuddyCard";
import type { PageTalkTurn } from "@/lib/page-talk";
import type { PageSaysResult } from "@/lib/page-says";
import {
  buildChapterCombinedText,
  extractChapterMetaFromContext,
  extractPageCitations,
  fetchWithSingleRetry,
  jumpToPageMarkerLine,
  MAX_CHAPTER_CHARS,
  type ChapterTaskKind,
} from "@/lib/pdf-chapter";
import {
  normalizeReadingLevel,
  READING_LEVEL_KEY,
  READING_LEVELS,
  stepReadingLevel,
  type ReadingLevel,
} from "@/lib/reading-level";
import {
  buildReadingReceipt,
  type ReadingReceiptSummary,
} from "@/lib/reading-receipt";
import { StudioTabBar } from "./StudioTabBar";
import {
  computeCurrentGuideStep,
  FIRST_VISIT_TIPS_KEY,
  getPlainVoiceLabel,
  GUIDE_STEPS,
  isDevModeEnabledFromSearch,
  LANGUAGE_STORAGE_KEY,
  STUDIO_TABS,
  toStudentFriendlyError,
  type StudioTab,
} from "@/lib/ux-flow";
import {
  IDGAH_TOUR_PRESELECTED,
  IDGAH_TOUR_QUIZ,
  IDGAH_TOUR_REMEMBER_POINTS,
  isJudgeTourComplete,
  JUDGE_TOUR_STEPS,
  waitForVisibleTourTarget,
} from "@/lib/judge-tour";
import {
  DEFAULT_USER_SETTINGS,
  normalizeUserSettings,
  SETTINGS_STORAGE_KEY,
  type UserSettings,
} from "@/lib/settings";
import {
  buildShareCardPayloadForReceipt,
  type ShareCardPayload,
} from "@/lib/share-card";
import type { TeachBackResult } from "@/lib/teach-back";
import {
  addCustomCardToDeck,
  addWrongQuestionsToDeck,
  applyReviewResult,
  exportReviewDeckJson,
  getDueReviewCards,
  importReviewDeckJson,
  REVIEW_DAYS_KEY,
  REVIEW_DECK_KEY,
  type ReviewCard,
} from "@/lib/review-deck";
import { shuffleQuizOptions, validateQuizQuestions } from "@/lib/quiz-source";
import {
  applyWordMatchToDeck,
  IDGAH_STARTER_WORDS,
} from "@/lib/word-game";
import {
  buildWordCacheKey,
  buildWordReviewQuestion,
  normalizeSelectedPhrase,
  SAVED_WORDS_KEY,
  upsertSavedWord,
  type SavedWord,
} from "@/lib/word-help";
import type { WordHelpPopoverState } from "./WordHelpPopover";
import {
  buildSentenceChunkList,
  clampSentenceIndex,
  estimateWordHighlightIndex,
  splitReadAlongSentences,
  type ReadAlongState,
} from "@/lib/read-along";

function findBestMatchingLineIndex(ocrText: string, sentence: string): number {
  const lines = ocrText.split(/\r?\n/);
  const words = sentence
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  if (words.length === 0) return -1;

  let bestIdx = -1;
  let bestScore = 0;
  for (let i = 0; i < lines.length; i++) {
    const lineLower = lines[i].toLowerCase();
    if (!lineLower.trim()) continue;
    let score = 0;
    for (const w of words) {
      if (lineLower.includes(w)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestScore > 0 ? bestIdx : -1;
}
import {
  guessPageTitle,
  localDayKey,
  READING_TRAIL_KEY,
  recordQuizScoreInTrail,
  recordReadAloudInTrail,
  recordReadingBuddyInTrail,
  upsertTrailEntry,
  type ReadingTrailEntry,
} from "@/lib/reading-trail";
import {
  AudioPlaybackController,
  type AudioPlaybackStatus,
} from "@/lib/audio-queue";
import { getOutputLanguage, isAllowedLanguageId, OUTPUT_LANGUAGES } from "@/lib/languages";
import { isValidPersonaId, PERSONA_LIST, PERSONAS_BY_ID } from "@/lib/personas-meta";
import {
  classifySampleAudioCoverage,
  lookupCachedSampleAnswer,
  type SampleCacheBundle,
} from "@/lib/sample-cache";
import {
  resolveCompareQuery,
  SAMPLE_INPUTS,
  type SampleInput,
} from "@/lib/sample-inputs";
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
const GUIDE_MODE_STORAGE_KEY = "sutradhar_guide_mode";

interface StreamMetaPayload {
  sessionId: string;
  sessionFound?: boolean;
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

async function compressImageIfNeeded(file: File, dataSaver = false): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  if (typeof createImageBitmap !== "function") return file;

  try {
    const bitmap = await createImageBitmap(file);
    const maxEdge = Math.max(bitmap.width, bitmap.height);
    const dimLimit = dataSaver ? 1280 : MAX_IMAGE_DIM;
    const sizeTarget = dataSaver ? 1.2 * 1024 * 1024 : TARGET_UPLOAD_BYTES;
    if (maxEdge <= dimLimit && file.size <= sizeTarget) {
      bitmap.close();
      return file;
    }

    const scaleSteps = [1, 0.85, 0.7].map((factor) =>
      Math.min(1, (dimLimit * factor) / maxEdge)
    );
    const qualitySteps = dataSaver ? [0.62, 0.5, 0.4] : [0.85, 0.74, 0.62, 0.5];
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
        if (blob.size <= sizeTarget) {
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
  const sourceRevRef = useRef(0);
  const lastPreviewUrlRef = useRef<string | null>(null);
  const lastProcessedFileHashRef = useRef<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const sessionIdRef = useRef<string>("");
  const manualLangChangeRef = useRef(0);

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
  const sampleCachePromiseRef = useRef<Promise<SampleCacheBundle | null> | null>(null);
  const scrollCleanupRef = useRef<(() => void) | null>(null);
  const consumedDeepLinkRef = useRef<string | null>(null);

  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [showSarvamFlow, setShowSarvamFlow] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [userSettings, setUserSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const voiceSpeedRef = useRef(1.0);
  const preKidLevelRef = useRef<ReadingLevel>("standard");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [stage, setStage] = useState<"idle" | "ingesting" | "generating">("idle");
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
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
  const [readAlongState, setReadAlongState] = useState<ReadAlongState | null>(null);
  const readAlongMetaRef = useRef<{
    targetId: string;
    sentences: string[];
    startIndex: number;
    personaId: PersonaId;
    languageCode: string;
    speaker: string;
    reducedMotion: boolean;
  } | null>(null);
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
  const [compareScope, setCompareScope] = useState<{
    sourceId: string;
    languageId: string;
  } | null>(null);
  const [comparing, setComparing] = useState(false);
  const [guideMode, setGuideMode] = useState<"plaque" | "book">("book");
  const [readingLevel, setReadingLevel] = useState<ReadingLevel>("standard");
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestionItem[]>([]);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [quizRunId, setQuizRunId] = useState(0);
  const [activeQuizHash, setActiveQuizHash] = useState<string | null>(null);
  const quizAbortRef = useRef<AbortController | null>(null);
  const quizRetryTimerRef = useRef<number | null>(null);
  const quizDeadlineTimerRef = useRef<number | null>(null);
  const quizRequestIdRef = useRef(0);
  const [activeReceipt, setActiveReceipt] = useState<{
    sourceHash: string;
    sourceTitle: string;
    receipt: ReadingReceiptSummary;
    isTourSample?: boolean;
  } | null>(null);
  const [rememberPoints, setRememberPoints] = useState<string[]>([]);
  const [rememberLoading, setRememberLoading] = useState(false);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [tourPreviewWords, setTourPreviewWords] = useState<SavedWord[]>([]);
  const [quizInitialSelected, setQuizInitialSelected] = useState<
    Record<number, number> | undefined
  >(undefined);
  const tourStepRef = useRef<number | null>(null);
  const tourTimerRef = useRef<number | null>(null);
  const tourSnapshotRef = useRef<{
    guideMode: "plaque" | "book";
    activeTab: StudioTab;
    selectedPersona: PersonaId;
    outputLanguageId: string;
    visualContext: VisualContext | null;
    activeSampleId: string | null;
    messages: MessageItem[];
    quizQuestions: QuizQuestionItem[];
    quizInitialSelected: Record<number, number> | undefined;
    quizError: string | null;
    quizLoading: boolean;
    activeQuizHash: string | null;
    quizRunId: number;
    activeReceipt: {
      sourceHash: string;
      sourceTitle: string;
      receipt: ReadingReceiptSummary;
      isTourSample?: boolean;
    } | null;
    rememberPoints: string[];
    pageTalkOpen: boolean;
    pageTalkTurns: PageTalkTurn[];
    pageTalkCached: boolean;
    pageTalkError: string | null;
    familyCardOpen: boolean;
    highlightedLineIndex: number | null;
    readAlongState: ReadAlongState | null;
    question: string;
    lastRouting: RoutingDecision | null;
    lastStats: TurnLatencyStats | null;
    activeMeta: StreamMetaPayload | null;
    notice: string | null;
  } | null>(null);
  const exitJudgeTourRef = useRef<(() => void) | null>(null);
  const startJudgeTourRef = useRef<(() => void) | null>(null);
  const applySampleRef = useRef<
    ((sample: SampleInput, opts?: { autoAsk?: boolean; overridePersona?: PersonaId; overrideLang?: string; fromDeepLink?: boolean }) => void) | null
  >(null);
  const pickActionRef = useRef<((action: "camera" | "upload" | "paste") => void) | null>(null);
  const dropFileRef = useRef<((file: File) => void) | null>(null);
  const prefetchedPageTalkRef = useRef<Record<string, PageTalkTurn[]> | null>(null);
  const [teachBackOpen, setTeachBackOpen] = useState(false);
  const [readAloudOpen, setReadAloudOpen] = useState(false);
  const [familyCardOpen, setFamilyCardOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<StudioTab>("read");
  const [devFlagFromUrl, setDevFlagFromUrl] = useState(false);
  const [readingBuddyOpen, setReadingBuddyOpen] = useState(false);
  const [readingBuddyRunId, setReadingBuddyRunId] = useState(0);
  const [voiceAgentStatus, setVoiceAgentStatus] = useState<"idle" | "connecting" | "active" | "error">("idle");
  const [readingBuddyConfig, setReadingBuddyConfig] =
    useState<ReadingBuddyStatusConfig | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [pageTalkOpen, setPageTalkOpen] = useState(false);
  const [pageTalkTurns, setPageTalkTurns] = useState<PageTalkTurn[]>([]);
  const [pageTalkLoading, setPageTalkLoading] = useState(false);
  const [pageTalkError, setPageTalkError] = useState<string | null>(null);
  const [pageTalkCached, setPageTalkCached] = useState(false);
  const [pageTalkLanguageId, setPageTalkLanguageId] = useState<string>("en-IN");
  const [pageSaysByMsgId, setPageSaysByMsgId] = useState<Record<string, PageSaysResult>>({});
  const [pageSaysLoadingId, setPageSaysLoadingId] = useState<string | null>(null);
  const [lastTeachBack, setLastTeachBack] = useState<TeachBackResult | null>(null);
  const [shareCardPayload, setShareCardPayload] = useState<ShareCardPayload | null>(null);
  const lastQuizWasRetryRef = useRef(false);
  const lastQuizOptionsRef = useRef<
    { savedPageText?: string; hash?: string; languageId?: string; focusLines?: string[] } | undefined
  >(undefined);
  const [readingTrail, setReadingTrail] = useState<ReadingTrailEntry[]>([]);
  const [reviewDeck, setReviewDeck] = useState<ReviewCard[]>([]);
  const [reviewDays, setReviewDays] = useState<string[]>([]);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [savedWords, setSavedWords] = useState<SavedWord[]>([]);
  const [wordPopover, setWordPopover] = useState<WordHelpPopoverState | null>(null);
  const [speakingWord, setSpeakingWord] = useState<string | null>(null);
  const wordMetaRef = useRef<{ sourceHash: string; sourceTitle: string }>({
    sourceHash: "none",
    sourceTitle: "Source",
  });
  const wordClientCacheRef = useRef<Map<string, { meaning: string; example: string }>>(new Map());
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [sourceResetKey, setSourceResetKey] = useState("init");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [pendingPdfFile, setPendingPdfFile] = useState<File | null>(null);
  const [pdfPickerOpen, setPdfPickerOpen] = useState(false);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [changePageOpen, setChangePageOpen] = useState(false);
  const [listenLinkOpen, setListenLinkOpen] = useState(false);
  const handleCloseListenLink = useCallback(() => setListenLinkOpen(false), []);
  const [isReplacingSource, setIsReplacingSource] = useState(false);
  const [pastingSource, setPastingSource] = useState(false);
  const [chapterProgress, setChapterProgress] = useState<string | null>(null);
  const [chapterMeta, setChapterMeta] = useState<{
    pageRange: string;
    pageNumbers: number[];
    fileName: string;
  } | null>(null);
  const [failedChapterPages, setFailedChapterPages] = useState<
    Array<{ pageNumber: number; fileName: string; imageBlob: Blob; error: string }>
  >([]);
  const chapterCollectedRef = useRef<Array<{ pageNumber: number; text: string }>>([]);
  const [explainPageNum, setExplainPageNum] = useState<number>(1);
  const [talkRelistenTrigger, setTalkRelistenTrigger] = useState(0);
  const progressStartRef = useRef<number | null>(null);
  const userInteractedRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const sttCancelledRef = useRef(false);
  const sttChunksRef = useRef<BlobPart[]>([]);

  useEffect(() => {
    let savedId = "";
    try {
      savedId = window.localStorage.getItem(SESSION_STORAGE_KEY) || "";
      if (savedId && /^sess_[a-f0-9]{32}$/.test(savedId)) {
        sessionIdRef.current = savedId;
        setSessionId(savedId);
      } else {
        savedId = "";
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
      const savedMode = window.localStorage.getItem(GUIDE_MODE_STORAGE_KEY);
      if (savedMode === "book" || savedMode === "plaque") {
        setGuideMode(savedMode);
      }
      const savedLang = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (savedLang && isAllowedLanguageId(savedLang)) {
        setOutputLanguageId(savedLang);
      }
      if (isDevModeEnabledFromSearch(window.location.search, false)) {
        setDevFlagFromUrl(true);
      }
      const savedLevel = window.localStorage.getItem(READING_LEVEL_KEY);
      if (savedLevel) setReadingLevel(normalizeReadingLevel(savedLevel));
      const rawSettings = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (rawSettings) {
        const parsed = normalizeUserSettings(JSON.parse(rawSettings) as Partial<UserSettings>);
        setUserSettings(parsed);
        voiceSpeedRef.current = parsed.voiceSpeed;
        document.documentElement.dataset.easyFont = parsed.easyReadingFont ? "true" : "false";
        if (parsed.dataSaver || !parsed.autoPlayVoice) setVoiceEnabled(false);
        if (parsed.kidMode) setReadingLevel("easy");
      }
    } catch {
      // Ignore storage restrictions
    }

    // Load localStorage Reading Trail & spaced-repetition Review Deck (no DB / no login)
    try {
      const rawTrail = window.localStorage.getItem(READING_TRAIL_KEY);
      if (rawTrail) {
        const parsed = JSON.parse(rawTrail) as ReadingTrailEntry[];
        if (Array.isArray(parsed)) setReadingTrail(parsed);
      }
      const rawDeck = window.localStorage.getItem(REVIEW_DECK_KEY);
      if (rawDeck) {
        const parsedDeck = JSON.parse(rawDeck) as ReviewCard[];
        if (Array.isArray(parsedDeck)) setReviewDeck(parsedDeck);
      }
      const rawDays = window.localStorage.getItem(REVIEW_DAYS_KEY);
      if (rawDays) {
        const parsedDays = JSON.parse(rawDays) as string[];
        if (Array.isArray(parsedDays)) setReviewDays(parsedDays);
      }
      const rawWords = window.localStorage.getItem(SAVED_WORDS_KEY);
      if (rawWords) {
        const parsedWords = JSON.parse(rawWords) as SavedWord[];
        if (Array.isArray(parsedWords)) setSavedWords(parsedWords);
      }
    } catch {
      // Ignore storage restrictions
    }

    const onOpenReview = () => {
      setActiveTab("practice");
      setReviewOpen(true);
      document.getElementById("studio")?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    window.addEventListener("sutradhar:open-review", onOpenReview);

    // Track first user interaction to satisfy browser autoplay rules
    const markInteracted = () => {
      userInteractedRef.current = true;
    };
    window.addEventListener("pointerdown", markInteracted, { once: true, passive: true });
    window.addEventListener("keydown", markInteracted, { once: true, passive: true });

    // Load static sample cache once (zero API calls for default sample demos)
    const fetchSamplesBundle = () => {
      const p = fetch("/cache/samples.json")
        .then((r) => {
          if (!r.ok) return null;
          const ct = (r.headers.get("content-type") || "").toLowerCase();
          if (ct && !ct.includes("json")) return null;
          return r.json();
        })
        .then((bundle: SampleCacheBundle | null) => {
          if (bundle && bundle.samples) {
            sampleCacheRef.current = bundle;
            return bundle;
          }
          return null;
        })
        .catch(() => null);
      sampleCachePromiseRef.current = p;
      return p;
    };
    void fetchSamplesBundle()
      .finally(() => {
        // Support exhibit deep links: /?sample=<id>&persona=<id>&lang=<code> (consume once)
        const params = new URLSearchParams(window.location.search);
        const sId = params.get("sample")?.trim();
        const pId = params.get("persona")?.trim();
        const lId = params.get("lang")?.trim();
        if (lId && isAllowedLanguageId(lId)) setOutputLanguageId(lId);
        if (pId && isValidPersonaId(pId)) setSelectedPersona(pId);
        if (sId) {
          const dlKey = `${sId}|${pId || ""}|${lId || ""}`;
          if (consumedDeepLinkRef.current === dlKey) return;
          consumedDeepLinkRef.current = dlKey;
          const match = SAMPLE_INPUTS.find((s) => s.id === sId);
          if (match) {
            const chosenPersona = pId && isValidPersonaId(pId) ? pId : match.personaId;
            const chosenLang = lId && isAllowedLanguageId(lId) ? lId : "en-IN";
            applySampleRef.current?.(match, {
              autoAsk: true,
              overridePersona: chosenPersona,
              overrideLang: chosenLang,
              fromDeepLink: true,
            });
            window.dispatchEvent(new CustomEvent("sutradhar:sample-loaded", { detail: { sampleId: match.id } }));
            window.setTimeout(() => {
              const el = document.querySelector(`[data-sample-source="sample_${match.id}"]`);
              if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
            }, 60);
          }
        }
      });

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
                const restoredChapter = extractChapterMetaFromContext(s.activeVisualContext);
                if (restoredChapter) {
                  setChapterMeta(restoredChapter);
                  setExplainPageNum(restoredChapter.pageNumbers[0] || 1);
                }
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
                    readingLevel: t.readingLevel,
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
              audio.ontimeupdate = null;
              signal.removeEventListener("abort", onAbort);
            };
            const onAbort = () => {
              audio.pause();
              cleanup();
              reject(new DOMException("Aborted", "AbortError"));
            };

            signal.addEventListener("abort", onAbort, { once: true });
            audio.src = url;
            audio.ontimeupdate = () => {
              const meta = readAlongMetaRef.current;
              if (!meta || meta.reducedMotion || !Number.isFinite(audio.duration) || audio.duration <= 0) {
                return;
              }
              const progress = Math.max(0, Math.min(1, audio.currentTime / audio.duration));
              setReadAlongState((prev) => {
                if (!prev || prev.targetId !== meta.targetId) return prev;
                const activeSentence = meta.sentences[prev.sentenceIndex] || "";
                const nextWord = estimateWordHighlightIndex(activeSentence, progress);
                if (nextWord === prev.wordIndex) return prev;
                return { ...prev, wordIndex: nextWord };
              });
            };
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
            pace: voiceSpeedRef.current,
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
        const meta = readAlongMetaRef.current;
        if (meta && (state.status === "synthesizing" || state.status === "playing" || state.status === "paused")) {
          const seqIdx = Math.max(0, state.currentSequence - 1);
          const sentenceIndex = clampSentenceIndex(meta.startIndex + seqIdx, meta.sentences.length);
          setReadAlongState((prev) => ({
            targetId: meta.targetId,
            sentenceIndex,
            wordIndex:
              meta.reducedMotion
                ? -1
                : prev && prev.targetId === meta.targetId && prev.sentenceIndex === sentenceIndex
                  ? prev.wordIndex
                  : 0,
            totalSentences: meta.sentences.length,
            reducedMotion: meta.reducedMotion,
          }));
        } else if (
          state.status === "done" ||
          state.status === "cancelled" ||
          state.status === "fallback" ||
          state.status === "idle"
        ) {
          setReadAlongState(null);
        }
        if (state.status === "done") {
          setTalkRelistenTrigger((n) => n + 1);
        }
        if (state.speaker) setActiveSpeaker(state.speaker);
        if (typeof state.firstAudioMs === "number") {
          setTtsFirstAudioMs(state.firstAudioMs);
          setLastStats((prev) =>
            prev ? { ...prev, ttsFirstAudioMs: state.firstAudioMs } : prev
          );
          setMessages((prev) => {
            const idx = [...prev].reverse().findIndex((m) => m.role === "assistant");
            if (idx < 0) return prev;
            const targetIdx = prev.length - 1 - idx;
            return prev.map((m, i) =>
              i === targetIdx && m.stats
                ? { ...m, stats: { ...m.stats, ttsFirstAudioMs: state.firstAudioMs } }
                : m
            );
          });
        }
        if (state.error) setTtsError(state.error);
        else if (state.status === "synthesizing" || state.status === "playing") {
          setTtsError(null);
        }
      },
    });
    audioControllerRef.current = controller;

    const scrollToSampleAnswer = (sampleId: string) => {
      scrollCleanupRef.current?.();
      const selector = `[data-sample-source="sample_${sampleId}"]`;
      const tryScroll = () => {
        const answerEl = document.querySelector(selector);
        if (answerEl) {
          answerEl.scrollIntoView({ behavior: "smooth", block: "center" });
          return true;
        }
        return false;
      };
      if (tryScroll()) return;

      let done = false;
      const cleanup = () => {
        if (done) return;
        done = true;
        observer.disconnect();
        window.clearTimeout(timer);
        if (scrollCleanupRef.current === cleanup) scrollCleanupRef.current = null;
      };
      const observer = new MutationObserver(() => {
        if (tryScroll()) cleanup();
      });
      observer.observe(document.body, { childList: true, subtree: true });
      const timer = window.setTimeout(() => {
        if (!tryScroll()) {
          document.getElementById("studio")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        cleanup();
      }, 3000);
      scrollCleanupRef.current = cleanup;
    };

    const handleLoadSampleDetail = (detail?: {
      sampleId?: string;
      personaId?: PersonaId;
      languageId?: string;
      scrollToAnswer?: boolean;
      handled?: boolean;
    }) => {
      const match =
        (detail?.sampleId
          ? SAMPLE_INPUTS.find((s) => s.id === detail.sampleId)
          : undefined) ||
        SAMPLE_INPUTS.find((s) => s.personaId === detail?.personaId) ||
        SAMPLE_INPUTS[0];
      if (!match) return;
      if (detail) detail.handled = true;

      const run = () => {
        if (!applySampleRef.current) return;
        applySampleRef.current(match, {
          autoAsk: true,
          overridePersona: detail?.personaId,
          overrideLang: detail?.languageId,
        });
        window.dispatchEvent(new CustomEvent("sutradhar:sample-loaded", { detail: { sampleId: match.id } }));
        if (detail?.scrollToAnswer) {
          scrollToSampleAnswer(match.id);
        }
      };

      if (sampleCacheRef.current) {
        run();
        return;
      }
      // Wait for static /cache/samples.json before falling back to live API calls
      const pending = sampleCachePromiseRef.current ?? fetchSamplesBundle();
      void pending.finally(run);
    };

    const onLoadSample = (evt: Event) => {
      const custom = evt as CustomEvent<{
        sampleId?: string;
        personaId?: PersonaId;
        languageId?: string;
        scrollToAnswer?: boolean;
        handled?: boolean;
      }>;
      handleLoadSampleDetail(custom.detail);
    };
    window.addEventListener("omni:load-sample", onLoadSample);

    // Signal HeroLauncher that OmniComposer is ready to intercept deep links cleanly
    const winReady = window as unknown as {
      __sutradharReady?: boolean;
      __sutradharPendingSample?: { sampleId?: string; personaId?: PersonaId; languageId?: string; scrollToAnswer?: boolean };
    };
    winReady.__sutradharReady = true;
    window.dispatchEvent(new CustomEvent("sutradhar:ready"));

    // Drain any sample click dispatched before OmniComposer finished hydrating (consume once)
    if (winReady.__sutradharPendingSample) {
      const queued = winReady.__sutradharPendingSample;
      delete winReady.__sutradharPendingSample;
      handleLoadSampleDetail(queued);
    }
    const onPickAction = (evt: Event) => {
      const custom = evt as CustomEvent<{ action?: "camera" | "upload" | "paste" }>;
      if (custom.detail?.action) pickActionRef.current?.(custom.detail.action);
    };
    window.addEventListener("sutradhar:pick-action", onPickAction);
    const onDropFile = (evt: Event) => {
      const custom = evt as CustomEvent<{ file?: File }>;
      if (custom.detail?.file) {
        setActiveTab("read");
        dropFileRef.current?.(custom.detail.file);
      }
    };
    window.addEventListener("sutradhar:drop-file", onDropFile);
    const onStartJudgeTour = () => startJudgeTourRef.current?.();
    window.addEventListener("sutradhar:start-judge-tour", onStartJudgeTour);
    const onOpenShelf = () => setActiveTab("shelf");
    window.addEventListener("sutradhar:open-shelf", onOpenShelf);
    const onOpenSettings = () => setSettingsOpen(true);
    window.addEventListener("sutradhar:open-settings", onOpenSettings);

    const syncOnline = () => setIsOnline(navigator.onLine);
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);

    const readingBuddyEnabled = isReadingBuddyFeatureEnabled();
    if (readingBuddyEnabled) {
      void fetch("/api/voice-agent/status")
        .then((r) => (r.ok ? r.json() : null))
        .then((d: ReadingBuddyStatusConfig | null) => {
          if (d?.configured) setReadingBuddyConfig(d);
        })
        .catch(() => {
          // leave hidden when offline or unconfigured
        });
    }

    return () => {
      window.removeEventListener("omni:load-sample", onLoadSample);
      delete (window as unknown as { __sutradharReady?: boolean }).__sutradharReady;
      window.removeEventListener("sutradhar:pick-action", onPickAction);
      window.removeEventListener("sutradhar:drop-file", onDropFile);
      window.removeEventListener("sutradhar:start-judge-tour", onStartJudgeTour);
      window.removeEventListener("sutradhar:open-shelf", onOpenShelf);
      window.removeEventListener("sutradhar:open-settings", onOpenSettings);
      window.removeEventListener("sutradhar:open-review", onOpenReview);
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
      if (tourTimerRef.current !== null) window.clearTimeout(tourTimerRef.current);
      scrollCleanupRef.current?.();
      requestAbortRef.current?.abort();
      evalAbortRef.current?.abort();
      quizAbortRef.current?.abort();
      if (quizRetryTimerRef.current !== null) window.clearTimeout(quizRetryTimerRef.current);
      if (quizDeadlineTimerRef.current !== null) window.clearTimeout(quizDeadlineTimerRef.current);
      controller.dispose();
      if (lastPreviewUrlRef.current) URL.revokeObjectURL(lastPreviewUrlRef.current);
    };
  }, []);

  useEffect(() => {
    tourStepRef.current = tourStep;
    if (tourStep === null) return;
    const onKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === "Escape") {
        evt.preventDefault();
        exitJudgeTourRef.current?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tourStep]);

  function persistSessionId(id: string | null) {
    if (!id) {
      sessionIdRef.current = "";
      setSessionId("");
      try {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        // Ignore storage restrictions
      }
      return;
    }
    sessionIdRef.current = id;
    setSessionId(id);
    try {
      window.localStorage.setItem(SESSION_STORAGE_KEY, id);
    } catch {
      // Ignore storage restrictions
    }
  }

  function selectGuideMode(next: "plaque" | "book") {
    setGuideMode(next);
    try {
      window.localStorage.setItem(GUIDE_MODE_STORAGE_KEY, next);
    } catch {
      // Ignore storage restrictions
    }
  }

  function updateUserSettings(patch: Partial<UserSettings>) {
    setUserSettings((prev) => {
      const next = normalizeUserSettings({ ...prev, ...patch });
      voiceSpeedRef.current = next.voiceSpeed;
      document.documentElement.dataset.easyFont = next.easyReadingFont ? "true" : "false";
      if (next.dataSaver || !next.autoPlayVoice) {
        setVoiceEnabled(false);
        audioControllerRef.current?.cancel("fallback");
      } else if (patch.autoPlayVoice === true && !next.dataSaver) {
        setVoiceEnabled(true);
      }
      if (patch.kidMode === true && !prev.kidMode) {
        preKidLevelRef.current = readingLevel;
        selectReadingLevel("easy");
      } else if (patch.kidMode === false && prev.kidMode) {
        selectReadingLevel(preKidLevelRef.current);
      }
      try {
        window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  function selectReadingLevel(next: ReadingLevel) {
    setReadingLevel(next);
    try {
      window.localStorage.setItem(READING_LEVEL_KEY, next);
    } catch {
      // Ignore storage restrictions
    }
  }

  function cancelPendingQuiz() {
    quizRequestIdRef.current += 1;
    if (quizRetryTimerRef.current !== null) {
      window.clearTimeout(quizRetryTimerRef.current);
      quizRetryTimerRef.current = null;
    }
    if (quizDeadlineTimerRef.current !== null) {
      window.clearTimeout(quizDeadlineTimerRef.current);
      quizDeadlineTimerRef.current = null;
    }
    quizAbortRef.current?.abort();
    quizAbortRef.current = null;
    setQuizLoading(false);
  }

  function invalidateInFlightForNewSource(): number {
    sourceRevRef.current += 1;
    requestSeqRef.current += 1;
    requestAbortRef.current?.abort();
    evalAbortRef.current?.abort();
    cancelPendingQuiz();
    audioControllerRef.current?.cancel("cancelled");
    setStreamingText("");
    setActiveMeta(null);
    setLastEval(null);
    setTtsFirstAudioMs(null);
    setTtsError(null);
    setReadingBuddyOpen(false);
    setPageTalkOpen(false);
    setPageTalkTurns([]);
    setPageTalkError(null);
    setPageTalkLanguageId(outputLanguageId);
    setActiveReceipt(null);
    setTeachBackOpen(false);
    setFamilyCardOpen(false);
    setCompareResults([]);
    setCompareScope(null);
    setLastSubmitText("");
    setQuizQuestions([]);
    setQuizError(null);
    setHighlightedLineIndex(null);
    return sourceRevRef.current;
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
    setChapterMeta(null);
    pendingSampleResetRef.current = false;
    const sid = sessionIdRef.current;
    if (sid) {
      await fetch("/api/ingest", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sid }),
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
    setChapterMeta(null);
    setMessages([]);
    setStreamingText("");
    setActiveMeta(null);
    setLastRouting(null);
    setLastStats(null);
    setLastEval(null);
    setError(null);
    setWarning(null);
    setNotice(null);
    setTtsError(null);
    setTtsFirstAudioMs(null);
    setStage("idle");
    setApiStatus("idle");
    // Let the server mint a valid 128-bit session ID on the next request
    persistSessionId(null);
  }

  async function handleFileSelected(raw: File | null) {
    if (!raw) return;
    setError(null);
    setWarning(null);
    setNotice(null);
    setTtsError(null);
    setCanRetry(false);
    setActiveReceipt(null);
    setReadingBuddyOpen(false);
    setTeachBackOpen(false);
    setFamilyCardOpen(false);
    setPageTalkOpen(false);
    setPageTalkTurns([]);
    setPageTalkError(null);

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

    // In Book Page mode, open the lazy PDF chapter picker without clearing the current source yet
    const isPdf = raw.type === "application/pdf" || /\.pdf$/i.test(raw.name);
    if (isPdf && guideMode === "book") {
      setPendingPdfFile(raw);
      setPdfPickerOpen(true);
      return;
    }

    const myRev = invalidateInFlightForNewSource();
    setIsReplacingSource(true);
    try {
      const processed = await compressImageIfNeeded(raw, userSettings.dataSaver);
      const hash = await computeFileHash(processed);
      if (myRev !== sourceRevRef.current) return;

      if (lastPreviewUrlRef.current) {
        URL.revokeObjectURL(lastPreviewUrlRef.current);
        lastPreviewUrlRef.current = null;
      }

      lastProcessedFileHashRef.current = null;
      setSelectedFile(processed);
      setFileHash(hash);
      setActiveSampleId(null);
      setSourceResetKey(`file_${hash}_${Date.now()}`);
      setChapterMeta(null);
      setFailedChapterPages([]);
      setCanRetry(false);

      if (processed.type.startsWith("image/")) {
        const url = URL.createObjectURL(processed);
        lastPreviewUrlRef.current = url;
        setFilePreviewUrl(url);
      } else {
        setFilePreviewUrl(null);
      }

      if (messages.length > 0) {
        const pMeta = PERSONAS_BY_ID[selectedPersona];
        const thumb = processed.type.startsWith("image/") ? lastPreviewUrlRef.current : null;
        setMessages((prev) => [
          ...prev,
          {
            id: `div_${Date.now()}`,
            interactionId: `div_${Date.now()}`,
            role: "divider",
            text: processed.name,
            sourceTitle: processed.name,
            sourceThumbUrl: thumb,
            sourceId: hash,
            personaId: pMeta.id,
            personaLabel: pMeta.displayName,
            personaVersion: pMeta.version,
            languageId: outputLanguageId,
            languageLabel: getOutputLanguage(outputLanguageId).label,
            theme: pMeta.theme,
          },
        ]);
      }

      if (processed.size < raw.size) {
        setWarning(
          `Optimized image from ${(raw.size / 1024).toFixed(0)} KB to ${(processed.size / 1024).toFixed(0)} KB before Vision upload.`
        );
      }
    } finally {
      if (myRev === sourceRevRef.current) setIsReplacingSource(false);
    }
  }

  function applySample(
    sample: SampleInput,
    opts?: {
      autoAsk?: boolean;
      overridePersona?: PersonaId;
      overrideLang?: string;
      fromDeepLink?: boolean;
    }
  ) {
    if (!opts?.fromDeepLink && activeSampleId === sample.id) {
      const alreadyShown = messages.some(
        (m) => m.role === "assistant" && m.sourceId === `sample_${sample.id}`
      );
      if (alreadyShown) {
        setActiveTab("read");
        window.setTimeout(() => {
          const el = document.querySelector(`[data-sample-source="sample_${sample.id}"]`);
          if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
          else messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 40);
        return;
      }
    }
    if (!opts?.fromDeepLink) userInteractedRef.current = true;
    const targetPersona = opts?.overridePersona ?? sample.personaId;
    const targetLang = opts?.overrideLang ?? outputLanguageId;
    const autoAsk = opts?.autoAsk ?? true;

    const prevTitle = visualContext?.fileName || "your last page";
    const hadOpenQuiz = quizQuestions.length > 0 || quizLoading || Boolean(quizError);
    invalidateInFlightForNewSource();
    clearFile();
    setError(null);
    setWarning(null);
    setNotice(
      hadOpenQuiz
        ? `New page loaded. Your quiz for ${prevTitle} is saved in My shelf.`
        : null
    );
    setTtsError(null);
    setCanRetry(false);
    setActiveReceipt(null);
    setReadingBuddyOpen(false);
    setTeachBackOpen(false);
    setFamilyCardOpen(false);
    setPageTalkOpen(false);
    setPageTalkTurns([]);
    setPageTalkError(null);
    setCompareResults([]);
    setQuizQuestions([]);
    setQuizError(null);
    setChapterMeta(null);
    setHighlightedLineIndex(null);
    setStreamingText("");
    setActiveMeta(null);
    setLastEval(null);
    setTtsFirstAudioMs(null);
    setActiveSampleId(sample.id);
    setActiveTab("read");
    setSourceResetKey(`sample_${sample.id}_${Date.now()}`);
    pendingSampleResetRef.current = true;
    setQuestion(sample.defaultQuery);
    setManualOverridePending(targetPersona);
    setSelectedPersona(targetPersona);
    if (opts?.overrideLang) setOutputLanguageId(targetLang);

    const sampleCtx: VisualContext = {
      imageHash: `sample_${sample.id}`,
      fileName: sample.title,
      sourceType: "text",
      ocrText: sample.text,
      language: "en-IN",
      sceneSummary: `Curated sample: ${sample.title}`,
      visibleCues: ["Pre-cached sample"],
      uncertainty: [
        "This is a curated text sample fixture for instant demos; upload a real image/PDF to run Document AI.",
      ],
      untrustedWarning: false,
      untrustedPatterns: [],
      visionStatus: "text_only",
      processedAt: new Date().toISOString(),
      latencyMs: 0,
      cached: false,
    };
    setVisualContext(sampleCtx);

    if (autoAsk) {
      // Serve cached sample answer instantly (zero API calls)
      const cachedAnswer = lookupCachedSampleAnswer(
        sampleCacheRef.current,
        sample.id,
        targetPersona,
        targetLang
      );
      if (cachedAnswer) {
        const pMeta = PERSONAS_BY_ID[targetPersona];
        const lOpt = getOutputLanguage(cachedAnswer.languageId);
        const ixId = `cache_${crypto.randomUUID().slice(0, 8)}`;
        const decision: RoutingDecision = {
          personaId: pMeta.id,
          label: pMeta.displayName,
          subtitle: pMeta.subtitle,
          version: pMeta.version,
          theme: pMeta.theme,
          source: "session_rule",
          reason: "Instant, saved copy",
          locked: personaLocked,
          switched: false,
          flagged: false,
          latencyMs: 0,
        };
        const userItem: MessageItem = {
          id: `u_${ixId}`,
          interactionId: ixId,
          role: "user",
          text: sample.defaultQuery,
          personaId: pMeta.id,
          personaLabel: pMeta.displayName,
          personaVersion: pMeta.version,
          languageId: lOpt.id,
          languageLabel: lOpt.label,
          theme: pMeta.theme,
          visualContextUsed: true,
          visionStatus: "text_only",
          sourceId: sampleCtx.imageHash,
          sourceTitle: sample.title,
          sourceOcrText: sample.text,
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
          sourceId: sampleCtx.imageHash,
          sourceTitle: sample.title,
          sourceOcrText: sample.text,
          cachedAudioUrl: cachedAnswer.audioUrl,
          audioCoverage: classifySampleAudioCoverage(
            cachedAnswer.replyText,
            cachedAnswer.audioUrl,
            cachedAnswer.audioCoverage
          ),
          stats: { ingestMs: 0, routeMs: 0, ttftMs: 0, totalMs: 0 },
        };
        setMessages((prev) => {
          if (
            !opts?.fromDeepLink &&
            prev.some(
              (m) =>
                m.role === "assistant" &&
                m.sourceId === sampleCtx.imageHash &&
                m.languageId === lOpt.id &&
                m.personaId === pMeta.id
            )
          ) {
            return prev;
          }
          if (prev.length === 0) return [userItem, assistantItem];
          const divider: MessageItem = {
            id: `div_${ixId}`,
            interactionId: ixId,
            role: "divider",
            text: sample.title,
            sourceTitle: sample.title,
            sourceId: sampleCtx.imageHash,
            personaId: pMeta.id,
            personaLabel: pMeta.displayName,
            personaVersion: pMeta.version,
            languageId: lOpt.id,
            languageLabel: lOpt.label,
            theme: pMeta.theme,
          };
          return [...prev, divider, userItem, assistantItem].slice(-28);
        });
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
        setQuestion("");
        setManualOverridePending(null);
        setApiStatus("ok");
        if (voiceEnabled && userInteractedRef.current && cachedAnswer.audioUrl) {
          // Stop any active controller/read-along narration first so two players never overlap
          audioControllerRef.current?.cancel("cancelled");
          const audio = audioRef.current ?? new Audio();
          audio.pause();
          audio.removeAttribute("src");
          audioRef.current = audio;
          audio.src = cachedAnswer.audioUrl;
          setTtsStatus("playing");
          setTtsProgress({ current: 1, total: 1 });
          audio.onended = () => setTtsStatus("done");
          audio.onerror = () => setTtsStatus("fallback");
          audio.play().catch(() => setTtsStatus("idle"));
        }
        return;
      }
      // Pass overrideSampleId synchronously so /api/chat never sees stale null sampleId state
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setError(
          "You are offline and this saved sample answer is not cached on your device yet. Reconnect briefly to load it."
        );
        return;
      }
      if (!opts?.fromDeepLink) {
        void submitTurn(sample.defaultQuery, false, {
          overrideCtx: sampleCtx,
          overrideSampleId: sample.id,
          overrideLanguageId: targetLang,
        });
      }
      return;
    }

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
    options: {
      forceAutoRoute?: boolean;
      overrideCtx?: VisualContext;
      overrideLanguageId?: string;
      taskKind?: ChapterTaskKind;
      taskPageNumber?: number;
      overrideReadingLevel?: ReadingLevel;
      overrideSampleId?: string;
    } = {}
  ) {
    userInteractedRef.current = true;
    const effectiveLangId = options.overrideLanguageId ?? outputLanguageId;
    const effectiveReadingLevel = options.overrideReadingLevel ?? readingLevel;
    const effectiveSampleId = options.overrideSampleId ?? activeSampleId;
    if (options.overrideLanguageId && !languageLocked) {
      setOutputLanguageId(options.overrideLanguageId);
    }
    const trimmed = rawQuery.trim();
    if (!trimmed && !selectedFile && !visualContext) {
      setError("Upload an image/PDF, pick a sample, or ask a question first.");
      return;
    }

    if (isReplacingSource) {
      setWarning("Still replacing your page. Wait a moment before asking.");
      return;
    }
    const mySourceRev = sourceRevRef.current;
    // Cancel any previous in-flight request or obsolete audio playback
    const seq = ++requestSeqRef.current;
    requestAbortRef.current?.abort();
    const controller = new AbortController();
    requestAbortRef.current = controller;
    audioControllerRef.current?.cancel("cancelled");

    setError(null);
    setNotice(null);
    setTtsError(null);
    setTtsFirstAudioMs(null);
    setCanRetry(false);
    setStreamingText("");
    setLastSubmitText(trimmed);

    let activeCtx: VisualContext | null = options.overrideCtx ?? visualContext;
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
      effectiveSampleId &&
      (messages.length === 0 || Boolean(options.overrideSampleId))
    ) {
      const sampleMeta = SAMPLE_INPUTS.find((s) => s.id === effectiveSampleId);
      const isDefaultQuery =
        sampleMeta &&
        trimmed.toLowerCase() === sampleMeta.defaultQuery.trim().toLowerCase();
      if (isDefaultQuery) {
        const cachedPersona: PersonaId = effectiveOverride ?? selectedPersona;
        const cachedAnswer = lookupCachedSampleAnswer(
          sampleCacheRef.current,
          effectiveSampleId,
          cachedPersona,
          effectiveLangId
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
      // Always track latest session ID synchronously via ref (never stale React state)
      let currentSessionId = sessionIdRef.current;

      // Only call Vision when a NEW/CHANGED file is supplied (never re-process identical frames)
      if (selectedFile && (isRetry || fileHash !== lastProcessedFileHashRef.current)) {
        setStage("ingesting");
        setApiStatus("ingesting");
        const form = new FormData();
        form.append("file", selectedFile);
        form.append("language", ocrLanguage);
        if (currentSessionId) form.append("sessionId", currentSessionId);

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
        if (seq !== requestSeqRef.current || mySourceRev !== sourceRevRef.current) return;
        if (!ingestRes.ok) {
          throw new Error(ingestJson.error || "Image ingestion failed.");
        }

        currentSessionId = ingestJson.sessionId;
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
          ? "Explain what is in this uploaded item."
          : guideMode === "book"
            ? "Explain the main idea of this page."
            : "Explain this text.");

      setStage("generating");
      if (!turnHadFallback) setApiStatus("generating");

      const chatRes = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: currentSessionId || undefined,
          activeSourceHash: activeCtx?.imageHash || undefined,
          userMessage: displayQuery,
          sampleId: effectiveSampleId ?? undefined,
          resetHistory: shouldResetServerHistory,
          overridePersonaId: effectiveOverride ?? undefined,
          personaLocked,
          languageLocked,
          autoRoutingEnabled,
          outputLanguageId: effectiveLangId,
          guideMode,
          readingLevel: effectiveReadingLevel,
          isFirstTurnWithImage,
          taskKind: options.taskKind,
          taskPageNumber: options.taskPageNumber,
        }),
        signal: controller.signal,
      });

      if (seq !== requestSeqRef.current || mySourceRev !== sourceRevRef.current) return;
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
            // Never replace a session holding an active source with a newly minted empty session
            if (metaPayload.sessionFound || !sessionIdRef.current || !activeCtx) {
              persistSessionId(metaPayload.sessionId);
            }
            setActiveMeta(metaPayload);
            setLastRouting(metaPayload.routing);
            setSelectedPersona(metaPayload.personaId);
            if (metaPayload.routing?.requestedLanguageId) {
              setOutputLanguageId(metaPayload.languageId);
            }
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
        sourceId: activeCtx?.imageHash,
        sourceTitle: activeCtx?.fileName,
        sourceOcrText: activeCtx?.ocrText,
        readingLevel: guideMode === "book" ? effectiveReadingLevel : undefined,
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
      if (donePayload.routing?.requestedLanguageId) {
        setOutputLanguageId(donePayload.languageId);
      }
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

      // Save Book Page scans to localStorage Reading Trail (preserving chapter title & page range)
      if (guideMode === "book" && activeCtx?.ocrText?.trim()) {
        const chapterInfo =
          chapterMeta ?? extractChapterMetaFromContext(activeCtx);
        saveToTrail({
          id: `rt_${activeCtx.imageHash.slice(0, 12)}`,
          imageHash: activeCtx.imageHash,
          titleGuess: chapterInfo
            ? `${chapterInfo.fileName} (${chapterInfo.pageRange})`
            : guessPageTitle(activeCtx.ocrText, activeCtx.fileName || "Scanned page"),
          pageRange: chapterInfo?.pageRange,
          readingLevel: effectiveReadingLevel,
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

  async function handleCheckPageSays(msg: MessageItem) {
    if (!msg.sourceId && !visualContext?.imageHash) return;
    setPageSaysLoadingId(msg.id);
    try {
      const res = await fetch("/api/page-says", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answerText: msg.text,
          sourceHash: msg.sourceId || visualContext?.imageHash,
          sessionId: sessionIdRef.current || undefined,
          sampleId: activeSampleId ?? undefined,
        }),
      });
      if (res.status === 401) {
        setNeedsUnlock(true);
        return;
      }
      const data = (await res.json()) as PageSaysResult & { error?: string };
      if (!res.ok) return;
      setPageSaysByMsgId((prev) => ({ ...prev, [msg.id]: data }));
    } catch {
      // silent non-blocking badge check
    } finally {
      setPageSaysLoadingId((prev) => (prev === msg.id ? null : prev));
    }
  }

  async function handleStartPageTalk() {
    if (!visualContext?.ocrText?.trim()) return;
    setActiveTab("read");
    setPageTalkOpen(true);
    setPageTalkError(null);

    // Serve pre-cached sample Page Talk scripts straight from static JSON (0 credits, instant)
    if (activeSampleId) {
      const cacheKey = `${activeSampleId}:${outputLanguageId}`;
      try {
        if (!prefetchedPageTalkRef.current) {
          const staticRes = await fetch("/cache/page-talk.json");
          if (staticRes.ok) {
            prefetchedPageTalkRef.current = (await staticRes.json()) as Record<string, PageTalkTurn[]>;
          }
        }
        const cachedTurns = prefetchedPageTalkRef.current?.[cacheKey];
        if (cachedTurns?.length) {
          setPageTalkTurns(cachedTurns);
          setPageTalkCached(true);
          setPageTalkLanguageId(outputLanguageId);
          setPageTalkLoading(false);
          return;
        }
      } catch {
        // fall through to API only when static cache is missing
      }
    }

    setPageTalkLoading(true);
    try {
      const res = await fetch("/api/page-talk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceHash: visualContext.imageHash,
          sessionId: sessionIdRef.current || undefined,
          sampleId: activeSampleId ?? undefined,
          languageId: outputLanguageId,
          readingLevel,
          kidMode: userSettings.kidMode,
        }),
      });
      if (res.status === 401) {
        setNeedsUnlock(true);
        throw new Error("Enter the demo access passcode to use Page Talk.");
      }
      const data = (await res.json()) as {
        turns?: PageTalkTurn[];
        cached?: boolean;
        error?: string;
      };
      if (!res.ok || !data.turns?.length) {
        throw new Error(data.error || "Could not load Page Talk.");
      }
      setPageTalkTurns(data.turns);
      setPageTalkCached(Boolean(data.cached));
      setPageTalkLanguageId(outputLanguageId);
    } catch (err) {
      setPageTalkError(err instanceof Error ? err.message : "Could not load Page Talk.");
    } finally {
      setPageTalkLoading(false);
    }
  }

  function startReadAlong(params: {
    targetId: string;
    sentences: string[];
    startIndex?: number;
    personaId: PersonaId;
    personaIds?: PersonaId[];
    languageCode: string;
    languageCodes?: string[];
    speaker: string;
    speakers?: string[];
  }) {
    if (userSettings.dataSaver) {
      setNotice("Data saver is on. Turn it off in Settings to use read-along audio.");
      return;
    }
    const cleanSentences = params.sentences.map((s) => s.trim()).filter(Boolean);
    if (cleanSentences.length === 0) return;
    const startIndex = clampSentenceIndex(params.startIndex ?? 0, cleanSentences.length);
    const reducedMotion = Boolean(
      typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    );
    readAlongMetaRef.current = {
      targetId: params.targetId,
      sentences: cleanSentences,
      startIndex,
      personaId: params.personaId,
      languageCode: params.languageCode,
      speaker: params.speaker,
      reducedMotion,
    };
    setReadAlongState({
      targetId: params.targetId,
      sentenceIndex: startIndex,
      wordIndex: reducedMotion ? -1 : 0,
      totalSentences: cleanSentences.length,
      reducedMotion,
    });
    const chunks = buildSentenceChunkList(cleanSentences.slice(startIndex));
    void audioControllerRef.current?.start({
      chunks,
      personaId: params.personaId,
      personaIds: params.personaIds?.slice(startIndex),
      languageCode: params.languageCode,
      languageCodes: params.languageCodes?.slice(startIndex),
      speaker: params.speaker,
      speakers: params.speakers?.slice(startIndex),
    });
  }

  function handleSpeakMessage(item: MessageItem) {
    const lang = getOutputLanguage(item.languageId);
    const sentences = splitReadAlongSentences(item.text);
    startReadAlong({
      targetId: item.id,
      sentences,
      startIndex: 0,
      personaId: item.personaId,
      languageCode: lang.ttsLanguageCode,
      speaker: item.voicePreset || "ashok_hi_news",
    });
  }

  function handlePlayFromSentence(item: MessageItem, sentenceIndex: number) {
    const lang = getOutputLanguage(item.languageId);
    const sentences = splitReadAlongSentences(item.text);
    startReadAlong({
      targetId: item.id,
      sentences,
      startIndex: sentenceIndex,
      personaId: item.personaId,
      languageCode: lang.ttsLanguageCode,
      speaker: item.voicePreset || "ashok_hi_news",
    });
  }

  function handleReadPageAloud(startIndex = 0) {
    if (!visualContext?.ocrText?.trim()) return;
    const sentences = splitReadAlongSentences(visualContext.ocrText);
    const pageLang = visualContext.language || ocrLanguage || "en-IN";
    startReadAlong({
      targetId: `page:${visualContext.imageHash}`,
      sentences,
      startIndex,
      personaId: selectedPersona,
      languageCode: pageLang,
      speaker: activeMeta?.voicePreset || "ashok_hi_news",
    });
  }

  function stepReadAlongSentence(delta: -1 | 0 | 1) {
    const meta = readAlongMetaRef.current;
    if (!meta || meta.sentences.length === 0) return;
    const currentIdx = readAlongState?.sentenceIndex ?? meta.startIndex;
    const nextIdx = clampSentenceIndex(currentIdx + delta, meta.sentences.length);
    startReadAlong({
      targetId: meta.targetId,
      sentences: meta.sentences,
      startIndex: nextIdx,
      personaId: meta.personaId,
      languageCode: meta.languageCode,
      speaker: meta.speaker,
    });
  }

  const activeTheme =
    activeMeta?.theme ?? PERSONAS_BY_ID[selectedPersona].theme;

  function exitJudgeTour() {
    if (tourTimerRef.current !== null) {
      window.clearTimeout(tourTimerRef.current);
      tourTimerRef.current = null;
    }
    const snap = tourSnapshotRef.current;
    tourSnapshotRef.current = null;
    tourStepRef.current = null;
    setTourStep(null);
    setTourPreviewWords([]);
    setReadAlongState(null);

    if (snap) {
      setGuideMode(snap.guideMode);
      setActiveTab(snap.activeTab);
      setSelectedPersona(snap.selectedPersona);
      setOutputLanguageId(snap.outputLanguageId);
      setVisualContext(snap.visualContext);
      setActiveSampleId(snap.activeSampleId);
      setMessages(snap.messages);
      setQuizQuestions(snap.quizQuestions);
      setQuizInitialSelected(snap.quizInitialSelected);
      setQuizError(snap.quizError);
      setQuizLoading(snap.quizLoading);
      setActiveQuizHash(snap.activeQuizHash);
      setQuizRunId(snap.quizRunId);
      setActiveReceipt(snap.activeReceipt);
      setRememberPoints(snap.rememberPoints);
      setPageTalkOpen(snap.pageTalkOpen);
      setPageTalkTurns(snap.pageTalkTurns);
      setPageTalkCached(snap.pageTalkCached);
      setPageTalkError(snap.pageTalkError);
      setFamilyCardOpen(snap.familyCardOpen);
      setHighlightedLineIndex(snap.highlightedLineIndex);
      setQuestion(snap.question);
      setLastRouting(snap.lastRouting);
      setLastStats(snap.lastStats);
      setActiveMeta(snap.activeMeta);
      setNotice(snap.notice);
    } else {
      setQuizInitialSelected(undefined);
    }
  }
  exitJudgeTourRef.current = exitJudgeTour;

  async function runJudgeTourStep(nextStep: number) {
    if (tourTimerRef.current !== null) {
      window.clearTimeout(tourTimerRef.current);
      tourTimerRef.current = null;
    }
    const idgah = SAMPLE_INPUTS.find((s) => s.id === "sample-premchand");
    if (!idgah || !isJudgeTourComplete()) {
      exitJudgeTour();
      return;
    }

    if (nextStep === 0) {
      if (!tourSnapshotRef.current) {
        tourSnapshotRef.current = {
          guideMode,
          activeTab,
          selectedPersona,
          outputLanguageId,
          visualContext,
          activeSampleId,
          messages,
          quizQuestions,
          quizInitialSelected,
          quizError,
          quizLoading,
          activeQuizHash,
          quizRunId,
          activeReceipt,
          rememberPoints,
          pageTalkOpen,
          pageTalkTurns,
          pageTalkCached,
          pageTalkError,
          familyCardOpen,
          highlightedLineIndex,
          readAlongState,
          question,
          lastRouting,
          lastStats,
          activeMeta,
          notice,
        };
      }
      tourStepRef.current = 0;
      setTourStep(0);
      setTourPreviewWords([]);
      setGuideMode("book");
      setActiveTab("read");
      setQuizInitialSelected(undefined);
      // Prefetch static Page Talk bundle immediately so tour step 3 opens instantly (0 credits)
      if (!prefetchedPageTalkRef.current) {
        void fetch("/cache/page-talk.json")
          .then((r) => (r.ok ? r.json() : null))
          .then((bundle: Record<string, PageTalkTurn[]> | null) => {
            if (bundle) prefetchedPageTalkRef.current = bundle;
          })
          .catch(() => {
            // retried on step 3 if needed
          });
      }
      applySample(idgah, {
        autoAsk: true,
        overrideLang: "en-IN",
        overridePersona: "simple_explainer",
        fromDeepLink: true,
      });
      void waitForVisibleTourTarget(`[data-sample-source="sample_${idgah.id}"]`, {
        timeoutMs: 2500,
        scroll: true,
      });
      return;
    }

    if (nextStep === 1) {
      tourStepRef.current = 1;
      setTourStep(1);
      setActiveTab("read");
      setWhatIReadOpenKey((k) => k + 1);
      const reducedMotion = Boolean(
        typeof window !== "undefined" &&
          window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      );
      setHighlightedLineIndex(0);
      setReadAlongState({
        targetId: `page:sample_${idgah.id}`,
        sentenceIndex: 0,
        wordIndex: reducedMotion ? -1 : 0,
        totalSentences: 2,
        reducedMotion,
      });
      tourTimerRef.current = window.setTimeout(() => {
        if (tourStepRef.current !== 1) return;
        setHighlightedLineIndex(1);
        setReadAlongState({
          targetId: `page:sample_${idgah.id}`,
          sentenceIndex: 1,
          wordIndex: reducedMotion ? -1 : 0,
          totalSentences: 2,
          reducedMotion,
        });
      }, 1500);
      return;
    }

    if (nextStep === 2) {
      tourStepRef.current = 2;
      setTourStep(2);
      setActiveTab("read");
      setReadAlongState(null);
      setPageTalkOpen(true);
      setPageTalkError(null);
      const preloaded = prefetchedPageTalkRef.current?.["sample-premchand:en-IN"];
      if (preloaded?.length) {
        setPageTalkTurns(preloaded);
        setPageTalkCached(true);
        setPageTalkLanguageId("en-IN");
        setPageTalkLoading(false);
        return;
      }
      setPageTalkLoading(true);
      try {
        const res = await fetch("/cache/page-talk.json");
        if (!res.ok) throw new Error("Cached Page Talk could not be loaded.");
        const bundle = (await res.json()) as Record<string, PageTalkTurn[]>;
        prefetchedPageTalkRef.current = bundle;
        const cachedTurns = bundle["sample-premchand:en-IN"] || [];
        if (cachedTurns.length === 0) {
          throw new Error("Cached Page Talk script for Idgah was not found.");
        }
        if (tourStepRef.current === 2) {
          setPageTalkTurns(cachedTurns);
          setPageTalkCached(true);
          setPageTalkLanguageId("en-IN");
        }
      } catch (err) {
        if (tourStepRef.current === 2) {
          setPageTalkError(err instanceof Error ? err.message : "Could not load cached Page Talk.");
        }
      } finally {
        if (tourStepRef.current === 2) {
          setPageTalkLoading(false);
        }
      }
      return;
    }

    if (nextStep === 3) {
      tourStepRef.current = 3;
      setTourStep(3);
      setActiveTab("practice");
      setQuizError(null);
      setQuizLoading(false);
      setActiveQuizHash(`sample_${idgah.id}`);
      setQuizQuestions(IDGAH_TOUR_QUIZ);
      setQuizInitialSelected(IDGAH_TOUR_PRESELECTED);
      setQuizRunId((n) => n + 1);
      return;
    }

    if (nextStep === 4) {
      tourStepRef.current = 4;
      setTourStep(4);
      // Keep the sample score card in Practice and label it clearly; never open real family/progress stores.
      setActiveTab("practice");
      setFamilyCardOpen(false);
      const receipt = buildReadingReceipt({
        questions: IDGAH_TOUR_QUIZ,
        selected: IDGAH_TOUR_PRESELECTED,
        pageText: idgah.text,
      });
      receipt.rememberPoints = IDGAH_TOUR_REMEMBER_POINTS;
      setRememberPoints(IDGAH_TOUR_REMEMBER_POINTS);
      setActiveReceipt({
        sourceHash: `sample_${idgah.id}`,
        sourceTitle: idgah.title,
        receipt,
        isTourSample: true,
      });
      await waitForVisibleTourTarget('[data-tour-receipt="true"]', {
        timeoutMs: 2500,
        scroll: true,
        focus: true,
      });
      return;
    }

    if (nextStep === 5) {
      tourStepRef.current = 5;
      setActiveTab("shelf");
      // Build 5 Idgah starter words strictly in memory (never write to savedWords localStorage)
      let preview: SavedWord[] = [];
      for (const sw of IDGAH_STARTER_WORDS) {
        preview = upsertSavedWord(preview, sw);
      }
      setTourPreviewWords(preview);
      setTourStep(5);
      await waitForVisibleTourTarget('[data-tour-play="true"]', {
        timeoutMs: 2500,
        scroll: true,
        focus: true,
      });
      showToast("5 Idgah starter words ready in memory — tap Play!");
      return;
    }

    exitJudgeTour();
  }

  startJudgeTourRef.current = () => {
    void runJudgeTourStep(0);
  };
  applySampleRef.current = applySample;
  pickActionRef.current = (action) => {
    if (action === "camera") handleCameraClick();
    else if (action === "upload") fileInputRef.current?.click();
    else if (action === "paste") setPasteModalOpen(true);
  };
  dropFileRef.current = (file) => {
    void handleFileSelected(file);
  };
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
              setError(null);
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

  useEffect(() => {
    const busyNow = stage !== "idle" || ttsStatus === "synthesizing";
    if (!busyNow) {
      progressStartRef.current = null;
      setElapsedSec(0);
      return;
    }
    if (progressStartRef.current === null) {
      progressStartRef.current = Date.now();
    }
    const tick = window.setInterval(() => {
      if (progressStartRef.current !== null) {
        setElapsedSec(Math.floor((Date.now() - progressStartRef.current) / 1000));
      }
    }, 500);
    return () => window.clearInterval(tick);
  }, [stage, ttsStatus]);

  function handleCameraClick() {
    userInteractedRef.current = true;
    const isDesktop =
      typeof window !== "undefined" &&
      window.matchMedia?.("(pointer: fine)").matches &&
      window.innerWidth >= 768;
    if (isDesktop) {
      setCameraModalOpen(true);
    } else {
      cameraInputRef.current?.click();
    }
  }

  async function handleShareMessage(item: MessageItem) {
    const snippet = `${item.personaLabel} (${item.languageLabel}): ${item.text.slice(0, 260)}${item.text.length > 260 ? "…" : ""}`;
    const shareUrl = activeSampleId
      ? `${window.location.origin}/?sample=${encodeURIComponent(activeSampleId)}&persona=${encodeURIComponent(item.personaId)}&lang=${encodeURIComponent(item.languageId)}`
      : window.location.origin;

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Sutradhar", text: snippet, url: shareUrl });
        return;
      } catch {
        // User cancelled or share unsupported; fall back to copy
      }
    }
    try {
      await navigator.clipboard.writeText(`${snippet}\n\n${shareUrl}`);
      setNotice("Story link copied to clipboard.");
    } catch {
      setError("Could not copy share link in this browser.");
    }
  }

  async function handleDownloadAudio(item: MessageItem) {
    setError(null);
    if (item.cachedAudioUrl) {
      const a = document.createElement("a");
      a.href = item.cachedAudioUrl;
      a.download = `sutradhar-${item.personaId}-${item.languageId}.mp3`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    setDownloadingId(item.id);
    try {
      const lang = getOutputLanguage(item.languageId);
      const chunks = chunkTextForTts(item.text);
      const blobs: Blob[] = [];
      for (let i = 0; i < chunks.length; i++) {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: chunks[i],
            personaId: item.personaId,
            languageCode: lang.ttsLanguageCode,
            sequence: i,
            codec: "mp3",
          }),
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({ error: "Audio download failed." }));
          throw new Error(errJson.error || "Audio download failed.");
        }
        blobs.push(await res.blob());
      }
      const combined = new Blob(blobs, { type: "audio/mpeg" });
      const url = URL.createObjectURL(combined);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sutradhar-${item.personaId}-${item.languageId}.mp3`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download audio.");
    } finally {
      setDownloadingId(null);
    }
  }

  function saveToTrail(entry: ReadingTrailEntry) {
    setReadingTrail((prev) => {
      const next = upsertTrailEntry(prev, entry);
      try {
        window.localStorage.setItem(READING_TRAIL_KEY, JSON.stringify(next));
        window.dispatchEvent(new CustomEvent("sutradhar:trail-updated"));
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

  async function handleStartQuiz(options?: {
    savedPageText?: string;
    hash?: string;
    languageId?: string;
    questionCount?: 3 | 5;
    focusLines?: string[];
  }) {
    const targetHash = options?.hash ?? visualContext?.imageHash ?? null;
    const targetLang = options?.languageId ?? outputLanguageId;
    const myQuizRev = sourceRevRef.current;
    cancelPendingQuiz();
    const myReqId = quizRequestIdRef.current;
    const controller = new AbortController();
    quizAbortRef.current = controller;

    const targetCount = options?.focusLines?.length
      ? 2
      : (options?.questionCount ?? userSettings.quizLength) === 5
        ? 5
        : 3;
    const expectedSourceText =
      options?.savedPageText ||
      visualContext?.ocrText ||
      (activeSampleId ? SAMPLE_INPUTS.find((s) => s.id === activeSampleId)?.text : "") ||
      "";
    const isChapterQuiz = /\[p\.\d+\]/.test(expectedSourceText);

    setActiveTab("practice");
    lastQuizOptionsRef.current = options;
    lastQuizWasRetryRef.current = Boolean(options?.focusLines?.length);
    setQuizRunId((id) => id + 1);
    setActiveQuizHash(targetHash);
    setQuizError(null);
    setQuizQuestions([]);
    // Zero-credit offline quiz support for cached Idgah sample
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      if (activeSampleId === "sample-premchand") {
        setQuizQuestions(IDGAH_TOUR_QUIZ);
        setQuizLoading(false);
        return;
      }
      setQuizError("Needs internet for a live quiz. Open Idgah to quiz offline.");
      setQuizLoading(false);
      return;
    }

    const isStale = () =>
      controller.signal.aborted ||
      myReqId !== quizRequestIdRef.current ||
      myQuizRev !== sourceRevRef.current;

    const abortableWait = (ms: number) =>
      new Promise<boolean>((resolve) => {
        if (isStale()) return resolve(false);
        const t = window.setTimeout(() => {
          quizRetryTimerRef.current = null;
          resolve(!isStale());
        }, ms);
        quizRetryTimerRef.current = t;
        controller.signal.addEventListener(
          "abort",
          () => {
            window.clearTimeout(t);
            quizRetryTimerRef.current = null;
            resolve(false);
          },
          { once: true }
        );
      });

    quizDeadlineTimerRef.current = window.setTimeout(() => {
      controller.abort();
    }, 32_000);

    setQuizLoading(true);
    try {
      const requestBody = JSON.stringify({
        sessionId: sessionIdRef.current || undefined,
        languageId: targetLang,
        activeSourceHash: targetHash ?? undefined,
        sampleId: options?.savedPageText ? undefined : (activeSampleId ?? undefined),
        questionCount: targetCount,
        readingLevel: userSettings.kidMode ? "easy" : readingLevel,
        focusLines: options?.focusLines,
        savedPageText: options?.savedPageText,
      });

      const doFetch = () =>
        fetch("/api/quiz", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: requestBody,
          signal: controller.signal,
        });

      let res: Response;
      try {
        res = await doFetch();
        if (!res.ok && res.status >= 500) {
          const canRetry = await abortableWait(400);
          if (!canRetry) return;
          res = await doFetch();
        }
      } catch {
        const canRetry = await abortableWait(400);
        if (!canRetry) return;
        res = await doFetch();
      }

      if (isStale()) return;
      if (res.status === 401) {
        setNeedsUnlock(true);
        throw new Error("Enter the demo access passcode to run a quiz.");
      }
      const data = (await res.json()) as {
        questions?: QuizQuestionItem[];
        expectedCount?: number;
        error?: string;
      };
      if (isStale()) return;
      if (!res.ok) throw new Error(data.error || "Could not generate quiz.");

      if (expectedSourceText.trim().length >= 20) {
        const checked = validateQuizQuestions({
          rawQuestions: data.questions,
          targetCount: data.expectedCount ?? targetCount,
          sourceText: expectedSourceText,
          isChapter: isChapterQuiz,
        });
        if (!checked.valid) {
          throw new Error("Quiz output could not be verified against this page. Tap Retry.");
        }
        if (isStale()) return;
        setError(null);
        setQuizQuestions(checked.questions);
      } else {
        setError(null);
        setQuizQuestions(data.questions || []);
      }
    } catch (err) {
      if (isStale()) return;
      setQuizError(err instanceof Error ? err.message : "Could not generate quiz.");
    } finally {
      if (quizDeadlineTimerRef.current !== null) {
        window.clearTimeout(quizDeadlineTimerRef.current);
        quizDeadlineTimerRef.current = null;
      }
      if (quizAbortRef.current === controller) {
        quizAbortRef.current = null;
      }
      if (myReqId === quizRequestIdRef.current && myQuizRev === sourceRevRef.current) {
        setQuizLoading(false);
      }
    }
  }

  function persistReviewDeck(next: ReviewCard[]) {
    setReviewDeck(next);
    try {
      window.localStorage.setItem(REVIEW_DECK_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent("sutradhar:review-updated"));
    } catch {
      // Ignore quota errors
    }
  }

  function recordReviewDay(isoDate: string) {
    const dayKey = localDayKey(isoDate) ?? isoDate.slice(0, 10);
    setReviewDays((prev) => {
      if (prev.includes(dayKey)) return prev;
      const next = [...prev, dayKey].slice(-365);
      try {
        window.localStorage.setItem(REVIEW_DAYS_KEY, JSON.stringify(next));
        window.dispatchEvent(new CustomEvent("sutradhar:review-updated"));
      } catch {
        // Ignore quota errors
      }
      return next;
    });
  }

  function handleReviewAnswer(cardId: string, correct: boolean) {
    const nowIso = new Date().toISOString();
    persistReviewDeck(applyReviewResult(reviewDeck, cardId, correct, nowIso));
    recordReviewDay(nowIso);
  }

  function persistSavedWords(next: SavedWord[]) {
    setSavedWords(next);
    try {
      window.localStorage.setItem(SAVED_WORDS_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }

  async function handleLookupWord(
    rawText: string,
    rect: { top: number; left: number; bottom: number; width: number },
    contextText: string,
    sourceHash: string,
    sourceTitle: string
  ) {
    const word = normalizeSelectedPhrase(rawText);
    if (!word) return;
    wordMetaRef.current = { sourceHash, sourceTitle };
    const cacheKey = buildWordCacheKey({ word, languageId: outputLanguageId, sourceHash });
    const alreadySaved = savedWords.some(
      (w) =>
        w.word.trim().toLowerCase() === word.toLowerCase() &&
        w.languageId === outputLanguageId &&
        w.sourceHash === sourceHash
    );
    const localHit = wordClientCacheRef.current.get(cacheKey);
    if (localHit) {
      setWordPopover({
        word,
        rect,
        loading: false,
        meaning: localHit.meaning,
        example: localHit.example,
        cached: true,
        saved: alreadySaved,
      });
      return;
    }

    setWordPopover({ word, rect, loading: true, saved: alreadySaved });
    try {
      const res = await fetch("/api/word-help", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          word,
          languageId: outputLanguageId,
          sourceHash,
          sessionId: sessionIdRef.current || undefined,
          sampleId: activeSampleId ?? undefined,
          contextText,
        }),
      });
      if (res.status === 401) {
        setNeedsUnlock(true);
        throw new Error("Enter the demo access passcode to use word help.");
      }
      const data = (await res.json()) as {
        meaning?: string;
        example?: string;
        exampleIsExact?: boolean;
        cached?: boolean;
        error?: string;
      };
      if (!res.ok || !data.meaning) {
        throw new Error(data.error || "Could not look up that phrase.");
      }
      wordClientCacheRef.current.set(cacheKey, {
        meaning: data.meaning,
        example: data.example || "",
      });
      setWordPopover((prev) =>
        prev && prev.word === word
          ? {
              ...prev,
              loading: false,
              meaning: data.meaning,
              example: data.example || "",
              exampleIsExact: data.exampleIsExact,
              cached: Boolean(data.cached),
            }
          : prev
      );
    } catch (err) {
      setWordPopover((prev) =>
        prev && prev.word === word
          ? {
              ...prev,
              loading: false,
              error: err instanceof Error ? err.message : "Word help failed.",
            }
          : prev
      );
    }
  }

  function handleSaveCurrentWord() {
    if (!wordPopover?.meaning) return;
    const entry: SavedWord = {
      id: `wd_${crypto.randomUUID().slice(0, 10)}`,
      word: wordPopover.word,
      meaning: wordPopover.meaning,
      example: wordPopover.example || "",
      languageId: outputLanguageId,
      sourceHash: wordMetaRef.current.sourceHash,
      sourceTitle: wordMetaRef.current.sourceTitle,
      savedAt: new Date().toISOString(),
    };
    persistSavedWords(upsertSavedWord(savedWords, entry));
    setWordPopover((prev) => (prev ? { ...prev, saved: true } : prev));
    setNotice(`Saved "${entry.word}" to My words.`);
  }

  function handleSpeakWord(word: string, languageId: string = outputLanguageId) {
    const lang = getOutputLanguage(languageId);
    const pMeta = PERSONAS_BY_ID[selectedPersona];
    setSpeakingWord(word);
    void audioControllerRef.current
      ?.start({
        chunks: [word],
        personaId: pMeta.id,
        languageCode: lang.ttsLanguageCode,
        speaker: activeMeta?.voicePreset || "ashok_hi_news",
      })
      .finally(() => setSpeakingWord((cur) => (cur === word ? null : cur)));
  }

  function handleAddWordToReview(word: SavedWord) {
    const rawQ = buildWordReviewQuestion(word, savedWords);
    const shuffled = shuffleQuizOptions(rawQ);
    const nextDeck = addCustomCardToDeck(reviewDeck, {
      sourceHash: word.sourceHash,
      sourceTitle: word.sourceTitle,
      languageId: word.languageId,
      question: shuffled.question,
      options: shuffled.options,
      correctIndex: shuffled.correctIndex,
      sourceLine: shuffled.sourceLine,
      dueImmediately: true,
    });
    persistReviewDeck(nextDeck);
    setNotice(`Added "${word.word}" to the review deck.`);
  }

  function handleRemoveWord(wordId: string) {
    persistSavedWords(savedWords.filter((w) => w.id !== wordId));
  }

  const toastTimerRef = useRef<number | null>(null);
  function showToast(msg: string) {
    setToastMsg(msg);
    setNotice(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
      toastTimerRef.current = null;
    }, 4000);
  }

  function handleExportDeck() {
    const json = exportReviewDeckJson(reviewDeck);
    const msg = `Exported ${reviewDeck.length} ${reviewDeck.length === 1 ? "card" : "cards"}.`;
    showToast(msg);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sutradhar-review-deck-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5_000);
  }

  async function handleImportDeck(file: File) {
    setError(null);
    const raw = await file.text().catch(() => "");
    const res = importReviewDeckJson(raw, reviewDeck);
    if (res.error) {
      setError(res.error);
      return;
    }
    persistReviewDeck(res.deck);
    setNotice(`Imported ${res.added} new review ${res.added === 1 ? "card" : "cards"}.`);
  }

  async function handleLoadRemember(sourceHash: string): Promise<string[]> {
    setRememberLoading(true);
    try {
      const res = await fetch("/api/remember", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceHash,
          sessionId: sessionIdRef.current || undefined,
          sampleId: activeSampleId ?? undefined,
          languageId: outputLanguageId,
          readingLevel,
        }),
      });
      const data = (await res.json()) as { points?: string[]; error?: string };
      if (!res.ok || !data.points?.length) {
        throw new Error(data.error || "Could not load 3 things to remember.");
      }
      setRememberPoints(data.points);
      setActiveReceipt((prev) =>
        prev && prev.sourceHash === sourceHash
          ? { ...prev, receipt: { ...prev.receipt, rememberPoints: data.points } }
          : prev
      );
      setReadingTrail((prev) => {
        const next = prev.map((e) =>
          e.imageHash === sourceHash && e.receipt
            ? { ...e, receipt: { ...e.receipt, rememberPoints: data.points } }
            : e
        );
        try {
          window.localStorage.setItem(READING_TRAIL_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      return data.points;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load remember lines.");
      return [];
    } finally {
      setRememberLoading(false);
    }
  }

  function handleTeachBackComplete(result: TeachBackResult) {
    setLastTeachBack(result);
    const hash = visualContext?.imageHash;
    if (!hash) return;
    const nowIso = new Date().toISOString();
    recordReviewDay(nowIso);

    setReadingTrail((prev) => {
      const exists = prev.some((e) => e.imageHash === hash);
      const next = exists
        ? prev.map((e) =>
            e.imageHash === hash
              ? { ...e, teachBackScore: result.overallScore, lastReviewedAt: nowIso }
              : e
          )
        : upsertTrailEntry(prev, {
            id: `rt_${hash.slice(0, 12)}`,
            imageHash: hash,
            titleGuess: visualContext?.fileName || "Book page",
            ocrText: (visualContext?.ocrText || "").slice(0, 4_000),
            languageId: outputLanguageId,
            readingLevel,
            createdAt: nowIso,
            lastReviewedAt: nowIso,
            teachBackScore: result.overallScore,
          });
      try {
        window.localStorage.setItem(READING_TRAIL_KEY, JSON.stringify(next));
        window.dispatchEvent(new CustomEvent("sutradhar:trail-updated"));
      } catch {
        // ignore
      }
      return next;
    });

    if (result.missedLine) {
      const nextDeck = addCustomCardToDeck(reviewDeck, {
        sourceHash: hash,
        sourceTitle: visualContext?.fileName || "Book page",
        languageId: outputLanguageId,
        question: "Which key detail from this page did you miss when teaching it back?",
        options: [
          result.missedLine.slice(0, 110),
          "This detail was not mentioned on the page.",
          "The page only described the title.",
        ],
        correctIndex: 0,
        sourceLine: result.missedLine,
        dueImmediately: false,
      });
      persistReviewDeck(nextDeck);
    }
  }

  function handleListenRemember(points: string[]) {
    const lang = getOutputLanguage(outputLanguageId);
    const pMeta = PERSONAS_BY_ID[selectedPersona];
    void audioControllerRef.current?.start({
      chunks: chunkTextForTts(points.join(" ")),
      personaId: pMeta.id,
      languageCode: lang.ttsLanguageCode,
      speaker: activeMeta?.voicePreset || "ashok_hi_news",
    });
  }

  function handleQuizComplete(
    score: number,
    total: number,
    wrongQuestions: QuizQuestionItem[] = [],
    selectedAnswers: Record<number, number> = {}
  ) {
    const hash = activeQuizHash || visualContext?.imageHash;
    if (!hash) return;
    const chapterInfo =
      chapterMeta ?? extractChapterMetaFromContext(visualContext);
    const sourceTitle = chapterInfo
      ? `${chapterInfo.fileName} (${chapterInfo.pageRange})`
      : visualContext?.fileName || "Book page";
    const pageText = visualContext?.ocrText || lastQuizOptionsRef.current?.savedPageText || "";

    // Build Reading Receipt (Got it / Missed / Mixed up)
    const receipt = buildReadingReceipt({
      questions: quizQuestions,
      selected: selectedAnswers,
      pageText,
    });
    // During the Judge Tour, keep preselected quiz results strictly in memory (never touch real progress stores)
    if (tourStepRef.current !== null) {
      receipt.rememberPoints = IDGAH_TOUR_REMEMBER_POINTS;
      setRememberPoints(IDGAH_TOUR_REMEMBER_POINTS);
      setActiveReceipt({
        sourceHash: hash,
        sourceTitle,
        receipt,
        isTourSample: true,
      });
      return;
    }
    setActiveReceipt({ sourceHash: hash, sourceTitle, receipt });
    setRememberPoints([]);

    setReadingTrail((prev) => {
      const updated = recordQuizScoreInTrail(prev, {
        imageHash: hash,
        titleGuess: sourceTitle,
        pageRange: chapterInfo?.pageRange,
        readingLevel: guideMode === "book" ? readingLevel : undefined,
        ocrText: pageText,
        languageId: outputLanguageId,
        score,
        total,
      }).map((e) => (e.imageHash === hash ? { ...e, receipt } : e));
      try {
        window.localStorage.setItem(READING_TRAIL_KEY, JSON.stringify(updated));
        window.dispatchEvent(new CustomEvent("sutradhar:trail-updated"));
      } catch {
        // Ignore quota errors
      }
      return updated;
    });

    // If this was a "Retry what I missed" quiz, right answers promote matching review cards up 1 box
    if (lastQuizWasRetryRef.current) {
      const rightQs = new Set(
        quizQuestions
          .filter((_, i) => selectedAnswers[i] === quizQuestions[i].correctIndex)
          .map((q) => q.question.trim().toLowerCase())
      );
      const rightLines = new Set(
        quizQuestions
          .filter((_, i) => selectedAnswers[i] === quizQuestions[i].correctIndex)
          .map((q) => q.sourceLine.trim().toLowerCase())
      );
      let nextDeck = reviewDeck;
      const nowIso = new Date().toISOString();
      for (const card of reviewDeck) {
        if (
          card.sourceHash === hash &&
          (rightQs.has(card.question.trim().toLowerCase()) ||
            (card.sourceLine && rightLines.has(card.sourceLine.trim().toLowerCase())))
        ) {
          nextDeck = applyReviewResult(nextDeck, card.id, true, nowIso);
        }
      }
      if (wrongQuestions.length > 0) {
        nextDeck = addWrongQuestionsToDeck(nextDeck, {
          sourceHash: hash,
          sourceTitle,
          languageId: outputLanguageId,
          wrongQuestions,
        });
      }
      persistReviewDeck(nextDeck);
      recordReviewDay(nowIso);
      return;
    }

    // Save every wrong question to local Leitner review deck (0 API calls)
    if (wrongQuestions.length > 0) {
      const nextDeck = addWrongQuestionsToDeck(reviewDeck, {
        sourceHash: hash,
        sourceTitle,
        languageId: outputLanguageId,
        wrongQuestions,
      });
      persistReviewDeck(nextDeck);
    }
  }

  async function handlePasteTextSubmit(text: string, title: string) {
    setPastingSource(true);
    setIsReplacingSource(true);
    setError(null);
    setWarning(null);
    const myRev = invalidateInFlightForNewSource();
    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sessionIdRef.current || undefined,
          text,
          fileName: title,
          sourceType: "text",
          language: ocrLanguage,
        }),
      });
      const json = (await res.json()) as IngestResponse & { error?: string };
      if (myRev !== sourceRevRef.current) return;
      if (!res.ok) throw new Error(json.error || "Could not load pasted text.");

      persistSessionId(json.sessionId);
      clearFile();
      setVisualContext(json.visualContext);
      setActiveSampleId(null);
      setChapterMeta(null);
      setFailedChapterPages([]);
      setSourceResetKey(`paste_${json.imageHash}_${Date.now()}`);
      lastProcessedFileHashRef.current = json.imageHash;
      setPasteModalOpen(false);
      showToast(`Loaded "${title}" (skipped OCR).`);
      if (json.visualContext.untrustedWarning) {
        setWarning("Instruction-like text was detected and fenced as untrusted data.");
      }
    } catch (err) {
      if (myRev === sourceRevRef.current) {
        setError(err instanceof Error ? err.message : "Could not load pasted text.");
      }
    } finally {
      setPastingSource(false);
      if (myRev === sourceRevRef.current) setIsReplacingSource(false);
    }
  }

  async function finalizeChapter(
    collected: Array<{ pageNumber: number; text: string }>,
    fileName: string,
    currentSessionId: string,
    failedList: Array<{ pageNumber: number; fileName: string; imageBlob: Blob; error: string }>
  ) {
    if (collected.length === 0) {
      setError("All selected pages failed to read. Check your connection and try again.");
      setStage("idle");
      setApiStatus("error");
      return;
    }
    const built = buildChapterCombinedText(collected);
    if (built.overLimit) {
      setError(
        `Selected chapter has ${built.combined.length.toLocaleString()} characters (limit is ${MAX_CHAPTER_CHARS.toLocaleString()}). Please pick fewer pages.`
      );
      setStage("idle");
      setApiStatus("error");
      return;
    }
    if (!built.combined.trim()) {
      setError("Couldn't find any text on the selected PDF pages.");
      setStage("idle");
      setApiStatus("error");
      return;
    }

    const nums = collected.map((c) => c.pageNumber).sort((a, b) => a - b);
    const saveRes = await fetch("/api/ingest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: currentSessionId || undefined,
        text: built.combined,
        fileName: `${fileName} (${built.pageRange})`,
        sourceType: "pdf",
        sourceKind: "chapter",
        pageRange: built.pageRange,
        pageNumbers: nums,
        language: ocrLanguage,
      }),
    });
    const saveJson = (await saveRes.json()) as IngestResponse & { error?: string };
    if (!saveRes.ok) throw new Error(saveJson.error || "Could not save chapter.");

    // Atomically drop any previous photo/file/thumbnail/refs so PDF Ask never re-uploads it
    invalidateInFlightForNewSource();
    clearFile();
    persistSessionId(saveJson.sessionId);
    setVisualContext(saveJson.visualContext);
    setActiveSampleId(null);
    setSourceResetKey(`chapter_${saveJson.imageHash}_${Date.now()}`);
    setChapterMeta({ pageRange: built.pageRange, pageNumbers: nums, fileName });
    setExplainPageNum(nums[0] || 1);
    setFailedChapterPages(failedList);
    lastProcessedFileHashRef.current = saveJson.imageHash;

    saveToTrail({
      id: `rt_${saveJson.imageHash.slice(0, 12)}`,
      imageHash: saveJson.imageHash,
      titleGuess: `${fileName} (${built.pageRange})`,
      pageRange: built.pageRange,
      readingLevel,
      ocrText: built.combined.slice(0, 4_000),
      languageId: outputLanguageId,
      createdAt: new Date().toISOString(),
    });

    setStage("idle");
    setApiStatus("ok");
    if (failedList.length > 0) {
      setWarning(
        `Loaded ${built.pageCount} ${built.pageCount === 1 ? "page" : "pages"} (${built.pageRange}). ${failedList.length} ${failedList.length === 1 ? "page" : "pages"} could not be read; use Retry page below.`
      );
    } else {
      setNotice(`Loaded ${built.pageCount} pages (${built.pageRange}) as one chapter source.`);
    }
  }

  async function ocrSingleChapterPage(
    pageNum: number,
    imageBlob: Blob,
    fileName: string,
    sessionIdInput: string
  ): Promise<{ sessionId: string; text: string }> {
    return fetchWithSingleRetry(
      async () => {
        const form = new FormData();
        form.append("file", imageBlob, `${fileName}-p${pageNum}.jpg`);
        form.append("language", ocrLanguage);
        if (sessionIdInput) form.append("sessionId", sessionIdInput);
        const res = await fetch("/api/ingest", { method: "POST", body: form });
        const json = (await res.json()) as IngestResponse & { error?: string };
        if (!res.ok) throw new Error(json.error || `OCR failed on page ${pageNum}.`);
        return { sessionId: json.sessionId, text: json.extractedText || "" };
      },
      {
        delayMs: 1200,
        onRetry: () => setChapterProgress(`Retrying page ${pageNum}…`),
      }
    );
  }

  async function handleChapterConfirm(pages: PreparedChapterPage[], fileName: string) {
    if (!Array.isArray(pages) || pages.length === 0) return;
    setError(null);
    setWarning(null);
    setNotice(null);
    setFailedChapterPages([]);
    setIsReplacingSource(true);
    setStage("ingesting");
    setApiStatus("ingesting");
    const collected: Array<{ pageNumber: number; text: string }> = [];
    const failedList: Array<{ pageNumber: number; fileName: string; imageBlob: Blob; error: string }> = [];
    let currentSessionId = sessionIdRef.current;

    try {
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        setChapterProgress(
          `Reading page ${i + 1} of ${pages.length}${p.needsOcr ? " (OCR)" : " (text)"}`
        );

        if (!p.needsOcr) {
          collected.push({ pageNumber: p.pageNumber, text: p.textLayer });
          // Yield briefly so the user sees text-layer progress for each page
          await new Promise((r) => setTimeout(r, 120));
          continue;
        }
        if (!p.imageBlob) continue;

        try {
          const ocrRes = await ocrSingleChapterPage(
            p.pageNumber,
            p.imageBlob,
            fileName,
            currentSessionId
          );
          currentSessionId = ocrRes.sessionId;
          persistSessionId(ocrRes.sessionId);
          collected.push({ pageNumber: p.pageNumber, text: ocrRes.text });
        } catch (err) {
          const rawMsg = err instanceof Error ? err.message : "";
          const friendly = /failed to fetch/i.test(rawMsg)
            ? `Network error while reading page ${p.pageNumber}.`
            : rawMsg || `Could not read page ${p.pageNumber}.`;
          failedList.push({
            pageNumber: p.pageNumber,
            fileName,
            imageBlob: p.imageBlob,
            error: friendly,
          });
        }
      }

      chapterCollectedRef.current = collected;
      await finalizeChapter(collected, fileName, currentSessionId, failedList);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : "";
      setError(
        /failed to fetch/i.test(rawMsg)
          ? "Network error while saving the chapter. Please try again."
          : rawMsg || "Could not process PDF chapter."
      );
      setStage("idle");
      setApiStatus("error");
    } finally {
      setChapterProgress(null);
      setIsReplacingSource(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (cameraInputRef.current) cameraInputRef.current.value = "";
    }
  }

  async function handleRetryChapterPage(failedPage: {
    pageNumber: number;
    fileName: string;
    imageBlob: Blob;
    error: string;
  }) {
    setError(null);
    setStage("ingesting");
    setChapterProgress(`Retrying page ${failedPage.pageNumber}…`);
    try {
      const ocrRes = await ocrSingleChapterPage(
        failedPage.pageNumber,
        failedPage.imageBlob,
        failedPage.fileName,
        sessionIdRef.current
      );
      persistSessionId(ocrRes.sessionId);
      const nextCollected = [
        ...chapterCollectedRef.current.filter((c) => c.pageNumber !== failedPage.pageNumber),
        { pageNumber: failedPage.pageNumber, text: ocrRes.text },
      ].sort((a, b) => a.pageNumber - b.pageNumber);
      chapterCollectedRef.current = nextCollected;
      const nextFailed = failedChapterPages.filter((f) => f.pageNumber !== failedPage.pageNumber);
      await finalizeChapter(nextCollected, failedPage.fileName, ocrRes.sessionId, nextFailed);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : "";
      setError(
        /failed to fetch/i.test(rawMsg)
          ? `Retry failed for page ${failedPage.pageNumber} due to a network error.`
          : rawMsg || `Retry failed for page ${failedPage.pageNumber}.`
      );
      setStage("idle");
      setApiStatus("error");
    } finally {
      setChapterProgress(null);
    }
  }

  function handleHighlightSentence(sentence: string, item?: MessageItem) {
    const sourceText = item?.sourceOcrText || visualContext?.ocrText;
    if (!sourceText) return;
    // If tapping a chapter quiz source line with [p.N] or (p.N), jump right to that page marker
    const citedPages = extractPageCitations(sentence);
    if (citedPages.length > 0 && /\[p\.\d+\]/.test(sourceText)) {
      const markerIdx = jumpToPageMarkerLine(sourceText, citedPages[0]);
      if (markerIdx >= 0 && (!item?.sourceId || item.sourceId === visualContext?.imageHash)) {
        setHighlightedLineIndex(markerIdx);
        setWhatIReadOpenKey((k) => k + 1);
        return;
      }
    }
    if (item?.sourceOcrText && item.sourceId && item.sourceId !== visualContext?.imageHash) {
      // Keep old answers' sentence chips tappable against their own source
      const match = findBestMatchingLineIndex(item.sourceOcrText, sentence);
      const matchedLine =
        match >= 0 ? item.sourceOcrText.split(/\r?\n/)[match]?.trim() : "";
      if (matchedLine) {
        setWarning(`Source line (${item.sourceTitle || "previous source"}): "${matchedLine}"`);
      }
      return;
    }
    const idx = findBestMatchingLineIndex(sourceText, sentence);
    setHighlightedLineIndex(idx);
    setWhatIReadOpenKey((k) => k + 1);
  }

  // Stop/clear Page Talk and scope compare results when output language changes
  useEffect(() => {
    if (pageTalkTurns.length > 0 && pageTalkLanguageId && pageTalkLanguageId !== outputLanguageId) {
      audioControllerRef.current?.cancel("cancelled");
      setReadAlongState((prev) =>
        prev?.targetId.startsWith("ptalk:") ? null : prev
      );
      const nextLangLabel = getOutputLanguage(outputLanguageId).label;
      setPageTalkTurns([]);
      setPageTalkCached(false);
      setPageTalkError(
        `Language changed to ${nextLangLabel}. Tap "Listen to two friends talk" again to load it in ${nextLangLabel}.`
      );
    }
    if (compareScope && compareScope.languageId !== outputLanguageId) {
      setCompareResults([]);
      setCompareScope(null);
    }
  }, [outputLanguageId, pageTalkTurns.length, pageTalkLanguageId, compareScope]);

  async function handleCompareAll3() {
    const resolved = resolveCompareQuery({
      currentQuestion: question,
      activeSampleId,
      guideMode,
      hasVisualContext: Boolean(visualContext),
      sourceType: visualContext?.sourceType,
    });
    if (!resolved.query) {
      setError("Pick a story, upload a page/PDF, or type a question first.");
      return;
    }

    const mySourceRev = sourceRevRef.current;
    const mySourceId = visualContext?.imageHash || activeSampleId || "none";
    const myLangId = outputLanguageId;
    const mySampleId = activeSampleId;
    const effectiveQuery = resolved.query;

    setError(null);
    setComparing(true);
    setCompareScope({ sourceId: mySourceId, languageId: myLangId });
    setCompareResults(
      PERSONA_LIST.map((p) => ({
        personaId: p.id,
        label: p.displayName,
        text: "",
        cached: false,
      }))
    );

    // Ensure static sample bundle is loaded before checking the saved trio
    if (mySampleId && !sampleCacheRef.current) {
      try {
        const res = await fetch("/cache/samples.json");
        if (res.ok) {
          const ct = (res.headers.get("content-type") || "").toLowerCase();
          if (!ct || ct.includes("json")) {
            sampleCacheRef.current = (await res.json()) as SampleCacheBundle;
          }
        }
      } catch {
        // fall through to live calls only if static cache fails
      }
    }

    await Promise.all(
      PERSONA_LIST.map(async (p) => {
        // 1. Reuse static sample cache whenever query uses/matches sample default (0 API calls)
        if (mySampleId && resolved.usesSampleDefault) {
          const hit = lookupCachedSampleAnswer(
            sampleCacheRef.current,
            mySampleId,
            p.id,
            myLangId
          );
          if (hit) {
            if (mySourceRev !== sourceRevRef.current) return;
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

        // 2. Otherwise make one live call per persona (at most 3 calls total)
        try {
          const res = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sessionId: sessionIdRef.current || undefined,
              activeSourceHash: visualContext?.imageHash || undefined,
              userMessage: effectiveQuery,
              sampleId: mySampleId ?? undefined,
              overridePersonaId: p.id,
              personaLocked: true,
              languageLocked: true,
              outputLanguageId: myLangId,
              guideMode,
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
          if (mySourceRev !== sourceRevRef.current) return;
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

  const showDevTools = !userSettings.kidMode && (userSettings.showDevTools || devFlagFromUrl);

  return (
    <div
      className={`space-y-5 ${
        ttsStatus === "synthesizing" || ttsStatus === "playing" || ttsStatus === "paused"
          ? "pb-36 md:pb-0"
          : "pb-20 md:pb-0"
      }`}
    >
      <audio ref={audioRef} playsInline className="hidden" />
      <FullPageDropOverlay
        guideMode={guideMode}
        onFileAccepted={(file) => void handleFileSelected(file)}
        onInvalidFile={(msg) => setError(msg)}
      />

      {needsUnlock && (
        <form
          onSubmit={handleUnlockSubmit}
          className="flex flex-wrap items-end gap-3 rounded-[14px] border border-[var(--border-strong)] bg-[var(--surface-panel)] p-4"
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
              <p className="mt-1 text-xs text-[var(--kumkum-text)]">{unlockError}</p>
            )}
          </div>
          <button
            type="submit"
            className="btn-sutra-primary min-h-[42px] cursor-pointer rounded-full px-5 py-2 text-xs font-medium"
          >
            Unlock
          </button>
        </form>
      )}

      {/* 4-step student progress stepper */}
      <nav aria-label="Reading steps" className="overflow-x-auto pb-1">
        <ol className="flex min-w-max items-center gap-2 sm:min-w-0 sm:flex-wrap">
          {GUIDE_STEPS.map((st) => {
            const currentStep = computeCurrentGuideStep({
              hasSource: Boolean(visualContext?.ocrText?.trim()),
              hasQuizOrPractice:
                quizQuestions.length > 0 || quizLoading || teachBackOpen || readAloudOpen || readingBuddyOpen,
              hasReceiptOrShare: Boolean(activeReceipt) || familyCardOpen,
            });
            const isActive = st.id === currentStep;
            const isDone = st.id < currentStep;
            return (
              <li
                key={st.id}
                className={`inline-flex min-h-[36px] items-center rounded-full border px-3 text-xs font-medium transition-colors ${
                  isActive
                    ? "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] font-semibold text-[var(--neel-text)]"
                    : isDone
                      ? "border-[var(--leaf-border)] bg-[var(--leaf-soft)] text-[var(--leaf-text)]"
                      : "border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-muted)]"
                }`}
                aria-current={isActive ? "step" : undefined}
              >
                {st.label}
              </li>
            );
          })}
        </ol>
      </nav>

      {/* "What next?" card right after a page loads */}
      {Boolean(visualContext?.ocrText?.trim()) && (
        <div className="paper-card flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--neel-border)] bg-[var(--neel-soft)]/45 px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--neel-text)]">What next?</p>
            <p className="truncate text-[11px] text-[var(--ink-secondary)]">
              {visualContext?.fileName || "Your page"} is ready. Pick one step:
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <button
              type="button"
              onClick={() => {
                setActiveTab("read");
                const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
                if (lastAssistant) handleSpeakMessage(lastAssistant);
                else handleReadPageAloud(0);
              }}
              className="btn-sutra-primary min-h-[44px] flex-1 cursor-pointer rounded-full px-4 text-xs font-semibold sm:flex-initial"
            >
              Listen
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("ask");
                window.setTimeout(() => {
                  textareaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                  textareaRef.current?.focus({ preventScroll: true });
                }, 60);
              }}
              className="btn-sutra-secondary min-h-[44px] flex-1 cursor-pointer rounded-full px-4 text-xs font-semibold sm:flex-initial"
            >
              Ask a question
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("practice");
                void handleStartQuiz(chapterMeta ? { questionCount: 5 } : undefined);
              }}
              className="btn-sutra-secondary min-h-[44px] flex-1 cursor-pointer rounded-full px-4 text-sm font-semibold sm:flex-initial"
            >
              Quiz me
            </button>
            {(Boolean(activeReceipt) || messages.some((m) => m.role === "assistant")) && (
              <button
                type="button"
                onClick={() => setActiveTab("share")}
                className="btn-sutra-secondary min-h-[44px] flex-1 cursor-pointer rounded-full px-4 text-sm font-semibold sm:flex-initial"
              >
                Share
              </button>
            )}
          </div>
        </div>
      )}

      {/* Unified Sarvam Studio Split-Pane Workspace (reserves space above mobile tab bar + safe area) */}
      <div className="overflow-hidden rounded-[16px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-0">
        {/* Studio Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--surface-rail)] px-4 py-2.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="tablist"
              aria-label="Guide mode"
              className="sarvam-segment-track inline-flex items-center rounded-full p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={guideMode === "plaque"}
                onClick={() => selectGuideMode("plaque")}
                className={`min-h-[34px] cursor-pointer rounded-full px-3.5 text-xs font-medium transition-all duration-150 sm:min-h-[30px] ${
                  guideMode === "plaque"
                    ? "sarvam-segment-active font-semibold"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Plaque / Sign
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={guideMode === "book"}
                onClick={() => selectGuideMode("book")}
                className={`min-h-[34px] cursor-pointer rounded-full px-3.5 text-xs font-medium transition-all duration-150 sm:min-h-[30px] ${
                  guideMode === "book"
                    ? "sarvam-segment-active font-semibold"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Book Page
              </button>
            </div>

            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-3 py-1 text-xs font-medium text-[var(--ink-primary)]"
              aria-live="polite"
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-[var(--turmeric)]"
              />
              <span lang={selectedLangOption.id === "hinglish" ? "hi" : selectedLangOption.id}>
                {selectedLangOption.greeting}
              </span>
              <span className="hidden text-[var(--ink-muted)] sm:inline">
                · {selectedLangOption.label}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open reading settings"
              className="inline-flex min-h-[36px] cursor-pointer items-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-3 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] sm:min-h-[32px]"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="hidden min-h-[36px] cursor-pointer items-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-3 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] sm:inline-flex sm:min-h-[32px]"
            >
              QR code
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !voiceEnabled;
                setVoiceEnabled(next);
                if (!next) {
                  audioControllerRef.current?.cancel("fallback");
                }
              }}
              aria-pressed={voiceEnabled}
              className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors sm:min-h-[32px] ${
                voiceEnabled
                  ? "btn-sutra-primary border-transparent"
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

            <button
              type="button"
              onClick={resetConversation}
              className="min-h-[36px] cursor-pointer rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-3 py-1 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] sm:min-h-[32px]"
            >
              New chat
            </button>
          </div>
        </div>

        {/* 0-credit 60-second Judge Tour Banner */}
        {tourStep !== null && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--neel-border)] bg-[var(--neel-soft)] px-4 py-2.5 text-xs text-[var(--neel-text)] sm:px-5"
          >
            <div className="min-w-0 flex-1">
              <span className="font-semibold">
                Tour {tourStep + 1}/{JUDGE_TOUR_STEPS.length}:
              </span>{" "}
              <span>{JUDGE_TOUR_STEPS[tourStep]}</span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => void runJudgeTourStep(tourStep + 1)}
                className="btn-sutra-primary min-h-[32px] cursor-pointer rounded-full px-3.5 text-xs font-medium"
              >
                {tourStep < JUDGE_TOUR_STEPS.length - 1 ? "Next step" : "Finish"}
              </button>
              <button
                type="button"
                onClick={exitJudgeTour}
                className="btn-sutra-secondary min-h-[32px] cursor-pointer rounded-full px-3 text-xs font-medium"
              >
                Skip (Esc)
              </button>
            </div>
          </div>
        )}

        {/* Persistent source status row: title, type, page range, output language, state, and Change page */}
        {(selectedFile || visualContext || pdfPickerOpen || pasteModalOpen) && (() => {
          const sourceStatus =
            pdfPickerOpen || pasteModalOpen
              ? { label: "Review text", cls: "border-[var(--turmeric-border)] bg-[var(--turmeric-soft)] text-[var(--turmeric-text)]" }
              : stage === "ingesting" || isReplacingSource
                ? { label: "Reading the page", cls: "border-[var(--neel-border)] bg-[var(--neel-soft)] text-[var(--neel-text)]" }
                : visualContext?.ocrText?.trim()
                  ? { label: "Ready to ask", cls: "border-[var(--leaf-border)] bg-[var(--leaf-soft)] text-[var(--leaf-text)]" }
                  : { label: "Selected", cls: "border-[var(--border-strong)] bg-[var(--surface-panel)] text-[var(--ink-primary)]" };
          const sourceTitle = selectedFile?.name || visualContext?.fileName || "Current page";
          const sourceType = activeSampleId
            ? "Sample"
            : chapterMeta || selectedFile?.type === "application/pdf" || /\.pdf$/i.test(sourceTitle)
              ? "PDF"
              : visualContext?.visionStatus === "text_only" && !activeSampleId
                ? "Notes"
                : "Photo";
          const pageRange = chapterMeta?.pageRange
            ? `pp.${chapterMeta.pageRange}`
            : "1 page";
          return (
            <div
              data-source-status-row="true"
              className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--surface-panel)] px-4 py-2.5 text-sm sm:px-5"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="max-w-[240px] truncate font-semibold text-[var(--ink-primary)]">
                  {sourceTitle}
                </span>
                <span className="text-[var(--ink-muted)]">· {sourceType}</span>
                <span className="font-mono-data text-[var(--ink-muted)]">· {pageRange}</span>
                <span className="text-[var(--ink-secondary)]">
                  · {selectedLangOption.nativeLabel}
                </span>
                <span
                  aria-live="polite"
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${sourceStatus.cls}`}
                >
                  {sourceStatus.label}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setChangePageOpen(true)}
                className="btn-sutra-secondary min-h-[38px] shrink-0 cursor-pointer rounded-full px-3.5 text-sm font-medium"
              >
                Change page
              </button>
            </div>
          );
        })()}

        {/* Persistent tabs (top on desktop, bottom on mobile) */}
        <StudioTabBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          practiceReady={Boolean(visualContext?.ocrText?.trim()) && (quizQuestions.length > 0 || teachBackOpen || readAloudOpen)}
          shareReady={Boolean(activeReceipt) || familyCardOpen}
        />

        {/* 2-Pane Sarvam Playground Split: phones show source -> explanation -> collapsible original; wide screens pair page left & explanation right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:items-start">
          {/* LEFT RAIL: Source, Voice Selector, Language & Controls */}
          <aside
            id="studio-left-rail"
            className="order-1 space-y-5 border-b border-[var(--border-hairline)] bg-[var(--surface-rail)]/55 p-4 sm:p-5 lg:order-none lg:col-span-5 lg:col-start-1 lg:row-start-1 lg:border-b-0 lg:border-r"
          >
            {/* 1. Source Upload & Preview */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--ink-primary)]">Your page</span>
                {showDevTools && (
                  <>
                    <label className="sr-only" htmlFor="ocr-language">
                      OCR language
                    </label>
                    <select
                      id="ocr-language"
                      aria-label="Document OCR language"
                      value={ocrLanguage}
                      onChange={(e) => setOcrLanguage(e.target.value)}
                      className="min-h-[30px] cursor-pointer rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2.5 text-[11px] font-medium text-[var(--ink-secondary)]"
                    >
                      {Array.from(
                        new Map(
                          OUTPUT_LANGUAGES.filter(
                            (l) => l.id !== "hinglish" && l.id !== "tenglish"
                          ).map((l) => [l.ttsLanguageCode, l])
                        ).values()
                      ).map((l) => (
                        <option key={l.ttsLanguageCode} value={l.ttsLanguageCode}>
                          OCR: {l.ttsLanguageCode}
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>

              <div className="space-y-2.5 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] p-3.5">
                <div className="flex items-center gap-3">
                  {filePreviewUrl ? (
                    <div className="thumb-fly-in relative h-12 w-12 shrink-0 overflow-hidden rounded-[8px] border border-[var(--border-hairline)]">
                      <img
                        src={filePreviewUrl}
                        alt={selectedFile?.name || "Uploaded page preview"}
                        width={48}
                        height={48}
                        className="h-full w-full object-cover"
                      />
                      {stage === "ingesting" && (
                        <span aria-hidden="true" className="ocr-scan-line" />
                      )}
                    </div>
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
                      {selectedFile ? (
                        <FileDocIcon className="h-4 w-4 text-[var(--sarvam-blue)]" />
                      ) : (
                        <UploadIcon className="h-4 w-4" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 text-xs">
                    {selectedFile ? (
                      <>
                        <p className="truncate font-medium text-[var(--ink-primary)]">
                          {selectedFile.name}
                        </p>
                        <p className="text-[11px] text-[var(--ink-muted)]">
                          {(selectedFile.size / 1024).toFixed(0)} KB ·{" "}
                          {fileHash && fileHash === lastProcessedFileHashRef.current
                            ? "OCR cached"
                            : "Ready"}
                        </p>
                      </>
                    ) : visualContext ? (
                      <>
                        <p className="truncate font-medium text-[var(--ink-primary)]">
                          {visualContext.fileName || "Active context"}
                        </p>
                        <p className="truncate text-[11px] text-[var(--ink-muted)]">
                          {visualContext.sceneSummary}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-[var(--ink-secondary)]">
                        Pick a story or add your page above
                      </p>
                    )}
                  </div>

                  {selectedFile && (
                    <button
                      type="button"
                      aria-label="Remove uploaded file"
                      onClick={clearFile}
                      className="cursor-pointer rounded-full p-1 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
                    >
                      <CloseIcon className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Hidden inputs retained for hero & Change page picker triggers */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  aria-label="Upload image or PDF file"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    e.currentTarget.value = "";
                    void handleFileSelected(f);
                  }}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  aria-label="Capture photo using camera"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    e.currentTarget.value = "";
                    void handleFileSelected(f);
                  }}
                />

                {visualContext && !selectedFile && (
                  <button
                    type="button"
                    onClick={() => void clearContextOnly()}
                    className="w-full cursor-pointer rounded-full border border-[var(--border-hairline)] py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                  >
                    Clear active context
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setChangePageOpen(true)}
                  className="btn-sutra-secondary min-h-[40px] w-full cursor-pointer rounded-full px-4 text-xs font-medium"
                >
                  Change page
                </button>
              </div>
            </div>

            {/* 2. Voice Picker */}
            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
              <div>
                <span className="block text-sm font-semibold text-[var(--ink-primary)]">
                  Reading style (optional)
                </span>
                <p className="text-sm text-[var(--ink-muted)]">
                  Keep the same page and switch how it is explained.
                </p>
              </div>
              <div className="grid gap-1.5" role="group" aria-label="Select reading style">
                {PERSONA_LIST.map((p) => {
                  const active = selectedPersona === p.id;
                  const plain = getPlainVoiceLabel(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectPersona(p.id)}
                      data-persona={active ? p.id : undefined}
                      className={`flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 rounded-[12px] border px-3 py-2 text-left transition-colors duration-150 ${
                        active
                          ? "persona-bubble persona-text"
                          : "border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: p.theme.accentColor }}
                        />
                        <span className="min-w-0 leading-tight">
                          <span className="block text-sm font-semibold">
                            {plain.title}
                          </span>
                          <span className="block truncate text-sm font-normal text-[var(--ink-muted)]">
                            {p.displayName} · {p.nativeName}
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Reading Level (Book Page mode) */}
            {guideMode === "book" && (
              <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
                <div>
                  <span className="block text-sm font-semibold text-[var(--ink-primary)]">
                    Reading level
                  </span>
                  <p className="text-sm text-[var(--ink-muted)]">
                    Choose simpler words or deeper details for answers and quizzes.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Reading level">
                  {READING_LEVELS.filter((lvl) => !(userSettings.kidMode && lvl.id === "deep")).map((lvl) => {
                    const active = (userSettings.kidMode ? "easy" : readingLevel) === lvl.id;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        disabled={userSettings.kidMode && lvl.id !== "easy"}
                        aria-pressed={active}
                        onClick={() => selectReadingLevel(lvl.id)}
                        title={lvl.shortHint}
                        className={`min-h-[44px] cursor-pointer rounded-[10px] border px-2 py-1.5 text-center text-sm font-medium transition-colors ${
                          active
                            ? "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] text-[var(--neel-text)] font-semibold"
                            : "border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <span className="block">{lvl.label}</span>
                        <span
                          className={`block text-xs font-normal ${
                            active
                              ? "text-[var(--neel-text)]"
                              : "text-[var(--ink-muted)]"
                          }`}
                        >
                          {lvl.shortHint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. Language Selector Dropdown (native names, remembered in localStorage) */}
            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
              <label
                htmlFor="output-language-select"
                className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]"
              >
                <GlobeIcon className="h-3.5 w-3.5 text-[var(--sarvam-blue)]" />
                <span>Language</span>
              </label>
              <select
                id="output-language-select"
                aria-label="Output language"
                value={outputLanguageId}
                onChange={(e) => {
                  const next = e.target.value;
                  manualLangChangeRef.current = Date.now();
                  setOutputLanguageId(next);
                  try {
                    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
                  } catch {
                    // ignore storage errors
                  }
                  audioControllerRef.current?.cancel("cancelled");
                }}
                className="min-h-[44px] w-full cursor-pointer rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface-panel)] px-3 py-2 text-sm font-medium text-[var(--ink-primary)] focus:border-[var(--sarvam-blue)] focus:outline-none"
              >
                {OUTPUT_LANGUAGES.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.id === "en-IN"
                      ? lang.label
                      : `${lang.nativeLabel} (${lang.label})`}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. Advanced Routing Controls (hidden unless Settings > developer mode or ?dev=1) */}
            {showDevTools && (
            <details className="border-t border-[var(--border-hairline)] pt-3">
              <summary className="cursor-pointer list-none text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
                Advanced routing controls
              </summary>
              <div className="mt-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setPersonaLocked((v) => !v)}
                    aria-pressed={personaLocked}
                    title="Keep the selected style even if you ask for a different one."
                    className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-colors ${
                      personaLocked
                        ? "border-[#4250d5] bg-[#4250d5] text-[#ffffff]"
                        : "border-[var(--border-strong)] bg-[var(--surface-panel)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    {personaLocked ? (
                      <LockIcon className="h-3 w-3" />
                    ) : (
                      <UnlockIcon className="h-3 w-3" />
                    )}
                    <span>{personaLocked ? "Voice locked" : "Lock voice"}</span>
                  </button>
                  <span className="text-right text-[10px] text-[var(--ink-muted)]">
                    Fix narrator style
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setLanguageLocked((v) => !v)}
                    aria-pressed={languageLocked}
                    title="Stop the reply language from changing when you mention another language."
                    className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-colors ${
                      languageLocked
                        ? "border-[#4250d5] bg-[#4250d5] text-[#ffffff]"
                        : "border-[var(--border-strong)] bg-[var(--surface-panel)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    {languageLocked ? (
                      <LockIcon className="h-3 w-3" />
                    ) : (
                      <UnlockIcon className="h-3 w-3" />
                    )}
                    <span>{languageLocked ? "Lang locked" : "Lock lang"}</span>
                  </button>
                  <span className="text-right text-[10px] text-[var(--ink-muted)]">
                    Fix reply script
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setAutoRoutingEnabled((v) => !v)}
                    aria-pressed={autoRoutingEnabled}
                    title="Let Prism suggest a better style when your question fits one."
                    className={`min-h-[34px] cursor-pointer rounded-full border px-3 text-[11px] font-medium transition-colors ${
                      autoRoutingEnabled
                        ? "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] text-[var(--neel-text)]"
                        : "border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-muted)]"
                    }`}
                  >
                    Auto-route: {autoRoutingEnabled ? "On" : "Off"}
                  </button>
                  <span className="text-right text-[10px] text-[var(--ink-muted)]">
                    Prism intent routing
                  </span>
                </div>

                <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px] text-[var(--ink-secondary)]">
                  <span>Show Sarvam flow</span>
                  <input
                    type="checkbox"
                    checked={showSarvamFlow}
                    onChange={(e) => setShowSarvamFlow(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--sarvam-blue)]"
                  />
                </label>
              </div>
            </details>
            )}
          </aside>

          {/* PAIRED ORIGINAL PAGE: sits below explanation on phones, paired on left column at lg+ */}
          {Boolean(visualContext?.ocrText) && (
            <div
              className={
                activeTab === "read"
                  ? "order-3 border-t border-[var(--border-hairline)] bg-[var(--surface-rail)]/35 p-4 sm:p-5 lg:order-none lg:col-span-5 lg:col-start-1 lg:row-start-2 lg:border-r lg:border-t"
                  : "hidden"
              }
            >
              <WhatIReadPanel
                visualContext={visualContext}
                sampleId={activeSampleId}
                outputLanguageId={outputLanguageId}
                ocrLanguageCode={ocrLanguage}
                resetKey={sourceResetKey}
                highlightedLineIndex={highlightedLineIndex}
                forceOpenKey={whatIReadOpenKey}
                readAlong={readAlongState}
                dataSaver={userSettings.dataSaver}
                defaultOpenOnWide
                onReadPageAloud={(idx) => handleReadPageAloud(idx ?? 0)}
                onPlayBridgeAudio={(items, hash) => {
                  if (items.length === 0) return;
                  startReadAlong({
                    targetId: `bridge:${hash}`,
                    sentences: items.map((it) => it.text),
                    startIndex: 0,
                    personaId: selectedPersona,
                    languageCode: items[0].languageCode,
                    languageCodes: items.map((it) => it.languageCode),
                    speaker: activeMeta?.voicePreset || "ashok_hi_news",
                  });
                }}
                onClearHighlight={() => setHighlightedLineIndex(null)}
                onTranslated={(ms) => setTranslateLatencyMs(ms)}
                onLookupWord={(rawText, rect, contextText, sourceHash, sourceTitle) =>
                  void handleLookupWord(rawText, rect, contextText, sourceHash, sourceTitle)
                }
                onUnauthorized={() => setNeedsUnlock(true)}
              />
            </div>
          )}

          {/* RIGHT CANVAS: Active Stage, Output Thread, Composer & Audio Dock */}
          <div className="order-2 flex min-h-[520px] flex-col lg:order-none lg:col-span-7 lg:col-start-6 lg:row-start-1 lg:row-span-2">
            {/* Active Voice Status Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3 sm:px-6">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span
                  data-persona={activePersonaMeta.id}
                  className="persona-bubble persona-text inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: activeTheme.accentColor }}
                  />
                  <span>{activePersonaMeta.displayName}</span>
                  {activePersonaMeta.nativeName && (
                    <>
                      <span aria-hidden="true" className="opacity-60">·</span>
                      <span lang="hi" className="text-[11px] font-normal opacity-85">
                        {activePersonaMeta.nativeName}
                      </span>
                    </>
                  )}
                </span>
                <span className="truncate text-xs text-[var(--ink-muted)]">
                  {lastRouting
                    ? lastRouting.reason.replace(/static-cache|session_rule|text_only/gi, "").trim()
                    : guideMode === "book"
                      ? "3-question quiz per page, 5 per chapter."
                      : "Same thread and visual context stay preserved when you switch voices."}
                </span>
              </div>
            </div>

            {/* Staged progress indicator during upload / OCR / LLM / TTS */}
            {(stage !== "idle" || ttsStatus === "synthesizing") && (
              <div
                aria-live="polite"
                className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-[var(--border-hairline)] bg-[var(--surface-rail)]/45 px-4 py-2 text-[11px] sm:px-6"
              >
                {[
                  { id: "upload", label: "Uploading", done: stage !== "ingesting" || elapsedSec >= 2, active: stage === "ingesting" && elapsedSec < 2 },
                  { id: "ocr", label: showDevTools ? "Reading text (Document AI)" : "Reading text", done: stage === "generating" || (stage === "idle" && ttsStatus === "synthesizing"), active: stage === "ingesting" && elapsedSec >= 2 },
                  { id: "think", label: showDevTools ? "Thinking (Sarvam 105B)" : "Thinking", done: stage === "idle" && ttsStatus === "synthesizing", active: stage === "generating" },
                  { id: "voice", label: showDevTools ? "Preparing voice (Bulbul)" : "Preparing voice", done: false, active: stage === "idle" && ttsStatus === "synthesizing" },
                ].map((step, i, arr) => (
                  <span key={step.id} className="inline-flex items-center gap-1.5">
                    {step.done ? (
                      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-[var(--leaf-text)]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m3 8.5 3.2 3.2L13 4.5" className="check-draw-path" />
                      </svg>
                    ) : step.active ? (
                      <span className="animate-live-dot h-2 w-2 rounded-full bg-[var(--sarvam-blue)]" aria-hidden="true" />
                    ) : null}
                    <span
                      className={
                        step.active
                          ? "font-semibold text-[var(--sarvam-blue)]"
                          : step.done
                            ? "text-[var(--ink-secondary)]"
                            : "text-[var(--ink-muted)]"
                      }
                    >
                      {step.label}
                    </span>
                    {i < arr.length - 1 && (
                      <span aria-hidden="true" className="text-[var(--ink-muted)]">
                        →
                      </span>
                    )}
                  </span>
                ))}
                {stage === "generating" && (
                  <svg viewBox="0 0 64 14" className="h-3.5 w-14 shrink-0" aria-hidden="true">
                    <path
                      d="M6 7 C18 1, 24 13, 32 7 C40 1, 46 13, 58 7"
                      fill="none"
                      stroke="#4250d5"
                      strokeWidth="1.6"
                      className="thread-weave-path"
                    />
                    <circle cx="6" cy="7" r="2.8" fill="#4250d5" />
                    <circle cx="32" cy="7" r="2.8" fill="#496d21" />
                    <circle cx="58" cy="7" r="2.8" fill="#e96c2f" />
                  </svg>
                )}
                <span className="ml-auto font-mono-data text-[var(--ink-muted)]">
                  {chapterProgress ? `${chapterProgress} · ` : ""}
                  {elapsedSec}s
                  {stage === "ingesting" && elapsedSec >= 20
                    ? " · Long documents take up to 45s"
                    : ""}
                </span>
              </div>
            )}

            {/* Output Thread / Empty State Stage (tab-isolated with CSS hidden so state persists) */}
            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              {/* READ TAB: answer thread, Read-only actions, Page Talk */}
              <div id="panel-read" role="tabpanel" aria-labelledby="tab-read" data-tab-panel="read" className={activeTab === "read" ? "space-y-4" : "hidden"}>
              {messages.length === 0 && !streamingText && !isBusy ? (
                <div className="flex h-full min-h-[240px] flex-col items-start justify-center space-y-4 rounded-[12px] border border-dashed border-[var(--border-hairline)] bg-[var(--surface-canvas)]/55 p-6">
                  <div className="max-w-[46ch] space-y-1.5">
                    <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--ink-primary)]">
                      {visualContext
                        ? `${visualContext.fileName || "Source"} is loaded.`
                        : "Pick a story or add your page above"}
                    </h2>
                    <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                      {visualContext
                        ? "Open Ask to type or talk, or open Practice to quiz yourself."
                        : "Choose one of the 3 stories or upload your page above, or use Change page on the left."}
                    </p>
                  </div>
                </div>
              ) : (() => {
                const activeSourceId = visualContext?.imageHash;
                const earlierMsgs = activeSourceId
                  ? messages.filter((m) => m.sourceId && m.sourceId !== activeSourceId)
                  : [];
                const activeMsgs = activeSourceId
                  ? messages.filter((m) => !m.sourceId || m.sourceId === activeSourceId)
                  : messages;
                const earlierTitles = Array.from(
                  new Set(earlierMsgs.map((m) => m.sourceTitle).filter(Boolean))
                );
                return (
                <>
                  {earlierMsgs.length > 0 && (
                    <details className="mb-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-rail)]/60 px-3.5 py-2 text-xs">
                      <summary className="cursor-pointer font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
                        Earlier: {earlierTitles.join(", ") || "previous page"} ({earlierMsgs.length})
                      </summary>
                      <div className="mt-2 space-y-2 border-t border-[var(--border-hairline)] pt-2">
                        {earlierMsgs.map((em) => (
                          <div key={em.id} className="text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                            <span className="font-semibold text-[var(--ink-primary)]">
                              {em.role === "user" ? "You: " : `${em.personaLabel}: `}
                            </span>
                            <span>{em.text.slice(0, 240)}{em.text.length > 240 ? "…" : ""}</span>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                  <MessageList
                  messages={activeMsgs}
                  streamingText={streamingText}
                  isGenerating={stage === "generating"}
                  isIngesting={stage === "ingesting"}
                  activeTheme={activeTheme}
                  activeLabel={activeMeta?.label || activePersonaMeta.displayName}
                  copiedId={copiedId}
                  isBusy={isBusy}
                  canHighlightSource={userSettings.showCitations && Boolean(visualContext?.ocrText?.trim())}
                  showSarvamFlow={!userSettings.kidMode && showSarvamFlow}
                  readAlong={readAlongState}
                  dataSaver={userSettings.dataSaver}
                  selectedLanguageId={outputLanguageId}
                  selectedLanguageLabel={selectedLangOption.label}
                  onRetellInLanguage={(msg, langId) => {
                    // Instant zero-credit cache lookup for pre-cached samples
                    if (activeSampleId) {
                      const sample = SAMPLE_INPUTS.find((s) => s.id === activeSampleId);
                      const cached = sample
                        ? lookupCachedSampleAnswer(
                            sampleCacheRef.current,
                            sample.id,
                            msg.personaId,
                            langId
                          )
                        : null;
                      if (sample && cached) {
                        const pMeta = PERSONAS_BY_ID[msg.personaId];
                        const lOpt = getOutputLanguage(cached.languageId);
                        const ixId = `cache_${crypto.randomUUID().slice(0, 8)}`;
                        const retellItem: MessageItem = {
                          id: `a_${ixId}`,
                          interactionId: ixId,
                          role: "assistant",
                          text: cached.replyText,
                          personaId: pMeta.id,
                          personaLabel: pMeta.displayName,
                          personaVersion: pMeta.version,
                          languageId: lOpt.id,
                          languageLabel: lOpt.label,
                          voicePreset: cached.voicePreset,
                          theme: pMeta.theme,
                          routing: msg.routing,
                          visualContextUsed: true,
                          visionStatus: "text_only",
                          sourceId: msg.sourceId,
                          sourceTitle: sample.title,
                          sourceOcrText: sample.text,
                          cachedAudioUrl: cached.audioUrl,
                          stats: { ingestMs: 0, routeMs: 0, ttftMs: 0, totalMs: 0 },
                        };
                        setMessages((prev) => [...prev, retellItem].slice(-28));
                        showToast(`Retold in ${lOpt.label} from cache (0 credits)`);
                        return;
                      }
                    }
                    // Live source: single /api/chat call, never re-runs OCR
                    void submitTurn(`Explain this in ${getOutputLanguage(langId).label}.`, false, {
                      overrideLanguageId: langId,
                    });
                  }}
                  pageSaysByMsgId={pageSaysByMsgId}
                  pageSaysLoadingId={pageSaysLoadingId}
                  onCheckPageSays={(msg) => void handleCheckPageSays(msg)}
                  sttLatencyMs={sttLatencyMs}
                  translateLatencyMs={translateLatencyMs}
                  onCopy={(id, text) => void handleCopy(id, text)}
                  onSpeak={handleSpeakMessage}
                  onPlayFromSentence={handlePlayFromSentence}
                  onShare={(item) => void handleShareMessage(item)}
                  onDownloadAudio={(item) => void handleDownloadAudio(item)}
                  onQuizMe={
                    guideMode === "plaque" && visualContext?.ocrText?.trim()
                      ? () => void handleStartQuiz()
                      : undefined
                  }
                  onChangeLevel={
                    guideMode === "book"
                      ? (msg, direction) => {
                          const currentLvl = msg.readingLevel ?? readingLevel;
                          const nextLvl = stepReadingLevel(currentLvl, direction);
                          if (!nextLvl) return;
                          selectReadingLevel(nextLvl);
                          const label = direction === "simpler" ? "Explain simpler" : "Go deeper";
                          void submitTurn(label, false, {
                            overrideLanguageId: msg.languageId,
                            overrideReadingLevel: nextLvl,
                          });
                        }
                      : undefined
                  }
                  onLookupWord={(rawText, rect, contextText, sourceHash, sourceTitle) =>
                    void handleLookupWord(rawText, rect, contextText, sourceHash, sourceTitle)
                  }
                  downloadingId={downloadingId}
                  onQuickSwitch={(prompt) => void submitTurn(prompt, false, { forceAutoRoute: true })}
                  onHighlightSentence={handleHighlightSentence}
                  endRef={messagesEndRef}
                />
                </>
                );
              })()}

              {/* Read-specific actions (Page Talk & Chapter controls) */}
              {guideMode === "book" && visualContext?.ocrText?.trim() && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={pageTalkLoading}
                    onClick={() => void handleStartPageTalk()}
                    className="btn-sutra-secondary min-h-[44px] cursor-pointer rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-55"
                  >
                    {pageTalkLoading ? "Loading…" : "Listen to two friends talk about this page"}
                  </button>

                  {chapterMeta && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void submitTurn("Chapter summary", false, {
                            taskKind: "chapter_summary",
                          })
                        }
                        className="btn-sutra-secondary min-h-[40px] cursor-pointer rounded-full px-3.5 text-xs font-medium disabled:opacity-55"
                      >
                        Chapter summary
                      </button>

                      <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] p-1">
                        <select
                          aria-label="Choose chapter page to explain"
                          value={explainPageNum}
                          onChange={(e) => setExplainPageNum(Number(e.target.value))}
                          className="cursor-pointer bg-transparent px-2 text-xs font-medium text-[var(--ink-primary)]"
                        >
                          {chapterMeta.pageNumbers.map((num) => (
                            <option key={num} value={num}>
                              p.{num}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void submitTurn(`Explain page ${explainPageNum}`, false, {
                              taskKind: "explain_page",
                              taskPageNumber: explainPageNum,
                            })
                          }
                          className="cursor-pointer rounded-full bg-[var(--neel-soft)] px-3 py-1 text-xs font-medium text-[var(--neel-text)]"
                        >
                          Explain page {explainPageNum}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {pageTalkOpen && visualContext?.ocrText?.trim() && (
                <PageTalkCard
                  turns={pageTalkTurns}
                  loading={pageTalkLoading}
                  error={pageTalkError}
                  cached={pageTalkCached}
                  dataSaver={userSettings.dataSaver}
                  languageLabel={getOutputLanguage(pageTalkLanguageId || outputLanguageId).label}
                  readAlong={readAlongState}
                  targetId={`ptalk:${visualContext.imageHash}`}
                  onPlayAll={(startIdx = 0) => {
                    startReadAlong({
                      targetId: `ptalk:${visualContext.imageHash}`,
                      sentences: pageTalkTurns.map((t) => t.text),
                      startIndex: startIdx,
                      personaId: "expert_guide",
                      personaIds: pageTalkTurns.map((t) =>
                        t.speaker === "acharya" ? "expert_guide" : "simple_explainer"
                      ),
                      languageCode: selectedLangOption.ttsLanguageCode,
                      speaker: "ashok_hi_news",
                      speakers: pageTalkTurns.map((t) =>
                        t.speaker === "acharya" ? "ashok_hi_news" : "roopa_hi_companion"
                      ),
                    });
                  }}
                  onTapTurn={(turn, idx) => {
                    if (typeof turn.lineRef === "number") {
                      const lineIdx = Math.max(0, turn.lineRef - 1);
                      setHighlightedLineIndex(lineIdx);
                      setWhatIReadOpenKey((n) => n + 1);
                    }
                    if (!userSettings.dataSaver && !turn.isClosingQuestion) {
                      startReadAlong({
                        targetId: `ptalk:${visualContext.imageHash}`,
                        sentences: pageTalkTurns.map((t) => t.text),
                        startIndex: idx,
                        personaId: "expert_guide",
                        personaIds: pageTalkTurns.map((t) =>
                          t.speaker === "acharya" ? "expert_guide" : "simple_explainer"
                        ),
                        languageCode: selectedLangOption.ttsLanguageCode,
                        speaker: "ashok_hi_news",
                        speakers: pageTalkTurns.map((t) =>
                          t.speaker === "acharya" ? "ashok_hi_news" : "roopa_hi_companion"
                        ),
                      });
                    }
                  }}
                  onOpenQuiz={() => void handleStartQuiz()}
                  onRetry={() => void handleStartPageTalk()}
                  onClose={() => {
                    audioControllerRef.current?.cancel("cancelled");
                    setPageTalkOpen(false);
                  }}
                />
              )}
              </div>

              {/* ASK TAB: past Q&A summary for the active page (composer & compare sit right below) */}
              <div id="panel-ask" role="tabpanel" aria-labelledby="tab-ask" data-tab-panel="ask" className={activeTab === "ask" ? "space-y-3" : "hidden"}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                    Ask about {visualContext?.fileName || "this page"}
                  </h3>
                  <span className="text-sm text-[var(--ink-muted)]">
                    Type, use Ask by voice, or Hands-free conversation
                  </span>
                </div>
                {(() => {
                  const activeSourceId = visualContext?.imageHash;
                  const pageQa = activeSourceId
                    ? messages.filter(
                        (m) =>
                          m.role !== "divider" &&
                          (!m.sourceId || m.sourceId === activeSourceId)
                      )
                    : messages.filter((m) => m.role !== "divider");
                  if (pageQa.length === 0) {
                    return (
                      <p className="rounded-[12px] border border-dashed border-[var(--border-hairline)] bg-[var(--surface-canvas)]/60 p-4 text-xs text-[var(--ink-secondary)]">
                        No questions yet for this page. Type below, use Ask by voice, or start a Hands-free conversation.
                      </p>
                    );
                  }
                  return (
                    <div className="max-h-[260px] space-y-2 overflow-y-auto rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)]/55 p-3">
                      {pageQa.map((m) => (
                        <div
                          key={m.id}
                          className={`rounded-[10px] px-3 py-2 text-xs leading-relaxed ${
                            m.role === "user"
                              ? "ml-6 bg-[var(--surface-subtle)] text-[var(--ink-primary)]"
                              : "mr-4 border border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-primary)]"
                          }`}
                        >
                          <span className="font-semibold text-[var(--neel-text)]">
                            {m.role === "user" ? "You: " : `${m.personaLabel}: `}
                          </span>
                          <span className="whitespace-pre-wrap">{m.text}</span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {/* PRACTICE TAB: Quiz, Explain it in your words, Practice reading aloud, Reading Buddy, Word game */}
              <div id="panel-practice" role="tabpanel" aria-labelledby="tab-practice" data-tab-panel="practice" className={activeTab === "practice" ? "space-y-4" : "hidden"}>
              {guideMode === "book" && visualContext?.ocrText?.trim() && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      void handleStartQuiz(
                        chapterMeta ? { questionCount: 5 } : undefined
                      )
                    }
                    disabled={quizLoading}
                    className="btn-sutra-primary min-h-[44px] cursor-pointer rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-55"
                  >
                    {quizLoading
                      ? "Building questions…"
                      : chapterMeta
                        ? "Quiz me on this chapter"
                        : "Quiz me on this page"}
                  </button>

                  <button
                    type="button"
                    onClick={() => setTeachBackOpen((v) => !v)}
                    className="btn-sutra-secondary min-h-[44px] cursor-pointer rounded-full px-4 py-2 text-xs font-semibold"
                  >
                    Explain it in your words
                  </button>

                  <button
                    type="button"
                    onClick={() => setReadAloudOpen((v) => !v)}
                    className="btn-sutra-secondary min-h-[44px] cursor-pointer rounded-full px-4 py-2 text-xs font-semibold"
                  >
                    Practice reading aloud
                  </button>

                  {isReadingBuddyFeatureEnabled() && readingBuddyConfig?.configured && (
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => {
                        const next = !readingBuddyOpen;
                        setReadingBuddyOpen(next);
                        if (next) {
                          setActiveTab("practice");
                          setReadingBuddyRunId((n) => n + 1);
                          window.setTimeout(() => {
                            document
                              .querySelector('[aria-label="Reading Buddy voice call"]')
                              ?.scrollIntoView({ behavior: "smooth", block: "center" });
                          }, 60);
                        }
                      }}
                      title={
                        !isOnline
                          ? "Needs internet"
                          : "Start a 3-minute voice quiz"
                      }
                      className="btn-sutra-secondary min-h-[44px] cursor-pointer rounded-full border-[var(--neel-border)] bg-[var(--neel-soft)] px-4 py-2 text-xs font-semibold text-[var(--neel-text)] disabled:opacity-55"
                    >
                      {!isOnline ? "Reading Buddy (Needs internet)" : "Talk to Reading Buddy"}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setActiveTab("shelf")}
                    className="btn-sutra-secondary min-h-[44px] cursor-pointer rounded-full px-4 py-2 text-xs font-semibold"
                  >
                    Word game
                  </button>

                  {(activeReceipt ||
                    (visualContext &&
                      (readingTrail.find((e) => e.imageHash === visualContext.imageHash)
                        ?.readAloudHistory?.length ?? 0) > 0)) && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab("share");
                        setFamilyCardOpen(true);
                        window.setTimeout(() => {
                          document
                            .querySelector('[aria-label="For family"]')
                            ?.scrollIntoView({ behavior: "smooth", block: "center" });
                        }, 80);
                      }}
                      className="btn-sutra-secondary min-h-[44px] cursor-pointer rounded-full border-[var(--leaf-border)] bg-[var(--leaf-soft)] px-4 py-2 text-xs font-semibold text-[var(--leaf-text)]"
                    >
                      For family
                    </button>
                  )}
                </div>
              )}

              {isReadingBuddyFeatureEnabled() && readingBuddyOpen && readingBuddyConfig?.configured && (
                <ReadingBuddyCard
                  key={`${visualContext?.imageHash || "none"}_${readingBuddyRunId}`}
                  config={readingBuddyConfig}
                  pageTitle={visualContext?.fileName || "Book page"}
                  pageText={visualContext?.ocrText || ""}
                  questions={quizQuestions.slice(0, 3)}
                  languageId={outputLanguageId}
                  kidMode={userSettings.kidMode}
                  disabledOffline={!isOnline}
                  showDevTools={showDevTools}
                  onStatusChange={setVoiceAgentStatus}
                  onStartQuiz={() => {
                    setReadingBuddyOpen(false);
                    void handleStartQuiz(chapterMeta ? { questionCount: 5 } : undefined);
                  }}
                  onOpenPageTalk={() => {
                    setReadingBuddyOpen(false);
                    setActiveTab("read");
                    void handleStartPageTalk();
                  }}
                  onCallEnded={({ questionsAnswered, durationSec }) => {
                    if (visualContext) {
                      setReadingTrail((prev) => {
                        const next = recordReadingBuddyInTrail(prev, {
                          imageHash: visualContext.imageHash,
                          titleGuess: visualContext.fileName || "Book page",
                          ocrText: visualContext.ocrText,
                          languageId: outputLanguageId,
                          questionsAnswered,
                          durationSec,
                        });
                        try {
                          window.localStorage.setItem(READING_TRAIL_KEY, JSON.stringify(next));
                        } catch {
                          // ignore storage quota errors
                        }
                        return next;
                      });
                    }
                    showToast(`Reading Buddy done (${questionsAnswered} answered, ${durationSec}s)`);
                  }}
                  onClose={() => setReadingBuddyOpen(false)}
                />
              )}

              {/* FamilyCardPanel moved to Share tab below */}

              {readAloudOpen && visualContext?.ocrText?.trim() && (
                <ReadAloudCoachCard
                  sourceText={visualContext.ocrText}
                  pageLanguageCode={visualContext.language || ocrLanguage || "en-IN"}
                  sourceTitle={visualContext.fileName || "Book page"}
                  kidMode={userSettings.kidMode}
                  history={
                    readingTrail.find((e) => e.imageHash === visualContext.imageHash)
                      ?.readAloudHistory ?? []
                  }
                  onCompleteAttempt={(attempt) => {
                    if (!visualContext) return;
                    setReadingTrail((prev) => {
                      const next = recordReadAloudInTrail(prev, {
                        imageHash: visualContext.imageHash,
                        titleGuess: visualContext.fileName || "Book page",
                        ocrText: visualContext.ocrText,
                        languageId: outputLanguageId,
                        accuracyPct: attempt.accuracyPct,
                        wpm: attempt.wpm,
                        nowIso: attempt.date,
                      });
                      try {
                        window.localStorage.setItem(READING_TRAIL_KEY, JSON.stringify(next));
                      } catch {
                        // ignore storage quota errors
                      }
                      return next;
                    });
                    showToast(`Read aloud ${attempt.accuracyPct} percent, ${attempt.wpm} wpm`);
                  }}
                  onSaveWord={(word, example) => {
                    setSavedWords((prev) => {
                      const next = upsertSavedWord(prev, {
                        id: `w_${Date.now()}`,
                        word,
                        meaning: "Saved from Read it yourself practice",
                        example,
                        languageId: outputLanguageId,
                        sourceHash: visualContext.imageHash,
                        sourceTitle: visualContext.fileName || "Book page",
                        savedAt: new Date().toISOString(),
                      });
                      try {
                        window.localStorage.setItem(SAVED_WORDS_KEY, JSON.stringify(next));
                      } catch {
                        // ignore
                      }
                      return next;
                    });
                    showToast(`Saved "${word}" to My words`);
                  }}
                  onUnauthorized={() => setNeedsUnlock(true)}
                  onClose={() => setReadAloudOpen(false)}
                />
              )}

              {teachBackOpen && visualContext?.ocrText?.trim() && (
                <TeachBackCard
                  personaId={selectedPersona}
                  readingLevel={readingLevel}
                  sourceHash={visualContext.imageHash}
                  sessionId={sessionIdRef.current}
                  sampleId={activeSampleId}
                  pageText={visualContext.ocrText}
                  languageId={outputLanguageId}
                  ttsLanguageCode={selectedLangOption.ttsLanguageCode}
                  onComplete={handleTeachBackComplete}
                  onListenFeedback={(txt) => handleListenRemember([txt])}
                  onShareCard={(res) =>
                    setShareCardPayload({
                      kind: "teach_back",
                      title: visualContext?.fileName || "Book page",
                      scoreLabel: `Taught back ${res.overallScore}/10`,
                      languageLabel: selectedLangOption.label,
                      rememberPoints: [res.tip].filter(Boolean),
                      singleQuote: res.gotLine || res.missedLine,
                    })
                  }
                  onClose={() => setTeachBackOpen(false)}
                />
              )}

              {/* Spaced-repetition Review Deck card */}
              {reviewOpen && (
                <ReviewDeckCard
                  dueCards={getDueReviewCards(reviewDeck)}
                  onAnswer={handleReviewAnswer}
                  onClose={() => setReviewOpen(false)}
                />
              )}

              {/* Render quiz card directly below the quiz trigger inside the guide column */}
              {(quizQuestions.length > 0 || quizLoading || Boolean(quizError)) && (
                <BookQuizCard
                  key={quizRunId}
                  questions={quizQuestions}
                  loading={quizLoading}
                  error={quizError}
                  initialSelected={quizInitialSelected}
                  kidMode={userSettings.kidMode}
                  showCitations={userSettings.showCitations}
                  onClose={() => {
                    cancelPendingQuiz();
                    setQuizQuestions([]);
                    setQuizError(null);
                  }}
                  onRetry={() => void handleStartQuiz(lastQuizOptionsRef.current)}
                  onNewQuestions={() => void handleStartQuiz(lastQuizOptionsRef.current)}
                  onHighlightSourceLine={(line) => handleHighlightSentence(line)}
                  onComplete={handleQuizComplete}
                />
              )}

              {activeReceipt && (
                <ReadingReceiptCard
                  receipt={activeReceipt.receipt}
                  sourceTitle={activeReceipt.sourceTitle}
                  outputLanguageId={outputLanguageId}
                  challengeQuestions={quizQuestions.slice(0, 3)}
                  sampleLabel={
                    activeReceipt.isTourSample
                      ? "Sample tour result (not saved)"
                      : undefined
                  }
                  rememberPoints={
                    rememberPoints.length > 0
                      ? rememberPoints
                      : activeReceipt.receipt.rememberPoints || []
                  }
                  rememberLoading={rememberLoading}
                  onLoadRemember={() => void handleLoadRemember(activeReceipt.sourceHash)}
                  onListenRemember={handleListenRemember}
                  onRetryMissed={(focusLines) =>
                    void handleStartQuiz({
                      hash: activeReceipt.sourceHash,
                      languageId: outputLanguageId,
                      focusLines,
                    })
                  }
                  onHighlightSourceLine={(line) => {
                    setActiveTab("read");
                    handleHighlightSentence(line);
                  }}
                  onShareCard={() => {
                    const lastAssistantText =
                      [...messages].reverse().find((m) => m.role === "assistant")?.text || "";
                    const existingPts =
                      rememberPoints.length > 0
                        ? rememberPoints
                        : activeReceipt.receipt.rememberPoints || [];
                    const buildPayload = (pts: string[], preparing = false) =>
                      buildShareCardPayloadForReceipt({
                        title: activeReceipt.sourceTitle,
                        score: activeReceipt.receipt.score,
                        total: activeReceipt.receipt.total,
                        languageLabel: selectedLangOption.label,
                        rememberPoints: pts,
                        missedLines: activeReceipt.receipt.missed.map((m) => m.pageLine),
                        mixedUpLines: activeReceipt.receipt.mixedUp.map((m) => m.correctLine),
                        gotItPageLines: activeReceipt.receipt.gotIt
                          .map((g) => g.pageLine || "")
                          .filter(Boolean),
                        gotItAnswers: activeReceipt.receipt.gotIt.map((g) => g.answer),
                        summaryText: lastAssistantText,
                        pageText: visualContext?.ocrText || "",
                        preparing,
                      });

                    if (existingPts.length > 0) {
                      setShareCardPayload(buildPayload(existingPts, false));
                      return;
                    }
                    // Wait for 3 things to remember before rendering PNG (never show blank middle)
                    setShareCardPayload(buildPayload([], true));
                    void handleLoadRemember(activeReceipt.sourceHash).then((loaded) => {
                      setShareCardPayload(buildPayload(loaded, false));
                    });
                  }}
                  onClose={() => setActiveReceipt(null)}
                />
              )}
              </div>

              {failedChapterPages.length > 0 && (
                <div className="space-y-1.5 rounded-[10px] border border-[var(--error-border)] bg-[var(--error-soft)] px-4 py-2.5 text-xs text-[var(--error-text)]">
                  {failedChapterPages.map((fp) => (
                    <div key={fp.pageNumber} className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Page {fp.pageNumber} failed to read: {fp.error}
                      </span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRetryChapterPage(fp)}
                        className="cursor-pointer rounded-full border border-[var(--error-accent)] bg-[var(--surface-panel)] px-3 py-1 text-[11px] font-medium text-[var(--error-text)] disabled:opacity-55"
                      >
                        Retry page {fp.pageNumber}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {notice && (
                <div
                  role="status"
                  className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--neel-border)] bg-[var(--neel-soft)] px-4 py-2.5 text-xs text-[var(--neel-text)]"
                >
                  <span>{notice}</span>
                  <button
                    type="button"
                    aria-label="Dismiss message"
                    onClick={() => setNotice(null)}
                    className="cursor-pointer rounded-full p-0.5 text-[var(--neel-text)] hover:bg-[var(--surface-panel)]/50"
                  >
                    <CloseIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {warning && (
                <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--kumkum-border)] bg-[var(--kumkum-soft)] px-4 py-2.5 text-xs text-[var(--turmeric-deep)]">
                  <span>{warning}</span>
                  <button
                    type="button"
                    aria-label="Dismiss notice"
                    onClick={() => setWarning(null)}
                    className="cursor-pointer rounded-full p-0.5 text-[var(--turmeric-deep)] hover:bg-[var(--surface-panel)]/50"
                  >
                    <CloseIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {ttsError && (
                <div className="rounded-[10px] border border-[var(--kumkum-border)] bg-[var(--kumkum-soft)] px-4 py-2.5 text-xs text-[var(--turmeric-deep)]">
                  {ttsError}
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--error-border)] bg-[var(--error-soft)] px-4 py-2.5 text-xs text-[var(--error-text)] sm:text-sm"
                >
                  <span className="min-w-0 flex-1">{showDevTools ? error : toStudentFriendlyError(error)}</span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {canRetry && (
                      <button
                        type="button"
                        onClick={() => void submitTurn(lastSubmitText || question, true)}
                        className="cursor-pointer rounded-full border border-[var(--error-accent)] bg-[var(--surface-panel)] px-3 py-1 text-xs font-medium text-[var(--error-text)]"
                      >
                        Retry
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Dismiss error"
                      onClick={() => setError(null)}
                      className="cursor-pointer rounded-full p-1 text-[var(--error-text)] hover:bg-[var(--surface-panel)]/50"
                    >
                      <CloseIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Persistent Share tab quick actions + Family card (keeps state across switches) */}
            {/* SHARE TAB */}
            <div id="panel-share" role="tabpanel" data-tab-panel="share" className={activeTab === "share" ? "space-y-4 border-t border-[var(--border-hairline)] bg-[var(--surface-panel)] p-4 sm:px-6" : "hidden"}>
                <p className="text-xs font-semibold text-[var(--ink-primary)]">
                  Save &amp; share
                </p>
                {!visualContext?.ocrText?.trim() && !activeReceipt ? (
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Pick a page and take a quiz to unlock your score card, challenge link, and family card.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFamilyCardOpen(true);
                      }}
                      className="btn-sutra-primary min-h-[44px] cursor-pointer rounded-full px-4 text-xs font-semibold"
                    >
                      Family card
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrModalOpen(true)}
                      className="btn-sutra-secondary min-h-[44px] cursor-pointer rounded-full px-4 text-xs font-semibold"
                    >
                      QR code
                    </button>
                    {visualContext?.ocrText?.trim() && (
                      <button
                        type="button"
                        onClick={() => setListenLinkOpen(true)}
                        className="btn-sutra-secondary min-h-[44px] cursor-pointer rounded-full border-[var(--neel-border)] bg-[var(--neel-soft)] px-4 text-xs font-semibold text-[var(--neel-text)]"
                      >
                        Make a listening link
                      </button>
                    )}
                  </div>
                )}

                {familyCardOpen && visualContext?.ocrText?.trim() && (() => {
                  const entry = readingTrail.find((e) => e.imageHash === visualContext.imageHash);
                  const wpmTrend = (entry?.readAloudHistory ?? []).map((h) => h.wpm);
                  const practicedWords = savedWords
                    .filter((w) => w.sourceHash === visualContext.imageHash)
                    .map((w) => w.word);
                  const scoreLabel = activeReceipt
                    ? `Quiz ${activeReceipt.receipt.score}/${activeReceipt.receipt.total}`
                    : entry?.quizScore
                      ? `Quiz ${entry.quizScore.score}/${entry.quizScore.total}`
                      : undefined;
                  return (
                    <FamilyCardPanel
                      title={visualContext.fileName || "Book page"}
                      sourceHash={visualContext.imageHash}
                      sampleId={activeSampleId}
                      sessionId={sessionIdRef.current}
                      quizScoreLabel={scoreLabel}
                      practicedWords={practicedWords}
                      wpmTrend={wpmTrend}
                      kidMode={userSettings.kidMode}
                      disabledOffline={!isOnline}
                      onUnauthorized={() => setNeedsUnlock(true)}
                      onClose={() => setFamilyCardOpen(false)}
                    />
                  );
                })()}
            </div>

            {/* Empty tab hints for Practice & My shelf */}
            {activeTab === "practice" && !visualContext?.ocrText?.trim() && !reviewOpen && (
              <div className="border-t border-[var(--border-hairline)] bg-[var(--surface-panel)] p-4 text-xs text-[var(--ink-secondary)] sm:px-6">
                Pick a page first to unlock the quiz, Explain it in your words, and Practice reading aloud.
              </div>
            )}
            {activeTab === "shelf" &&
              readingTrail.length === 0 &&
              reviewDeck.length === 0 &&
              savedWords.length === 0 && (
                <div className="border-t border-[var(--border-hairline)] bg-[var(--surface-panel)] p-4 text-xs text-[var(--ink-secondary)] sm:px-6">
                  Your saved pages, quiz scores, words, and revise-later cards will appear here after you try a story.
                </div>
              )}

            {/* Composer & Hands-Free Talk Action Bar (Ask tab only, kept mounted) */}
            <div className={`space-y-3 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)]/60 p-4 sm:px-6 ${activeTab === "ask" ? "" : "hidden"}`}>
              <TalkModeButton
                isThinking={stage === "ingesting" || stage === "generating"}
                isSpeaking={ttsStatus === "playing" || ttsStatus === "synthesizing"}
                languageLocked={languageLocked}
                currentLanguageCode={selectedLangOption.ttsLanguageCode}
                relistenTrigger={talkRelistenTrigger}
                disabledOffline={!isOnline}
                onBargeIn={() => audioControllerRef.current?.cancel("cancelled")}
                onStopAll={() => {
                  requestSeqRef.current += 1;
                  requestAbortRef.current?.abort();
                  audioControllerRef.current?.cancel("cancelled");
                  setStage("idle");
                }}
                onTranscriptSubmit={(transcript, detectedLangId) => {
                  setQuestion(transcript);
                  void submitTurn(transcript, false, {
                    overrideLanguageId: detectedLangId,
                  });
                }}
                onTranscriptDraft={(transcript, detectedLangId) => {
                  if (detectedLangId && !languageLocked) {
                    setOutputLanguageId(detectedLangId);
                  }
                  setQuestion((prev) =>
                    prev.trim() ? `${prev.trim()} ${transcript}` : transcript
                  );
                  textareaRef.current?.focus({ preventScroll: true });
                }}
                onUnauthorized={() => setNeedsUnlock(true)}
              />

              <form onSubmit={handleFormSubmit} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="guide-question"
                  className="text-xs font-medium text-[var(--ink-secondary)]"
                >
                  Ask a question or switch style mid-conversation
                </label>
                <div className="flex items-center gap-1.5">
                  {sttStatus === "recording" && (
                    <button
                      type="button"
                      onClick={cancelRecording}
                      className="min-h-[32px] cursor-pointer rounded-full border border-[var(--border-strong)] bg-[var(--surface-panel)] px-3 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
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
                        : "Ask by voice (single recording)"
                    }
                    className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-colors disabled:opacity-55 ${
                      sttStatus === "recording"
                        ? "border-[#b81514] bg-[#b81514] text-[#ffffff]"
                        : "border-[var(--border-strong)] bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:border-[var(--sarvam-blue)]"
                    }`}
                  >
                    <MicIcon className="h-3.5 w-3.5" />
                    <span>
                      {sttStatus === "recording"
                        ? "Recording… Stop"
                        : sttStatus === "transcribing"
                          ? "Transcribing…"
                          : "Ask by voice"}
                    </span>
                  </button>
                </div>
              </div>

              <textarea
                ref={textareaRef}
                id="guide-question"
                rows={2}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !isBusy) {
                    e.preventDefault();
                    void submitTurn(question);
                  }
                }}
                placeholder='Ask about this page, or say "Explain more simply in Telugu."'
                className="w-full resize-y rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-3.5 py-2.5 text-base leading-relaxed text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--sarvam-blue)] focus:outline-none sm:text-[14px]"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-[var(--ink-muted)]">
                  {stage === "ingesting" && "Reading the inscription…"}
                  {stage === "generating" && "Gathering the threads…"}
                  {stage === "idle" && "Enter to send · Shift+Enter for new line"}
                </p>

                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <button
                    type="button"
                    disabled={isBusy || comparing}
                    onClick={() => void handleCompareAll3()}
                    className="btn-sutra-secondary inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center rounded-full px-4 text-xs font-medium transition-colors disabled:opacity-55 sm:flex-initial"
                  >
                    {comparing ? "Comparing…" : "Compare the 3 styles"}
                  </button>
                  <button
                    type="submit"
                    disabled={isBusy || comparing || isReplacingSource}
                    className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-sm font-medium text-[#fcfcfc] transition-opacity duration-150 hover:opacity-92 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 sm:flex-initial"
                    style={{ backgroundColor: activeTheme.accentColor }}
                  >
                    <span>
                      {isBusy ? "Working…" : messages.length > 0 ? "Send follow-up" : "Ask Sutradhar"}
                    </span>
                    {!isBusy && <ArrowRightIcon className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              </form>
            </div>

            {/* Single playback bar: reading title, language, play/pause, repeat, stop */}
            <div
              role="region"
              aria-label="Audio playback controls"
              className={`flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--surface-rail)]/80 px-4 py-3 text-sm sm:px-6 ${activeTab === "read" || ttsStatus === "playing" || ttsStatus === "synthesizing" || ttsStatus === "paused" ? "" : "hidden"}`}
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                <AudioWaveform
                  active={ttsStatus === "playing"}
                  synthesizing={ttsStatus === "synthesizing"}
                  color={activeTheme.accentColor}
                />
                <div className="min-w-0 leading-tight">
                  <p className="truncate font-semibold text-[var(--ink-primary)]">
                    {visualContext?.fileName || "Current reading"}
                    <span className="ml-1.5 font-normal text-[var(--ink-muted)]">
                      · {selectedLangOption.nativeLabel}
                    </span>
                  </p>
                  <p aria-live="polite" className="text-sm text-[var(--ink-secondary)]">
                    {ttsStatus === "idle" && "Ready to listen"}
                    {ttsStatus === "synthesizing" && "Preparing voice…"}
                    {ttsStatus === "playing" &&
                      `Playing ${Math.max(1, ttsProgress.current)} of ${Math.max(1, ttsProgress.total)}`}
                    {ttsStatus === "paused" && "Playback paused"}
                    {ttsStatus === "done" && "Playback complete"}
                    {ttsStatus === "cancelled" && "Playback stopped"}
                    {ttsStatus === "fallback" && "Text-only fallback active"}
                  </p>
                </div>
                {ttsFirstAudioMs !== null && showDevTools && (
                  <span className="font-mono-data text-xs text-[var(--ink-muted)]">
                    {ttsFirstAudioMs}ms first audio
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {readAlongState && readAlongState.totalSentences > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={readAlongState.sentenceIndex <= 0}
                      onClick={() => stepReadAlongSentence(-1)}
                      aria-label="Previous sentence"
                      className="inline-flex min-h-[40px] cursor-pointer items-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-3 text-sm font-medium text-[var(--ink-secondary)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      onClick={() => stepReadAlongSentence(0)}
                      aria-label="Repeat sentence"
                      className="inline-flex min-h-[40px] cursor-pointer items-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-3 text-sm font-medium text-[var(--ink-secondary)]"
                    >
                      Repeat
                    </button>
                    <button
                      type="button"
                      disabled={readAlongState.sentenceIndex >= readAlongState.totalSentences - 1}
                      onClick={() => stepReadAlongSentence(1)}
                      aria-label="Next sentence"
                      className="inline-flex min-h-[40px] cursor-pointer items-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-3 text-sm font-medium text-[var(--ink-secondary)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Next
                    </button>
                  </>
                )}
                {ttsStatus === "idle" &&
                  (messages.some((m) => m.role === "assistant") || Boolean(visualContext?.ocrText?.trim())) && (
                    <button
                      type="button"
                      onClick={() => {
                        const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
                        if (lastAssistant) handleSpeakMessage(lastAssistant);
                        else handleReadPageAloud(0);
                      }}
                      className="btn-sutra-primary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm font-medium"
                    >
                      <PlayIcon className="h-3.5 w-3.5" />
                      <span>Play</span>
                    </button>
                  )}
                {(ttsStatus === "synthesizing" || ttsStatus === "playing") && (
                  <button
                    type="button"
                    onClick={() => {
                      audioRef.current?.pause();
                      audioControllerRef.current?.pause();
                      setTtsStatus("paused");
                    }}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-panel)] px-3.5 text-sm font-medium text-[var(--ink-primary)]"
                  >
                    <PauseIcon className="h-3.5 w-3.5" />
                    <span>Pause</span>
                  </button>
                )}
                {ttsStatus === "paused" && (
                  <button
                    type="button"
                    onClick={() => void audioControllerRef.current?.resume()}
                    className="btn-sutra-primary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm font-medium"
                  >
                    <PlayIcon className="h-3.5 w-3.5" />
                    <span>Resume</span>
                  </button>
                )}
                {(ttsStatus === "playing" ||
                  ttsStatus === "synthesizing" ||
                  ttsStatus === "paused") && (
                  <button
                    type="button"
                    onClick={() => {
                      if (audioRef.current) {
                        audioRef.current.pause();
                        audioRef.current.removeAttribute("src");
                        audioRef.current.load();
                      }
                      audioControllerRef.current?.cancel("cancelled");
                      setTtsStatus("cancelled");
                    }}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-panel)] px-3.5 text-sm font-medium text-[var(--ink-primary)]"
                  >
                    <StopIcon className="h-3.5 w-3.5" />
                    <span>Stop</span>
                  </button>
                )}
                {canReplay &&
                  ttsStatus !== "playing" &&
                  ttsStatus !== "synthesizing" && (
                    <button
                      type="button"
                      onClick={() => void audioControllerRef.current?.replay()}
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-panel)] px-3.5 text-sm font-medium text-[var(--ink-primary)]"
                    >
                      <ReplayIcon className="h-3.5 w-3.5" />
                      <span>Repeat</span>
                    </button>
                  )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Side-by-side "Compare all 3" view (Ask tab only, scoped to active source & language) */}
      {compareResults.length > 0 &&
        (!compareScope ||
          (compareScope.languageId === outputLanguageId &&
            compareScope.sourceId === (visualContext?.imageHash || activeSampleId || "none"))) && (
        <section className={`paper-card space-y-3 rounded-[16px] border border-[var(--border-hairline)] p-4 sm:p-5 ${activeTab === "ask" ? "" : "hidden"}`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
              Compare all 3 voices ({getOutputLanguage(compareScope?.languageId || outputLanguageId).label})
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
                  className="persona-bubble rounded-[12px] border p-4"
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
                        <span lang="hi" className="text-[11px] text-[var(--ink-muted)]">
                          {pMeta.nativeName}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-[var(--ink-muted)]">
                      {res.cached ? "Cached" : pMeta.voiceDisplayName}
                    </span>
                  </div>
                  {res.error ? (
                    <p className="text-xs text-[var(--kumkum-text)]">{res.error}</p>
                  ) : res.text ? (
                    <p className="text-sm leading-relaxed text-[var(--ink-primary)]">{res.text}</p>
                  ) : (
                    <div className="space-y-2 py-1" aria-label={`Loading ${pMeta.displayName}`}>
                      <div className="skeleton-shimmer h-3 w-11/12 rounded" />
                      <div className="skeleton-shimmer h-3 w-4/5 rounded" />
                      <div className="skeleton-shimmer h-3 w-3/5 rounded" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Reading Trail (kept mounted; highlighted on My shelf tab) */}
      {(readingTrail.length > 0 || reviewDeck.length > 0 || savedWords.length > 0 || (tourStep !== null && tourPreviewWords.length > 0)) && (
        <div className={activeTab === "shelf" ? "block" : "hidden"}>
        <ReadingTrail
          entries={readingTrail}
          reviewDays={reviewDays}
          reviewDeck={reviewDeck}
          deckCount={reviewDeck.length}
          savedWords={tourStep !== null && tourPreviewWords.length > 0 ? tourPreviewWords : savedWords}
          onQuizAgain={(entry) => {
            selectGuideMode("book");
            void handleStartQuiz({
              savedPageText: entry.ocrText,
              hash: entry.imageHash,
              languageId: entry.languageId,
            });
          }}
          onOpenReview={() => {
            setActiveTab("practice");
            setReviewOpen(true);
            document.getElementById("studio")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
          onExportDeck={handleExportDeck}
          onImportDeck={(f) => void handleImportDeck(f)}
          onSpeakWord={handleSpeakWord}
          onAddWordToReview={handleAddWordToReview}
          onRemoveWord={handleRemoveWord}
          onWordGameMatch={(word, isCorrect) => {
            if (tourStepRef.current !== null) return;
            setReviewDeck((prev) => {
              const next = applyWordMatchToDeck(prev, word, isCorrect);
              try {
                window.localStorage.setItem(REVIEW_DECK_KEY, JSON.stringify(next));
              } catch {
                // ignore storage quota errors
              }
              return next;
            });
          }}
          onLoadStarterWords={() => {
            if (tourStepRef.current !== null) {
              let preview: SavedWord[] = [];
              for (const sw of IDGAH_STARTER_WORDS) {
                preview = upsertSavedWord(preview, sw);
              }
              setTourPreviewWords(preview);
              showToast("Loaded 5 starter words from Idgah in memory.");
              return;
            }
            setSavedWords((prev) => {
              let next = [...prev];
              for (const sw of IDGAH_STARTER_WORDS) {
                next = upsertSavedWord(next, sw);
              }
              try {
                window.localStorage.setItem(SAVED_WORDS_KEY, JSON.stringify(next));
              } catch {
                // ignore storage quota errors
              }
              return next;
            });
            showToast("Loaded 5 starter words from Idgah.");
          }}
          onClearTrail={handleClearTrail}
        />
        </div>
      )}

      {wordPopover && (
        <WordHelpPopover
          state={wordPopover}
          isSpeaking={
            Boolean(wordPopover && speakingWord === wordPopover.word) &&
            (ttsStatus === "synthesizing" || ttsStatus === "playing")
          }
          onClose={() => setWordPopover(null)}
          onSpeak={(word) => handleSpeakWord(word, outputLanguageId)}
          onSave={handleSaveCurrentWord}
        />
      )}

      <ShareCardModal
        payload={shareCardPayload}
        onClose={() => setShareCardPayload(null)}
      />

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-36 right-4 z-50 rounded-full border border-[var(--leaf-border)] bg-[var(--leaf-soft)] px-4 py-2 text-xs font-medium text-[var(--leaf-text)] shadow-md md:bottom-20 md:right-6"
        >
          {toastMsg}
        </div>
      )}

      <ListenLinkModal
        open={listenLinkOpen}
        sourceId={visualContext?.imageHash || ""}
        title={visualContext?.fileName || "Reading page"}
        initialText={visualContext?.ocrText || ""}
        languageId={outputLanguageId}
        readingLevel={userSettings.kidMode ? "easy" : readingLevel}
        isSample={Boolean(activeSampleId)}
        sourceKind={
          activeSampleId
            ? "sample"
            : visualContext?.sourceType === "image"
              ? "photo"
              : visualContext?.sourceType === "pdf"
                ? "pdf"
                : "paste"
        }
        onClose={handleCloseListenLink}
      />

      <ChangePageModal
        open={changePageOpen}
        isOnline={isOnline}
        onClose={() => setChangePageOpen(false)}
        onSelectSample={(s) => applySample(s, { autoAsk: true })}
        onUpload={() => fileInputRef.current?.click()}
        onCamera={handleCameraClick}
        onPaste={() => setPasteModalOpen(true)}
      />

      <CameraCaptureModal
        open={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onCapture={(file) => void handleFileSelected(file)}
      />

      <PasteTextModal
        open={pasteModalOpen}
        submitting={pastingSource}
        onClose={() => setPasteModalOpen(false)}
        onSubmit={(text, title) => void handlePasteTextSubmit(text, title)}
      />

      <PdfChapterPicker
        file={pendingPdfFile}
        open={pdfPickerOpen}
        onClose={() => {
          setPdfPickerOpen(false);
          setPendingPdfFile(null);
          if (fileInputRef.current) fileInputRef.current.value = "";
        }}
        onConfirm={(pages, name) => void handleChapterConfirm(pages, name)}
      />

      <ExhibitQrModal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        title={
          activeSampleId
            ? SAMPLE_INPUTS.find((s) => s.id === activeSampleId)?.title || "Sutradhar exhibit"
            : visualContext?.fileName || "Sutradhar"
        }
        url={
          typeof window !== "undefined"
            ? `${window.location.origin}/?sample=${encodeURIComponent(activeSampleId || SAMPLE_INPUTS[0].id)}&persona=${encodeURIComponent(selectedPersona)}&lang=${encodeURIComponent(outputLanguageId)}`
            : "https://sutradhar-alpha.vercel.app"
        }
      />

      {/* Collapsible Developer / Trace Panel (only when developer mode or ?dev=1 is active) */}
      {showDevTools && (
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
          voiceAgentStatus={voiceAgentStatus}
          evaluation={lastEval}
        />
      )}

      <SettingsSheet
        open={settingsOpen}
        settings={userSettings}
        onChange={updateUserSettings}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Sticky mini audio player on mobile while audio is active */}
      {(ttsStatus === "synthesizing" || ttsStatus === "playing" || ttsStatus === "paused") && (
        <div
          role="region"
          aria-label="Audio playback controls"
          className="fixed inset-x-3 bottom-16 z-40 flex items-center justify-between gap-3 rounded-full border bg-[var(--surface-panel)]/95 px-4 py-2.5 shadow-sm backdrop-blur-sm md:hidden"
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
                  ? "Preparing voice…"
                  : ttsStatus === "paused"
                    ? "Paused"
                    : `Playing ${Math.max(1, ttsProgress.current)} of ${Math.max(1, ttsProgress.total)}`}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {ttsStatus === "playing" && (
              <button
                type="button"
                aria-label="Pause audio playback"
                onClick={() => audioControllerRef.current?.pause()}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-canvas)] text-[var(--ink-primary)]"
              >
                <PauseIcon className="h-3.5 w-3.5" />
              </button>
            )}
            {ttsStatus === "paused" && (
              <button
                type="button"
                aria-label="Resume audio playback"
                onClick={() => void audioControllerRef.current?.resume()}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#fcfcfc]"
                style={{ backgroundColor: activeTheme.accentColor }}
              >
                <PlayIcon className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              aria-label="Stop audio playback"
              onClick={() => audioControllerRef.current?.cancel("cancelled")}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-canvas)] text-[var(--ink-primary)]"
            >
              <StopIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
