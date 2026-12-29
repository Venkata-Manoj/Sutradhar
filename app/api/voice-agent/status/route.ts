import { NextResponse } from "next/server";
import {
  getVoiceAgentServerConfig,
  isReadingBuddyFeatureEnabled,
  VOICE_AGENT_MAX_DURATION_SEC,
} from "@/lib/voice-agent";

export const runtime = "nodejs";

/**
 * Reports whether Sarvam Voice Agents (Reading Buddy) is configured on the server.
 * Never exposes API keys. Only returns app identifiers when feature flag is on and fully configured.
 */
export async function GET() {
  if (!isReadingBuddyFeatureEnabled()) {
    return NextResponse.json({
      configured: false,
      featureEnabled: false,
      maxDurationSec: VOICE_AGENT_MAX_DURATION_SEC,
    });
  }

  const cfg = getVoiceAgentServerConfig();
  if (!cfg) {
    return NextResponse.json({
      configured: false,
      featureEnabled: true,
      maxDurationSec: VOICE_AGENT_MAX_DURATION_SEC,
    });
  }

  return NextResponse.json({
    configured: true,
    featureEnabled: true,
    orgId: cfg.orgId,
    workspaceId: cfg.workspaceId,
    appId: cfg.appId,
    maxDurationSec: VOICE_AGENT_MAX_DURATION_SEC,
  });
}
