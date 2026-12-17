import { describe, expect, it } from "vitest";
import { localDegraded, parseSaved } from "./session";
import { StoreInput } from "./schema";

const input = StoreInput.parse({
  bio: "",
  headline: "Plans",
  products: [{ title: "Plan", description: "", price: 0, type: "digital" }],
});

describe("parseSaved", () => {
  it("round-trips a saved audit", () => {
    const saved = { input, result: localDegraded(input) };
    expect(parseSaved(JSON.stringify(saved))).toEqual(saved);
  });

  it("treats missing, broken or stale data as nothing saved", () => {
    expect(parseSaved(null)).toBeNull();
    expect(parseSaved("{not json")).toBeNull();
    expect(parseSaved(JSON.stringify({ input, result: { scores: {} } }))).toBeNull();
  });
});

describe("localDegraded", () => {
  it("returns rule issues with rule scores, flagged degraded", () => {
    const r = localDegraded(input);
    expect(r.degraded).toBe(true);
    expect(r.issues.length).toBeGreaterThan(0);
    expect(r.scores.overall).toBeLessThanOrEqual(70);
  });
});
