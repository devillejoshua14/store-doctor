"use client";

import { useState } from "react";
import type { Issue } from "@/lib/schema";

const rank = { high: 0, medium: 1, low: 2 };
const categoryLabel = { clarity: "Clarity", pricing: "Pricing", offer: "Offer", cta: "Call to action" };
const badge = {
  high: "bg-red-100 text-red-900",
  medium: "bg-amber-100 text-amber-900",
  low: "bg-neutral-200 text-neutral-900",
};

export default function IssueList({ issues }: { issues: Issue[] }) {
  const [announce, setAnnounce] = useState("");
  const sorted = [...issues].sort((a, b) => rank[a.severity] - rank[b.severity]);

  async function copy(text: string, n: number) {
    try {
      await navigator.clipboard.writeText(text);
      setAnnounce(`Rewrite ${n} copied.`);
    } catch {
      setAnnounce(`Couldn't copy rewrite ${n}. Select the text and copy it instead.`);
    }
  }

  if (sorted.length === 0) return <p>No issues found. Your store reads clearly.</p>;

  return (
    <section aria-labelledby="issues-heading">
      <h2 id="issues-heading" className="mb-3 text-lg font-semibold">
        {sorted.length} issue{sorted.length === 1 ? "" : "s"} to fix
      </h2>
      <p role="status" aria-live="polite" className="sr-only">
        {announce}
      </p>
      <ol className="flex flex-col gap-4">
        {sorted.map((issue, i) => (
          <li key={i} className="rounded-lg border border-neutral-300 p-4">
            <p className="mb-2 flex items-center gap-2 text-sm">
              <span className={`rounded px-2 py-0.5 font-medium capitalize ${badge[issue.severity]}`}>{issue.severity}</span>
              <span className="text-neutral-700">{categoryLabel[issue.category]}</span>
            </p>
            {issue.quote && (
              <blockquote className="mb-2 border-l-2 border-neutral-400 pl-3 text-neutral-700">{issue.quote}</blockquote>
            )}
            <p className="mb-3">{issue.reason}</p>
            <div className="rounded-md bg-neutral-100 p-3">
              <p className="mb-2 text-sm font-medium">Suggested rewrite</p>
              <p className="mb-3 whitespace-pre-wrap">{issue.rewrite}</p>
              <button
                type="button"
                onClick={() => copy(issue.rewrite, i + 1)}
                className="rounded-md border border-neutral-500 bg-white px-3 py-1.5 text-sm focus:outline-2 focus:outline-offset-1 focus:outline-blue-700"
              >
                Copy rewrite<span className="sr-only"> {i + 1}</span>
              </button>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
