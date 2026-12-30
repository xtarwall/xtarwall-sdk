// The API key never leaves its origin on a redirect, is never shown when the client is printed,
// dot ids never reach another endpoint, and a response body is read up to a cap. Two local servers, no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { inspect } from "node:util";
import { DEFAULT_MAX_RESPONSE_BYTES, XtarwallClient, XtarwallError } from "../src/index.ts";

type Hit = { url: string; auth: string | undefined };
async function serve(fn: (q: IncomingMessage, s: ServerResponse, hits: Hit[]) => void): Promise<{ server: Server; port: number; hits: Hit[] }> {
  const hits: Hit[] = [];
  const server = createServer((q, s) => { hits.push({ url: q.url!, auth: q.headers.authorization }); fn(q, s, hits); });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return { server, port: (server.address() as AddressInfo).port, hits };
}
const close = (s: Server) => new Promise<void>((r) => s.close(() => r()));
const json = (s: ServerResponse, status: number, v: unknown) => { s.writeHead(status, { "content-type": "application/json" }); s.end(JSON.stringify(v)); };

test("a redirect to another host or port is refused and the second server gets nothing; same-origin keeps the key", async () => {
  const b = await serve((_q, s) => json(s, 200, { data: [] }));
  let target = "";
  const a = await serve((q, s) => {
    if (q.url!.startsWith("/api/v1/findings?")) { s.writeHead(302, { location: target }); return s.end(); }
    if (q.url === "/api/v1/checks") { s.writeHead(307, { location: "/api/v1/checks-moved" }); return s.end(); }
    return json(s, 200, { data: [], at: q.url });
  });
  try {
    const c = new XtarwallClient({ baseUrl: `http://127.0.0.1:${a.port}`, apiKey: "xwk_SECRET" });
    for (const t of [`http://localhost:${b.port}/api/v1/findings`, `http://127.0.0.1:${b.port}/api/v1/findings`]) {
      target = t;
      await assert.rejects(c.listFindings({ limit: 1 }), (e: unknown) => e instanceof XtarwallError && e.code === "cross_origin_redirect" && e.status === 302 && !e.message.includes("xwk_SECRET"), t);
    }
    assert.deepEqual(b.hits, [], "the other origin received no request at all (so no key)");
    const r = await c.listChecks();
    assert.deepEqual(r, { data: [], at: "/api/v1/checks-moved" });
    assert.deepEqual(a.hits.slice(-2).map((h) => h.auth), ["Bearer xwk_SECRET", "Bearer xwk_SECRET"], "a same-origin hop keeps the key");
  } finally { await close(a.server); await close(b.server); }
});

test("the key is never shown by util.inspect, JSON.stringify or String()", () => {
  const c = new XtarwallClient({ baseUrl: "http://127.0.0.1:1", apiKey: "xwk_SECRET" });
  for (const s of [inspect(c, { showHidden: true, depth: 9 }), JSON.stringify(c), String(c), `${Object.values(c)}`]) assert.ok(!s.includes("xwk_SECRET"), s);
});

test("ids '', '.' and '..' are refused before any request", async () => {
  const a = await serve((_q, s) => json(s, 200, { data: [] }));
  try {
    const c = new XtarwallClient({ baseUrl: `http://127.0.0.1:${a.port}`, apiKey: "xwk_SECRET" });
    for (const id of ["", ".", ".."]) await assert.rejects(c.getFinding({ id }), (e: unknown) => e instanceof XtarwallError && e.code === "bad_path_param", JSON.stringify(id));
    assert.deepEqual(a.hits, []);
    await c.getFinding({ id: "..." });
    assert.equal(a.hits[0].url, "/api/v1/findings/...", "only the exact dot segments are refused");
  } finally { await close(a.server); }
});

test("a response body past maxResponseBytes is an error (default 16 MiB), success and error bodies alike", async () => {
  assert.equal(DEFAULT_MAX_RESPONSE_BYTES, 16 * 1024 * 1024);
  const big = "x".repeat(4096);
  const a = await serve((q, s) => {
    if (q.url === "/api/v1/slams") { s.writeHead(500, { "content-type": "text/plain" }); return s.end(big); }
    s.writeHead(200, { "content-type": "application/json" }); s.write('{"pad":"'); s.write(big); s.end('"}');
  });
  try {
    const c = new XtarwallClient({ baseUrl: `http://127.0.0.1:${a.port}`, apiKey: "k", maxResponseBytes: 1024 });
    await assert.rejects(c.listFindings(), (e: unknown) => e instanceof XtarwallError && e.code === "response_too_large" && e.status === 200);
    await assert.rejects(c.listSlams(), (e: unknown) => e instanceof XtarwallError && e.code === "response_too_large" && e.status === 500);
    const ok = await new XtarwallClient({ baseUrl: `http://127.0.0.1:${a.port}`, apiKey: "k" }).listFindings();
    assert.equal((ok as { pad: string }).pad.length, 4096, "under the default cap the body is read whole");
  } finally { await close(a.server); }
});

