import { z } from "zod";
import { runRules, ruleScores } from "./rules";
import { AuditResult, StoreInput } from "./schema";

// Browser-only: the last audit lives in sessionStorage so a refresh doesn't re-audit (DECISIONS §3).
const KEY = "store-doctor:audit";

const Saved = z.object({ input: StoreInput, result: AuditResult });
export type Saved = z.infer<typeof Saved>;

// Stale or hand-edited storage reads as "nothing saved" rather than crashing the page.
export function parseSaved(raw: string | null): Saved | null {
  if (!raw) return null;
  try {
    const parsed = Saved.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();

// Fallback when sessionStorage is blocked or full: results survive client navigation, not a refresh.
let memory: string | null = null;

function read(): string | null {
  try {
    return sessionStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

// useSyncExternalStore plumbing: sessionStorage fires no event in the tab that wrote it.
export const savedStore = {
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  getSnapshot: read,
  getServerSnapshot: () => undefined,
};

export function saveAudit(saved: Saved) {
  memory = JSON.stringify(saved);
  try {
    sessionStorage.setItem(KEY, memory);
  } catch {
    // Drop the older audit so read() falls through to memory instead of showing stale results.
    try {
      sessionStorage.removeItem(KEY);
    } catch {}
  }
  listeners.forEach((fn) => fn());
}

export type AuditOutcome = { ok: true; result: AuditResult } | { ok: false; message: string };

// Rule-only result, built in the browser when the server can't be reached (DECISIONS §2).
export function localDegraded(input: StoreInput): AuditResult {
  const issues = runRules(input);
  return { scores: ruleScores(issues), issues, degraded: true };
}

export async function requestAudit(input: StoreInput): Promise<AuditOutcome> {
  let res: Response;
  try {
    res = await fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    return { ok: true, result: localDegraded(input) };
  }
  if (res.status === 429) {
    const mins = Math.ceil(Number(res.headers.get("retry-after")) / 60);
    return { ok: false, message: `Too many audits. Try again in ${mins > 0 ? `${mins} minute(s)` : "a while"}.` };
  }
  if (res.status >= 500) return { ok: true, result: localDegraded(input) };
  // Schema limits count characters, the server caps bytes, so non-Latin text can pass one and fail the other.
  if (res.status === 413) {
    return { ok: false, message: "Your store text is too long to check. Shorten the longest descriptions and try again." };
  }
  if (!res.ok) return { ok: false, message: "We couldn't check that store. Reload the page and try again." };
  const parsed = AuditResult.safeParse(await res.json().catch(() => null));
  return { ok: true, result: parsed.success ? parsed.data : localDegraded(input) };
}
