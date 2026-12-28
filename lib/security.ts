import crypto from "node:crypto";

const RATE_LIMIT_MAX_BUCKETS = 500;

interface RateBucket {
  count: number;
  resetAt: number;
}

const globalForLimits = globalThis as unknown as {
  __omniRateLimits?: Map<string, RateBucket>;
  __sutradharDailyCap?: Map<string, number>;
  __sutradharPerIpDailyCap?: Map<string, number>;
};

const buckets = globalForLimits.__omniRateLimits ?? new Map<string, RateBucket>();
globalForLimits.__omniRateLimits = buckets;

const dailyFallbackCounts = globalForLimits.__sutradharDailyCap ?? new Map<string, number>();
globalForLimits.__sutradharDailyCap = dailyFallbackCounts;

const perIpDailyFallbackCounts =
  globalForLimits.__sutradharPerIpDailyCap ?? new Map<string, number>();
globalForLimits.__sutradharPerIpDailyCap = perIpDailyFallbackCounts;

export class DailyCapExceededError extends Error {
  status = 429;
  cap: number;
  dayKey: string;
  constructor(cap: number, dayKey: string, scope: "global" | "ip" = "global") {
    super(
      scope === "ip"
        ? "Your daily limit is reached, samples still work."
        : "Daily demo limit reached, samples still work."
    );
    this.name = "DailyCapExceededError";
    this.cap = cap;
    this.dayKey = dayKey;
  }
}

function getUpstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

