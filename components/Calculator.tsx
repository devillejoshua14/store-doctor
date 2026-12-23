"use client";

import { useState } from "react";
import { HIGH, LOW, project } from "@/lib/calc";
import { CalcInput } from "@/lib/schema";

type Key = keyof CalcInput;

// sliderMax covers the typical range only; the number box takes anything the schema allows.
const FIELDS: { key: Key; label: string; hint: string; step: string; sliderMax: number; sliderStep: number }[] = [
  { key: "followers", label: "Followers", hint: "Across the platforms where your store link lives", step: "1", sliderMax: 100_000, sliderStep: 100 },
  { key: "ctrPct", label: "Link click-through (%)", hint: "Share of followers who click your store link in a month", step: "0.1", sliderMax: 20, sliderStep: 0.1 },
  { key: "conversionPct", label: "Conversion (%)", hint: "Share of store visitors who buy", step: "0.1", sliderMax: 20, sliderStep: 0.1 },
  { key: "price", label: "Offer price (USD)", hint: "Your main offer", step: "0.01", sliderMax: 500, sliderStep: 1 },
  { key: "planCost", label: "Plan cost (USD / month)", hint: "What your store platform charges you", step: "0.01", sliderMax: 100, sliderStep: 1 },
];

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const num = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

const field =
  "w-full rounded-md border border-neutral-400 bg-white px-3 py-2 text-neutral-900 focus:outline-2 focus:outline-offset-1 focus:outline-blue-700 aria-invalid:border-red-700";

export default function Calculator() {
  const [draft, setDraft] = useState<Record<Key, string>>({ followers: "", ctrPct: "", conversionPct: "", price: "", planCost: "" });

  const empty = FIELDS.some((f) => draft[f.key].trim() === "");
  const parsed = CalcInput.safeParse(Object.fromEntries(FIELDS.map((f) => [f.key, Number(draft[f.key])])));
  const errors: Partial<Record<Key, string>> = {};
  if (!parsed.success) for (const i of parsed.error.issues) errors[i.path[0] as Key] ??= i.message;
  // An empty field isn't an error yet, just unfinished.
  for (const f of FIELDS) if (draft[f.key].trim() === "") delete errors[f.key];

  const input = !empty && parsed.success ? parsed.data : null;
  const p = input && project(input);

  return (
    <div className="flex flex-col gap-8">
      <form onSubmit={(e) => e.preventDefault()} noValidate className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map(({ key, label, hint, step, sliderMax, sliderStep }) => (
          <div key={key}>
            <label id={`${key}-label`} htmlFor={key} className="mb-1 block font-medium">
              {label}
            </label>
            <input
              id={key}
              type="number"
              min="0"
              max={key.endsWith("Pct") ? "100" : undefined}
              step={step}
              inputMode="decimal"
              className={field}
              value={draft[key]}
              aria-invalid={errors[key] ? true : undefined}
              aria-describedby={`${key}-hint${errors[key] ? ` ${key}-error` : ""}`}
              onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
            />
            <input
              type="range"
              min="0"
              max={sliderMax}
              step={sliderStep}
              // Empty or invalid text parks the slider at 0; values past sliderMax pin it to the end.
              value={Number(draft[key]) || 0}
              aria-labelledby={`${key}-label`}
              aria-describedby={`${key}-hint`}
              className="mt-2 w-full accent-blue-700"
              onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
            />
            <p id={`${key}-hint`} className="mt-1 text-sm text-neutral-700">
              {hint}
            </p>
            {errors[key] && (
              <p id={`${key}-error`} className="mt-1 text-sm text-red-700">
                {errors[key]}
              </p>
            )}
          </div>
        ))}
      </form>

      <section aria-labelledby="estimates">
        <h2 id="estimates" className="mb-3 text-xl font-semibold">
          Estimated monthly net
        </h2>
        {/* One short line, not the whole card list, so screen readers aren't flooded on every keystroke. */}
        <p className="sr-only" aria-live="polite">
          {p ? `Expected monthly net (estimate): ${usd.format(p.expected.net)}` : ""}
        </p>
        {p ? (
          <ul className="grid gap-3 sm:grid-cols-3">
            {(["low", "expected", "high"] as const).map((k) => (
              <li key={k} className={`rounded-lg border p-4 ${k === "expected" ? "border-neutral-900" : "border-neutral-300"}`}>
                <p className="text-sm capitalize text-neutral-700">{k} (estimate)</p>
                <p className={`text-2xl font-bold ${p[k].net < 0 ? "text-red-700" : ""}`}>{usd.format(p[k].net)}</p>
                <p className="text-sm text-neutral-700">{usd.format(p[k].revenue)} revenue</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-neutral-700">Fill in all five fields to see your estimates.</p>
        )}
      </section>

      <section aria-labelledby="formula" className="rounded-lg bg-neutral-100 p-4 text-sm text-neutral-800">
        <h2 id="formula" className="mb-2 font-semibold">
          How this is worked out
        </h2>
        <p>Revenue = followers × click-through × conversion × price. Net = revenue − plan cost.</p>
        {input && p && (
          <p className="mt-1 font-mono">
            {num.format(input.followers)} × {num.format(input.ctrPct)}% × {num.format(input.conversionPct)}% × {usd.format(input.price)} ={" "}
            {usd.format(p.expected.revenue)}
          </p>
        )}
        <p className="mt-2">
          Low and high multiply both click-through and conversion by {LOW} and {HIGH} (capped at 100%). These are estimates, not
          predictions: real results depend on your audience, offer and timing.
        </p>
      </section>
    </div>
  );
}
