import { z } from "zod";

// Caps count code points, not UTF-16 units, so an emoji counts as one character.
const text = (max: number) =>
  z
    .string()
    .trim()
    .refine((s) => [...s].length <= max, `Must be ${max} characters or fewer`);

export const ProductType = z.enum(["digital", "course", "coaching", "membership", "other"]);

export const Product = z.object({
  title: text(100).refine((s) => s.length > 0, "Title is required"),
  description: text(1500),
  price: z.number({ error: "Enter a price" }).min(0, "Price can't be negative"),
  type: ProductType,
});

export const StoreInput = z.object({
  bio: text(500),
  headline: text(150),
  products: z
    .array(Product)
    .min(1, "Add at least one product")
    .max(10, "10 products at most"),
});

const Score = z.number().min(0).max(100);

export const Suggestion = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("price"), productIndex: z.int().min(0), price: z.number().min(0) }),
  z.object({
    kind: z.literal("bundle"),
    productIndexes: z.array(z.int().min(0)).min(2),
    price: z.number().min(0),
  }),
]);

export const Issue = z.object({
  source: z.enum(["rule", "ai"]),
  category: z.enum(["clarity", "pricing", "offer", "cta"]),
  severity: z.enum(["high", "medium", "low"]),
  quote: z.string(),
  reason: z.string(),
  rewrite: z.string(),
  suggestion: Suggestion.optional(),
});

export const AuditResult = z.object({
  scores: z.object({ clarity: Score, pricing: Score, offer: Score, cta: Score, overall: Score }),
  issues: z.array(Issue),
  degraded: z.boolean(),
});

const nonNeg = z.number({ error: "Enter a number" }).min(0, "Can't be negative");
const pct = nonNeg.max(100, "Must be 100% or less");

// Browser only (DECISIONS §3).
export const CalcInput = z.object({
  followers: nonNeg,
  ctrPct: pct,
  conversionPct: pct,
  price: nonNeg,
  planCost: nonNeg,
});

export type ProductType = z.infer<typeof ProductType>;
export type Product = z.infer<typeof Product>;
export type StoreInput = z.infer<typeof StoreInput>;
export type Suggestion = z.infer<typeof Suggestion>;
export type Issue = z.infer<typeof Issue>;
export type AuditResult = z.infer<typeof AuditResult>;
export type CalcInput = z.infer<typeof CalcInput>;
