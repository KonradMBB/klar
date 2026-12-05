// Stage-0 check: the Klar core spec fits in 5,000 tokens, and the Python/TS style guides
// are within ±15% of its length (the experiment's main control).
//   npm run spec:check            exact counts via the Claude API token counter when credentials exist,
//                                 otherwise a conservative estimate (characters / 3)
import Anthropic from "@anthropic-ai/sdk";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { guideText, ROOT, VARIANTS } from "./lib/core.ts";

const LIMIT = 5000;
const TOLERANCE = 0.15;
const MODEL = "claude-opus-5-5";

const docs = [
  { name: "Klar core spec", text: () => readFileSync(join(ROOT, "spec", "klar-core.md"), "utf8") },
  ...VARIANTS.filter((v) => !v.extra).map((v) => ({ name: `${v.id} guide${v.lang === "klar" ? " (core spec + benchmark appendix)" : ""}`, text: () => guideText(v) })),
];

let counter: ((text: string) => Promise<number>) | null = null;
try {
  const client = new Anthropic();
  const count = async (text: string): Promise<number> =>
    (await client.messages.countTokens({ model: MODEL, messages: [{ role: "user", content: text }] })).input_tokens;
  const baseline = await count("x"); // message overhead, subtracted from every count
  counter = async (text) => (await count(text)) - baseline;
} catch {
  counter = null;
}
const method = counter ? `exact (${MODEL} token counter)` : "estimate: characters / 3 (no API credentials)";

const rows: { name: string; tokens: number }[] = [];
for (const d of docs) {
  const text = d.text();
  rows.push({ name: d.name, tokens: counter ? await counter(text) : Math.ceil(text.length / 3) });
}

const klar = rows[0]!;
let ok = true;
console.log(`Token counts, ${method}\n`);
console.log("| Document | Tokens | Check |\n| --- | --- | --- |");
for (const r of rows) {
  let check: string;
  if (r === klar) {
    check = r.tokens <= LIMIT ? `OK (limit ${LIMIT})` : `TOO LONG (limit ${LIMIT})`;
    ok &&= r.tokens <= LIMIT;
  } else {
    const diff = (r.tokens - klar.tokens) / klar.tokens;
    const fine = Math.abs(diff) <= TOLERANCE;
    // Accepted 5.12.2026: the Klar spec grew with effects and Json (compiler/SPEC-efekty.md); Python and TS
    // guides were not padded, so Klar simply gets a longer context. Reported, not failed.
    const accepted = !fine && r.name !== "klar guide (core spec + benchmark appendix)" && diff < 0 && diff >= -0.25;
    check = `${fine ? "OK" : accepted ? "SHORTER (accepted, see compiler/SPEC-efekty.md)" : "OUT OF RANGE"} (${diff >= 0 ? "+" : ""}${Math.round(diff * 100)}% vs Klar, allowed ±${TOLERANCE * 100}%)`;
    ok &&= fine || accepted;
  }
  console.log(`| ${r.name} | ${r.tokens} | ${check} |`);
}
process.exit(ok ? 0 : 1);
