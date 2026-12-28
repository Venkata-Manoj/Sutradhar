import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  checkDemoPasscode,
  consumeDailySarvamCap,
  consumeNamedDailyCap,
  DailyCapExceededError,
  getClientIp,
  getDailySarvamCallCap,
  isAllowedOrigin,
} from "@/lib/security";
import {
  resolveVoiceCloneLanguageCode,
  validateVoiceCloneInput,
  VOICE_CLONE_PER_IP_DAILY_CAP,
  VOICE_CLONE_PRODUCT_LABEL,
} from "@/lib/voice-clone";
import { verifyFamilyCardToken } from "@/lib/voice-clone-token";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Instant one-shot voice cloning proxy (`POST https://api.sarvam.ai/voices/clone`).
 * Uses the Content Studio voice library model with `ref_audio` directly so no voice
 * is ever saved on Sarvam (`/voices/create` is never called). Reference clips and
 * generated audio stay strictly in memory and are never logged, cached, or written to disk.
 */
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
      { error: "Demo access passcode required.", correlationId },
      { status: 401 }
    );
  }

  try {
    const formData = await request.formData();
    const consent = formData.get("consent") === "true";
    const cardText = String(formData.get("cardText") || "").trim();
    const cardToken = String(formData.get("cardToken") || "").trim();
    const cardExpiry = Number(formData.get("cardExpiry") || "0");
    const sourceHash = String(formData.get("sourceHash") || "none").trim();
    const cardLanguage = String(formData.get("languageId") || "").trim();
    const langRaw = String(formData.get("languageCode") || "").trim();
    const file = formData.get("ref_audio");

    const tokenCheck = verifyFamilyCardToken({
      cardText,
      sourceHash,
      language: cardLanguage,
      cardToken,
      cardExpiry,
    });
    if (!tokenCheck.ok) {
      return NextResponse.json(
        { error: "This card changed. Make the card again.", correlationId },
        { status: 403 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please record a WAV voice clip (8 to 15 seconds).", correlationId },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const check = validateVoiceCloneInput({ consent, text: cardText, bytes });
    if (!check.ok) {
      return NextResponse.json(
        {
          error: check.error || "Invalid voice clip.",
          noSpeech: Boolean(check.noSpeech),
          correlationId,
        },
        { status: 400 }
      );
    }

    const ip = getClientIp(request);
    const ipLimit = await consumeNamedDailyCap({
      namespace: "voice-clone-ip",
      scopeKey: ip,
      cap: VOICE_CLONE_PER_IP_DAILY_CAP,
      scope: "ip",
    });
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          error: "Daily family voice limit (3/day) reached. Try again tomorrow or use Bulbul audio.",
          correlationId,
        },
        { status: 429 }
      );
    }

    await consumeDailySarvamCap(getDailySarvamCallCap(), new Date(), {
      hasReservedAccess: checkDemoPasscode(request),
    });

    const apiKey = process.env.SARVAM_API_KEY?.trim();
    const base = (process.env.SARVAM_BASE_URL?.trim() || "https://api.sarvam.ai").replace(/\/$/, "");
    if (!apiKey) {
      return NextResponse.json(
        { error: "Voice cloning is not configured.", correlationId },
        { status: 500 }
      );
    }

    const outForm = new FormData();
    outForm.append("ref_audio", new Blob([bytes], { type: "audio/wav" }), "family-clip.wav");
    outForm.append("text", cardText);
    const languageCode = resolveVoiceCloneLanguageCode(langRaw);
    if (languageCode) {
      outForm.append("language_code", languageCode);
    }
    outForm.append("output_audio_codec", "wav");
    outForm.append("denoise", "true");

    const start = Date.now();
    const res = await fetch(`${base}/voices/clone`, {
      method: "POST",
      headers: { "api-subscription-key": apiKey },
      body: outForm,
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("[voice-clone]", correlationId, "HTTP", res.status);
      return NextResponse.json(
        { error: "Could not read in your voice right now. Try regular audio.", correlationId },
        { status: 502 }
      );
    }

    const data = (await res.json()) as { audio_b64?: string; audio?: string };
    const audioBase64 = data.audio_b64 || data.audio || "";
    if (!audioBase64) {
      return NextResponse.json(
        { error: "Voice clone returned empty audio.", correlationId },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        audioBase64,
        mimeType: "audio/wav",
        latencyMs: Date.now() - start,
        product: VOICE_CLONE_PRODUCT_LABEL,
      },
      { headers: { "x-correlation-id": correlationId, "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (err instanceof DailyCapExceededError) {
      return NextResponse.json(
        { error: err.message, dailyCapReached: true, correlationId },
        { status: 429 }
      );
    }
    console.error("[voice-clone]", correlationId, err);
    return NextResponse.json(
      { error: "Could not read in your voice right now.", correlationId },
      { status: 500 }
    );
  }
}
