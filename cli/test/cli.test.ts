// The command line against a scripted API: exit codes, what it refuses and that the key is never printed or sent astray.
// Run "npm install" in this folder first. It fetches the SDK the command line uses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { main, verdict } from "../src/cli.ts";

const KEY = "xwk_" + "k".repeat(43), ID = "11111111-1111-4111-8111-111111111111", SHA = "a".repeat(40);
function run(argv: string[], answers: (url: URL, init: RequestInit) => [number, unknown], env: Record<string, string> = {}) {
  const out: string[] = [], calls: { url: URL; init: RequestInit }[] = []; let t = 0;
  const fetchImpl = (async (u: string, init: RequestInit) => { const url = new URL(u); calls.push({ url, init }); const [status, body] = answers(url, init); return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }); }) as unknown as typeof fetch;
  return main(argv, { out: (s) => out.push(s), err: (s) => out.push(s), env: { XTARWALL_API_KEY: KEY, XTARWALL_URL: "https://console.example.com", ...env }, sleep: async (ms) => { t += ms; }, now: () => t, fetch: fetchImpl }).then((code) => ({ code, text: out.join("\n"), calls }));
}
const finished = (confirmed: number, by: Record<string, number>) => ({ done: true, result: "available", findings: { confirmed, bySeverity: by }, attacks: { ran: 24, planned: 24 } }) as never;

test("exit codes: 0 only for a finished check with a readable result and nothing at the level", () => {
  assert.equal(verdict(finished(0, {}), "any"), 0); assert.equal(verdict(finished(1, { low: 1 }), "any"), 1);
  const z = { low: 0, medium: 0, high: 0, critical: 0, unrated: 0 };
  assert.equal(verdict(finished(1, { ...z, low: 1 }), "high"), 0); assert.equal(verdict(finished(1, { ...z, critical: 1 }), "high"), 1);
  assert.equal(verdict(finished(1, { ...z, unrated: 1 }), "critical"), 1); assert.equal(verdict(finished(2, { ...z, low: 1 }), "high"), 1);
  for (const r of [{}, { done: true, result: "unavailable" }, { done: false }, { done: true, result: "available", findings: null }]) assert.equal(verdict(r as never, "any"), 2);
});
test("start and watch: one start, waits, survives a short fault, stops at a refusal and at the timeout", async () => {
  let n = 0;
  const ok = await run(["check", "start", "app.example.com", "--repo", "acme/shop", "--sha", SHA, "--watch"], (u, i) => i.method === "POST" ? [201, { data: { id: ID, demo: false, sha: SHA } }] : ++n === 1 ? [200, { data: { done: false, label: "Running" } }] : n === 2 ? [503, { error: { code: "unavailable", message: "x" } }] : [200, { data: { ...finished(0, {}) as object, demo: false, sha: SHA } }]);
  assert.equal(ok.code, 0); assert.equal(ok.calls.filter((c) => c.init.method === "POST").length, 1);
  assert.equal((await run(["check", "watch", ID], () => [404, { error: { code: "not_found", message: "no such run" } }])).calls.length, 1);
  const slow = await run(["check", "watch", ID, "--timeout", "1"], () => [200, { data: { done: false, label: "Running" } }]); assert.equal(slow.code, 2); assert.match(slow.text, /Still running/);
});
test("the key goes only to https or this machine, comes only from the environment and is never printed", async () => {
  for (const u of ["http://console.example.com", "https://a:b@x.com", "nope"]) { const r = await run(["findings", "--url", u], () => [200, {}]); assert.equal(r.code, 2); assert.equal(r.calls.length, 0); }
  assert.equal((await run(["findings", "--key", KEY], () => [200, {}])).code, 2);
  for (const argv of [["findings"], ["whoami"], ["slams"]]) { const r = await run(argv, () => [401, { error: { code: "unauthorized", message: "no" } }]); assert.equal(r.code, 2); assert.ok(!r.text.includes(KEY)); }
});
test("person-only words, slam without --yes and terminal control characters", async () => {
  for (const w of ["approve", "release", "consent", "members", "billing", "delete"]) { const r = await run([w, "x"], () => [200, {}]); assert.equal(r.code, 2); assert.equal(r.calls.length, 0); assert.match(r.text, /only for a signed-in person/); }
  assert.equal((await run(["slam", ID], () => [200, {}])).calls.length, 0);
  const r = await run(["apps"], () => [200, { data: [{ app: "a\u001b[2Jb\u202e", openConfirmed: 0, suspected: 0, freshness: "fresh", lastCompletedAt: null }], total: 1 }]); assert.ok(!/[\u001b\u202e]/.test(r.text));
});
