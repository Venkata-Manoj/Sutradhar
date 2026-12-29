import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  buildListenPath,
  buildSttFormData,
  capListenAnswerSentences,
  getListenStrings,
  isValidListenSourceId,
  LISTEN_SAVE_PER_IP_DAILY_CAP,
  mapListenShortcutKey,
  matchVoiceQuizOption,
  MAX_LISTEN_TEXT_CHARS,
  parseListenSearchParams,
  parseListenSttResponse,
  sanitizeListenText,
  submitListenRecording,
} from "../lib/listen-mode.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makePcm16WavBlob({ durationSec = 0.8, sampleRate = 16000, amplitude = 0 } = {}) {
  const numSamples = Math.floor(durationSec * sampleRate);
  const dataSize = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);
  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);
  for (let i = 0; i < numSamples; i++) {
    const sample = amplitude > 0 ? Math.round(amplitude * Math.sin((2 * Math.PI * 440 * i) / sampleRate)) : 0;
    view.setInt16(44 + i * 2, sample, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}

let sttPostLoader;
async function loadRealSttPost() {
  if (sttPostLoader) return sttPostLoader;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "server-only") {
        return { url: "data:text/javascript,export {}", shortCircuit: true };
      }
      if (specifier === "next/server") {
        return nextResolve("next/server.js", context);
      }
      if (specifier.startsWith("@/")) {
        const base = path.join(REPO_ROOT, specifier.slice(2));
        for (const cand of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
          if (existsSync(cand)) {
            return nextResolve(pathToFileURL(cand).href, context);
          }
        }
      }
      if (
        (specifier.startsWith("./") || specifier.startsWith("../")) &&
        context.parentURL?.startsWith("file:") &&
        !context.parentURL.includes("/node_modules/")
      ) {
        const parentDir = path.dirname(fileURLToPath(context.parentURL));
        const base = path.resolve(parentDir, specifier);
        if (!existsSync(base)) {
          for (const cand of [`${base}.ts`, `${base}.tsx`, `${base}.js`, path.join(base, "index.ts")]) {
            if (existsSync(cand)) {
              return nextResolve(pathToFileURL(cand).href, context);
            }
          }
        }
      }
      return nextResolve(specifier, context);
    },
  });
  const mod = await import("../app/api/stt/route.ts");
  sttPostLoader = mod.POST;
  return sttPostLoader;
}

test("L7: listen link build and parse validate hashes and sample IDs", () => {
  const validHash = "a".repeat(64);
  const path = buildListenPath({ sourceId: validHash, languageId: "te-IN", level: "easy" });
  assert.equal(path, `/listen?s=${validHash}&lang=te-IN&lv=easy`);

  const parsed = parseListenSearchParams(new URLSearchParams(path.split("?")[1]));
  assert.deepEqual(parsed, { sourceId: validHash, languageId: "te-IN", level: "easy" });

  // Sample IDs work too
  assert.equal(isValidListenSourceId("sample_sample-premchand"), true);
  // Invalid / tampered / short IDs rejected cleanly -> expired state
  assert.equal(isValidListenSourceId("not-a-hash"), false);
  const bad = parseListenSearchParams(new URLSearchParams("s=bad&lang=hi-IN&lv=bogus"));
  assert.deepEqual(bad, { sourceId: null, languageId: "hi-IN", level: "standard" });
});

test("L7: expired hash message and localized strings exist", () => {
  assert.equal(
    getListenStrings("en-IN").expired,
    "This listening link has expired. Ask your helper to make a new one."
  );
  assert.ok(getListenStrings("hi-IN").expired.length > 10);
  assert.ok(getListenStrings("te-IN").expired.length > 10);
});

test("L7: sanitizeListenText strips HTML, scripts, zero-width & control chars and enforces 6000 cap", () => {
  const dirty = "<script>alert(1)</script><p>Hello\u200B\u0007 world!</p> " + "x".repeat(7000);
  const clean = sanitizeListenText(dirty);
  assert.ok(!clean.includes("<script>"));
  assert.ok(!clean.includes("alert(1)"));
  assert.ok(!clean.includes("<p>"));
  assert.ok(!clean.includes("\u200B"));
  assert.ok(!clean.includes("\u0007"));
  assert.equal(clean.length, MAX_LISTEN_TEXT_CHARS);
  assert.equal(LISTEN_SAVE_PER_IP_DAILY_CAP, 20);
});

