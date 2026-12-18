import { describe, expect, it } from "vitest";
import { project } from "./calc";
import { CalcInput } from "./schema";

const base: CalcInput = { followers: 10_000, ctrPct: 2, conversionPct: 5, price: 50, planCost: 29 };

describe("project", () => {
  it("computes the expected case from the formula", () => {
    // 10,000 × 2% × 5% × $50 = $500, minus the $29 plan
    expect(project(base).expected).toEqual({ revenue: 500, net: 471 });
  });

  it("scales revenue by 0.5625× low and 1.5625× high", () => {
    const { low, high } = project(base);
    expect(low.revenue).toBeCloseTo(500 * 0.5625);
    expect(high.revenue).toBeCloseTo(500 * 1.5625);
    expect(high.net).toBeCloseTo(500 * 1.5625 - 29);
  });

  it("returns zero revenue for zero inputs", () => {
    const p = project({ followers: 0, ctrPct: 0, conversionPct: 0, price: 0, planCost: 0 });
    expect(p.low).toEqual({ revenue: 0, net: 0 });
    expect(p.high).toEqual({ revenue: 0, net: 0 });
  });

  it("goes negative when the plan costs more than revenue", () => {
    expect(project({ ...base, followers: 100 }).expected).toEqual({ revenue: 5, net: -24 });
  });

  it("caps scaled rates at 100%", () => {
    const p = project({ ...base, ctrPct: 100, conversionPct: 90 });
    expect(p.high.revenue).toBeCloseTo(10_000 * 1 * 1 * 50);
  });
});

describe("CalcInput", () => {
  it("rejects negatives and percentages over 100", () => {
    expect(CalcInput.safeParse({ ...base, followers: -1 }).success).toBe(false);
    expect(CalcInput.safeParse({ ...base, ctrPct: 101 }).success).toBe(false);
    expect(CalcInput.safeParse({ ...base, conversionPct: 100 }).success).toBe(true);
  });
});
