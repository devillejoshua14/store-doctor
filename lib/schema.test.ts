import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AuditResult, CalcInput, StoreInput } from "./schema";

const dir = join(__dirname, "../fixtures/stores");
const fixtures = readdirSync(dir).filter((f) => f.endsWith(".json"));

const product = { title: "Plan", description: "A plan.", price: 10, type: "digital" };
const store = (over: object = {}) => ({ bio: "", headline: "", products: [product], ...over });

describe("StoreInput", () => {
  it("has 5–6 fixtures", () => expect(fixtures.length).toBeGreaterThanOrEqual(5));

  it.each(fixtures)("parses fixture %s", (f) => {
    const r = StoreInput.safeParse(JSON.parse(readFileSync(join(dir, f), "utf8")));
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
  });

  it("requires 1–10 products", () => {
    expect(StoreInput.safeParse(store({ products: [] })).success).toBe(false);
    expect(StoreInput.safeParse(store({ products: Array(10).fill(product) })).success).toBe(true);
    expect(StoreInput.safeParse(store({ products: Array(11).fill(product) })).success).toBe(false);
  });

  it("caps bio at 500 and headline at 150", () => {
    expect(StoreInput.safeParse(store({ bio: "a".repeat(500) })).success).toBe(true);
    expect(StoreInput.safeParse(store({ bio: "a".repeat(501) })).success).toBe(false);
    expect(StoreInput.safeParse(store({ headline: "a".repeat(151) })).success).toBe(false);
  });

  it("caps product title at 100 and description at 1500", () => {
    const p = (over: object) => store({ products: [{ ...product, ...over }] });
    expect(StoreInput.safeParse(p({ title: "a".repeat(101) })).success).toBe(false);
    expect(StoreInput.safeParse(p({ description: "a".repeat(1501) })).success).toBe(false);
  });

  it("counts an emoji as one character", () => {
    expect(StoreInput.safeParse(store({ bio: "🔥".repeat(500) })).success).toBe(true);
    expect(StoreInput.safeParse(store({ bio: "🔥".repeat(501) })).success).toBe(false);
  });

  it("trims, and rejects a whitespace-only title", () => {
    const r = StoreInput.parse(store({ bio: "  hi  " }));
    expect(r.bio).toBe("hi");
    const blank = store({ products: [{ ...product, title: "   " }] });
    expect(StoreInput.safeParse(blank).success).toBe(false);
  });

  it.each([-1, NaN, Infinity])("rejects price %s", (price) => {
    expect(StoreInput.safeParse(store({ products: [{ ...product, price }] })).success).toBe(false);
  });

  it("rejects an unknown product type", () => {
    expect(StoreInput.safeParse(store({ products: [{ ...product, type: "ebook" }] })).success).toBe(false);
  });
});

describe("AuditResult", () => {
  const scores = { clarity: 50, pricing: 50, offer: 50, cta: 50, overall: 50 };

  it("bounds scores to 0–100", () => {
    expect(AuditResult.safeParse({ scores, issues: [], degraded: false }).success).toBe(true);
    const bad = { ...scores, overall: 101 };
    expect(AuditResult.safeParse({ scores: bad, issues: [], degraded: false }).success).toBe(false);
  });

  it("converts to JSON Schema for the Phase 3 LLM call", () => {
    expect(z.toJSONSchema(AuditResult)).toHaveProperty("properties.scores");
  });
});

describe("CalcInput", () => {
  it("rejects percentages above 100", () => {
    const ok = { followers: 1000, ctrPct: 2, conversionPct: 3, price: 20, planCost: 29 };
    expect(CalcInput.safeParse(ok).success).toBe(true);
    expect(CalcInput.safeParse({ ...ok, ctrPct: 101 }).success).toBe(false);
  });
});
