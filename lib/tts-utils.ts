import type { PersonaId } from "./types";

const MAX_TTS_CHARS = 480; // Hard API cap is 500 chars incl. tags; leave safety margin

const VALID_EMOTION_TAGS = new Set([
  "happy",
  "sad",
  "angry",
  "fear",
  "confused",
  "lust",
  "whisper",
  "shout",
]);

const VALID_SOUND_TAGS = new Set(["LAUGH", "CRY", "SIGH", "COUGH"]);

export interface TtsSegment {
  text: string;
  speakerKey: "primary" | "secondary";
  label?: string;
}

/**
 * Removes unsupported markup (Markdown, HTML, SSML, unknown bracket/angle tags)
 * so Sarvam's latest TTS model does not read stray formatting aloud.
 * Preserves only the 12 documented English emotion/sound tags.
 */
export function sanitizeTextForTts(raw: string): string {
  let text = raw
    // Drop UI directive header if somehow leaked
    .replace(/\[\[OMNI_META:[\s\S]*?\]\]/g, "")
    // Strip markdown headings/bullets/emphasis/links/code ticks
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^[-*•]\s+/gm, "")
    .replace(/\*{1,3}([^*]+)\*{1,3}/g, "$1")
    .replace(/_{1,3}([^_]+)_{1,3}/g, "$1")
    .replace(/\|/g, ", ")
    // Replace unsupported <tag> / </tag> while preserving valid emotion tags
    .replace(/<(\/?)([a-zA-Z0-9_-]+)>/g, (match, slash, name) => {
      const lower = String(name).toLowerCase();
      if (VALID_EMOTION_TAGS.has(lower)) {
        return `<${slash}${lower}>`;
      }
      return "";
    })
    // Replace unsupported [TAG] while preserving valid sound tags (never closed)
    .replace(/\[(\/?)([a-zA-Z0-9_\s-]+)\]/g, (match, slash, name) => {
      const upper = String(name).trim().toUpperCase();
      if (!slash && VALID_SOUND_TAGS.has(upper)) {
        return `[${upper}]`;
      }
      return "";
    })
    // Replace parentheses stage directions like (whispering) or (laughs)
    .replace(/\((?:whisper(?:ing)?|laugh(?:s|ing)?|sigh(?:s|ing)?|pause|beat|chuckles?|serious|excited)\)/gi, "")
    // Normalize whitespace while keeping paragraph breaks meaningful
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // Remove orphaned currency symbols/extra punctuation runs that sound awkward
  text = text.replace(/₹\s*(\d+)/g, "$1 rupees");
  return text.trim();
}

function hasSpokenContent(text: string): boolean {
  const stripped = text
    .replace(/<\/?(?:happy|sad|angry|fear|confused|lust|whisper|shout)>/g, "")
    .replace(/\[(?:LAUGH|CRY|SIGH|COUGH)\]/g, "")
    .trim();
  return /[\p{L}\p{N}]/u.test(stripped);
}

function getLeadingEmotionTag(text: string): string | null {
  const match = text.match(/^\s*(<(?:happy|sad|angry|fear|confused|lust|whisper|shout)>)/);
  return match ? match[1] : null;
}

/**
 * Splits text into sentence-aligned chunks <= MAX_TTS_CHARS (tags included).
 * Repeats any active leading emotion tag across continuation chunks per docs.
 */
