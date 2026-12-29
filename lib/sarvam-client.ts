import "server-only";
import { consumeDailySarvamCap } from "@/lib/security";

const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);

function getSarvamConfig() {
  const apiKey = process.env.SARVAM_API_KEY;
  const baseUrl = (process.env.SARVAM_BASE_URL || "https://api.sarvam.ai").replace(/\/$/, "");
  if (!apiKey) {
    throw new Error("SARVAM_API_KEY is not configured on the server.");
  }
  return { apiKey, baseUrl };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function sarvamFetch(
  path: string,
  init: RequestInit = {},
  options: { retries?: number; timeoutMs?: number; signal?: AbortSignal } = {}
): Promise<Response> {
  const { apiKey, baseUrl } = getSarvamConfig();
  await consumeDailySarvamCap();
  const retries = options.retries ?? 2;
  const timeoutMs = options.timeoutMs ?? 60_000;
  const url = path.startsWith("http") ? path : `${baseUrl}${path}`;

  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (options.signal?.aborted) {
      throw new DOMException("Request aborted", "AbortError");
    }

    const controller = new AbortController();
    let timedOut = false;
    const onExternalAbort = () => controller.abort();
    options.signal?.addEventListener("abort", onExternalAbort, { once: true });
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const headers = new Headers(init.headers);
      headers.set("api-subscription-key", apiKey);

      const response = await fetch(url, {
        ...init,
        headers,
        signal: controller.signal,
      });

      if (response.ok || !RETRYABLE_STATUS.has(response.status) || attempt === retries) {
        return response;
      }

      const retryAfter = response.headers.get("Retry-After");
      const delayMs = retryAfter
        ? Math.min(Number(retryAfter) * 1000 || 1000, 10_000)
        : 400 * Math.pow(2, attempt);
      await sleep(delayMs);
    } catch (err) {
      if (options.signal?.aborted) {
        throw new DOMException("Request aborted", "AbortError");
      }
      if (timedOut) {
        lastError = new Error(`Upstream Sarvam request timed out after ${timeoutMs}ms.`);
        if (attempt === retries) throw lastError;
      } else {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (attempt === retries) throw lastError;
      }
      await sleep(400 * Math.pow(2, attempt));
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onExternalAbort);
    }
  }

  throw lastError ?? new Error("Sarvam request failed.");
}

// ---------------------------------------------------------------------------
// Sarvam Vision: Document AI Parse (POST /doc-ai/v1/job/parse)
// ---------------------------------------------------------------------------

interface DocAiJobCreateResponse {
  job_id: string;
  status: string;
}

interface DocAiStatusResponse {
  job_id: string;
  status: string;
  error?: string;
  message?: string;
}

interface DocAiResultBlock {
  text?: string;
  content?: string;
  markdown?: string;
  type?: string;
  layout_tag?: string;
  reading_order?: number;
}

