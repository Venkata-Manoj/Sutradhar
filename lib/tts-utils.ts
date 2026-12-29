const MAX_TTS_CHARS = 480; // Hard Bulbul (bulbul:v4-pro) API cap is 500 chars incl. tags; leave safety margin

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

/**
 * Removes unsupported markup (Markdown, HTML, SSML, unknown bracket/angle tags)
 * so Bulbul (bulbul:v4-pro) does not read stray formatting aloud.
 * Preserves only the 12 documented English emotion/sound tags.
 */
export function sanitizeTextForTts(raw: string): string {
  let text = stripUntrustedSentences(raw)
    .replace(/\[\[OMNI_META:[\s\S]*?\]\]/g, "")
    .replace(/<\/?untrusted_image_data>/gi, "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^[-*•]\s+/gm, "")
    .replace(/\*{1,3}([^*]+)\*{1,3}/g, "$1")
    .replace(/_{1,3}([^_]+)_{1,3}/g, "$1")
    .replace(/\|/g, ", ")
    .replace(/<(\/?)([a-zA-Z0-9_-]+)>/g, (_match, slash, name) => {
      const lower = String(name).toLowerCase();
      if (VALID_EMOTION_TAGS.has(lower)) {
        return `<${slash}${lower}>`;
      }
      return "";
    })
    .replace(/\[(\/?)([a-zA-Z0-9_\s-]+)\]/g, (_match, slash, name) => {
      const upper = String(name).trim().toUpperCase();
      if (!slash && VALID_SOUND_TAGS.has(upper)) {
        return `[${upper}]`;
      }
      return "";
    })
    .replace(
      /\((?:whisper(?:ing)?|laugh(?:s|ing)?|sigh(?:s|ing)?|pause|beat|chuckles?|serious|excited)\)/gi,
      ""
    )
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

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

/**
 * Splits text into sentence/safe-phrase aligned chunks <= MAX_TTS_CHARS (tags included),
 * supporting English punctuation as well as Devanagari danda (`।`).
 */
export function chunkTextForTts(
  rawText: string,
  options: { maxChars?: number } = {}
): string[] {
  const maxChars = Math.min(options.maxChars ?? MAX_TTS_CHARS, 495);
  const cleaned = sanitizeTextForTts(rawText);
  if (!cleaned || !hasSpokenContent(cleaned)) return [];

  const sentences = cleaned
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  const pushChunk = (candidate: string) => {
    const chunk = candidate.trim();
    if (!chunk || !hasSpokenContent(chunk)) return;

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
        if (word.length > maxChars) {
          for (let i = 0; i < word.length; i += maxChars) {
            const slice = word.slice(i, i + maxChars);
            if (hasSpokenContent(slice)) chunks.push(slice);
          }
          piece = "";
        } else {
          piece = word;
        }
      }
    }
    if (piece && hasSpokenContent(piece)) chunks.push(piece);
  };

  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      if (current) {
        pushChunk(current);
        current = "";
      }
      pushChunk(sentence);
      continue;
    }

    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length <= maxChars) {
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
 * Strips any internal prompt scaffolding tag names (<untrusted_...>, </untrusted_...>)
 * or stray [[OMNI_META:{...}]] header before sending tokens to users or TTS.
 */
export function stripUntrustedTags(raw: string): string {
  return raw
    .replace(/<\/?untrusted_[^>]*>/gi, "")
    .replace(/untrusted_(?:image_data|page_text)/gi, "");
}

/**
 * Strips any prose sentence containing "untrusted" (case-insensitive).
 * Strips XML scaffolding tags first so valid content wrapped in <untrusted_...>
 * tags is preserved instead of dropped.
 */
export function stripUntrustedSentences(raw: string): string {
  const withoutTags = stripUntrustedTags(raw);
  if (!/untrusted/i.test(withoutTags)) return withoutTags;

  return withoutTags
    .split(/(\n+)/)
    .map((segment) => {
      if (!segment || /^\n+$/.test(segment)) return segment;
      const parts = segment.match(/[^.!?।॥]+(?:[.!?।॥]+(?=\s|$)|$)\s*/g) ?? [segment];
      const kept = parts
        .filter((part) => !/untrusted/i.test(part))
        .map((part) => part.replace(/[ \t]{2,}/g, " ").trim())
        .filter(Boolean);
      return kept.join(" ");
    })
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Strips any leaked leading internal prefix such as
 * `[Previously answered as simple_explainer in en-IN]: ` or a stray leading `[p.2] `.
 */
export function stripLeadingInternalTag(raw: string): string {
  return raw
    .replace(/^\s*\[Previously answered as [^\]]{1,80}\]\s*:?\s*/i, "")
    .replace(/^\s*\[p\.?\s*\d{1,4}\]\s*/i, "");
}

/**
 * Strips any stray [[OMNI_META:{...}]] header, leading internal prefix, and XML tags.
 */
export function stripLeakedMetaHeader(raw: string): string {
  return stripLeadingInternalTag(
    stripUntrustedSentences(raw.replace(/^\s*\[\[OMNI_META:\{[\s\S]*?\}\]\]\s*/, ""))
  );
}
