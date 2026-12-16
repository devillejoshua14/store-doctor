"use client";

import { useState } from "react";
import { runRules } from "@/lib/rules";
import { type Issue, ProductType, StoreInput } from "@/lib/schema";

type ProductDraft = { title: string; description: string; price: string; type: ProductType };

const emptyProduct = (): ProductDraft => ({ title: "", description: "", price: "", type: "digital" });

const rank = { high: 0, medium: 1, low: 2 };

const field =
  "w-full rounded-md border border-neutral-400 bg-white px-3 py-2 text-neutral-900 focus:outline-2 focus:outline-offset-1 focus:outline-blue-700 aria-invalid:border-red-700";

function FieldError({ id, msg }: { id: string; msg?: string }) {
  return msg ? (
    <p id={id} className="mt-1 text-sm text-red-700">
      {msg}
    </p>
  ) : null;
}

export default function StoreForm() {
  const [bio, setBio] = useState("");
  const [headline, setHeadline] = useState("");
  const [products, setProducts] = useState<ProductDraft[]>([emptyProduct()]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState("");
  const [issues, setIssues] = useState<Issue[]>([]);

  const setProduct = (i: number, patch: Partial<ProductDraft>) =>
    setProducts((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  // Props for an input keyed by its Zod path, so errors land next to the right field.
  const a11y = (path: string) => ({
    id: path,
    "aria-invalid": errors[path] ? true : undefined,
    "aria-describedby": errors[path] ? `${path}-error` : undefined,
  });

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const result = StoreInput.safeParse({
      bio,
      headline,
      // An empty price becomes NaN, which the schema rejects with "Enter a price".
      products: products.map((p) => ({ ...p, price: p.price.trim() === "" ? NaN : Number(p.price) })),
    });
    if (!result.success) {
      const next: Record<string, string> = {};
      for (const issue of result.error.issues) next[issue.path.join(".")] ??= issue.message;
      setErrors(next);
      setStatus(`Fix ${Object.keys(next).length} field(s) to continue.`);
      setIssues([]);
      return;
    }
    setErrors({});
    const found = runRules(result.data).sort((x, y) => rank[x.severity] - rank[y.severity]);
    setIssues(found);
    setStatus(found.length ? `Found ${found.length} issue(s).` : "No issues found by the quick checks.");
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <div>
        <label htmlFor="headline" className="mb-1 block font-medium">
          Headline
        </label>
        <input {...a11y("headline")} className={field} value={headline} onChange={(e) => setHeadline(e.target.value)} />
        <FieldError id="headline-error" msg={errors.headline} />
      </div>

      <div>
        <label htmlFor="bio" className="mb-1 block font-medium">
          Bio
        </label>
        <textarea {...a11y("bio")} rows={3} className={field} value={bio} onChange={(e) => setBio(e.target.value)} />
        <FieldError id="bio-error" msg={errors.bio} />
      </div>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-lg font-semibold">Products ({products.length}/10)</legend>
        <FieldError id="products-error" msg={errors.products} />

        {products.map((p, i) => (
          <fieldset key={i} className="flex flex-col gap-3 rounded-lg border border-neutral-300 p-4">
            <legend className="px-1 font-medium">Product {i + 1}</legend>

            <div>
              <label htmlFor={`products.${i}.title`} className="mb-1 block text-sm font-medium">
                Title
              </label>
              <input {...a11y(`products.${i}.title`)} className={field} value={p.title} onChange={(e) => setProduct(i, { title: e.target.value })} />
              <FieldError id={`products.${i}.title-error`} msg={errors[`products.${i}.title`]} />
            </div>

            <div>
              <label htmlFor={`products.${i}.description`} className="mb-1 block text-sm font-medium">
                Description
              </label>
              <textarea {...a11y(`products.${i}.description`)} rows={3} className={field} value={p.description} onChange={(e) => setProduct(i, { description: e.target.value })} />
              <FieldError id={`products.${i}.description-error`} msg={errors[`products.${i}.description`]} />
            </div>

            <div className="flex gap-3">
              <div className="flex-1">
                <label htmlFor={`products.${i}.price`} className="mb-1 block text-sm font-medium">
                  Price (USD)
                </label>
                <input {...a11y(`products.${i}.price`)} type="number" min="0" step="0.01" inputMode="decimal" className={field} value={p.price} onChange={(e) => setProduct(i, { price: e.target.value })} />
                <FieldError id={`products.${i}.price-error`} msg={errors[`products.${i}.price`]} />
              </div>
              <div className="flex-1">
                <label htmlFor={`products.${i}.type`} className="mb-1 block text-sm font-medium">
                  Type
                </label>
                <select {...a11y(`products.${i}.type`)} className={field} value={p.type} onChange={(e) => setProduct(i, { type: e.target.value as ProductType })}>
                  {ProductType.options.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {products.length > 1 && (
              <button type="button" onClick={() => { setProducts((ps) => ps.filter((_, j) => j !== i)); setErrors({}); }} className="self-start text-sm text-red-700 underline">
                Remove product {i + 1}
              </button>
            )}
          </fieldset>
        ))}

        {products.length < 10 && (
          <button type="button" onClick={() => setProducts((ps) => [...ps, emptyProduct()])} className="self-start rounded-md border border-neutral-500 px-3 py-2 text-sm">
            Add product
          </button>
        )}
      </fieldset>

      <button type="submit" className="self-start rounded-md bg-neutral-900 px-5 py-2.5 font-medium text-white">
        Check my store
      </button>
      <p role="status" aria-live="polite" className="text-sm">
        {status}
      </p>
      {/* shortcut: plain list until the Phase 5 results page replaces it */}
      {issues.length > 0 && (
        <ul className="flex flex-col gap-3">
          {issues.map((issue, i) => (
            <li key={i} className="rounded-lg border border-neutral-300 p-4 text-sm">
              <p className="font-medium">
                {issue.severity} · {issue.category}
              </p>
              <blockquote className="my-1 border-l-2 border-neutral-400 pl-2 text-neutral-700">{issue.quote}</blockquote>
              <p>{issue.reason}</p>
              <p className="mt-1">
                <span className="font-medium">Try:</span> {issue.rewrite}
              </p>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
