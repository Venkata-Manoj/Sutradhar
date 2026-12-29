import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  isValidListenSourceId,
  LISTEN_SAVE_PER_IP_DAILY_CAP,
  LISTEN_TTL_SEC,
  MAX_LISTEN_TEXT_CHARS,
  normalizeListenSourceKind,
  sanitizeListenText,
} from "@/lib/listen-mode";
import {
  ListenStorePersistenceError,
  loadListenSourceAsync,
  saveListenSourceAsync,
} from "@/lib/listen-store";
import {
  checkDemoPasscode,
  consumeNamedDailyCap,
  getClientIp,
  isAllowedOrigin,
} from "@/lib/security";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(request: Request) {
  const correlationId = crypto.randomUUID().slice(0, 8);
  const url = new URL(request.url);
  const sourceId = url.searchParams.get("s")?.trim();
  if (!isValidListenSourceId(sourceId)) {
    return NextResponse.json(
      { ok: false, expired: true, error: "Invalid listening link.", correlationId },
      { status: 404 }
    );
  }
  const found = await loadListenSourceAsync(sourceId);
  if (!found) {
    return NextResponse.json(
      {
        ok: false,
        expired: true,
        error: "This listening link has expired. Ask your helper to make a new one.",
        correlationId,
      },
      { status: 404 }
    );
  }
  return NextResponse.json(
    {
      ok: true,
      sourceId: found.sourceId,
      title: found.title,
      text: found.text,
      sourceKind: normalizeListenSourceKind(found.sourceKind, Boolean(found.isSample)),
      isSample: Boolean(found.isSample),
      updatedAt: found.updatedAt,
    },
    { headers: { "Cache-Control": "no-store", "x-correlation-id": correlationId } }
  );
}

export async function POST(request: Request) {
  const correlationId = crypto.randomUUID().slice(0, 8);
  if (!isAllowedOrigin(request)) {
    return NextResponse.json(
      { error: "Cross-origin or missing-origin request blocked.", correlationId },
      { status: 403 }
    );
  }
  if (!checkDemoPasscode(request)) {
    return NextResponse.json(
      { error: "Demo passcode required.", correlationId },
      { status: 401 }
    );
  }

  const ip = getClientIp(request);
  const cap = await consumeNamedDailyCap({
    namespace: "listen-save-ip",
    scopeKey: ip,
    cap: LISTEN_SAVE_PER_IP_DAILY_CAP,
    scope: "ip",
  });
  if (!cap.allowed) {
    return NextResponse.json(
      {
        error: `Daily limit of ${LISTEN_SAVE_PER_IP_DAILY_CAP} listening links reached. Try again tomorrow.`,
        correlationId,
      },
      { status: 429 }
    );
  }

  try {
    const body = (await request.json()) as {
      sourceId?: string;
      title?: string;
      text?: string;
      sourceKind?: string;
    };
    const rawSourceId = (body.sourceId || "").trim();
    if (!isValidListenSourceId(rawSourceId)) {
      return NextResponse.json(
        { error: "Load a valid page or story first.", correlationId },
        { status: 400 }
      );
    }
    const cleanText = sanitizeListenText(body.text || "");
    if (!cleanText) {
      return NextResponse.json(
        { error: "Add readable text before making a listening link.", correlationId },
        { status: 400 }
      );
    }
    if ((body.text || "").length > MAX_LISTEN_TEXT_CHARS + 500) {
      return NextResponse.json(
        { error: `Text is too long. Keep it under ${MAX_LISTEN_TEXT_CHARS} characters.`, correlationId },
        { status: 400 }
      );
    }

    const saved = await saveListenSourceAsync({
      sourceId: rawSourceId,
      title: body.title || "Reading page",
      text: cleanText,
      sourceKind: normalizeListenSourceKind(body.sourceKind, rawSourceId.startsWith("sample_")),
    });
    return NextResponse.json(
      {
        ok: true,
        sourceId: saved.sourceId,
        title: saved.title,
        sourceKind: saved.sourceKind,
        textLength: saved.text.length,
        expiresInDays: Math.floor(LISTEN_TTL_SEC / 86400),
      },
      { headers: { "x-correlation-id": correlationId } }
    );
  } catch (err) {
    if (err instanceof ListenStorePersistenceError) {
      console.error("[listen-source]", correlationId, "redis_write_failed");
      return NextResponse.json(
        {
          error: "Could not save the listening link right now. Please try again.",
          correlationId,
        },
        { status: 503, headers: { "x-correlation-id": correlationId } }
      );
    }
    const errName = err instanceof Error ? err.name : "UnknownError";
    console.error("[listen-source]", correlationId, errName);
    return NextResponse.json(
      { error: "Could not save the listening link right now.", correlationId },
      { status: 500 }
    );
  }
}
