import { startsWithOffPagePrefix } from "./ui-strings.ts";

/**
 * Pure verification helpers for U2 "Page says" grounding badge.
 * Every quote returned by the model MUST pass normalized substring verification
 * against the real page text; unverified/fake quotes are dropped silently.
 */

export interface VerifiedClaim {
  claim: string;
  supported: boolean;
  /** Verified verbatim substring from pageText, or empty string if dropped/unsupported. */
  quote: string;
}

export interface PageSaysResult {
  offPage: boolean;
  claims: VerifiedClaim[];
  supportedCount: number;
  unsupportedCount: number;
  cached?: boolean;
}

export const PAGE_SAYS_CACHE_TTL_SEC = 7 * 24 * 60 * 60;
export const OFF_PAGE_PREFIX = "The page doesn't say this.";

export function normalizeForPageMatch(text: string): string {
  return (text || "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\u2018\u2019\u201C\u201D'"`।]/g, "")
    .replace(/[^\p{L}\p{N}\p{M}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Checks whether `candidateQuote` actually exists inside `pageText` after
 * normalization. Returns the trimmed quote if verified, else `""`.
 */
export function verifyQuoteOnPage(candidateQuote: string, pageText: string): string {
  const cleanQ = (candidateQuote || "").replace(/^["'“”]+|["'“”]+$/g, "").trim();
  if (!cleanQ || !pageText) return "";

  const normQ = normalizeForPageMatch(cleanQ);
  const normPage = normalizeForPageMatch(pageText);
  if (normQ.length < 8 || !normPage.includes(normQ)) {
    return "";
  }
  return cleanQ.slice(0, 240);
}

/**
 * Filters raw model claims so NO fabricated quote can ever reach the UI.
 * Any claim whose quote fails substring verification is downgraded to
 * `supported: false` with `quote: ""`.
 */
export function verifyPageSaysClaims(
  rawClaims: unknown,
  pageText: string,
  answerText = ""
): PageSaysResult {
  const offPage =
    answerText.trim().toLowerCase().startsWith(OFF_PAGE_PREFIX.toLowerCase()) ||
    startsWithOffPagePrefix(answerText);
  // For off-page answers, return NO unrelated quotes at all.
  if (offPage) {
    return {
      offPage: true,
      claims: [],
      supportedCount: 0,
      unsupportedCount: 0,
    };
  }
  const list = Array.isArray(rawClaims) ? rawClaims.slice(0, 6) : [];
  const claims: VerifiedClaim[] = [];

  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const obj = item as { claim?: unknown; supported?: unknown; quote?: unknown };
    const claim = String(obj.claim || "").trim();
    if (!claim) continue;

    const rawQuote = String(obj.quote || "").trim();
    const verifiedQuote = verifyQuoteOnPage(rawQuote, pageText);
    const supported = Boolean(obj.supported) && verifiedQuote.length > 0;

    claims.push({
      claim: claim.slice(0, 200),
      supported,
      quote: supported ? verifiedQuote : "",
    });
  }

  const supportedCount = claims.filter((c) => c.supported).length;
  const unsupportedCount = claims.filter((c) => !c.supported).length;

  return {
    offPage: offPage || (claims.length > 0 && supportedCount === 0),
    claims,
    supportedCount,
    unsupportedCount,
  };
}

/**
 * Deterministic answer hash key for caching Page Says checks (FNV-1a 32-bit + length).
 */
export function buildPageSaysCacheKey(answerText: string, sourceHash: string): string {
  const clean = `${sourceHash.slice(0, 24)}:${answerText.trim().replace(/\s+/g, " ")}`;
  let h = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `omni:psays:${(h >>> 0).toString(16)}:${clean.length}`;
}
