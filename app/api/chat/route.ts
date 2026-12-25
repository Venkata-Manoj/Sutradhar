import { getPersonaConfig } from "@/config/personas";
import { getOutputLanguage } from "@/lib/languages";
import { PERSONAS_BY_ID } from "@/lib/personas-meta";
import { callChatCompletionStream, type ChatMessage } from "@/lib/sarvam-client";
import { appendSessionTurn, getOrCreateSession } from "@/lib/session-store";
import { parseOmniMetaHeader } from "@/lib/tts-utils";
import type { ChatDirectiveMeta, PersonaId } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 90;

function isValidPersonaId(value: string): value is PersonaId {
  return value in PERSONAS_BY_ID;
}

function formatSseEvent(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function POST(request: Request) {
  const correlationId = crypto.randomUUID().slice(0, 8);
  const start = Date.now();

  const body = (await request.json().catch(() => null)) as {
    sessionId?: string;
    personaId?: string;
    extractedText?: string;
    sourceType?: "text" | "image" | "pdf";
    userNote?: string;
    language?: string;
    outputLanguageId?: string;
  } | null;

  const extractedText = body?.extractedText?.trim();
  if (!extractedText) {
    return new Response(
      JSON.stringify({ error: "Request body must include non-empty 'extractedText'.", correlationId }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const session = getOrCreateSession(body?.sessionId);
  const resolvedPersonaId: PersonaId =
    body?.personaId && isValidPersonaId(body.personaId)
      ? body.personaId
      : session.activePersonaId && isValidPersonaId(session.activePersonaId)
        ? session.activePersonaId
        : "socratic_debater";

  const config = getPersonaConfig(resolvedPersonaId);
  const outputLangOption = getOutputLanguage(body?.outputLanguageId);
  const activeLanguage =
    outputLangOption.ttsLanguageCode || body?.language?.trim() || config.voicePreset.languageCode;
  const effectiveSystemPrompt = outputLangOption.promptInstruction
    ? `${config.systemPrompt}\n\nEXPLICIT OUTPUT LANGUAGE OVERRIDE (HIGHEST PRIORITY):\n${outputLangOption.promptInstruction}\nSet OMNI_META "language" to "${activeLanguage}".`
    : config.systemPrompt;

  // Build hydrated message history (cap context neatly for fast TTFT)
  const messages: ChatMessage[] = [{ role: "system", content: effectiveSystemPrompt }];

  const recentTurns = session.turns.slice(-4);
  for (const turn of recentTurns) {
    if (turn.personaId !== resolvedPersonaId) continue;
    const prevSnippet =
      turn.extractedText.length > 1500
        ? `${turn.extractedText.slice(0, 1500)}...`
        : turn.extractedText;
    messages.push({ role: "user", content: prevSnippet });
    if (turn.replyText) {
      messages.push({ role: "assistant", content: turn.replyText });
    }
  }

  // Fit extracted document text comfortably inside Sarvam 105B context while staying crisp
  const clippedInput =
    extractedText.length > 14_000
      ? `${extractedText.slice(0, 14_000)}\n\n[Truncated for latency]`
      : extractedText;

  const userPromptParts = [
    body?.sourceType === "text"
      ? `User input:\n${clippedInput}`
      : `Extracted ${body?.sourceType ?? "document"} text (from Sarvam Vision):\n${clippedInput}`,
  ];
  if (body?.userNote?.trim()) {
    userPromptParts.push(`User instruction: ${body.userNote.trim()}`);
  }
  if (outputLangOption.promptInstruction) {
    userPromptParts.push(`Respond strictly in: ${outputLangOption.label} (${outputLangOption.nativeLabel}).`);
  } else if (activeLanguage !== config.voicePreset.languageCode) {
    userPromptParts.push(`Preferred output language hint: ${activeLanguage}`);
  }
  messages.push({ role: "user", content: userPromptParts.join("\n\n") });

  let upstreamRes: Response;
  try {
    upstreamRes = await callChatCompletionStream({
      model: config.chatModel,
      messages,
      temperature: config.temperature,
      maxTokens: config.maxTokens,
      reasoningEffort: config.reasoningEffort,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Chat completion failed.";
    return new Response(JSON.stringify({ error: message, correlationId }), {
      status: 502,
      headers: { "Content-Type": "application/json", "x-correlation-id": correlationId },
    });
  }

  if (!upstreamRes.body) {
    return new Response(
      JSON.stringify({ error: "Upstream Sarvam 105B returned an empty stream.", correlationId }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }

  const defaultMeta: ChatDirectiveMeta = {
    active_persona: config.id,
    language: activeLanguage,
    voice_preset: config.voicePreset.speaker,
  };

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(formatSseEvent(event, data)));
      };

      // Emit initial directive immediately so the UI adapts with zero delay
      send("meta", {
        ...defaultMeta,
        label: config.label,
        subtitle: config.subtitle,
        accentColor: config.accentColor,
        accentBg: config.accentBg,
        accentBorder: config.accentBorder,
        secondaryVoicePreset: config.secondaryVoicePreset?.speaker ?? null,
        ttsModel: config.ttsModelLabel,
      });

      const reader = upstreamRes.body!.getReader();
      let sseBuffer = "";
      let prefixBuffer = "";
      let headerResolved = false;
      let fullReply = "";
      let ttftMs = 0;
      let resolvedMeta: ChatDirectiveMeta = { ...defaultMeta };

      const flushContent = (chunk: string) => {
        if (!chunk) return;
        if (!ttftMs) ttftMs = Date.now() - start;
        fullReply += chunk;
        send("token", { text: chunk });
      };

      const processDelta = (delta: string) => {
        if (!delta) return;
        if (headerResolved) {
          flushContent(delta);
          return;
        }

        prefixBuffer += delta;
        const trimmedStart = prefixBuffer.trimStart();

        // Wait while buffer might still be an incomplete [[OMNI_META:...]] header
        if (trimmedStart.startsWith("[[OMNI_META:")) {
          if (trimmedStart.includes("]]")) {
            const parsed = parseOmniMetaHeader(prefixBuffer);
            headerResolved = true;
            if (parsed.meta) {
              const metaPersona =
                parsed.meta.active_persona && isValidPersonaId(parsed.meta.active_persona)
                  ? parsed.meta.active_persona
                  : config.id;
              resolvedMeta = {
                active_persona: metaPersona,
                // Explicit user language selection always wins over model header echo
                language: outputLangOption.ttsLanguageCode || parsed.meta.language || activeLanguage,
                voice_preset: parsed.meta.voice_preset || config.voicePreset.speaker,
              };
              const mConfig = getPersonaConfig(metaPersona);
              send("meta", {
                ...resolvedMeta,
                label: mConfig.label,
                subtitle: mConfig.subtitle,
                accentColor: mConfig.accentColor,
                accentBg: mConfig.accentBg,
                accentBorder: mConfig.accentBorder,
                secondaryVoicePreset: mConfig.secondaryVoicePreset?.speaker ?? null,
                ttsModel: mConfig.ttsModelLabel,
              });
            }
            flushContent(parsed.cleanText);
            prefixBuffer = "";
          } else if (prefixBuffer.length > 320) {
            // Failsafe if closing bracket never arrived
            headerResolved = true;
            flushContent(prefixBuffer);
            prefixBuffer = "";
          }
          return;
        }

        // If buffer is still too short to know whether it starts with [[OMNI_META:, wait slightly
        const probe = "[[OMNI_META:";
        if (trimmedStart.length < probe.length && probe.startsWith(trimmedStart)) {
          return;
        }

        headerResolved = true;
        flushContent(prefixBuffer);
        prefixBuffer = "";
      };

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          sseBuffer += decoder.decode(value, { stream: true });
          const lines = sseBuffer.split(/\r?\n/);
          sseBuffer = lines.pop() ?? "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith("data:")) continue;
            const dataStr = line.slice(5).trim();
            if (!dataStr || dataStr === "[DONE]") continue;

            try {
              const parsed = JSON.parse(dataStr) as {
                choices?: Array<{ delta?: { content?: string | null } }>;
              };
              const token = parsed.choices?.[0]?.delta?.content;
              if (typeof token === "string" && token.length > 0) {
                processDelta(token);
              }
            } catch {
              // Ignore malformed partial SSE frames
            }
          }
        }

        // Flush any remaining buffered prefix
        if (!headerResolved && prefixBuffer) {
          const parsed = parseOmniMetaHeader(prefixBuffer);
          flushContent(parsed.cleanText);
        }

        const totalMs = Date.now() - start;
        const cleanFinal = fullReply.trim();

        if (!cleanFinal) {
          send("error", {
            error: "Sarvam 105B completed without emitting spoken text (max_tokens exhausted by reasoning).",
          });
          return;
        }

        appendSessionTurn(session.sessionId, {
          id: crypto.randomUUID().slice(0, 8),
          timestamp: new Date().toISOString(),
          sourceType: body?.sourceType ?? "text",
          extractedText: clippedInput,
          personaId: resolvedMeta.active_persona,
          replyText: cleanFinal,
        });

        send("done", {
          sessionId: session.sessionId,
          personaId: resolvedMeta.active_persona,
          replyText: cleanFinal,
          meta: resolvedMeta,
          ttftMs: ttftMs || totalMs,
          totalMs,
        });
      } catch (err) {
        send("error", {
          error: err instanceof Error ? err.message : "Streaming interrupted.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "x-correlation-id": correlationId,
      "X-Omni-Persona": config.id,
      "X-Omni-Language": activeLanguage,
      "X-Omni-Voice-Preset": config.voicePreset.speaker,
    },
  });
}
