import crypto from "node:crypto";

const RATE_LIMIT_MAX_BUCKETS = 500;

interface RateBucket {
  count: number;
  resetAt: number;
}

const globalForLimits = globalThis as unknown as {
  __omniRateLimits?: Map<string, RateBucket>;
};

const buckets = globalForLimits.__omniRateLimits ?? new Map<string, RateBucket>();
globalForLimits.__omniRateLimits = buckets;

export function getClientIp(request: Request, trustProxyHeaders = process.env.TRUST_PROXY_HEADERS === "true"): string {
  const cf = request.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf.slice(0, 64);
  if (trustProxyHeaders) {
    const xff = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (xff) return xff.slice(0, 64);
  }
  return "local";
}

function pruneBuckets(nowMs: number) {
  if (buckets.size < RATE_LIMIT_MAX_BUCKETS / 2) return;
  for (const [k, v] of buckets.entries()) {
    if (nowMs >= v.resetAt) buckets.delete(k);
  }
  if (buckets.size > RATE_LIMIT_MAX_BUCKETS) {
    const excess = buckets.size - RATE_LIMIT_MAX_BUCKETS;
    let removed = 0;
    for (const k of buckets.keys()) {
      buckets.delete(k);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const nowMs = params.nowMs ?? Date.now();
  pruneBuckets(nowMs);

  const existing = buckets.get(params.key);
  if (!existing || nowMs >= existing.resetAt) {
    buckets.set(params.key, { count: 1, resetAt: nowMs + params.windowMs });
    return { allowed: true, remaining: Math.max(params.limit - 1, 0), retryAfterSec: 0 };
  }

  if (existing.count >= params.limit) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000));
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(params.limit - existing.count, 0),
    retryAfterSec: 0,
  };
}

export function isAllowedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  // Non-browser CLI/server clients typically omit Origin
  if (!origin) return true;

  let originHost = "";
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }

  const host = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(",")[0]
    .trim()
    .toLowerCase();

  if (host && originHost === host) return true;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (appUrl) {
    try {
      if (originHost === new URL(appUrl).host.toLowerCase()) return true;
    } catch {
      // Ignore malformed env
    }
  }

  // Allow temporary public tunnel hosts matching the incoming Host header
  if (host && originHost === host) return true;

  return false;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export function isPasscodeRequired(passcodeEnv = process.env.DEMO_PASSCODE): boolean {
  return Boolean(passcodeEnv?.trim());
}

export function verifyPasscodeValue(
  candidate: string,
  passcodeEnv = process.env.DEMO_PASSCODE
): boolean {
  const expected = passcodeEnv?.trim();
  if (!expected) return true;
  if (!candidate) return false;
  return timingSafeEqualStr(candidate, expected);
}

/**
 * Optional shared passcode gate for temporary public tunnel testing.
 * Active whenever DEMO_PASSCODE is set in environment variables.
 */
export function checkDemoPasscode(request: Request, passcodeEnv = process.env.DEMO_PASSCODE): boolean {
  const expected = passcodeEnv?.trim();
  if (!expected) return true;

  const headerVal = request.headers.get("x-demo-passcode")?.trim();
  if (headerVal && timingSafeEqualStr(headerVal, expected)) return true;

  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader.match(/(?:^|;\s*)omni_passcode=([^;]+)/);
  if (match) {
    const decoded = decodeURIComponent(match[1]);
    if (timingSafeEqualStr(decoded, expected)) return true;
  }

  return false;
}

export const HOUR_MS = 60 * 60 * 1000;

export function getHourlyRateLimit(envName: string, fallback: number): number {
  const raw = Number(process.env[envName]);
  if (!Number.isFinite(raw) || raw < 1) return fallback;
  return Math.floor(raw);
}

function formatRetryWait(retryAfterSec: number): string {
  if (retryAfterSec >= 120) {
    return `${Math.ceil(retryAfterSec / 60)} minutes`;
  }
  return `${retryAfterSec} seconds`;
}

export function enforceRequestGuards(
  request: Request,
  options: { route: string; label?: string; limit: number; windowMs: number }
): Response | null {
  if (!isAllowedOrigin(request)) {
    return new Response(
      JSON.stringify({ error: "Cross-origin request blocked." }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  if (!checkDemoPasscode(request)) {
    return new Response(
      JSON.stringify({ error: "Demo passcode required." }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  const ip = getClientIp(request);
  const rl = checkRateLimit({
    key: `${options.route}:${ip}`,
    limit: options.limit,
    windowMs: options.windowMs,
  });
  if (!rl.allowed) {
    const label = options.label || options.route;
    return new Response(
      JSON.stringify({
        error: `Hourly limit reached for ${label} (${options.limit}/hour). Try again in ${formatRetryWait(rl.retryAfterSec)}, or pick a pre-cached sample to keep exploring without using API quota.`,
      }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(rl.retryAfterSec),
        },
      }
    );
  }

  return null;
}

/**
 * Verifies real binary file signatures (magic bytes) rather than trusting
 * client-declared MIME type or filename extension.
 */
export function validateFileMagicBytes(bytes: Uint8Array): "png" | "jpeg" | "webp" | "pdf" | null {
  if (bytes.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png";
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpeg";
  }

  // WebP: "RIFF" ???? "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }

  // PDF: "%PDF-"
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "pdf";
  }

  return null;
}

export function isValidOpaqueSessionId(value: unknown): value is string {
  return typeof value === "string" && /^sess_[a-f0-9]{32}$/.test(value);
}
