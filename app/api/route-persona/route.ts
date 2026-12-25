import { NextResponse } from "next/server";
import {
  enforceRequestGuards,
  getHourlyRateLimit,
  HOUR_MS,
} from "@/lib/security";
import { resolveServerRoutingDecision } from "@/lib/server-router";
import {
  getOrCreateSession,
  loadSessionAsync,
  persistSessionAsync,
  updateSessionPreferences,
} from "@/lib/session-store";
import type { RoutePersonaResponse } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const guardErr = await enforceRequestGuards(request, {
    route: "route_persona",
    label: "persona routing",
    limit: getHourlyRateLimit("RATE_LIMIT_ROUTE_PER_HOUR", 20),
    windowMs: HOUR_MS,
  });
  if (guardErr) return guardErr;

  const correlationId = crypto.randomUUID().slice(0, 8);

  try {
    const body = (await request.json().catch(() => null)) as {
      text?: string;
      sessionId?: string;
      overridePersonaId?: string | null;
      personaLocked?: boolean;
      autoRoutingEnabled?: boolean;
      isFirstTurnWithImage?: boolean;
    } | null;

    const text = body?.text?.trim();
    if (!text) {
      return NextResponse.json(
        { error: "Request body must include non-empty 'text'.", correlationId },
        { status: 400, headers: { "x-correlation-id": correlationId } }
      );
    }

    if (body?.sessionId) await loadSessionAsync(body.sessionId);
    const session = getOrCreateSession(body?.sessionId);
    const decision = await resolveServerRoutingDecision({
      session,
      userText: text,
      isFirstTurnWithImage: Boolean(body?.isFirstTurnWithImage),
      overridePersonaId: body?.overridePersonaId ?? null,
      personaLocked: body?.personaLocked,
      autoRoutingEnabled: body?.autoRoutingEnabled,
      signal: request.signal,
    });

    updateSessionPreferences(session.sessionId, {
      activePersonaId: decision.personaId,
      personaLocked: decision.locked,
      autoRoutingEnabled: body?.autoRoutingEnabled ?? session.autoRoutingEnabled,
      preferredLanguageId: decision.requestedLanguageId,
      switchedPersona: decision.switched,
    });
    void persistSessionAsync(session);

    const payload: RoutePersonaResponse = {
      ...decision,
      sessionId: session.sessionId,
      accentColor: decision.theme.accentColor,
      accentBg: decision.theme.accentBg,
      accentBorder: decision.theme.accentBorder,
      manualOverride: decision.source === "user_lock",
    };

    return NextResponse.json(payload, {
      headers: { "x-correlation-id": correlationId },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Persona routing failed.";
    return NextResponse.json(
      { error: message, correlationId },
      { status: 500, headers: { "x-correlation-id": correlationId } }
    );
  }
}
