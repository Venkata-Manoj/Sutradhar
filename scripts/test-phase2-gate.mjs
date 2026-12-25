import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PORT = 3099;
const BASE = `http://127.0.0.1:${PORT}`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(BASE);
      if (r.ok) return;
    } catch {
      // still booting
    }
    await sleep(500);
  }
  throw new Error("Next.js server failed to start on port " + PORT);
}

async function readSse(res) {
  const text = await res.text();
  let meta = null;
  let done = null;
  let tokens = "";
  let error = null;

  for (const block of text.split("\n\n")) {
    let eventName = "message";
    let dataLine = "";
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith("event:")) eventName = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLine += line.slice(5).trim();
    }
    if (!dataLine) continue;
    const parsed = JSON.parse(dataLine);
    if (eventName === "meta") meta = parsed;
    else if (eventName === "token") tokens += parsed.text ?? "";
    else if (eventName === "done") done = parsed;
    else if (eventName === "error") error = parsed;
  }
  return { meta, tokens, done, error };
}

async function testFixture({ name, filePath, mimeType, textContent, expectedPersona }) {
  console.log(`\n=== ${name} ===`);

  // 1. Ingest
  let ingest;
  if (filePath) {
    const bytes = fs.readFileSync(filePath);
    const form = new FormData();
    form.append("file", new Blob([bytes], { type: mimeType }), path.basename(filePath));
    form.append("language", "en-IN");
    const r = await fetch(`${BASE}/api/ingest`, { method: "POST", body: form });
    if (!r.ok) throw new Error(`ingest ${r.status}: ${await r.text()}`);
    ingest = await r.json();
  } else {
    const r = await fetch(`${BASE}/api/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: textContent }),
    });
    if (!r.ok) throw new Error(`ingest ${r.status}: ${await r.text()}`);
    ingest = await r.json();
  }
  console.log(`[INGEST] source=${ingest.sourceType} chars=${ingest.extractedText.length} ${ingest.latencyMs}ms`);

  // 2. Route Persona
  const rr = await fetch(`${BASE}/api/route-persona`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: ingest.extractedText, sessionId: ingest.sessionId }),
  });
  if (!rr.ok) throw new Error(`route ${rr.status}: ${await rr.text()}`);
  const route = await rr.json();
  console.log(
    `[ROUTE]  persona=${route.personaId} expected=${expectedPersona} prob=${(route.topProbability * 100).toFixed(1)}% prism=${route.latencyMs}ms`
  );
  if (route.personaId !== expectedPersona) {
    throw new Error(`Expected ${expectedPersona}, got ${route.personaId}`);
  }

  // 3. Chat SSE
  const cr = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sessionId: ingest.sessionId,
      personaId: route.personaId,
      extractedText: ingest.extractedText,
      sourceType: ingest.sourceType,
    }),
  });
  if (!cr.ok) throw new Error(`chat ${cr.status}: ${await cr.text()}`);
  const chatHeaders = {
    persona: cr.headers.get("x-omni-persona"),
    lang: cr.headers.get("x-omni-language"),
    voice: cr.headers.get("x-omni-voice-preset"),
  };
  const sse = await readSse(cr);
  if (sse.error) throw new Error(`chat SSE error: ${JSON.stringify(sse.error)}`);
  const reply = sse.done?.replyText || sse.tokens.trim();
  const hasLeakedMeta = reply.includes("OMNI_META");
  console.log(
    `[CHAT]   headers=${JSON.stringify(chatHeaders)} ttft=${sse.done?.ttftMs}ms total=${sse.done?.totalMs}ms chars=${reply.length} leakedMeta=${hasLeakedMeta}`
  );
  console.log(`         preview: ${reply.slice(0, 260).replace(/\n+/g, " / ")}`);
  if (hasLeakedMeta) throw new Error("OMNI_META leaked into spoken reply!");

  // 4. TTS (first <= 420 chars chunk; and verify secondary voice for socratic_debater)
  const sampleText = reply.replace(/^(Host\s*[AB]:\s*)/gm, "").slice(0, 220).trim();
  const tts1 = await fetch(`${BASE}/api/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: sampleText,
      personaId: route.personaId,
      speakerKey: "primary",
      codec: "mp3",
    }),
  });
  if (!tts1.ok) throw new Error(`tts primary ${tts1.status}: ${await tts1.text()}`);
  const b1 = await tts1.arrayBuffer();
  console.log(
    `[TTS-1]  status=${tts1.status} speaker=${tts1.headers.get("x-omni-speaker")} model="${tts1.headers.get("x-omni-tts-model")}" ttfb=${tts1.headers.get("x-omni-ttfb-ms")}ms bytes=${b1.byteLength} warnings="${tts1.headers.get("x-tts-warnings") || "none"}"`
  );

  if (route.personaId === "socratic_debater") {
    const tts2 = await fetch(`${BASE}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "रुको रुको, लेकिन क्या author का ये point वाकई हर situation में सही बैठता है?",
        personaId: route.personaId,
        speakerKey: "secondary",
        languageCode: "hi-IN",
        codec: "mp3",
      }),
    });
    if (!tts2.ok) throw new Error(`tts secondary ${tts2.status}: ${await tts2.text()}`);
    const b2 = await tts2.arrayBuffer();
    console.log(
      `[TTS-2]  status=${tts2.status} speaker=${tts2.headers.get("x-omni-speaker")} ttfb=${tts2.headers.get("x-omni-ttfb-ms")}ms bytes=${b2.byteLength} warnings="${tts2.headers.get("x-tts-warnings") || "none"}"`
    );
  }
}

async function run() {
  const server = spawn(
    process.platform === "win32" ? "cmd.exe" : "npx",
    process.platform === "win32"
      ? ["/c", "npx", "next", "start", "-p", String(PORT), "-H", "127.0.0.1"]
      : ["next", "start", "-p", String(PORT), "-H", "127.0.0.1"],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  try {
    await waitForServer();
    const fixtures = path.resolve(process.cwd(), "tests/fixtures");

    await testFixture({
      name: "Fixture A: Book Page -> Socratic Debater (2-voice)",
      filePath: path.join(fixtures, "non-fiction-1.jpeg"),
      mimeType: "image/jpeg",
      expectedPersona: "socratic_debater",
    });

    await testFixture({
      name: "Fixture B: Utility Bill -> FinePrint Auditor",
      filePath: path.join(fixtures, "utility_bill.png"),
      mimeType: "image/png",
      expectedPersona: "fineprint_auditor",
    });

    await testFixture({
      name: "Fixture C: Procrastination Rant -> Interrupt Coach",
      textContent: fs.readFileSync(path.join(fixtures, "procrastination_rant.txt"), "utf8").trim(),
      expectedPersona: "interrupt_coach",
    });

    console.log("\nALL PHASE 2 GATE CHECKS PASSED.");
  } finally {
    if (process.platform === "win32" && server.pid) {
      spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      server.kill("SIGTERM");
    }
  }
}

run().catch((err) => {
  console.error("Phase 2 gate test failed:", err.message);
  process.exit(1);
});