export function chunkTextForTts(
  rawText: string,
  options: { maxChars?: number; defaultEmotionTag?: string } = {}
): string[] {
  const maxChars = Math.min(options.maxChars ?? MAX_TTS_CHARS, 495);
  const cleaned = sanitizeTextForTts(rawText);
  if (!cleaned || !hasSpokenContent(cleaned)) return [];

  const leadingTag = getLeadingEmotionTag(cleaned) ?? options.defaultEmotionTag ?? "";
  // Split cleanly on sentence boundaries (English + Devanagari danda `।`)
  const sentences = cleaned
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  const pushChunk = (candidate: string) => {
    let chunk = candidate.trim();
    if (!chunk || !hasSpokenContent(chunk)) return;

    // Ensure consistent emotion cue at start of chunk if persona defines one and chunk has none
    if (leadingTag && !getLeadingEmotionTag(chunk) && chunk.length + leadingTag.length + 1 <= maxChars) {
      chunk = `${leadingTag}${chunk}`;
    }

    if (chunk.length <= maxChars) {
      chunks.push(chunk);
      return;
    }

    // Hard split overly long single sentence on clause/word boundaries
    const words = chunk.split(/\s+/);
    let piece = "";
    for (const word of words) {
      const next = piece ? `${piece} ${word}` : word;
      if (next.length <= maxChars) {
        piece = next;
      } else {
        if (piece && hasSpokenContent(piece)) chunks.push(piece);
        piece = word.slice(0, maxChars);
      }
    }
    if (piece && hasSpokenContent(piece)) chunks.push(piece);
  };

  for (const sentence of sentences) {
    // Handle a single sentence that already exceeds maxChars
    if (sentence.length > maxChars) {
      if (current) {
        pushChunk(current);
        current = "";
      }
      pushChunk(sentence);
      continue;
    }

    const prefixReserve = leadingTag && !getLeadingEmotionTag(current || sentence) ? leadingTag.length : 0;
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length + prefixReserve <= maxChars) {
      current = candidate;
    } else {
      pushChunk(current);
      current = sentence;
    }
  }

  if (current) pushChunk(current);
  return chunks;
}

/**
 * Splits a Socratic Debater 2-voice script (Host A: / Host B:) into
 * speaker-tagged TTS segments. Falls back to single-voice primary segments
 * for all other personas or when markers are absent.
 */
export function buildTtsSegments(
  replyText: string,
  personaId: PersonaId,
  defaultEmotionTag?: string
): TtsSegment[] {
  if (personaId !== "socratic_debater") {
    return chunkTextForTts(replyText, { defaultEmotionTag }).map((text) => ({
      text,
      speakerKey: "primary" as const,
    }));
  }

  const lines = replyText.split(/\n+/);
  const turns: Array<{ speakerKey: "primary" | "secondary"; label: string; text: string }> = [];
  let currentTurn: { speakerKey: "primary" | "secondary"; label: string; text: string } | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const aMatch = trimmed.match(/^(?:\*\*|\[)?\s*(?:Host\s*A|Aarav|Voice\s*A|Speaker\s*A)\s*(?:\*\*|\])?\s*[:\-]\s*(.+)$/i);
    const bMatch = trimmed.match(/^(?:\*\*|\[)?\s*(?:Host\s*B|Meera|Voice\s*B|Speaker\s*B)\s*(?:\*\*|\])?\s*[:\-]\s*(.+)$/i);

    if (aMatch) {
      if (currentTurn) turns.push(currentTurn);
      currentTurn = { speakerKey: "primary", label: "Host A", text: aMatch[1].trim() };
    } else if (bMatch) {
      if (currentTurn) turns.push(currentTurn);
      currentTurn = { speakerKey: "secondary", label: "Host B", text: bMatch[1].trim() };
    } else if (currentTurn) {
      currentTurn.text = `${currentTurn.text} ${trimmed}`;
    } else {
      currentTurn = { speakerKey: "primary", label: "Host A", text: trimmed };
    }
  }
  if (currentTurn) turns.push(currentTurn);

  if (turns.length === 0) {
    return chunkTextForTts(replyText, { defaultEmotionTag }).map((text) => ({
      text,
      speakerKey: "primary" as const,
    }));
  }

  const segments: TtsSegment[] = [];
  for (const turn of turns) {
    const chunks = chunkTextForTts(turn.text, { defaultEmotionTag });
    for (const chunk of chunks) {
      segments.push({ text: chunk, speakerKey: turn.speakerKey, label: turn.label });
    }
  }
  return segments;
}

/**
 * Strips the [[OMNI_META:{...}]] directive header from the start of a
 * streamed Sarvam 105B response once the closing ]] is received.
 */
export function parseOmniMetaHeader(raw: string): {
  meta: Record<string, string> | null;
  cleanText: string;
} {
  const match = raw.match(/^\s*\[\[OMNI_META:(\{[\s\S]*?\})\]\]\s*/);
  if (!match) return { meta: null, cleanText: raw };
  try {
    const parsed = JSON.parse(match[1]) as Record<string, string>;
    return { meta: parsed, cleanText: raw.slice(match[0].length) };
  } catch {
    return { meta: null, cleanText: raw };
  }
}
