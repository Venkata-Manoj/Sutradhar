/**
 * Zero-server, zero-credit "Challenge a friend" link encoder/decoder.
 * Note: The correct answer indexes live inside the URL hash fragment, so this is
 * designed as a friendly reading challenge, NOT a proctored exam.
 */
import { z } from "zod";
import { SAMPLE_INPUTS } from "./sample-inputs.ts";

export const MAX_CHALLENGE_URL_LENGTH = 2000;
export const DEFAULT_CHALLENGE_ORIGIN = "https://sutradhar-alpha.vercel.app";

export const ChallengeQuestionSchema = z.object({
  q: z.string().min(1).max(260),
  opts: z.array(z.string().min(1).max(160)).min(2).max(5),
  ci: z.number().int().min(0).max(4),
  line: z.string().max(260).optional(),
});

export const ChallengePayloadSchema = z
  .object({
    v: z.literal(1),
    title: z.string().min(1).max(90),
    lang: z.string().min(2).max(20),
    qs: z.array(ChallengeQuestionSchema).min(1).max(3),
    name: z.string().max(20).optional(),
    score: z.number().int().min(0).max(3),
  })
  .refine((d) => d.score <= d.qs.length, {
    message: "Score cannot exceed number of questions.",
  })
  .refine((d) => d.qs.every((q) => q.ci < q.opts.length), {
    message: "Correct index out of range.",
  });

export type ChallengePayload = z.infer<typeof ChallengePayloadSchema>;
export type ChallengeQuestion = z.infer<typeof ChallengeQuestionSchema>;

function bytesToBase64Url(bytes: Uint8Array): string {
  let base64 = "";
  if (typeof Buffer !== "undefined") {
    base64 = Buffer.from(bytes).toString("base64");
  } else {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    base64 = btoa(bin);
  }
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4);
  if (typeof Buffer !== "undefined") {
    const buf = Buffer.from(padded, "base64");
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function compressUtf8(text: string): Promise<{ token: string; compressed: boolean }> {
  const raw = new TextEncoder().encode(text);
  if (typeof CompressionStream !== "undefined") {
    try {
      const cs = new CompressionStream("deflate-raw");
      const writer = cs.writable.getWriter();
      const [buf] = await Promise.all([
        new Response(cs.readable).arrayBuffer(),
        writer.write(raw).then(() => writer.close()),
      ]);
      const out = new Uint8Array(buf);
      if (out.byteLength < raw.byteLength) {
        return { token: `z.${bytesToBase64Url(out)}`, compressed: true };
      }
    } catch {
      // fall through to plain base64url
    }
  }
  return { token: `p.${bytesToBase64Url(raw)}`, compressed: false };
}

async function decompressToken(token: string): Promise<string> {
  if (!token || token.length < 3 || token.length > 4000) {
    throw new Error("Invalid challenge link length.");
  }
  if (token.startsWith("p.")) {
    const bytes = base64UrlToBytes(token.slice(2));
    return new TextDecoder().decode(bytes);
  }
  if (token.startsWith("z.")) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("This browser cannot open compressed challenge links.");
    }
    const bytes = base64UrlToBytes(token.slice(2));
    const ds = new DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    const readPromise = new Response(ds.readable).arrayBuffer();
    readPromise.catch(() => {});
    const writePromise = writer.write(new Uint8Array(bytes)).then(() => writer.close());
    writePromise.catch(() => {});
    const [buf] = await Promise.all([readPromise, writePromise]);
    return new TextDecoder().decode(buf);
  }
  throw new Error("Unsupported challenge link format.");
}

export async function encodeChallengeUrl(
  payload: ChallengePayload,
  origin = DEFAULT_CHALLENGE_ORIGIN
): Promise<{ url: string; droppedLines: boolean } | { error: string }> {
  const safeQs = (payload.qs || []).slice(0, 3).map((q) => ({
    q: String(q.q || "").trim().slice(0, 260),
    opts: (q.opts || []).slice(0, 5).map((o) => String(o || "").trim().slice(0, 160)),
    ci: q.ci,
    ...(q.line ? { line: String(q.line).trim().slice(0, 260) } : {}),
  }));
  const validated = ChallengePayloadSchema.safeParse({
    ...payload,
    title: String(payload.title || "Reading").trim().slice(0, 90),
    lang: String(payload.lang || "en-IN").trim().slice(0, 20),
    name: payload.name?.trim().slice(0, 20) || undefined,
    qs: safeQs,
    score: Math.min(Math.max(0, payload.score), safeQs.length),
  });
  if (!validated.success) {
    return { error: "Could not build challenge link from this quiz." };
  }

  const base = origin.replace(/\/$/, "");
  const full = await compressUtf8(JSON.stringify(validated.data));
  const fullUrl = `${base}/c#${full.token}`;
  if (fullUrl.length <= MAX_CHALLENGE_URL_LENGTH) {
    return { url: fullUrl, droppedLines: false };
  }

  // Drop page lines if the link exceeds 2,000 chars
  const strippedPayload: ChallengePayload = {
    ...validated.data,
    qs: validated.data.qs.map((q) => ({ q: q.q, opts: q.opts, ci: q.ci })),
  };
  const stripped = await compressUtf8(JSON.stringify(strippedPayload));
  const strippedUrl = `${base}/c#${stripped.token}`;
  if (strippedUrl.length <= MAX_CHALLENGE_URL_LENGTH) {
    return { url: strippedUrl, droppedLines: true };
  }

  return { error: "Quiz text is too long for a shareable challenge link." };
}

export async function decodeChallengeHash(
  rawHash: string
): Promise<{ ok: true; data: ChallengePayload } | { ok: false; error: string }> {
  try {
    const token = rawHash.replace(/^#/, "").trim();
    if (!token) {
      return { ok: false, error: "This challenge link is missing quiz data." };
    }
    const jsonText = await decompressToken(token);
    const parsed = JSON.parse(jsonText) as unknown;
    const result = ChallengePayloadSchema.safeParse(parsed);
    if (!result.success) {
      return { ok: false, error: "This challenge link looks damaged or incomplete." };
    }
    return { ok: true, data: result.data };
  } catch {
    return { ok: false, error: "Could not open this challenge link. Ask your friend to send it again." };
  }
}

export function findMatchingSampleIdByTitle(title: string): string | null {
  const norm = (title || "").trim().toLowerCase();
  if (!norm) return null;
  const hit = SAMPLE_INPUTS.find(
    (s) => s.title.trim().toLowerCase() === norm
  );
  return hit ? hit.id : null;
}