const KEY = "xwk_" + "S".repeat(43);
const failsWith = (code: string, not: string[] = []) => (e: unknown) => e instanceof XtarwallError && e.code === code && [KEY, ...not].every((x) => !inspect(e).includes(x));
test("a key is trimmed; one a header cannot carry is refused at once and never repeated", async () => {
  const a = await serve((_q, s) => json(s, 200, { data: [] }));
  try {
    const baseUrl = `http://127.0.0.1:${a.port}`;
    await new XtarwallClient({ baseUrl, apiKey: ` \t${KEY}\r\n` }).listFindings();
    assert.equal(a.hits[0].auth, `Bearer ${KEY}`);
    for (const bad of [`${KEY}\n${KEY}`, `${KEY}\r\nx: y`, `${KEY} ${KEY}`, `${KEY}\u00e9`, `${KEY}\u0000`, `${KEY}\u200b`]) assert.throws(() => new XtarwallClient({ baseUrl, apiKey: bad }), failsWith("bad_api_key"), JSON.stringify(bad.slice(47)));
    await assert.rejects(new XtarwallClient({ baseUrl, apiKey: " \n" }).listFindings(), failsWith("no_api_key"));
    assert.equal(a.hits.length, 1);
  } finally { await close(a.server); }
});

test("only https, or http on this machine; the address is never repeated", () => {
  for (const bad of ["http://console.example.com", "http://127.0.0.1.example.com", "http://localhost.example.com", "http://localhost@example.com", "http://[::1].example.com", "http://0.0.0.0", "https://user:PASSWORD@console.example.com", "ftp://localhost", "//console.example.com", "console.example.com", "https://", "https://console.example.com?a=1", "https://console.example.com#a"])
    assert.throws(() => new XtarwallClient({ baseUrl: bad, apiKey: KEY }), failsWith("bad_base_url", ["PASSWORD"]), bad);
  for (const ok of ["https://console.example.com", "https://console.example.com/xtarwall/", "http://localhost:8787", "http://127.0.0.1", "http://[::1]:8787", "", undefined]) new XtarwallClient({ baseUrl: ok, apiKey: KEY });
});

test("30 seconds by default, settable, also for a body that never ends; a start is sent once; signal stops a call", { timeout: 20_000 }, async () => {
  assert.equal(new XtarwallClient().timeoutMs, 30_000);
  for (const bad of [0, -1, NaN, Infinity]) assert.throws(() => new XtarwallClient({ timeoutMs: bad }), failsWith("bad_timeout"));
  const a = await serve((q, s) => { if (q.method === "POST") { q.socket.destroy(); return; } if (q.url === "/api/v1/slams") { s.writeHead(200); s.write("{"); } });
  try {
    const c = new XtarwallClient({ baseUrl: `http://127.0.0.1:${a.port}`, apiKey: KEY, timeoutMs: 150 });
    await assert.rejects(c.listFindings(), failsWith("timeout")); await assert.rejects(c.listSlams(), failsWith("timeout"));
    const deaf = new XtarwallClient({ apiKey: KEY, timeoutMs: 50, fetch: (() => new Promise(() => {})) as unknown as typeof fetch });
    await assert.rejects(deaf.listFindings(), failsWith("timeout"), "a fetch that ignores the signal");
    const n = a.hits.length;
    await assert.rejects(c.startRun({ idempotencyKey: "once-0001" }, { host: "app.example" }), (e: unknown) => !inspect(e).includes(KEY));
    await new Promise((r) => setTimeout(r, 100)); assert.equal(a.hits.length, n + 1, "a dropped start is not sent again");
    const ac = new AbortController(), held = new XtarwallClient({ baseUrl: `http://127.0.0.1:${a.port}`, apiKey: KEY, signal: ac.signal });
    const p = held.listFindings(); setTimeout(() => ac.abort(new Error("mine")), 20); await assert.rejects(p, /mine/); await assert.rejects(held.listFindings(), /mine/);
  } finally { a.server.closeAllConnections(); await close(a.server); }
});

test("Retry-After is on the error, and the client does not retry", async () => {
  const a = await serve((q, s) => { s.writeHead(429, { "content-type": "application/json", ...(q.url === "/api/v1/slams" ? {} : { "retry-after": "7" }) }); s.end('{"error":{"code":"rate_limited","message":"wait"}}'); });
  try {
    const c = new XtarwallClient({ baseUrl: `http://127.0.0.1:${a.port}`, apiKey: KEY });
    await assert.rejects(c.listFindings(), (e: unknown) => e instanceof XtarwallError && e.code === "rate_limited" && e.retryAfter === 7);
    await assert.rejects(c.listSlams(), (e: unknown) => e instanceof XtarwallError && e.retryAfter === null);
    assert.equal(a.hits.length, 2);
  } finally { await close(a.server); }
});
