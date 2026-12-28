import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  checkDemoPasscode,
  consumeNamedDailyCap,
  getClientIp,
  isAllowedOrigin,
} from "@/lib/security";
import {
  getVoiceAgentDailyCap,
  getVoiceAgentServerConfig,
  isAllowedVoiceAgentProxyPath,
  VOICE_AGENT_BASE_URL,
  VOICE_AGENT_PER_IP_DAILY_CAP,
} from "@/lib/voice-agent";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Secure server-side proxy for Sarvam Voice Agents Web SDK (`@sarvam/voice-agents-sdk/browser`).
 * Only forwards `GET orgs/<org>/workspaces/<ws>/apps/<app>/url` to obtain a signed WebSocket URL,
 * injecting `X-API-Key` server-side so the key never reaches the browser.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const correlationId = crypto.randomUUID().slice(0, 8);
  const cfg = getVoiceAgentServerConfig();
  if (!cfg) {
    return NextResponse.json(
      { error: "Reading Buddy is not configured.", correlationId },
      { status: 404 }
    );
  }

  if (!isAllowedOrigin(request)) {
    return NextResponse.json(
      { error: "Cross-origin request blocked.", correlationId },
      { status: 403 }
    );
  }

  if (!checkDemoPasscode(request)) {
    return NextResponse.json(
      { error: "Demo access passcode required.", correlationId },
      { status: 401 }
    );
  }

  const { path } = await context.params;
  if (!Array.isArray(path) || !isAllowedVoiceAgentProxyPath(path, cfg.orgId, cfg.workspaceId, cfg.appId)) {
    return NextResponse.json(
      { error: "Voice agent path not allowed.", correlationId },
      { status: 403 }
    );
  }

  const ip = getClientIp(request);
  const ipCap = await consumeNamedDailyCap({
    namespace: "voice-agent-ip",
    scopeKey: ip,
    cap: VOICE_AGENT_PER_IP_DAILY_CAP,
    scope: "ip",
  });
  if (!ipCap.allowed) {
    return NextResponse.json(
      {
        error: "Reading Buddy is resting today. Try Page Talk.",
        limitReached: true,
        correlationId,
      },
      { status: 429 }
    );
  }

  const globalCap = await consumeNamedDailyCap({
    namespace: "voice-agent-global",
    scopeKey: "global",
    cap: getVoiceAgentDailyCap(),
    scope: "global",
  });
  if (!globalCap.allowed) {
    return NextResponse.json(
      {
        error: "Reading Buddy is resting today. Try Page Talk.",
        limitReached: true,
        correlationId,
      },
      { status: 429 }
    );
  }

  const incomingUrl = new URL(request.url);
  const targetUrl = new URL(
    `${VOICE_AGENT_BASE_URL}orgs/${encodeURIComponent(cfg.orgId)}/workspaces/${encodeURIComponent(cfg.workspaceId)}/apps/${encodeURIComponent(cfg.appId)}/url`
  );
  const interactionType = incomingUrl.searchParams.get("interaction_type");
  if (interactionType === "call") {
    targetUrl.searchParams.set("interaction_type", "call");
  }
  const version = incomingUrl.searchParams.get("version");
  if (version && /^\d+$/.test(version)) {
    targetUrl.searchParams.set("version", version);
  }

  try {
    const res = await fetch(targetUrl.toString(), {
      method: "GET",
      headers: {
        // SDK `socket-manager.js` authenticates with X-API-Key
        "X-API-Key": cfg.apiKey,
      },
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("[voice-agent]", correlationId, "HTTP", res.status);
      return NextResponse.json(
        { error: "Reading Buddy could not connect right now. Try Page Talk.", correlationId },
        { status: 502 }
      );
    }

    const data = (await res.json()) as { url?: string; reference_id?: string };
    if (!data?.url || !data?.reference_id) {
      console.error("[voice-agent]", correlationId, "Invalid signed URL payload");
      return NextResponse.json(
        { error: "Reading Buddy returned an incomplete session response.", correlationId },
        { status: 502 }
      );
    }

    // Never log signed URLs or API keys
    return NextResponse.json(
      { url: data.url, reference_id: data.reference_id },
      { headers: { "x-correlation-id": correlationId, "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[voice-agent]", correlationId, err);
    return NextResponse.json(
      { error: "Reading Buddy could not connect right now. Try Page Talk.", correlationId },
      { status: 502 }
    );
  }
}
