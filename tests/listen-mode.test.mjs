import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildListenPath,
  capListenAnswerSentences,
  getListenStrings,
  isValidListenSourceId,
  LISTEN_SAVE_PER_IP_DAILY_CAP,
  mapListenShortcutKey,
  matchVoiceQuizOption,
  MAX_LISTEN_TEXT_CHARS,
  parseListenSearchParams,
  sanitizeListenText,
} from "../lib/listen-mode.ts";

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