test("L7: matchVoiceQuizOption matches numbers and option text in en, hi, and te", () => {
  const enOpts = ["Iron tongs", "Clay toys", "Sweet laddoo"];
  assert.equal(matchVoiceQuizOption("one", enOpts), 0);
  assert.equal(matchVoiceQuizOption("second", enOpts), 1);
  assert.equal(matchVoiceQuizOption("Option 3", enOpts), 2);
  assert.equal(matchVoiceQuizOption("clay toys", enOpts), 1);

  const hiOpts = ["लोहे का चिमटा", "मिट्टी के खिलौने", "मिठाई"];
  assert.equal(matchVoiceQuizOption("दूसरा", hiOpts), 1);
  assert.equal(matchVoiceQuizOption("एक", hiOpts), 0);
  assert.equal(matchVoiceQuizOption("३", hiOpts), 2);
  assert.equal(matchVoiceQuizOption("चिमटा", hiOpts), 0);

  const teOpts = ["ఇనుప కారుణ్య", "బొమ్మలు", "మిఠాయిలు"];
  assert.equal(matchVoiceQuizOption("ఒకటి", teOpts), 0);
  assert.equal(matchVoiceQuizOption("రెండవ", teOpts), 1);
  assert.equal(matchVoiceQuizOption("మూడు", teOpts), 2);
  assert.equal(matchVoiceQuizOption("బొమ్మలు", teOpts), 1);

  assert.equal(matchVoiceQuizOption("completely unrelated", enOpts), null);
});

test("L7: keyboard shortcuts ignore form inputs and cap answers to 3 sentences", () => {
  assert.equal(mapListenShortcutKey(" "), "toggle_play");
  assert.equal(mapListenShortcutKey("a"), "ask");
  assert.equal(mapListenShortcutKey("Q"), "quiz");
  assert.equal(mapListenShortcutKey("r"), "repeat");
  assert.equal(mapListenShortcutKey("Escape"), "stop");
  assert.equal(mapListenShortcutKey("a", "TEXTAREA"), null);
  assert.equal(mapListenShortcutKey(" ", "INPUT"), null);

  assert.equal(
    capListenAnswerSentences("One. Two. Three. Four. Five.", 3),
    "One. Two. Three."
  );
});

test("L7: /listen guards against two audios playing at once and /api/listen-source enforces Origin & cap", () => {
  const listenSrc = readFileSync("components/ListenModeClient.tsx", "utf8");
  assert.ok(listenSrc.includes("stopAudio()"));
  assert.ok(listenSrc.includes("speechSynthesis.cancel()"));
  assert.ok(listenSrc.includes("playListenCue"));
  assert.ok(listenSrc.includes("vibrateListenCue"));
  assert.ok(listenSrc.includes('aria-live="polite"'));

  const apiSrc = readFileSync("app/api/listen-source/route.ts", "utf8");
  assert.ok(apiSrc.includes("isAllowedOrigin(request)"));
  assert.ok(apiSrc.includes("LISTEN_SAVE_PER_IP_DAILY_CAP"));
  assert.ok(apiSrc.includes("sanitizeListenText"));
});

test("F03: shared STT form builder appends nonempty file & languageCode and handles noSpeech before HTTP errors", () => {
  const wav = makePcm16WavBlob({ durationSec: 0.8, amplitude: 8000 });
  const form = buildSttFormData({
    blob: wav,
    languageCode: "te-IN",
    currentLanguage: "te-IN",
    fileName: "voice.wav",
    mode: "transcribe",
  });
  const uploaded = form.get("file");
  assert.ok(uploaded instanceof File);
  assert.ok(uploaded.size > 44);
  assert.equal(form.get("audio"), null);
  assert.equal(form.get("languageCode"), "te-IN");
  assert.equal(form.get("currentLanguage"), "te-IN");

  // noSpeech returned with HTTP 400 MUST become status: "no_speech", not "error"
  const silentRes = parseListenSttResponse({
    ok: false,
    status: 400,
    data: { noSpeech: true, error: "Didn't catch that. Try again." },
    intent: "ask",
    noSpeechMessage: "Fallback no speech",
  });
  assert.equal(silentRes.status, "no_speech");
  assert.equal(silentRes.intent, "ask");

  // Low-confidence transcript asks confirmation instead of auto-sending
  const lowConf = parseListenSttResponse({
    ok: true,
    status: 200,
    data: { transcript: "ஆமாம்", languageCode: "ta-IN", lowConfidence: true },
    intent: "quiz",
    noSpeechMessage: "Fallback",
  });
  assert.equal(lowConf.status, "low_confidence");
  assert.equal(lowConf.transcript, "ஆமாம்");
});

