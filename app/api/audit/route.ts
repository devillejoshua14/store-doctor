import Anthropic from "@anthropic-ai/sdk";
import { audit } from "@/lib/audit";
import { StoreInput } from "@/lib/schema";

const MAX_BODY = 32 * 1024; // DECISIONS §4

export async function POST(req: Request) {
  // Same-origin only (DECISIONS §6.2). Browsers always send Origin on a cross-site POST.
  const origin = req.headers.get("origin");
  if (origin !== new URL(req.url).origin) return Response.json({ error: "Forbidden" }, { status: 403 });

  // Reject before buffering when the client declares the size; the check below covers bodies without it.
  const contentLength = req.headers.get("content-length");
  if (contentLength !== null && !/^\d+$/.test(contentLength)) {
    return Response.json({ error: "Invalid Content-Length" }, { status: 400 });
  }
  if (Number(contentLength) > MAX_BODY) {
    return Response.json({ error: "Body too large" }, { status: 413 });
  }
  const body = await req.text();
  if (new TextEncoder().encode(body).length > MAX_BODY) {
    return Response.json({ error: "Body too large" }, { status: 413 });
  }

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = StoreInput.safeParse(json);
  if (!parsed.success) return Response.json({ issues: parsed.error.issues }, { status: 400 });

  // Env is read per request so `next build` needs no secrets (DECISIONS §11).
  let client: Anthropic | null = null;
  try {
    client = new Anthropic();
  } catch (err) {
    console.error("anthropic client init failed:", err instanceof Error ? err.name : typeof err);
  }
  const model = process.env.AUDIT_MODEL || "claude-haiku-5-5";
  return Response.json(await audit(parsed.data, client, model));
}
