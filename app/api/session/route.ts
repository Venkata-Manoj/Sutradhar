import { NextResponse } from "next/server";
import { enforceRequestGuards } from "@/lib/security";
import { loadSessionAsync } from "@/lib/session-store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const guardErr = await enforceRequestGuards(request, {
    route: "session_read",
    limit: 30,
    windowMs: 60_000,
  });
  if (guardErr) return guardErr;

  const url = new URL(request.url);
  const sessionId = url.searchParams.get("sessionId")?.trim() || "";
  const session = await loadSessionAsync(sessionId);

  if (!session) {
    return NextResponse.json({ found: false }, { status: 200 });
  }

  return NextResponse.json({
    found: true,
    sessionId: session.sessionId,
    activePersonaId: session.activePersonaId,
    personaLocked: session.personaLocked,
    languageLocked: session.languageLocked,
    autoRoutingEnabled: session.autoRoutingEnabled,
    preferredLanguageId: session.preferredLanguageId,
    activeVisualContext: session.activeVisualContext ?? null,
    turns: session.turns,
  });
}