test("F03: real /api/stt route handles ask & quiz speech, silence (0 provider calls), and low confidence", async () => {
  const realPost = await loadRealSttPost();
  const prevFetch = globalThis.fetch;
  const prevKey = process.env.SARVAM_API_KEY;
  const prevPass = process.env.DEMO_PASSCODE;
  const prevUrl = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.SARVAM_API_KEY = "test-key-never-sent";
  process.env.DEMO_PASSCODE = "";
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";

  let providerCalls = 0;
  let mockReply = { transcript: "Why did Hamid buy tongs?", language_code: "en-IN" };
  let lastProviderFile = null;

  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("speech-to-text")) {
      providerCalls += 1;
      if (init?.body instanceof FormData) {
        lastProviderFile = init.body.get("file");
      }
      return new Response(JSON.stringify(mockReply), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    throw new Error(`Unexpected outbound fetch in test: ${u}`);
  };

  const invokeRoute = async (_url, init) => {
    const req = new Request("http://localhost:3000/api/stt", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        "x-forwarded-for": "203.0.113.50",
      },
      body: init.body,
    });
    return realPost(req);
  };

  try {
    // 1. Speech fixture for Ask intent
    const speechWav = makePcm16WavBlob({ durationSec: 0.8, amplitude: 9000 });
    const askOutcome = await submitListenRecording({
      blob: speechWav,
      intent: "ask",
      languageCode: "en-IN",
      currentLanguage: "en-IN",
      fileName: "ask.wav",
      noSpeechMessage: "No speech",
      fetchImpl: invokeRoute,
    });
    assert.equal(askOutcome.status, "ok");
    assert.equal(askOutcome.intent, "ask");
    assert.equal(askOutcome.transcript, "Why did Hamid buy tongs?");
    assert.equal(providerCalls, 1);
    assert.ok(lastProviderFile instanceof Blob && lastProviderFile.size > 44);

    // 2. Speech fixture for Quiz intent
    mockReply = { transcript: "option one", language_code: "en-IN" };
    const quizOutcome = await submitListenRecording({
      blob: speechWav,
      intent: "quiz",
      languageCode: "en-IN",
      currentLanguage: "en-IN",
      fileName: "quiz.wav",
      noSpeechMessage: "No speech",
      fetchImpl: invokeRoute,
    });
    assert.equal(quizOutcome.status, "ok");
    assert.equal(quizOutcome.intent, "quiz");
    assert.equal(quizOutcome.transcript, "option one");
    assert.equal(providerCalls, 2);

    // 3. Silence fixture for BOTH intents -> no_speech with ZERO extra provider calls
    const silentWav = makePcm16WavBlob({ durationSec: 1.0, amplitude: 0 });
    const silentAsk = await submitListenRecording({
      blob: silentWav,
      intent: "ask",
      languageCode: "en-IN",
      currentLanguage: "en-IN",
      fileName: "silent-ask.wav",
      noSpeechMessage: "No speech",
      fetchImpl: invokeRoute,
    });
    const silentQuiz = await submitListenRecording({
      blob: silentWav,
      intent: "quiz",
      languageCode: "en-IN",
      currentLanguage: "en-IN",
      fileName: "silent-quiz.wav",
      noSpeechMessage: "No speech",
      fetchImpl: invokeRoute,
    });
    assert.equal(silentAsk.status, "no_speech");
    assert.equal(silentQuiz.status, "no_speech");
    assert.equal(providerCalls, 2);

    // 4. Short cross-language transcript triggers low_confidence confirmation
    mockReply = { transcript: "ஆமாம்", language_code: "ta-IN" };
    const lowConfOutcome = await submitListenRecording({
      blob: speechWav,
      intent: "ask",
      languageCode: "en-IN",
      currentLanguage: "en-IN",
      fileName: "low.wav",
      noSpeechMessage: "No speech",
      fetchImpl: invokeRoute,
    });
    assert.equal(lowConfOutcome.status, "low_confidence");
    assert.equal(lowConfOutcome.transcript, "ஆமாம்");
    assert.equal(providerCalls, 3);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = prevKey;
    if (prevPass === undefined) delete process.env.DEMO_PASSCODE;
    else process.env.DEMO_PASSCODE = prevPass;
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = prevUrl;
  }

  // Verify ListenModeClient uses the shared contract and no longer sends "audio"
  const listenSrc = readFileSync("components/ListenModeClient.tsx", "utf8");
  assert.ok(listenSrc.includes("submitListenRecording("));
  assert.ok(!listenSrc.includes('form.append("audio"'));
  assert.ok(listenSrc.includes("speakFeedbackAndReset("));
  assert.ok(listenSrc.includes("confirmPendingTranscript"));
});

