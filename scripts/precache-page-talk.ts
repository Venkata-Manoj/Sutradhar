import fs from "node:fs";
import path from "node:path";
import { OUTPUT_LANGUAGES } from "../lib/languages.ts";
import { ensureClosingQuizTurn, validatePageTalkTurns, type PageTalkTurn } from "../lib/page-talk.ts";
import { SAMPLE_INPUTS } from "../lib/sample-inputs.ts";
import { buildSampleNamePromptRule } from "../lib/sample-names.ts";

function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) throw new Error("Missing .env.local");
  return Object.fromEntries(
    fs
      .readFileSync(envPath, "utf8")
      .split(/\r?\n/)
      .filter((l) => l && !l.trim().startsWith("#") && l.includes("="))
      .map((l) => {
        const i = l.indexOf("=");
        return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
      })
  );
}

function extractJsonObject(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start >= 0 && end > start) return raw.slice(start, end + 1);
  return raw.trim();
}

async function main() {
  const env = loadEnv();
  const apiKey = env.SARVAM_API_KEY;
  const base = (env.SARVAM_BASE_URL || "https://api.sarvam.ai").replace(/\/$/, "");
  if (!apiKey) throw new Error("SARVAM_API_KEY missing");

  const books = SAMPLE_INPUTS.filter((s) => s.kind === "book");
  const langs = OUTPUT_LANGUAGES.filter((l) => ["en-IN", "hi-IN", "te-IN"].includes(l.id));
  const outPath = path.resolve(process.cwd(), "public/cache/page-talk.json");
  const out: Record<string, PageTalkTurn[]> = fs.existsSync(outPath)
    ? (JSON.parse(fs.readFileSync(outPath, "utf8")) as Record<string, PageTalkTurn[]>)
    : {};

  let generated = 0;
  for (const sample of books) {
    let lines = sample.text
      .split(/\r?\n+|(?<=[.!?।])\s+/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 3) {
      lines = sample.text
        .split(/;\s*|\r?\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
    }
    const numbered = lines.map((l, i) => `[L${i + 1}] ${l}`).join("\n");

    for (const lang of langs) {
      const key = `${sample.id}:${lang.id}`;
      if (out[key] && out[key].length >= 4) {
        console.log(`  Page Talk ${key} ... SKIP (already cached)`);
        continue;
      }
      process.stdout.write(`  Page Talk ${key} ... `);
      const nameRule = buildSampleNamePromptRule(sample.id, lang.id);
      const prompt = [
        `Write a 6-turn dialogue between Mitra (curious reader) and Acharya (answers strictly from the lines below) in ${lang.label}.`,
        lang.promptInstruction,
        nameRule,
        `Each turn MUST include "speaker" ("mitra" or "acharya"), "text" (1-2 short sentences), and integer "lineRef" from 1 to ${lines.length}.`,
        `Return ONLY strict JSON: {"turns":[{"speaker":"mitra","text":"...","lineRef":1}]}`,
        numbered,
      ]
        .filter(Boolean)
        .join("\n");

      let turns: PageTalkTurn[] | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const res = await fetch(`${base}/v2/chat/completions`, {
          method: "POST",
          headers: { "api-subscription-key": apiKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "sarvam-105b-conversations",
            temperature: 0.3,
            max_tokens: 1600,
            messages: [
              { role: "system", content: "Return strict JSON only. Use only facts in the numbered lines." },
              { role: "user", content: prompt },
            ],
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status} on ${key}`);
        const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const raw = data.choices?.[0]?.message?.content || "";
        try {
          const parsed = JSON.parse(extractJsonObject(raw)) as { turns?: unknown[] };
          const checked = validatePageTalkTurns(parsed.turns, lines.length, {
            sampleId: sample.id,
            languageId: lang.id,
          });
          if (checked.turns.length >= 3) {
            turns = ensureClosingQuizTurn(checked.turns, lang.id, lines.length);
            break;
          }
          process.stdout.write(`(retry: ${checked.turns.length}/${checked.invalidCount}, raw=${raw.slice(0, 80)}) `);
        } catch (e) {
          process.stdout.write(`(parse err: ${e instanceof Error ? e.message : "err"}, raw=${raw.slice(0, 80)}) `);
        }
      }
      if (!turns) throw new Error(`Invalid turns for ${key} after retry`);
      out[key] = turns;
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
      generated += 1;
      process.stdout.write(`OK (${out[key].length} turns)\n`);
    }
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log(`\nWrote ${generated} Page Talk scripts to public/cache/page-talk.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