export function extractMarkdownFromResults(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const root = payload as Record<string, unknown>;

  if (typeof root.markdown === "string" && root.markdown.trim()) {
    return root.markdown.trim();
  }
  if (typeof root.text === "string" && root.text.trim()) {
    return root.text.trim();
  }

  // Handle pages -> blocks structure
  const blocks: string[] = [];
  const collectBlocks = (items: unknown, target: string[] = blocks) => {
    if (!Array.isArray(items)) return;
    const sorted = [...items].sort((a, b) => {
      const ao = (a as DocAiResultBlock)?.reading_order ?? 0;
      const bo = (b as DocAiResultBlock)?.reading_order ?? 0;
      return ao - bo;
    });
    for (const item of sorted) {
      if (!item || typeof item !== "object") continue;
      const b = item as DocAiResultBlock;
      const txt = b.markdown ?? b.text ?? b.content;
      if (typeof txt === "string" && txt.trim()) {
        target.push(txt.trim());
      }
    }
  };

  if (Array.isArray(root.pages)) {
    const pageSections: string[] = [];
    for (let idx = 0; idx < root.pages.length; idx++) {
      const page = root.pages[idx];
      if (!page || typeof page !== "object") continue;
      const p = page as Record<string, unknown>;
      const rawNum =
        typeof p.page_number === "number"
          ? p.page_number
          : typeof p.pageNumber === "number"
            ? p.pageNumber
            : typeof p.page === "number"
              ? p.page
              : idx + 1;
      const pageNum = Number.isInteger(rawNum) && rawNum >= 1 ? rawNum : idx + 1;

      const innerBlocks: string[] = [];
      if (typeof p.markdown === "string" && p.markdown.trim()) {
        innerBlocks.push(p.markdown.trim());
      } else if (typeof p.text === "string" && p.text.trim()) {
        innerBlocks.push(p.text.trim());
      } else if (Array.isArray(p.blocks)) {
        collectBlocks(p.blocks, innerBlocks);
      } else if (Array.isArray(p.elements)) {
        collectBlocks(p.elements, innerBlocks);
      }

      const pageText = innerBlocks.join("\n\n").trim();
      if (!pageText) continue;
      if (/^\[p\.\d{1,4}\]\s*(?:\r?\n|$)/i.test(pageText)) {
        pageSections.push(pageText);
      } else {
        pageSections.push(`[p.${pageNum}]\n${pageText}`);
      }
    }
    return pageSections.join("\n\n").trim();
  } else if (Array.isArray(root.blocks)) {
    collectBlocks(root.blocks);
  } else if (Array.isArray(root.results)) {
    for (const r of root.results) {
      if (r && typeof r === "object") {
        const inner = extractMarkdownFromResults(r);
        if (inner) blocks.push(inner);
      }
    }
  } else if (Array.isArray(root.documents)) {
    for (const d of root.documents) {
      if (d && typeof d === "object") {
        const inner = extractMarkdownFromResults(d);
        if (inner) blocks.push(inner);
      }
    }
  }

  return blocks.join("\n\n").trim();
}

const MAX_VISION_RESULTS_BYTES = 2 * 1024 * 1024; // 2 MB cap for parsed JSON

export async function parseDocumentWithVision(params: {
  file: Blob;
  fileName: string;
  language?: string;
  contentType?: "printed" | "handwritten" | "mixed";
  maxPollMs?: number;
  signal?: AbortSignal;
}): Promise<{ jobId: string; status: string; partial: boolean; extractedText: string; rawResults: unknown }> {
  const form = new FormData();
  form.append("file", params.file, params.fileName);
  form.append("language", params.language || "en-IN");
  form.append("output_format", "md");
  form.append("content_type", params.contentType || "printed");

  const maxPollMs = params.maxPollMs ?? Number(process.env.VISION_TIMEOUT_MS || "45000");

  // Non-idempotent POST: retries: 0 prevents duplicate billable Vision jobs on proxy timeouts
  const createRes = await sarvamFetch(
    "/doc-ai/v1/job/parse",
    {
      method: "POST",
      body: form,
    },
    { retries: 0, timeoutMs: Math.min(maxPollMs, 30_000), signal: params.signal }
  );

  if (!createRes.ok) {
    throw new Error(`Sarvam Vision job creation failed (HTTP ${createRes.status}).`);
  }

  const created = (await createRes.json()) as DocAiJobCreateResponse;
  const jobId = created.job_id;
  if (!jobId) {
    throw new Error("Sarvam Vision did not return a job_id.");
  }

  const terminal = new Set(["completed", "partially_completed", "failed", "rejected"]);
  const deadline = Date.now() + maxPollMs;
  let status = created.status || "pending";
  let pollDelay = 900;

  while (!terminal.has(status)) {
    if (params.signal?.aborted) {
      throw new DOMException("Vision polling aborted", "AbortError");
    }
    if (Date.now() > deadline) {
      throw new Error(`Sarvam Vision job ${jobId} timed out after ${maxPollMs}ms.`);
    }
    await sleep(pollDelay);
    pollDelay = Math.min(pollDelay + 450, 2500);

    const statusRes = await sarvamFetch(
      `/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`,
      { method: "GET" },
      { retries: 1, timeoutMs: 15_000, signal: params.signal }
    );
    if (!statusRes.ok) {
      throw new Error(`Sarvam Vision status poll failed (HTTP ${statusRes.status}).`);
    }
    const statusJson = (await statusRes.json()) as DocAiStatusResponse;
    status = statusJson.status;

    if (status === "failed" || status === "rejected") {
      throw new Error(`Sarvam Vision job ${jobId} ended with status ${status}.`);
    }
  }

  const resultsRes = await sarvamFetch(
    `/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`,
    { method: "GET" },
    { retries: 1, timeoutMs: 15_000, signal: params.signal }
  );
  if (!resultsRes.ok) {
    throw new Error(`Sarvam Vision results fetch failed (HTTP ${resultsRes.status}).`);
  }

  const contentLen = Number(resultsRes.headers.get("content-length") || "0");
  if (contentLen > MAX_VISION_RESULTS_BYTES) {
    throw new Error(`Sarvam Vision results exceeded ${MAX_VISION_RESULTS_BYTES} byte limit.`);
  }
  const rawText = await resultsRes.text();
  if (rawText.length > MAX_VISION_RESULTS_BYTES) {
    throw new Error(`Sarvam Vision results exceeded ${MAX_VISION_RESULTS_BYTES} byte limit.`);
  }
  const rawResults = JSON.parse(rawText) as unknown;
  const extractedText = extractMarkdownFromResults(rawResults);

  return {
    jobId,
    status,
    partial: status === "partially_completed",
    extractedText,
    rawResults,
  };
}

