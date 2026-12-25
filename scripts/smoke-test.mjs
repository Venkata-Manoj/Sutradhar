import fs from "node:fs";
import path from "node:path";

const envPath = path.resolve(process.cwd(), ".env.local");
if (!fs.existsSync(envPath)) {
  console.error("Missing .env.local");
  process.exit(1);
}

const env = Object.fromEntries(
  fs
    .readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.trim().startsWith("#") && line.includes("="))
    .map((line) => {
      const idx = line.indexOf("=");
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
      return [k, v];
    })
);

const base = (env.SARVAM_BASE_URL || "https://api.sarvam.ai").replace(/\/$/, "");
const key = env.SARVAM_API_KEY;
if (!key || key.includes("<your_")) {
  console.error("SARVAM_API_KEY is missing or still a placeholder in .env.local");
  process.exit(1);
}

const headers = {
  "api-subscription-key": key,
  "Content-Type": "application/json",
};

async function run() {
  let allOk = true;

  // 1. Sarvam Prism (Decisions API)
  const prismStart = Date.now();
  const prismRes = await fetch(`${base}/v2/systemone`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: "sarvam-prism",
      state: "Yaar kal se pakka padhunga, abhi bas 10 min Instagram dekh raha hu.",
      questions: {
        procrastinating: {
          type: "noul",
          instructions: "Is this about procrastination?",
        },
      },
    }),
  });
  const prismMs = Date.now() - prismStart;
  const prismText = await prismRes.text();
  console.log(`[PRISM] status=${prismRes.status} latency=${prismMs}ms body=${prismText.slice(0, 300)}`);
  if (!prismRes.ok) allOk = false;

  // 2. Sarvam 105B (V2 Chat Completions)
  const chatStart = Date.now();
  const chatRes = await fetch(`${base}/v2/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: "sarvam-105b-conversations",
      messages: [{ role: "user", content: "Reply with just: OK" }],
      max_tokens: 16,
    }),
  });
  const chatMs = Date.now() - chatStart;
  const chatText = await chatRes.text();
  console.log(`[105B]  status=${chatRes.status} latency=${chatMs}ms body=${chatText.slice(0, 300)}`);
  if (!chatRes.ok) allOk = false;

  // 3. Sarvam's latest TTS model (bulbul:v4-pro)
  const ttsStart = Date.now();
  const ttsController = new AbortController();
  const ttsTimer = setTimeout(() => ttsController.abort(), 90000);
  try {
    const ttsRes = await fetch(`${base}/text-to-speech`, {
      method: "POST",
      headers,
      signal: ttsController.signal,
      body: JSON.stringify({
        text: "<happy>Hello! Smoke test passed.",
        language_code: "en-IN",
        model: "bulbul:v4-pro",
        speaker: "aparna_en_companion",
      }),
    });
    const ttsMs = Date.now() - ttsStart;
    if (ttsRes.ok) {
      const data = await ttsRes.json();
      const hasAudio = Array.isArray(data.audios) && data.audios[0]?.length > 0;
      const warnings = data.warnings ?? [];
      console.log(
        `[TTS]   status=${ttsRes.status} latency=${ttsMs}ms hasAudio=${hasAudio} request_id=${data.request_id ?? "n/a"} warnings=${JSON.stringify(warnings)}`
      );
      if (!hasAudio) allOk = false;
    } else {
      console.log(`[TTS]   status=${ttsRes.status} latency=${ttsMs}ms body=${(await ttsRes.text()).slice(0, 300)}`);
      allOk = false;
    }
  } finally {
    clearTimeout(ttsTimer);
  }

  if (!allOk) process.exit(1);
}

run().catch((err) => {
  console.error("Smoke test failed:", err.message);
  process.exit(1);
});
