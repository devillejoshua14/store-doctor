import type { CalcInput } from "./schema";

export type Scenario = { revenue: number; net: number };
export type Projection = { low: Scenario; expected: Scenario; high: Scenario };

// DECISIONS §8: low/high scale both CTR and conversion by 0.75/1.25.
export const LOW = 0.75;
export const HIGH = 1.25;

function scenario({ followers, ctrPct, conversionPct, price, planCost }: CalcInput, factor: number): Scenario {
  // A rate can't pass 100%, so a 90% CTR in the high case stays at 100%.
  const rate = (pct: number) => Math.min(pct * factor, 100) / 100;
  const revenue = followers * rate(ctrPct) * rate(conversionPct) * price;
  return { revenue, net: revenue - planCost };
}

export function project(input: CalcInput): Projection {
  return { low: scenario(input, LOW), expected: scenario(input, 1), high: scenario(input, HIGH) };
}