// ---------------------------------------------------------------------------
// Sarvam Prism: Decisions API (POST /v2/systemone)
// ---------------------------------------------------------------------------

export type PrismQuestion =
  | {
      type: "noul";
      instructions?: string;
      criteria?: { true: string; false: string };
    }
  | {
      type: "choice";
      instructions?: string;
      criteria: Record<string, string>;
    }
  | {
      type: "score";
      instructions?: string;
      criteria: string[];
    };

export type PrismAnswer =
  | { type: "noul"; noul: number }
  | {
      type: "choice";
      choice: string;
      confidence: number;
      probabilities: Record<string, number>;
    }
  | {
      type: "score";
      score: number;
      confidence: number;
      legend: Record<string, string>;
      probabilities: Record<string, number>;
    };

export interface PrismResponse {
  model: string;
  answers: Record<string, PrismAnswer>;
  usage: { input_tokens: number; output_tokens: number };
}

export async function callPrismDecisions(params: {
  state: string | Record<string, unknown> | unknown[];
  questions: Record<string, PrismQuestion>;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<{ data: PrismResponse; latencyMs: number }> {
  const start = Date.now();
  const res = await sarvamFetch(
    "/v2/systemone",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "sarvam-prism",
        state: params.state,
        questions: params.questions,
      }),
    },
    { retries: 1, timeoutMs: params.timeoutMs ?? 15_000, signal: params.signal }
  );

  const latencyMs = Date.now() - start;
  if (!res.ok) {
    throw new Error(`Sarvam Prism failed (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as PrismResponse;
  return { data, latencyMs };
}

// ---------------------------------------------------------------------------
// Sarvam 105B: V2 Chat Completions (POST /v2/chat/completions)
// ---------------------------------------------------------------------------

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export async function callChatCompletionStream(params: {
  model: "sarvam-105b" | "sarvam-105b-conversations";
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  reasoningEffort?: "low" | "medium" | "high" | "max";
  signal?: AbortSignal;
}): Promise<Response> {
  const body: Record<string, unknown> = {
    model: params.model,
    messages: params.messages,
    temperature: params.temperature ?? 0.4,
    max_tokens: params.maxTokens ?? 400,
    stream: true,
  };
  if (params.model === "sarvam-105b" && params.reasoningEffort) {
    body.reasoning_effort = params.reasoningEffort;
  }

  const res = await sarvamFetch(
    "/v2/chat/completions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    { retries: 1, timeoutMs: 45_000, signal: params.signal }
  );

  if (!res.ok) {
    throw new Error(`Sarvam 105B chat failed (HTTP ${res.status}).`);
  }

  return res;
}

// ---------------------------------------------------------------------------
// Bulbul (bulbul:v4-pro): HTTP Stream (POST /text-to-speech/stream)
// ---------------------------------------------------------------------------

export async function callLatestTtsStream(params: {
  text: string;
  languageCode: string;
  speaker: string;
  pace?: number;
  pitch?: number;
  loudness?: number;
  outputAudioCodec?: "mp3" | "wav" | "aac" | "flac" | "opus" | "linear16";
  signal?: AbortSignal;
}): Promise<Response> {
  const body: Record<string, unknown> = {
    model: "bulbul:v4-pro",
    text: params.text,
    language_code: params.languageCode,
    speaker: params.speaker,
    output_audio_codec: params.outputAudioCodec ?? "mp3",
  };
  if (typeof params.pace === "number") body.pace = params.pace;
  if (typeof params.pitch === "number") body.pitch = params.pitch;
  if (typeof params.loudness === "number") body.loudness = params.loudness;

  const res = await sarvamFetch(
    "/text-to-speech/stream",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    { retries: 1, timeoutMs: 90_000, signal: params.signal }
  );

  if (!res.ok) {
    throw new Error(`Bulbul TTS (bulbul:v4-pro) failed (HTTP ${res.status}).`);
  }

  return res;
}

// ---------------------------------------------------------------------------
// Saaras (saaras:v4): Speech-to-Text (POST /speech-to-text)
// ---------------------------------------------------------------------------

export async function callSaarasStt(params: {
  file: Blob;
  fileName: string;
  languageCode?: string;
  mode?: "transcribe" | "translate" | "verbatim" | "translit" | "codemix";
  signal?: AbortSignal;
}): Promise<{ transcript: string; languageCode?: string; latencyMs: number }> {
  const start = Date.now();
  const form = new FormData();
  form.append("file", params.file, params.fileName);
  form.append("model", "saaras:v4");
  if (params.languageCode && params.languageCode !== "unknown") {
    form.append("language_code", params.languageCode);
  } else {
    form.append("language_code", "unknown");
  }
  form.append("mode", params.mode ?? "transcribe");

  const res = await sarvamFetch(
    "/speech-to-text",
    { method: "POST", body: form },
    { retries: 1, timeoutMs: 30_000, signal: params.signal }
  );

  if (!res.ok) {
    throw new Error(`Saaras STT (saaras:v4) failed (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as {
    transcript?: string;
    language_code?: string;
  };
  return {
    transcript: (data.transcript || "").trim(),
    languageCode: data.language_code,
    latencyMs: Date.now() - start,
  };
}

// ---------------------------------------------------------------------------
// Mayura (mayura:v1): Text Translation (POST /translate)
// Max 1,000 characters per request; chunks longer text safely on sentences.
// ---------------------------------------------------------------------------

function chunkForMayura(text: string, maxChars = 900): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const sentences = clean.split(/(?<=[.!?।\n])\s+/);
  const chunks: string[] = [];
  let current = "";
  for (const s of sentences) {
    if (!s) continue;
    if (s.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      for (let i = 0; i < s.length; i += maxChars) {
        chunks.push(s.slice(i, i + maxChars));
      }
      continue;
    }
    const candidate = current ? `${current} ${s}` : s;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      chunks.push(current);
      current = s;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export async function callMayuraTranslate(params: {
  text: string;
  sourceLanguageCode?: string;
  targetLanguageCode: string;
  mode?: "formal" | "modern-colloquial" | "classic-colloquial" | "code-mixed";
  signal?: AbortSignal;
}): Promise<{ translatedText: string; sourceLanguageCode?: string; latencyMs: number }> {
  const start = Date.now();
  const chunks = chunkForMayura(params.text, 900);
  if (chunks.length === 0) {
    return { translatedText: "", latencyMs: 0 };
  }

  const out: string[] = [];
  let detectedSource: string | undefined;

  for (const chunk of chunks) {
    const res = await sarvamFetch(
      "/translate",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: chunk,
          source_language_code: params.sourceLanguageCode || "auto",
          target_language_code: params.targetLanguageCode,
          model: "mayura:v1",
          mode: params.mode ?? "formal",
        }),
      },
      { retries: 1, timeoutMs: 20_000, signal: params.signal }
    );

    if (!res.ok) {
      throw new Error(`Mayura Translate (mayura:v1) failed (HTTP ${res.status}).`);
    }

    const data = (await res.json()) as {
      translated_text?: string;
      source_language_code?: string;
    };
    if (!detectedSource && data.source_language_code) {
      detectedSource = data.source_language_code;
    }
    out.push((data.translated_text || "").trim());
  }

  return {
    translatedText: out.filter(Boolean).join(" ").trim(),
    sourceLanguageCode: detectedSource,
    latencyMs: Date.now() - start,
  };
}
