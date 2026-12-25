import fs from "node:fs";
import path from "node:path";

const envPath = path.resolve(process.cwd(), ".env.local");
const env = Object.fromEntries(
  fs
    .readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.trim().startsWith("#") && line.includes("="))
    .map((line) => {
      const idx = line.indexOf("=");
      return [line.slice(0, idx).trim(), line.slice(idx + 1).trim().replace(/^["']|["']$/g, "")];
    })
);

const BASE = (env.SARVAM_BASE_URL || "https://api.sarvam.ai").replace(/\/$/, "");
const KEY = env.SARVAM_API_KEY;
if (!KEY) {
  console.error("Missing SARVAM_API_KEY in .env.local");
  process.exit(1);
}

const CRITERIA = {
  socratic_debater:
    "Non-fiction book page, essay excerpt, chapter highlight, philosophy, psychology, economics, or intellectual argument/claim to debate or critique.",
  fineprint_auditor:
    "Restaurant bill, utility bill, electricity/water/broadband invoice, rent receipt, tax invoice, itemized charges, warranty card, fees, GST, or terms & conditions.",
  interrupt_coach:
    "Procrastination rant, stalling, doomscrolling, distractions, task list, study/work avoidance, Hinglish/Tanglish venting about not getting things done.",
  family_bridge:
    "Personal life update, message meant for parents, grandparents, or elders, family check-in, warm greeting, or casual update to turn into a respectful native-language message.",
  speaking_coach:
    "Language learning phrase, pronunciation practice, regional-language snippet to shadow or repeat, grammar/phrasing coaching, or translation practice.",
};

function extractText(payload) {
  if (!payload || typeof payload !== "object") return "";
  if (typeof payload.markdown === "string" && payload.markdown.trim()) return payload.markdown.trim();
  if (typeof payload.text === "string" && payload.text.trim()) return payload.text.trim();
  const blocks = [];
  const collect = (arr) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      const t = item?.markdown ?? item?.text ?? item?.content;
      if (typeof t === "string" && t.trim()) blocks.push(t.trim());
    }
  };
  if (Array.isArray(payload.pages)) {
    for (const p of payload.pages) {
      if (typeof p?.markdown === "string") blocks.push(p.markdown.trim());
      else if (typeof p?.text === "string") blocks.push(p.text.trim());
      else if (Array.isArray(p?.blocks)) collect(p.blocks);
      else if (Array.isArray(p?.elements)) collect(p.elements);
    }
  } else if (Array.isArray(payload.blocks)) collect(payload.blocks);
  else if (Array.isArray(payload.results)) {
    for (const r of payload.results) blocks.push(extractText(r));
  } else if (Array.isArray(payload.documents)) {
    for (const d of payload.documents) blocks.push(extractText(d));
  }
  return blocks.filter(Boolean).join("\n\n").trim();
}

async function visionParse(filePath, mimeType) {
  const bytes = fs.readFileSync(filePath);
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: mimeType }), path.basename(filePath));
  form.append("language", "en-IN");
  form.append("output_format", "md");
  form.append("content_type", "printed");

  const t0 = Date.now();
  const createRes = await fetch(`${BASE}/doc-ai/v1/job/parse`, {
    method: "POST",
    headers: { "api-subscription-key": KEY },
    body: form,
  });
  if (!createRes.ok) {
    throw new Error(`Vision create ${createRes.status}: ${await createRes.text()}`);
  }
  const { job_id, status: initialStatus } = await createRes.json();
  let status = initialStatus || "pending";
  const terminal = new Set(["completed", "partially_completed", "failed", "rejected"]);

  while (!terminal.has(status)) {
    await new Promise((r) => setTimeout(r, 1500));
    const stRes = await fetch(`${BASE}/doc-ai/v1/job/${encodeURIComponent(job_id)}/status`, {
      headers: { "api-subscription-key": KEY },
    });
    if (!stRes.ok) throw new Error(`Vision status ${stRes.status}: ${await stRes.text()}`);
    status = (await stRes.json()).status;
  }
  if (status === "failed" || status === "rejected") {
    throw new Error(`Vision job ${job_id} ended with ${status}`);
  }

  const res = await fetch(`${BASE}/doc-ai/v1/job/${encodeURIComponent(job_id)}/results`, {
    headers: { "api-subscription-key": KEY },
  });
  if (!res.ok) throw new Error(`Vision results ${res.status}: ${await res.text()}`);
  const raw = await res.json();
  const text = extractText(raw);
  return {
    job_id,
    status,
    latencyMs: Date.now() - t0,
    text,
    rawKeys: Object.keys(raw || {}),
  };
}

async function routePersona(text) {
  const t0 = Date.now();
  const res = await fetch(`${BASE}/v2/systemone`, {
    method: "POST",
    headers: { "api-subscription-key": KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "sarvam-prism",
      state: text.slice(0, 24000),
      questions: {
        persona: {
          type: "choice",
          instructions: "Which Omni-Persona Engine mode best matches the user's input and intent?",
          criteria: CRITERIA,
        },
      },
    }),
  });
  const latencyMs = Date.now() - t0;
  if (!res.ok) throw new Error(`Prism ${res.status}: ${await res.text()}`);
  const json = await res.json();
  const a = json.answers.persona;
  return {
    choice: a.choice,
    topProb: a.probabilities[a.choice],
    confidence: a.confidence,
    latencyMs,
  };
}

async function run() {
  const fixtures = path.resolve(process.cwd(), "tests/fixtures");

  // Warmup ping for Prism so we also report warm latency
  await routePersona("warmup check");

  // 1. Text rant -> Interrupt Coach
  const rant = fs.readFileSync(path.join(fixtures, "procrastination_rant.txt"), "utf8").trim();
  const r3 = await routePersona(rant);
  console.log(
    `[RANT] route=${r3.choice} expected=interrupt_coach prob=${r3.topProb.toFixed(4)} latency=${r3.latencyMs}ms len=${rant.length}`
  );

  // 2. Book page -> Socratic Debater
  const v1 = await visionParse(path.join(fixtures, "non-fiction-1.jpeg"), "image/jpeg");
  if (!v1.text) {
    console.log(`[BOOK] Vision returned empty text; rawKeys=${JSON.stringify(v1.rawKeys)}`);
  } else {
    const r1 = await routePersona(v1.text);
    console.log(
      `[BOOK] vision=${v1.status} ${v1.latencyMs}ms chars=${v1.text.length} rawKeys=${JSON.stringify(v1.rawKeys)} | route=${r1.choice} expected=socratic_debater prob=${r1.topProb.toFixed(4)} prism=${r1.latencyMs}ms`
    );
    console.log(`       preview: ${v1.text.slice(0, 140).replace(/\s+/g, " ")}...`);
  }

  // 3. Bill -> FinePrint Auditor
  const v2 = await visionParse(path.join(fixtures, "utility_bill.png"), "image/png");
  if (!v2.text) {
    console.log(`[BILL] Vision returned empty text; rawKeys=${JSON.stringify(v2.rawKeys)}`);
  } else {
    const r2 = await routePersona(v2.text);
    console.log(
      `[BILL] vision=${v2.status} ${v2.latencyMs}ms chars=${v2.text.length} rawKeys=${JSON.stringify(v2.rawKeys)} | route=${r2.choice} expected=fineprint_auditor prob=${r2.topProb.toFixed(4)} prism=${r2.latencyMs}ms`
    );
    console.log(`       preview: ${v2.text.slice(0, 140).replace(/\s+/g, " ")}...`);
  }
}

run().catch((err) => {
  console.error("Phase 1 gate test failed:", err.message);
  process.exit(1);
});
