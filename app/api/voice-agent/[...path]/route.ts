import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  checkDemoPasscode,
  consumeNamedDailyCap,
  getClientIp,
  isAllowedOrigin,
  refundNamedDailyCap,
} from "@/lib/security";
import {
  classifyVoiceAgentFailureReason,
  friendlyVoiceAgentReason,
  getVoiceAgentDailyCap,
  getVoiceAgentServerConfig,
  isAllowedVoiceAgentProxyPath,
  isReadingBuddyFeatureEnabled,
  VOICE_AGENT_BASE_URL,
  VOICE_AGENT_PER_IP_DAILY_CAP,
} from "@/lib/voice-agent";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Secure server-side proxy for Sarvam Voice Agents Web SDK (`@sarvam/voice-agents-sdk/browser`).
 * Verified against SDK `dist/modules/socket-manager.js getSignedUrl()`:
 * - Base URL: `https://apps.sarvam.ai/api/app-runtime/`
 * - Only path: `GET orgs/<org>/workspaces/<ws>/apps/<app>/url?interaction_type=call[&version=N]`
 * - Auth header: `X-API-Key` (the Voice Agents workspace API key from dashboard Settings > API key)
 * Refunds daily counters on any upstream failure so broken connections do not consume quota.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const correlationId = crypto.randomUUID().slice(0, 8);
  if (!isReadingBuddyFeatureEnabled()) {
    return NextResponse.json(
      { error: "Reading Buddy is disabled.", reason: "disabled", correlationId },
      { status: 404 }
    );
  }
  const cfg = getVoiceAgentServerConfig();
  if (!cfg) {
    return NextResponse.json(
      { error: "Reading Buddy is not configured.", reason: "not_found", correlationId },
      { status: 404 }
    );
  }

  // Browsers omit Origin on same-origin GET, so also require sec-fetch-site to be same-origin or none.
  const secFetchSite = (request.headers.get("sec-fetch-site") || "").trim().toLowerCase();
  if (secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return NextResponse.json(
      { error: "Cross-site voice agent request blocked.", correlationId },
      { status: 403 }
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
        reason: "rate_limited",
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
    await refundNamedDailyCap({ namespace: "voice-agent-ip", scopeKey: ip });
    return NextResponse.json(
      {
        error: "Reading Buddy is resting today. Try Page Talk.",
        reason: "rate_limited",
        limitReached: true,
        correlationId,
      },
      { status: 429 }
    );
  }

  const refundBoth = async () => {
    await Promise.all([
      refundNamedDailyCap({ namespace: "voice-agent-ip", scopeKey: ip }),
      refundNamedDailyCap({ namespace: "voice-agent-global", scopeKey: "global" }),
    ]);
  };

  const incomingUrl = new URL(request.url);
  const targetUrl = new URL(
    `${VOICE_AGENT_BASE_URL}orgs/${encodeURIComponent(cfg.orgId)}/workspaces/${encodeURIComponent(cfg.workspaceId)}/apps/${encodeURIComponent(cfg.appId)}/url`
  );
  const interactionType = incomingUrl.searchParams.get("interaction_type");
  if (interactionType === "call") {
    targetUrl.searchParams.set("interaction_type", "call");
  }
  const version =
    incomingUrl.searchParams.get("version") || process.env.SARVAM_VA_APP_VERSION?.trim() || "";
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
      const rawErr = (await res.text().catch(() => "")).slice(0, 300);
      const reason = classifyVoiceAgentFailureReason(res.status, rawErr);
      // Never log raw upstream response bodies, API keys, or signed URLs
      console.error("[voice-agent]", correlationId, "HTTP", res.status, "reason:", reason);
      await refundBoth();
      return NextResponse.json(
        {
          error: friendlyVoiceAgentReason(reason),
          reason,
          correlationId,
        },
        { status: res.status === 429 ? 429 : 502, headers: { "x-correlation-id": correlationId } }
      );
    }

    const data = (await res.json()) as { url?: string; reference_id?: string };
    if (!data?.url || !data?.reference_id) {
      console.error("[voice-agent]", correlationId, "Invalid signed URL payload (missing url/reference_id)");
      await refundBoth();
      return NextResponse.json(
        {
          error: friendlyVoiceAgentReason("no_version"),
          reason: "no_version",
          correlationId,
        },
        { status: 502, headers: { "x-correlation-id": correlationId } }
      );
    }

    // Log only the WebSocket host (never the full signed URL, query token, or API key)
    let wsHost = "";
    try {
      wsHost = new URL(data.url).host;
    } catch {
      wsHost = "";
    }
    if (wsHost) {
      console.info("[voice-agent]", correlationId, "signed_url_ws_host:", wsHost);
    }
    return NextResponse.json(
      { url: data.url, reference_id: data.reference_id },
      {
        headers: {
          "x-correlation-id": correlationId,
          ...(wsHost ? { "x-voice-agent-ws-host": wsHost } : {}),
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    // Never log raw exception objects that could carry headers, URLs, or payloads
    const errName = err instanceof Error ? err.name : "UnknownError";
    console.error("[voice-agent]", correlationId, "reason:", "upstream", "error:", errName);
    await refundBoth();
    return NextResponse.json(
      {
        error: friendlyVoiceAgentReason("upstream"),
        reason: "upstream",
        correlationId,
      },
      { status: 502, headers: { "x-correlation-id": correlationId } }
    );
  }
}
