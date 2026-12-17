// Day 4 prompt tuning: run the real audit on every fixture and save the results.
// Usage: node --env-file=.env.local node_modules/.bin/jiti scripts/tune.ts <label>   (calls the paid API)
import Anthropic from "@anthropic-ai/sdk";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { audit } from "../lib/audit";
import { StoreInput } from "../lib/schema";

const label = process.argv[2] ?? "run";
const model = process.env.AUDIT_MODEL || "claude-haiku-5-5";
const client = new Anthropic();
const outDir = `samples/${label}`;
mkdirSync(outDir, { recursive: true });

for (const file of readdirSync("fixtures/stores").filter((f) => f.endsWith(".json"))) {
  const input = StoreInput.parse(JSON.parse(readFileSync(`fixtures/stores/${file}`, "utf8")));
  const t = Date.now();
  const result = await audit(input, client, model);
  const ms = Date.now() - t;
  writeFileSync(`${outDir}/${file}`, JSON.stringify({ ms, ...result }, null, 2) + "\n");
  const ai = result.issues.filter((i) => i.source === "ai").length;
  console.log(`${file.padEnd(24)} ${ms}ms degraded=${result.degraded} overall=${result.scores.overall} ai=${ai}`);
}
