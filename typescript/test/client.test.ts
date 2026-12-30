// The TypeScript client against a local mock (no network).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { GENERATOR_VERSION, OPENAPI_SHA256, SDK_VERSION, XtarwallClient, XtarwallError } from "../src/index.ts";

type Seen = { method: string; url: string; auth: string | undefined; idem: string | undefined; ct: string | undefined; body: string };

test("the client stamps its version and the sha256 of its OpenAPI document", () => {
  assert.match(OPENAPI_SHA256, /^[0-9a-f]{64}$/);
  assert.match(SDK_VERSION, /^\d+\.\d+\.\d+$/);
  assert.match(GENERATOR_VERSION, /^\d+\.\d+\.\d+$/);
});

test("methods, paths, query, bearer key, Idempotency-Key, JSON body and errors against a local mock", async () => {
  const seen: Seen[] = [];
  const server = createServer((q: IncomingMessage, s: ServerResponse) => {
    let body = "";
    q.on("data", (c) => { body += c; });
    q.on("end", () => {
      seen.push({ method: q.method!, url: q.url!, auth: q.headers.authorization, idem: q.headers["idempotency-key"] as string | undefined, ct: q.headers["content-type"], body });
      const json = (status: number, v: unknown) => { s.writeHead(status, { "content-type": "application/json" }); s.end(JSON.stringify(v)); };
      if (q.url!.startsWith("/api/v1/findings/missing")) return json(404, { error: { code: "not_found", message: "no such finding" } });
      if (q.url === "/api/v1/slams") return json(402, { error: "plan needed" });
      if (q.url!.startsWith("/api/v1/runs") && q.method === "POST") return json(201, { data: { id: "r1", replayed: false } });
      return json(200, { data: [], path: q.url });
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  try {
    const c = new XtarwallClient({ baseUrl, apiKey: "xwk_test" });
    await c.listFindings({ limit: 5 });
    assert.deepEqual([seen[0].method, seen[0].url, seen[0].auth], ["GET", "/api/v1/findings?limit=5", "Bearer xwk_test"]);
    await c.getFinding({ id: "a/b c" });
    assert.equal(seen[1].url, "/api/v1/findings/a%2Fb%20c", "path ids are escaped");
    const run = await c.startRun({ idempotencyKey: "ci-run-0001" }, { host: "app.example" } as never);
    assert.deepEqual(run, { data: { id: "r1", replayed: false } });
    assert.deepEqual([seen[2].method, seen[2].idem, seen[2].ct, seen[2].body], ["POST", "ci-run-0001", "application/json", '{"host":"app.example"}']);
    await c.setFindingMute({ findingId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", muted: true, reason: "accepted_risk" });
    assert.equal(seen[3].url, "/api/v1/finding-mutes/set");
    await c.listFindingMutes({ all: "true" });
    assert.equal(seen[4].url, "/api/v1/finding-mutes?all=true");
    await new XtarwallClient({ baseUrl }).getOpenApi();
    assert.equal(seen[5].auth, undefined, "the OpenAPI document is fetched without a key");
    await assert.rejects(c.getFinding({ id: "missing" }), (e: unknown) => e instanceof XtarwallError && e.status === 404 && e.code === "not_found" && e.message.includes("no such finding"));
    await assert.rejects(c.listSlams(), (e: unknown) => e instanceof XtarwallError && e.status === 402 && e.code === "http_402" && e.message.includes("plan needed"));
    const n = seen.length;
    await assert.rejects(new XtarwallClient({ baseUrl }).listFindings(), (e: unknown) => e instanceof XtarwallError && e.code === "no_api_key");
    assert.equal(seen.length, n, "no request is sent without a key");
  } finally { await new Promise<void>((r) => server.close(() => r())); }
});
