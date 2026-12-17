// Pure rule checks: shared by the browser (instant results) and /api/audit (trusted copy).
// No server imports here (DECISIONS §4).
import type { AuditResult, Issue, StoreInput } from "./schema";

export const MIN_DESCRIPTION = 80; // Q2, code points after trim
export const MAX_PRODUCTS = 6; // Q4
const CTA = /\b(get|grab|join|book|download|start|enroll|buy|claim)\b/i; // Q3

const len = (s: string) => [...s.trim()].length;
const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

// Takes parsed input (StoreInput.parse has already trimmed every field).
export function runRules(input: StoreInput): Issue[] {
  const { headline, products } = input;
  const issues: Issue[] = [];

  // Q1: $0 is low on its own, high when the whole store is free.
  const allFree = products.every((p) => p.price === 0);
  for (const p of products) {
    if (p.price !== 0) continue;
    issues.push({
      source: "rule",
      category: "pricing",
      severity: allFree ? "high" : "low",
      quote: p.title,
      reason: allFree
        ? "Every product is free, so the store has no way to earn."
        : "A free product is fine as a lead magnet, but only if it leads to a paid one.",
      rewrite: allFree
        ? `Keep "${p.title}" free as a lead magnet and add one paid product it leads into.`
        : `In the description of "${p.title}", point buyers to your paid product once they've used it.`,
    });
  }

  for (const p of products) {
    if (len(p.description) >= MIN_DESCRIPTION) continue;
    issues.push({
      source: "rule",
      category: "clarity",
      severity: len(p.description) === 0 ? "high" : "medium",
      quote: p.description || p.title,
      reason: `The description is under ${MIN_DESCRIPTION} characters, so buyers can't tell what they get.`,
      rewrite: `Describe "${p.title}" in 2–3 sentences: who it's for, exactly what they get, and the result they can expect.`,
    });
  }

  if (!CTA.test([headline, ...products.map((p) => p.description)].join("\n"))) {
    issues.push({
      source: "rule",
      category: "cta",
      severity: "high",
      quote: headline || products[0].title,
      reason: "Nothing on the store tells visitors what to do next.",
      rewrite: `Open your headline or descriptions with an action verb, e.g. "Get…", "Join…" or "Book…".`,
    });
  }

  if (products.length > MAX_PRODUCTS) {
    issues.push({
      source: "rule",
      category: "offer",
      severity: "medium",
      quote: products[MAX_PRODUCTS].title,
      reason: `${products.length} products split attention; more than ${MAX_PRODUCTS} makes choosing harder.`,
      rewrite: `Feature your best ${MAX_PRODUCTS} or fewer, and bundle or retire the rest.`,
    });
  }

  const seen = new Map<string, number>();
  for (const p of products) {
    const key = norm(p.title);
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    if (n !== 2) continue; // one issue per duplicated title
    issues.push({
      source: "rule",
      category: "offer",
      severity: "medium",
      quote: p.title,
      reason: "Two products share a title, so buyers can't tell them apart.",
      rewrite: `Rename one "${p.title}" so its title says what makes it different.`,
    });
  }

  return issues;
}

const PENALTY = { high: 30, medium: 15, low: 5 } as const;

// Rules see only a few problems, so passing them proves "solid", not "great": 85+ needs the AI critique.
const RULE_CEILING = 70;

// Scores for the degraded path (DECISIONS §2): RULE_CEILING per category minus a penalty per issue.
export function ruleScores(issues: Issue[]): AuditResult["scores"] {
  const s = { clarity: RULE_CEILING, pricing: RULE_CEILING, offer: RULE_CEILING, cta: RULE_CEILING };
  for (const i of issues) s[i.category] = Math.max(0, s[i.category] - PENALTY[i.severity]);
  const overall = Math.round((s.clarity + s.pricing + s.offer + s.cta) / 4);
  return { ...s, overall };
}
