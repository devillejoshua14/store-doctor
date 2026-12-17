import { describe, expect, it } from "vitest";
import { POST } from "./route";

const URL_ = "http://localhost:3000/api/audit";
const post = (body: string, origin: string | null = "http://localhost:3000") =>
  POST(new Request(URL_, { method: "POST", body, headers: origin ? { origin } : {} }));

describe("POST /api/audit guards", () => {
  it("403 on cross-site or missing Origin", async () => {
    expect((await post("{}", "https://evil.example")).status).toBe(403);
    expect((await post("{}", null)).status).toBe(403);
  });

  it("413 when body exceeds 32 KiB", async () => {
    expect((await post("x".repeat(32 * 1024 + 1))).status).toBe(413);
  });

  it("413 from Content-Length before reading the body", async () => {
    const req = new Request(URL_, {
      method: "POST",
      body: "{}",
      headers: { origin: "http://localhost:3000", "content-length": String(32 * 1024 + 1) },
    });
    const res = await POST(req);
    expect(res.status).toBe(413);
    expect(req.bodyUsed).toBe(false);
  });

  it("400 on a non-numeric Content-Length before reading the body", async () => {
    const req = new Request(URL_, {
      method: "POST",
      body: "{}",
      headers: { origin: "http://localhost:3000", "content-length": "40000, 40000" },
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(req.bodyUsed).toBe(false);
  });

  it("400 on malformed JSON", async () => {
    const res = await post("{not json");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Invalid JSON" });
  });

  it("400 with Zod issues on schema mismatch", async () => {
    const res = await post("{}");
    expect(res.status).toBe(400);
    expect((await res.json()).issues.length).toBeGreaterThan(0);
  });
});
