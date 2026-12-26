import { NextResponse } from "next/server";
import {
  checkDemoPasscode,
  checkRateLimit,
  computePasscodeCookieToken,
  getClientIp,
  isAllowedOrigin,
  isPasscodeRequired,
  verifyPasscodeValue,
} from "@/lib/security";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const required = isPasscodeRequired();
  const unlocked = required ? checkDemoPasscode(request) : true;
  return NextResponse.json({ required, unlocked });
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const rl = await checkRateLimit({
    key: `unlock:${getClientIp(request)}`,
    limit: 10,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many attempts. Retry in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }
  if (!isPasscodeRequired()) {
    return NextResponse.json({ required: false, unlocked: true });
  }

  const body = (await request.json().catch(() => null)) as { passcode?: string } | null;
  const candidate = body?.passcode?.trim() || "";
  if (!candidate || !verifyPasscodeValue(candidate)) {
    return NextResponse.json(
      { error: "Invalid access passcode.", required: true, unlocked: false },
      { status: 401 }
    );
  }

  const res = NextResponse.json({ required: true, unlocked: true });
  const token = computePasscodeCookieToken(candidate);
  res.cookies.set("omni_passcode", token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 8, // 8 hours
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ unlocked: false });
  res.cookies.set("omni_passcode", "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
