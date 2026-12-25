import fs from "node:fs";
import path from "node:path";

const envPath = path.resolve(process.cwd(), ".env.local");
const env = Object.fromEntries(
  fs
    .readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.trim().startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
    })
);

const base = (env.SARVAM_BASE_URL || "https://api.sarvam.ai").replace(/\/$/, "");
const headers = {
  "api-subscription-key": env.SARVAM_API_KEY,
  "Content-Type": "application/json",
};

const speakers = [
  ["dev_en_conversational", "en-IN"],
  ["ritu_hi_conversation", "hi-IN"],
  ["ashok_hi_news", "en-IN"],
  ["ojas_en_social", "en-IN"],
  ["roopa_hi_companion", "hi-IN"],
  ["payal_en_edtech", "en-IN"],
];

async function run() {
  // Test all 6 speakers in parallel for speed
  await Promise.all(
    speakers.map(async ([speaker, language_code]) => {
      const t0 = Date.now();
      const r = await fetch(`${base}/text-to-speech`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: "bulbul:v4-pro",
          text: language_code === "hi-IN" ? "नमस्ते, यह test है।" : "Hello, this is a test.",
          language_code,
          speaker,
          output_audio_codec: "mp3",
        }),
      });
      const ms = Date.now() - t0;
      if (r.ok) {
        const j = await r.json();
        const b64Len = j.audios?.[0]?.length ?? 0;
        console.log(
          `[REST] ${speaker} (${language_code}) status=${r.status} ${ms}ms b64=${b64Len} warnings=${JSON.stringify(j.warnings ?? [])}`
        );
      } else {
        console.log(
          `[REST] ${speaker} (${language_code}) status=${r.status} ${ms}ms err=${(await r.text()).slice(0, 240)}`
        );
      }
    })
  );

  // Test HTTP streaming endpoint (may need separate account enablement per docs)
  const ts = Date.now();
  const rs = await fetch(`${base}/text-to-speech/stream`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: "bulbul:v4-pro",
      text: "<happy>Stream check passed.",
      language_code: "en-IN",
      speaker: "dev_en_conversational",
      output_audio_codec: "mp3",
    }),
  });
  const sms = Date.now() - ts;
  if (rs.ok) {
    const buf = await rs.arrayBuffer();
    console.log(
      `[STREAM] status=${rs.status} ${sms}ms ct=${rs.headers.get("content-type")} bytes=${buf.byteLength} warnings=${rs.headers.get("x-tts-warnings") ?? "none"}`
    );
  } else {
    console.log(`[STREAM] status=${rs.status} ${sms}ms err=${(await rs.text()).slice(0, 240)}`);
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
