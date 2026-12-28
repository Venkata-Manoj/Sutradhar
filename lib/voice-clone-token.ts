/**
 * Server-only HMAC signing for Family Card text passed to `POST /api/voice-clone`.
 * Derives the signing key from `SARVAM_API_KEY` via HKDF ("sutradhar-card-v1"),
 * so no extra environment variable is required and no key ever reaches the client.
 */
import crypto from "node:crypto";

export const CARD_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes
const HKDF_INFO = "sutradhar-card-v1";

function deriveCardSigningKey(secret?: string): Buffer {
  const raw = (secret ?? process.env.SARVAM_API_KEY ?? "").trim();
  if (!raw) {
    throw new Error("Missing SARVAM_API_KEY for card signing.");
  }
  const derived = crypto.hkdfSync("sha256", raw, "", HKDF_INFO, 32);
  return Buffer.from(derived);
}

function buildCanonicalPayload(params: {
  cardText: string;
  sourceHash: string;
  language: string;
  expiry: number;
}): string {
  return JSON.stringify([
    params.cardText,
    params.sourceHash,
    params.language,
    params.expiry,
  ]);
}

export function signFamilyCardToken(
  params: {
    cardText: string;
    sourceHash: string;
    language: string;
    nowMs?: number;
    ttlMs?: number;
  },
  secret?: string
): { cardText: string; cardToken: string; cardExpiry: number } {
  const cardExpiry = (params.nowMs ?? Date.now()) + (params.ttlMs ?? CARD_TOKEN_TTL_MS);
  const key = deriveCardSigningKey(secret);
  const payload = buildCanonicalPayload({
    cardText: params.cardText,
    sourceHash: params.sourceHash || "none",
    language: params.language,
    expiry: cardExpiry,
  });
  const cardToken = crypto.createHmac("sha256", key).update(payload, "utf8").digest("hex");
  return { cardText: params.cardText, cardToken, cardExpiry };
}

export function verifyFamilyCardToken(
  params: {
    cardText: string;
    sourceHash: string;
    language: string;
    cardToken: string;
    cardExpiry: number;
    nowMs?: number;
  },
  secret?: string
): { ok: true } | { ok: false; reason: "missing" | "expired" | "invalid" } {
  if (!params.cardText || !params.cardToken || !Number.isFinite(params.cardExpiry)) {
    return { ok: false, reason: "missing" };
  }
  const nowMs = params.nowMs ?? Date.now();
  if (nowMs > params.cardExpiry) {
    return { ok: false, reason: "expired" };
  }
  if (!/^[a-f0-9]{64}$/i.test(params.cardToken)) {
    return { ok: false, reason: "invalid" };
  }

  try {
    const key = deriveCardSigningKey(secret);
    const payload = buildCanonicalPayload({
      cardText: params.cardText,
      sourceHash: params.sourceHash || "none",
      language: params.language,
      expiry: params.cardExpiry,
    });
    const expectedHex = crypto.createHmac("sha256", key).update(payload, "utf8").digest("hex");
    const a = Buffer.from(expectedHex, "hex");
    const b = Buffer.from(params.cardToken, "hex");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false, reason: "invalid" };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}