test("F09: ListenLinkModal separates draft init from focus/keyboard effects, uses stable onClose, invalidates link only on edit, and warns on discard", () => {
  const modalSrc = readFileSync("components/ListenLinkModal.tsx", "utf8");
  assert.ok(modalSrc.includes("initializedForRef.current === sourceId"));
  assert.ok(modalSrc.includes("}, [open, sourceId]);"));
  assert.ok(modalSrc.includes("}, [open]);"));
  assert.ok(modalSrc.includes("savedText !== null && sanitizeListenText(clipped) !== savedText"));
  assert.ok(modalSrc.includes("You have unsaved edits. Discard them?"));
  assert.ok(modalSrc.includes("Keep editing"));
  assert.ok(modalSrc.includes("Discard edits"));
  assert.ok(!modalSrc.includes("}, [open, initialText, onClose]);"));

  const composerSrc = readFileSync("components/OmniComposer.tsx", "utf8");
  assert.ok(composerSrc.includes("const handleCloseListenLink = useCallback(() => setListenLinkOpen(false), []);"));
  assert.ok(composerSrc.includes("onClose={handleCloseListenLink}"));
});

test("F10: all nine Idgah answer texts resolve to exact indices, commands work, and unclear/silent replies repeat without scoring", async () => {
  const { IDGAH_TOUR_QUIZ } = await import("../lib/judge-tour.ts");

  // Rotate options across positions so each answer text is verified at its own non-trivial index
  assert.equal(IDGAH_TOUR_QUIZ.length, 3);
  for (let qi = 0; qi < IDGAH_TOUR_QUIZ.length; qi++) {
    const opts = IDGAH_TOUR_QUIZ[qi].options;
    assert.equal(opts.length, 3);
    for (let targetIdx = 0; targetIdx < opts.length; targetIdx++) {
      assert.equal(
        matchVoiceQuizOption(opts[targetIdx], opts),
        targetIdx,
        `Q${qi} option "${opts[targetIdx]}" should resolve to index ${targetIdx}`
      );
    }
  }

  // Specific regression cases: "Three paise" vs "One rupee", whole commands, ambiguous, silence
  const q0 = ["Three paise", "Ten paise", "One rupee"];
  assert.equal(matchVoiceQuizOption("Three paise", q0), 0);
  assert.equal(matchVoiceQuizOption("One rupee", q0), 2);
  assert.equal(matchVoiceQuizOption("one", q0), 0);
  assert.equal(matchVoiceQuizOption("option 2", q0), 1);
  assert.equal(matchVoiceQuizOption("one or two", q0), null);
  assert.equal(matchVoiceQuizOption("unclear mumble", q0), null);
  assert.equal(matchVoiceQuizOption("", q0), null);

  // Verify index & score stay unchanged on unclear/silent reply and advance only on matched answer
  const simulate = (state, transcript) => {
    const picked = matchVoiceQuizOption(transcript, q0);
    if (picked === null) return { ...state, repeated: true };
    return {
      index: state.index + 1,
      score: state.score + (picked === 0 ? 1 : 0),
      repeated: false,
    };
  };
  const s0 = { index: 0, score: 0, repeated: false };
  const sUnclear = simulate(s0, "maybe the first or third");
  assert.deepEqual(sUnclear, { index: 0, score: 0, repeated: true });
  const sSilence = simulate(sUnclear, "   ");
  assert.deepEqual(sSilence, { index: 0, score: 0, repeated: true });
  const sWrong = simulate(sSilence, "One rupee");
  assert.deepEqual(sWrong, { index: 1, score: 0, repeated: false });
  const sRight = simulate({ index: 0, score: 0, repeated: false }, "Three paise");
  assert.deepEqual(sRight, { index: 1, score: 1, repeated: false });

  // Localized repeat prompt exists and ListenModeClient wires repeat + stale-Pause reset
  assert.ok(getListenStrings("en-IN").repeatQuizPrompt.length > 10);
  assert.ok(getListenStrings("hi-IN").repeatQuizPrompt.length > 10);
  assert.ok(getListenStrings("te-IN").repeatQuizPrompt.length > 10);

  const listenSrc = readFileSync("components/ListenModeClient.tsx", "utf8");
  assert.ok(listenSrc.includes("repeatCurrentQuizQuestion("));
  assert.ok(listenSrc.includes("if (picked === null)"));
  assert.ok(listenSrc.includes('else if (phaseRef.current === "paused")'));
});

