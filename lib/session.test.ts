import { afterEach, describe, expect, it, vi } from "vitest";
import { localDegraded, parseSaved, requestAudit, saveAudit, savedStore } from "./session";
import { StoreInput } from "./schema";

const input = StoreInput.parse({
  bio: "",
  headline: "Plans",
  products: [{ title: "Plan", description: "", price: 0, type: "digital" }],
});

describe("parseSaved", () => {
  it("round-trips a saved audit", () => {
    const saved = { input, result: localDegraded(input) };
    expect(parseSaved(JSON.stringify(saved))).toEqual(saved);
  });

  it("treats missing, broken or stale data as nothing saved", () => {
    expect(parseSaved(null)).toBeNull();
    expect(parseSaved("{not json")).toBeNull();
    expect(parseSaved(JSON.stringify({ input, result: { scores: {} } }))).toBeNull();
  });
});

describe("localDegraded", () => {
  it("returns rule issues with rule scores, flagged degraded", () => {
    const r = localDegraded(input);
    expect(r.degraded).toBe(true);
    expect(r.issues.length).toBeGreaterThan(0);
    expect(r.scores.overall).toBeLessThanOrEqual(70);
  });
});

describe("saveAudit", () => {
  it("falls back to memory when sessionStorage is unavailable", () => {
    // Node has no sessionStorage, which is the same failure as a blocked or full one.
    const saved = { input, result: localDegraded(input) };
    saveAudit(saved);
    expect(parseSaved(savedStore.getSnapshot())).toEqual(saved);
  });
});

describe("requestAudit", () => {
  afterEach(() => vi.unstubAllGlobals());

  const respond = (body: unknown, init?: ResponseInit) =>
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), init)));

  it("returns a valid server result as is", async () => {
    const result = { ...localDegraded(input), degraded: false };
    respond(result);
    expect(await requestAudit(input)).toEqual({ ok: true, result });
  });

  it("degrades locally on a network error, a 5xx or a malformed body", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    expect(await requestAudit(input)).toEqual({ ok: true, result: localDegraded(input) });
    respond({ error: "boom" }, { status: 503 });
    expect(await requestAudit(input)).toEqual({ ok: true, result: localDegraded(input) });
    respond({ scores: {} });
    expect(await requestAudit(input)).toEqual({ ok: true, result: localDegraded(input) });
  });

  it("shows the wait on a 429, with or without retry-after", async () => {
    respond({}, { status: 429, headers: { "retry-after": "90" } });
    expect(await requestAudit(input)).toMatchObject({ ok: false, message: expect.stringContaining("2 minute(s)") });
    respond({}, { status: 429 });
    expect(await requestAudit(input)).toMatchObject({ ok: false, message: expect.stringContaining("a while") });
  });

  it("explains a 413 and fails other 4xx without degrading", async () => {
    respond({}, { status: 413 });
    expect(await requestAudit(input)).toMatchObject({ ok: false, message: expect.stringContaining("too long") });
    respond({}, { status: 403 });
    expect(await requestAudit(input)).toMatchObject({ ok: false, message: expect.stringContaining("Reload") });
  });
});
