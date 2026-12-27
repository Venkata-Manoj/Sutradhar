/**
 * Pure helpers for V2 Token Factory Embeddings (`embeddinggemma-2`, 768-dim unit vectors)
 * and extracting page vocabulary terms for `POST /v2/dictate`.
 */

export const EMBED_MODEL = "embeddinggemma-2";
export const SHELF_VECTORS_STORAGE_KEY = "sutradhar_shelf_vectors_v1";

/**
 * Computes dot product (cosine similarity for unit-length `embeddinggemma-2` vectors).
 */
export function dotProduct(a: readonly number[], b: readonly number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let sum = 0;
  for (let i = 0; i < len; i++) sum += a[i] * b[i];
  return sum;
}

/**
 * Ranks items by cosine similarity against a query vector, returning indices & scores.
 */
export function rankBySimilarity(
  queryVec: readonly number[],
  items: ReadonlyArray<{ id: string; vector: readonly number[] }>,
  minScore = 0.2
): Array<{ id: string; score: number }> {
  return items
    .map((item) => ({ id: item.id, score: dotProduct(queryVec, item.vector) }))
    .filter((r) => r.score >= minScore)
    .sort((a, b) => b.score - a.score);
}

/**
 * Extracts up to 16 likely character names or keyterms from page text for
 * `POST /v2/dictate` vocabulary bias (short focused list per docs.sarvam.ai).
 */
export function extractVocabularyKeyterms(pageText: string, maxTerms = 16): string[] {
  const clean = (pageText || "").replace(/\[p\.\d+\]/gi, " ").trim();
  if (!clean) return [];
  const stop = new Set([
    "The", "And", "When", "Where", "With", "From", "That", "This", "Then", "They", "Their",
    "While", "After", "Before", "About", "Into", "Over", "Under", "There", "Here", "What",
    "Which", "Who", "How", "Why", "Seeing", "Furious", "Once", "Every", "Because", "Without",
  ]);
  const counts = new Map<string, number>();
  const matches = clean.match(/\b[A-Z][a-z]{2,20}\b/g) || [];
  for (const w of matches) {
    if (stop.has(w)) continue;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, maxTerms)
    .map(([w]) => w);
}

/**
 * Maps internal language codes to Dictate API codes (Odia is `or-IN` in `/v2/dictate`).
 */
export function toDictateLanguageCode(code?: string): string {
  const raw = (code || "").trim();
  if (!raw || raw === "unknown") return "auto";
  if (raw === "od-IN") return "or-IN";
  return raw;
}