test("F13: Listen accessibility preserves native Space on buttons, names match visible text, intros depend on source kind, and offers Replay instructions", async () => {
  const { buildListenIntroLine } = await import("../lib/listen-mode.ts");

  // Native Space preserved on interactive controls
  assert.equal(mapListenShortcutKey(" ", "BUTTON"), null);
  assert.equal(mapListenShortcutKey(" ", "A"), null);
  assert.equal(mapListenShortcutKey(" ", "DIV", "button"), null);
  assert.equal(mapListenShortcutKey(" ", "MAIN"), "toggle_play");
  assert.equal(mapListenShortcutKey("r", "BUTTON"), "repeat");
  assert.equal(mapListenShortcutKey("Escape", "BUTTON"), "stop");

  // Source-conditioned intros
  const photoIntro = buildListenIntroLine({ title: "Sign", sourceKind: "photo", languageId: "en-IN" });
  const sampleIntro = buildListenIntroLine({ title: "Idgah", sourceKind: "sample", languageId: "en-IN" });
  const pasteIntro = buildListenIntroLine({ title: "Notes", sourceKind: "paste", languageId: "en-IN" });
  assert.match(photoIntro, /read from a photo/i);
  assert.ok(!/read from a photo/i.test(sampleIntro));
  assert.match(sampleIntro, /sample story/i);
  assert.ok(!/read from a photo/i.test(pasteIntro));
  assert.match(pasteIntro, /pasted/i);

  const listenSrc = readFileSync("components/ListenModeClient.tsx", "utf8");
  assert.ok(listenSrc.includes('aria-describedby="listen-play-hint"'));
  assert.ok(listenSrc.includes('aria-describedby="listen-ask-hint"'));
  assert.ok(listenSrc.includes('aria-describedby="listen-quiz-hint"'));
  assert.ok(listenSrc.includes("Replay instructions"));
  assert.ok(listenSrc.includes("lastAnnouncedRef"));
  assert.ok(!listenSrc.includes('aria-label={isListening ? "Stop recording your question"'));
  assert.ok(!listenSrc.includes('aria-label={\n            phase === "quiz_listening"'));
});

