import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runRules, ruleScores } from "./rules";
import { Issue, StoreInput } from "./schema";

const fixture = (name: string) =>
  StoreInput.parse(JSON.parse(readFileSync(join(__dirname, "../fixtures/stores", `${name}.json`), "utf8")));

const desc = "Get a full walkthrough of the method with worksheets, examples and a checklist you can reuse every week.";
const product = { title: "Plan", description: desc, price: 10, type: "digital" as const };
const store = (over: Partial<StoreInput> = {}): StoreInput =>
  StoreInput.parse({ bio: "", headline: "Get it", products: [product], ...over });
const kinds = (s: StoreInput) => runRules(s).map((i) => `${i.category}:${i.severity}`);

describe("runRules", () => {
  it("returns nothing for a clean store", () => expect(runRules(store())).toEqual([]));

  it("flags one $0 product as low, an all-free store as high", () => {
    expect(kinds(store({ products: [product, { ...product, title: "Free", price: 0 }] }))).toEqual(["pricing:low"]);
    expect(kinds(store({ products: [{ ...product, price: 0 }] }))).toEqual(["pricing:high"]);
  });

  it("flags descriptions under 80 chars after trim, empty as high", () => {
    expect(kinds(store({ products: [{ ...product, description: "a".repeat(80) }] }))).not.toContain("clarity:medium");
    expect(kinds(store({ products: [{ ...product, description: `get ${"a".repeat(75)}` }] }))).toEqual(["clarity:medium"]);
    expect(kinds(store({ headline: "Book now", products: [{ ...product, description: "   " }] }))).toEqual(["clarity:high"]);
  });

  it("flags a store with no CTA verb, matched on word boundaries", () => {
    const noCta = { ...product, description: "Target audience: forgetful starters. ".repeat(3) };
    expect(kinds(store({ headline: "Budgeting", products: [noCta] }))).toEqual(["cta:high"]);
    expect(kinds(store({ headline: "JOIN us", products: [noCta] }))).toEqual([]);
  });

  it("flags more than 6 products once", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ ...product, title: `P${i}` }));
    expect(kinds(store({ products: many(6) }))).toEqual([]);
    expect(kinds(store({ products: many(7) }))).toEqual(["offer:medium"]);
  });

  it("flags duplicate titles once, ignoring case and spacing", () => {
    const dupes = [product, { ...product, title: "  PLAN " }, { ...product, title: "plan" }];
    expect(runRules(store({ products: dupes }))).toHaveLength(1);
  });

  it("quotes text that is in the input and returns valid Issues", () => {
    for (const name of ["duplicate-titles", "no-cta", "strong", "ten-products", "thin-descriptions", "zero-prices"]) {
      const s = fixture(name);
      const text = JSON.stringify(s);
      for (const i of runRules(s)) {
        expect(Issue.parse(i)).toEqual(i);
        expect(text).toContain(i.quote);
      }
    }
  });

  it.each([
    ["strong", []],
    ["zero-prices", ["pricing:low", "pricing:low"]],
    ["thin-descriptions", ["clarity:medium", "clarity:medium", "clarity:high"]],
    ["no-cta", ["cta:high"]],
    ["ten-products", ["offer:medium"]],
    ["duplicate-titles", ["offer:medium"]],
  ])("fixture %s", (name, expected) => expect(kinds(fixture(name))).toEqual(expected));
});

describe("ruleScores", () => {
  it("caps a clean store at 70: rules can't prove it is great", () =>
    expect(ruleScores([])).toEqual({ clarity: 70, pricing: 70, offer: 70, cta: 70, overall: 70 }));

  it("penalises by severity, floors at 0 and averages overall", () => {
    const issue = (category: Issue["category"], severity: Issue["severity"]): Issue =>
      ({ source: "rule", category, severity, quote: "", reason: "", rewrite: "" });
    const s = ruleScores([...Array(4).fill(issue("clarity", "high")), issue("cta", "high"), issue("pricing", "medium"), issue("offer", "low")]);
    expect(s).toEqual({ clarity: 0, pricing: 55, offer: 65, cta: 40, overall: 40 });
  });
});