async function upstashPipeline(commands: Array<Array<string | number>>): Promise<unknown[] | null> {
  const cfg = getUpstashConfig();
  if (!cfg) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ result?: unknown; error?: string }>;
    return data.map((d) => d.result);
  } catch (err) {
    console.warn(
      "[security] Upstash Redis unavailable, falling back to memory:",
      err instanceof Error ? err.message : err
    );
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resolves the trusted client IP:
 * - On Vercel: ONLY x-vercel-forwarded-for, then x-real-ip (ignores spoofable cf-connecting-ip).
 * - Outside Vercel: reads cf-connecting-ip ONLY when TRUST_CF_HEADER=true (for local tunnels).
 * - Reads x-forwarded-for ONLY when TRUST_PROXY_HEADERS=true.
 */
export function getClientIp(
  request: Request,
  options?:
    | { trustProxyHeaders?: boolean; trustCfHeader?: boolean; isVercel?: boolean }
    | boolean
): string {
  const trustProxyHeaders =
    typeof options === "boolean"
      ? options
      : (options?.trustProxyHeaders ?? process.env.TRUST_PROXY_HEADERS === "true");
  const isVercel =
    typeof options === "object" && options?.isVercel !== undefined
      ? options.isVercel
      : Boolean(process.env.VERCEL);
  const trustCfHeader =
    typeof options === "object" && options?.trustCfHeader !== undefined
      ? options.trustCfHeader
      : !isVercel && process.env.TRUST_CF_HEADER === "true";

  // On Vercel, trust ONLY Vercel's edge headers (never cf-connecting-ip)
  if (isVercel) {
    const vercelForwarded = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
    if (vercelForwarded) return vercelForwarded.slice(0, 64);

    const realIp = request.headers.get("x-real-ip")?.trim();
    if (realIp) return realIp.slice(0, 64);

    return "anon";
  }

  // Local Cloudflare tunnels only when explicitly enabled
  if (trustCfHeader) {
    const cf = request.headers.get("cf-connecting-ip")?.trim();
    if (cf) return cf.slice(0, 64);
  }

  if (trustProxyHeaders) {
    const xff = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (xff) return xff.slice(0, 64);
  }

  return "anon";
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

function checkRateLimitMemory(params: {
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

/**
 * Durable fixed-window rate limiter (Upstash Redis REST with in-memory fallback).
 */
export async function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}): Promise<{ allowed: boolean; remaining: number; retryAfterSec: number }> {
  const windowSec = Math.max(1, Math.ceil(params.windowMs / 1000));
  const nowMs = params.nowMs ?? Date.now();
  const bucketIdx = Math.floor(nowMs / params.windowMs);
  const redisKey = `sutradhar:rl:${params.key}:${bucketIdx}`;

  if (params.nowMs === undefined && getUpstashConfig()) {
    const res = await upstashPipeline([
      ["INCR", redisKey],
      ["EXPIRE", redisKey, windowSec + 5],
    ]);
    if (res && typeof res[0] === "number") {
      const count = res[0];
      const windowEndMs = (bucketIdx + 1) * params.windowMs;
      const retryAfterSec = Math.max(1, Math.ceil((windowEndMs - nowMs) / 1000));
      if (count > params.limit) {
        return { allowed: false, remaining: 0, retryAfterSec };
      }
      return {
        allowed: true,
        remaining: Math.max(params.limit - count, 0),
        retryAfterSec: 0,
      };
    }
  }

  return checkRateLimitMemory(params);
}

export function getIstDateKey(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function getDailySarvamCallCap(): number {
  const raw = Number(process.env.DAILY_SARVAM_CALL_CAP);
  if (!Number.isFinite(raw) || raw < 1) return 400;
  return Math.floor(raw);
}

export function getPerIpDailySarvamCallCap(): number {
  const raw = Number(process.env.PER_IP_DAILY_SARVAM_CALL_CAP);
  if (!Number.isFinite(raw) || raw < 1) return 60;
  return Math.floor(raw);
}

export function getReservedGlobalCapSlicePct(): number {
  const raw = Number(process.env.GLOBAL_CAP_RESERVED_PCT);
  if (!Number.isFinite(raw) || raw < 0 || raw > 90) return 20;
  return Math.floor(raw);
}

/**
 * Computes the effective global cap for a request:
 * - Requests with a valid judge/demo passcode cookie can use 100% of the cap.
 * - Public requests stop at (100 - reservedPct)% so a reserved slice stays open for judges.
 */
export function getEffectiveGlobalCap(
  totalCap: number,
  hasValidPasscodeCookie: boolean,
  reservedPct = getReservedGlobalCapSlicePct()
): number {
  if (hasValidPasscodeCookie) return totalCap;
  return Math.max(1, Math.floor(totalCap * (1 - reservedPct / 100)));
}

export async function consumePerIpDailyCap(
  ip: string,
  cap = getPerIpDailySarvamCallCap(),
  now = new Date()
): Promise<{ count: number; cap: number; dayKey: string }> {
  const dayKey = getIstDateKey(now);
  const safeIp = (ip || "anon").slice(0, 64);
  const redisKey = `sutradhar:daily:ip:${dayKey}:${safeIp}`;
  const memKey = `${dayKey}:${safeIp}`;

  if (getUpstashConfig()) {
    const res = await upstashPipeline([
      ["INCR", redisKey],
      ["EXPIRE", redisKey, 26 * 60 * 60],
    ]);
    if (res && typeof res[0] === "number") {
      const count = res[0];
      if (count > cap) {
        throw new DailyCapExceededError(cap, dayKey, "ip");
      }
      return { count, cap, dayKey };
    }
  }

  const next = (perIpDailyFallbackCounts.get(memKey) ?? 0) + 1;
  perIpDailyFallbackCounts.set(memKey, next);
  if (perIpDailyFallbackCounts.size > 1000) {
    for (const k of perIpDailyFallbackCounts.keys()) {
      if (!k.startsWith(`${dayKey}:`)) perIpDailyFallbackCounts.delete(k);
    }
  }
  if (next > cap) {
    throw new DailyCapExceededError(cap, dayKey, "ip");
  }
  return { count: next, cap, dayKey };
}

/**
 * Counts every outbound Sarvam API call per IST day (Asia/Kolkata).
 * Throws DailyCapExceededError when effective cap is exceeded.
 */
export async function consumeDailySarvamCap(
  cap = getDailySarvamCallCap(),
  now = new Date(),
  options: { hasReservedAccess?: boolean; reservedPct?: number } = {}
): Promise<{ count: number; cap: number; dayKey: string }> {
  const dayKey = getIstDateKey(now);
  const effectiveCap = getEffectiveGlobalCap(
    cap,
    Boolean(options.hasReservedAccess),
    options.reservedPct ?? getReservedGlobalCapSlicePct()
  );
  const redisKey = `sutradhar:daily:${dayKey}`;

  if (getUpstashConfig()) {
    const res = await upstashPipeline([
      ["INCR", redisKey],
      ["EXPIRE", redisKey, 26 * 60 * 60],
    ]);
    if (res && typeof res[0] === "number") {
      const count = res[0];
      if (count > effectiveCap) {
        throw new DailyCapExceededError(effectiveCap, dayKey, "global");
      }
      return { count, cap: effectiveCap, dayKey };
    }
  }

  const next = (dailyFallbackCounts.get(dayKey) ?? 0) + 1;
  dailyFallbackCounts.set(dayKey, next);
  if (dailyFallbackCounts.size > 5) {
    for (const k of dailyFallbackCounts.keys()) {
      if (k !== dayKey) dailyFallbackCounts.delete(k);
    }
  }
  if (next > effectiveCap) {
    throw new DailyCapExceededError(effectiveCap, dayKey, "global");
  }
  return { count: next, cap: effectiveCap, dayKey };
}

/**
 * Counts a named feature quota (e.g. voice-agent calls or voice-clone clips)
 * per IST day in Upstash Redis with an in-memory fallback.
 */
export async function consumeNamedDailyCap(params: {
  namespace: string;
  scopeKey: string;
  cap: number;
  scope: "global" | "ip";
  now?: Date;
}): Promise<{ allowed: boolean; count: number; cap: number; dayKey: string }> {
  const dayKey = getIstDateKey(params.now ?? new Date());
  const safeNs = params.namespace.replace(/[^a-z0-9_-]/gi, "").slice(0, 32) || "feat";
  const safeKey = params.scopeKey.slice(0, 64) || "global";
  const redisKey = `sutradhar:named:${safeNs}:${dayKey}:${safeKey}`;
  const memKey = `${safeNs}:${dayKey}:${safeKey}`;

  if (getUpstashConfig()) {
    const res = await upstashPipeline([
      ["INCR", redisKey],
      ["EXPIRE", redisKey, 26 * 60 * 60],
    ]);
    if (res && typeof res[0] === "number") {
      const count = res[0];
      return { allowed: count <= params.cap, count, cap: params.cap, dayKey };
    }
  }

  const next = (perIpDailyFallbackCounts.get(memKey) ?? 0) + 1;
  perIpDailyFallbackCounts.set(memKey, next);
  return { allowed: next <= params.cap, count: next, cap: params.cap, dayKey };
}

/**
 * Refunds a previously incremented named daily counter when an upstream call fails,
 * so broken connections do not burn the user's daily quota.
 */
export async function refundNamedDailyCap(params: {
  namespace: string;
  scopeKey: string;
  now?: Date;
}): Promise<void> {
  const dayKey = getIstDateKey(params.now ?? new Date());
  const safeNs = params.namespace.replace(/[^a-z0-9_-]/gi, "").slice(0, 32) || "feat";
  const safeKey = params.scopeKey.slice(0, 64) || "global";
  const redisKey = `sutradhar:named:${safeNs}:${dayKey}:${safeKey}`;
  const memKey = `${safeNs}:${dayKey}:${safeKey}`;

  if (getUpstashConfig()) {
    const res = await upstashPipeline([["DECR", redisKey]]);
    if (res && typeof res[0] === "number") {
      if (res[0] < 0) await upstashPipeline([["SET", redisKey, 0]]);
      return;
    }
  }

  const cur = perIpDailyFallbackCounts.get(memKey) ?? 0;
  perIpDailyFallbackCounts.set(memKey, Math.max(0, cur - 1));
}

/**
 * Strict same-origin guard:
 * For POST/PUT/DELETE/PATCH, requires an Origin header matching the request host
 * or NEXT_PUBLIC_SITE_URL / NEXT_PUBLIC_APP_URL.
 * Sec-Fetch-Site alone is NOT accepted because non-browser scripts can spoof it.
 */
export function isAllowedOrigin(request: Request): boolean {
  const method = request.method.toUpperCase();
  const isStateChanging =
    method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE";

  const origin = request.headers.get("origin");

  if (!origin) {
    return !isStateChanging;
  }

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

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (siteUrl) {
    try {
      if (originHost === new URL(siteUrl).host.toLowerCase()) return true;
    } catch {
      // Ignore malformed env
    }
  }

  return false;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

/**
 * Computes the HMAC-SHA256 cookie token so the raw DEMO_PASSCODE is NEVER
 * stored in the browser cookie.
 */
export function computePasscodeCookieToken(
  passcodeEnv = process.env.DEMO_PASSCODE,
  secretEnv = process.env.PASSCODE_HMAC_SECRET || process.env.SESSION_SECRET
): string {
  const expected = passcodeEnv?.trim() || "";
  if (!expected) return "";
  const signingSecret =
    secretEnv?.trim() ||
    crypto.createHash("sha256").update(`sutradhar-hmac-key:${expected}`).digest("hex");
  return crypto
    .createHmac("sha256", signingSecret)
    .update(`sutradhar-passcode-v1:${expected}`)
    .digest("hex");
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

export function hasValidPasscodeCookie(
  request: Request,
  passcodeEnv = process.env.DEMO_PASSCODE
): boolean {
  const expected = passcodeEnv?.trim();
  if (!expected) return false;
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader.match(/(?:^|;\s*)omni_passcode=([^;]+)/);
  if (!match) return false;
  const decoded = decodeURIComponent(match[1]);
  const expectedToken = computePasscodeCookieToken(expected);
  return Boolean(expectedToken && timingSafeEqualStr(decoded, expectedToken));
}

export function checkDemoPasscode(
  request: Request,
  passcodeEnv = process.env.DEMO_PASSCODE
): boolean {
  const expected = passcodeEnv?.trim();
  if (!expected) return true;

  const headerVal = request.headers.get("x-demo-passcode")?.trim();
  if (headerVal && timingSafeEqualStr(headerVal, expected)) return true;

  if (hasValidPasscodeCookie(request, expected)) return true;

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

export async function enforceRequestGuards(
  request: Request,
  options: { route: string; label?: string; limit: number; windowMs: number }
): Promise<Response | null> {
  if (!isAllowedOrigin(request)) {
    return new Response(
      JSON.stringify({ error: "Cross-origin or missing-origin request blocked." }),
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
  const rl = await checkRateLimit({
    key: `${options.route}:${ip}`,
    limit: options.limit,
    windowMs: options.windowMs,
  });
  if (!rl.allowed) {
    const label = options.label || options.route;
    return new Response(
      JSON.stringify({
        error: `Hourly limit reached for ${label}. Try again in ${formatRetryWait(rl.retryAfterSec)}, or try a pre-cached sample.`,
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

  try {
    await consumePerIpDailyCap(ip);
  } catch (err) {
    if (err instanceof DailyCapExceededError) {
      return new Response(
        JSON.stringify({ error: err.message, dailyCapReached: true }),
        { status: 429, headers: { "Content-Type": "application/json" } }
      );
    }
  }

  return null;
}

export function validateFileMagicBytes(bytes: Uint8Array): "png" | "jpeg" | "webp" | "pdf" | null {
  if (bytes.length < 12) return null;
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
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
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