test("F14: custom Listen links use random UUIDs, check age on memory & Redis reads, fail on Redis write errors, and never fall back", async () => {
  const { isCustomListenShareId, isListenRecordExpired, LISTEN_TTL_SEC } = await import("../lib/listen-mode.ts");
  const {
    ListenStorePersistenceError,
    loadListenSourceAsync,
    saveListenSourceAsync,
  } = await import("../lib/listen-store.ts");

  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevTok = process.env.UPSTASH_REDIS_REST_TOKEN;
  const prevFetch = globalThis.fetch;

  try {
    // 1. Memory-only isolated versions + fake-clock expiry
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    const t0 = Date.UTC(2026, 11, 29, 0, 0, 0);
    const hash = "d".repeat(64);
    const v1 = await saveListenSourceAsync({
      sourceId: hash,
      title: "Library v1",
      text: "The wall is blue.",
      sourceKind: "paste",
      nowMs: t0,
    });
    const v2 = await saveListenSourceAsync({
      sourceId: hash,
      title: "Library v2",
      text: "The wall is yellow.",
      sourceKind: "paste",
      nowMs: t0,
    });
    assert.ok(isCustomListenShareId(v1.sourceId));
    assert.ok(isCustomListenShareId(v2.sourceId));
    assert.notEqual(v1.sourceId, v2.sourceId);
    assert.notEqual(v1.sourceId, hash);
    assert.equal((await loadListenSourceAsync(v1.sourceId, t0 + 1000))?.text, "The wall is blue.");
    assert.equal((await loadListenSourceAsync(v2.sourceId, t0 + 1000))?.text, "The wall is yellow.");

    // Fake-clock past 7-day TTL -> expired in memory
    const pastTtl = t0 + LISTEN_TTL_SEC * 1000 + 5_000;
    assert.equal(isListenRecordExpired(v1.createdAt, pastTtl), true);
    assert.equal(await loadListenSourceAsync(v1.sourceId, pastTtl), null);

    // 2. Public curated sample link stays intact
    const sample = await loadListenSourceAsync("sample_sample-premchand");
    assert.ok(sample?.text?.includes("Hamid"));
    assert.equal(sample?.sourceKind, "sample");

    // 3. Unknown custom UUID and raw hash NEVER fall back to sample or OCR cache
    assert.equal(await loadListenSourceAsync("11111111-2222-3333-4444-555555555555"), null);
    assert.equal(await loadListenSourceAsync(hash), null);

    // 4. Redis write failure rejects with ListenStorePersistenceError and keeps NO ephemeral copy
    process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.example";
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock-token";
    globalThis.fetch = async () => new Response("down", { status: 500 });
    let failedId = null;
    await assert.rejects(
      async () => {
        const res = await saveListenSourceAsync({
          sourceId: hash,
          title: "Fail",
          text: "Should not persist.",
          nowMs: t0,
        });
        failedId = res.sourceId;
      },
      (err) => err instanceof ListenStorePersistenceError
    );
    assert.equal(failedId, null);

    // 5. Redis read path ALSO enforces age check (expired record in Redis returns null)
    const expiredId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify([
          {
            result: JSON.stringify({
              sourceId: expiredId,
              title: "Old",
              text: "Expired text",
              createdAt: new Date(t0).toISOString(),
              updatedAt: new Date(t0).toISOString(),
            }),
          },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    assert.equal(await loadListenSourceAsync(expiredId, pastTtl), null);
    assert.equal((await loadListenSourceAsync(expiredId, t0 + 1000))?.text, "Expired text");
  } finally {
    globalThis.fetch = prevFetch;
    if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    if (prevTok === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = prevTok;
  }

  // Modal never falls back to raw sourceId when online POST fails
  const routeSrc = readFileSync("app/api/listen-source/route.ts", "utf8");
  assert.ok(routeSrc.includes("status: 503"));
  const modalSrc = readFileSync("components/ListenLinkModal.tsx", "utf8");
  assert.ok(modalSrc.includes("if (!res.ok || !shareId)"));
});

test("UX6: Listen mode guideIntro avoids screen-position directions and states TalkBack/VoiceOver testing note", async () => {
  const { readFileSync } = await import("node:fs");
  const { getListenStrings } = await import("../lib/listen-mode.ts");
  for (const lang of ["en-IN", "hi-IN", "hinglish", "te-IN", "ta-IN", "kn-IN", "ml-IN", "bn-IN", "mr-IN", "gu-IN", "pa-IN", "od-IN"]) {
    const intro = getListenStrings(lang).guideIntro;
    assert.ok(intro.length > 20, `Missing intro for ${lang}`);
    assert.doesNotMatch(intro, /\b(top of the screen|middle|bottom|upar|neeche)\b/i);
    assert.doesNotMatch(intro, /ऊपर|नीचे|बीच में|పైన|కింద|మధ్యలో|மேலே|கீழே|நடுவில்/);
  }
  assert.match(getListenStrings("en-IN").guideIntro, /resume/i);

  const listenSrc = readFileSync("components/ListenModeClient.tsx", "utf8");
  assert.ok(listenSrc.includes("TalkBack and VoiceOver testing on physical devices has not yet been verified"));
  const pageSrc = readFileSync("app/listen/page.tsx", "utf8");
  assert.doesNotMatch(pageSrc, /Tap top to listen/i);
});
