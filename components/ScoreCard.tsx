import type { AuditResult } from "@/lib/schema";

const labels = { clarity: "Clarity", pricing: "Pricing", offer: "Offer", cta: "Call to action" } as const;

export default function ScoreCard({ scores }: { scores: AuditResult["scores"] }) {
  return (
    <section aria-labelledby="score-heading" className="rounded-lg border border-neutral-300 p-6">
      <h2 id="score-heading" tabIndex={-1} className="text-lg font-semibold focus:outline-none">
        Overall score
      </h2>
      <p className="mb-6 text-5xl font-bold">
        {Math.round(scores.overall)}
        <span className="text-xl font-medium text-neutral-700">/100</span>
      </p>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
          <div key={k}>
            <dt className="text-sm text-neutral-700">{labels[k]}</dt>
            <dd className="text-2xl font-semibold">{Math.round(scores[k])}</dd>
            <div aria-hidden className="mt-1 h-1.5 rounded bg-neutral-200">
              <div className="h-full rounded bg-neutral-900" style={{ width: `${scores[k]}%` }} />
            </div>
          </div>
        ))}
      </dl>
    </section>
  );
}
