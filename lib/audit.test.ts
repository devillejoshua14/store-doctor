import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { audit, cleanAiOutput } from "./audit";
import { ruleScores, runRules } from "./rules";
import { AuditResult, StoreInput } from "./schema";

const fixture = (name: string) =>
  StoreInput.parse(JSON.parse(readFileSync(join(__dirname, "../fixtures/stores", `${name}.json`), "utf8")));
const strong = fixture("strong");

const scores = { clarity: 80, pricing: 70, offer: 75, cta: 90, overall: 79 };
const issue = (over: object = {}) => ({
  category: "offer" as const,
  severity: "medium" as const,
  quote: "Batch Cooking Bootcamp",
  reason: "r",
  rewrite: "w",
  ...over,
});

// A stand-in for the SDK client: each call returns (or throws) the next scripted response.
function fakeClient(...steps: Array<object | Error>) {
  const parse = vi.fn(async () => {
    const step = steps.shift();
    if (!step || step instanceof Error) throw step ?? new Error("no step");
    return step;
  });
  return { client: { messages: { parse } } as never, parse };
}
const ok = (parsed_output: object) => ({ stop_reason: "end_turn", parsed_output });

describe("cleanAiOutput", () => {
  it("drops issues whose quote is not verbatim in the input", () => {
    const out = cleanAiOutput(
      { scores, issues: [issue(), issue({ quote: "batch cooking bootcamp" }), issue({ quote: "  " }), issue({ quote: "Made up" })] },
      strong,
    );
    expect(out.issues.map((i) => i.quote)).toEqual(["Batch Cooking Bootcamp"]);
    expect(out.issues[0].source).toBe("ai");
  });

  it("clamps and rounds scores", () => {
    const out = cleanAiOutput({ scores: { ...scores, clarity: 140, pricing: -3, offer: 74.6 }, issues: [] }, strong);
    expect(out.scores).toMatchObject({ clarity: 100, pricing: 0, offer: 75 });
  });

  it("keeps valid suggestions and strips out-of-bounds or duplicate ones", () => {
    const out = cleanAiOutput(
      {
        scores,
        issues: [
          issue({ suggestion: { kind: "price", productIndex: 2, price: 120 } }),
          issue({ suggestion: { kind: "price", productIndex: 3, price: 120 } }),
          issue({ suggestion: { kind: "bundle", productIndexes: [0, 1], price: 150 } }),
          issue({ suggestion: { kind: "bundle", productIndexes: [0, 0], price: 150 } }),
        ],
      },
      strong,
    );
    expect(out.issues.map((i) => i.suggestion?.kind ?? null)).toEqual(["price", null, "bundle", null]);
  });

  it("strips price suggestions that are $0 or unchanged", () => {
    // strong: product 2 is $95
    const price = (p: number) => issue({ suggestion: { kind: "price", productIndex: 2, price: p } });
    const out = cleanAiOutput({ scores, issues: [price(0), price(95), price(79)] }, strong);
    expect(out.issues.map((i) => i.suggestion?.kind ?? null)).toEqual([null, null, "price"]);
  });

  it("strips bundles that cost no less than their parts or include free products", () => {
    const bundle = (productIndexes: number[], price: number, quote = "Batch Cooking Bootcamp") =>
      issue({ quote, suggestion: { kind: "bundle", productIndexes, price } });
    // strong: $27 + $149 = $176
    expect(cleanAiOutput({ scores, issues: [bundle([0, 1], 176)] }, strong).issues[0].suggestion).toBeUndefined();
    // zero-prices: product 0 is free, product 2 is $60
    const free = cleanAiOutput({ scores, issues: [bundle([0, 2], 55, "Portfolio Review")] }, fixture("zero-prices"));
    expect(free.issues[0].suggestion).toBeUndefined();
  });
});

describe("audit", () => {
  it("merges rule and AI issues high→low and returns a valid AuditResult", async () => {
    const store = fixture("zero-prices");
    const { client } = fakeClient(ok({ scores, issues: [issue({ severity: "low", quote: store.products[0].title })] }));
    const res = await audit(store, client, "m");
    expect(AuditResult.parse(res).degraded).toBe(false);
    expect(res.scores).toEqual(scores);
    expect(res.issues.length).toBe(runRules(store).length + 1);
    const rank = { high: 0, medium: 1, low: 2 };
    expect(res.issues.map((i) => rank[i.severity])).toEqual([...res.issues.map((i) => rank[i.severity])].sort());
  });

  it("retries once after a failed attempt", async () => {
    const { client, parse } = fakeClient(new Error("bad json"), ok({ scores, issues: [] }));
    expect((await audit(strong, client, "m")).degraded).toBe(false);
    expect(parse).toHaveBeenCalledTimes(2);
  });

  it("degrades to rule results after two failures, a refusal or no client", async () => {
    const rules = runRules(strong);
    const degraded = { scores: ruleScores(rules), issues: rules, degraded: true };
    expect(await audit(strong, fakeClient(new Error("a"), new Error("b")).client, "m")).toEqual(degraded);
    expect(await audit(strong, fakeClient({ stop_reason: "refusal", parsed_output: null }, new Error("b")).client, "m")).toEqual(degraded);
    expect(await audit(strong, null, "m")).toEqual(degraded);
  });

  it("retries a 5xx or 429 but not a 4xx client error", async () => {
    const httpError = (status: number) => Object.assign(new Error("http"), { status });
    for (const status of [500, 529, 429]) {
      const { client } = fakeClient(httpError(status), ok({ scores, issues: [] }));
      expect((await audit(strong, client, "m")).degraded).toBe(false);
    }
    const { client, parse } = fakeClient(httpError(401), ok({ scores, issues: [] }));
    expect((await audit(strong, client, "m")).degraded).toBe(true);
    expect(parse).toHaveBeenCalledTimes(1);
  });

  it("skips the retry when under 5s of budget is left", async () => {
    const { client, parse } = fakeClient(new Error("a"), ok({ scores, issues: [] }));
    expect((await audit(strong, client, "m", 4_000)).degraded).toBe(true);
    expect(parse).toHaveBeenCalledTimes(1);
  });

  it("aborts at the deadline", async () => {
    const parse = vi.fn(
      (_body: unknown, opts: { signal: AbortSignal }) =>
        new Promise((_, reject) => opts.signal.addEventListener("abort", () => reject(new Error("aborted")))),
    );
    const res = await audit(strong, { messages: { parse } } as never, "m", 50);
    expect(res.degraded).toBe(true);
    expect(parse).toHaveBeenCalledTimes(1);
  });
});
