"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import IssueList from "@/components/IssueList";
import ScoreCard from "@/components/ScoreCard";
import { parseSaved, requestAudit, saveAudit, savedStore } from "@/lib/session";

export default function Results() {
  const router = useRouter();
  // undefined = server render / hydration, null = nothing saved.
  const raw = useSyncExternalStore(savedStore.subscribe, savedStore.getSnapshot, savedStore.getServerSnapshot);
  const saved = useMemo(() => (raw === undefined ? undefined : parseSaved(raw)), [raw]);
  const [retrying, setRetrying] = useState(false);
  const [retryMsg, setRetryMsg] = useState("");

  useEffect(() => {
    if (saved === null) router.replace("/audit");
  }, [saved, router]);

  if (!saved) return <p role="status">Loading your results…</p>;
  const { input, result } = saved;

  async function retry() {
    if (retrying) return;
    setRetrying(true);
    setRetryMsg("Running the AI critique again…");
    const out = await requestAudit(input);
    setRetrying(false);
    if (!out.ok) return setRetryMsg(out.message);
    saveAudit({ input, result: out.result });
    // Success removes the banner and its focused button, so hand focus to the scores instead of the page top.
    if (!out.result.degraded) document.getElementById("score-heading")?.focus();
    setRetryMsg(out.result.degraded ? "The AI critique is still unavailable. Try again later." : "AI critique loaded.");
  }

  return (
    <div className="flex flex-col gap-8">
      {result.degraded && (
        <div className="rounded-lg border border-amber-600 bg-amber-50 p-4">
          <p className="mb-2 font-medium">AI critique unavailable, try again.</p>
          <p className="mb-3 text-sm">These results come from the quick checks only, so scores top out at 70.</p>
          <button
            type="button"
            onClick={retry}
            // aria-disabled, not disabled: a disabled button loses focus while the retry runs.
            aria-disabled={retrying}
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white aria-disabled:opacity-60"
          >
            {retrying ? "Retrying…" : "Try again"}
          </button>
        </div>
      )}
      <p role="status" aria-live="polite" className="text-sm empty:hidden">
        {retryMsg}
      </p>
      <ScoreCard scores={result.scores} />
      <IssueList issues={result.issues} />
      <p className="text-sm text-neutral-700">
        Suggestions are AI-generated and can be wrong. Check every rewrite and price before you use it.
      </p>
      <Link href="/audit" className="self-start underline">
        Audit another store
      </Link>
    </div>
  );
}
