// A pipeline may pass only on the customer's own commit: what "check start" sends, and every way it stops (exit code 4).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { main } from "../src/cli.ts";

const KEY = "xwk_" + "k".repeat(43), ID = "11111111-1111-4111-8111-111111111111", SHA = "a".repeat(40), MERGE = "b".repeat(40), HEAD = "c".repeat(40);
const ZERO = { confirmed: 0, bySeverity: { low: 0, medium: 0, high: 0, critical: 0, unrated: 0 } };
const done = (o: object) => ({ data: { done: true, state: "finished", label: "Finished", text: "x", result: "available", findings: ZERO, ...o } });
async function run(argv: string[], env: Record<string, string>, start: (body: Record<string, unknown>) => [number, unknown], state: unknown = done({ demo: false, sha: SHA })) {
  const out: string[] = [], sent: Record<string, unknown>[] = []; let t = 0;
  const fetchImpl = (async (_u: string, init: RequestInit) => { const post = init.method === "POST"; if (post) sent.push(JSON.parse(String(init.body))); const [status, body] = post ? start(sent.at(-1)!) : [200, state]; return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }); }) as unknown as typeof fetch;
  const code = await main(argv, { out: (s) => out.push(s), err: (s) => out.push(s), env: { XTARWALL_API_KEY: KEY, XTARWALL_URL: "https://console.example.com", ...env }, sleep: async (ms) => { t += ms; }, now: () => t, fetch: fetchImpl });
  return { code, out, text: out.join("\n"), sent };
}
const own = (b: Record<string, unknown>): [number, unknown] => [201, { data: { id: ID, state: "queued", replayed: false, demo: false, host: "app.example.com", repo: b.repo, sha: b.sha, consoleUrl: null } }];
const gh = (o: Record<string, string> = {}) => ({ GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "push", GITHUB_REPOSITORY: "Acme/shop", GITHUB_SHA: SHA, ...o });
const event = (e: unknown) => { const f = join(mkdtempSync(join(tmpdir(), "xw-")), "event.json"); writeFileSync(f, JSON.stringify(e)); return f; };

test("GitHub Actions: repository and commit go by themselves, with or without a host", async () => {
  const a = await run(["check", "start", "--watch"], gh(), own); assert.equal(a.code, 0, a.text); assert.deepEqual(a.sent, [{ repo: "Acme/shop", sha: SHA }]);
  const b = await run(["check", "start", "app.example.com", "--watch"], gh(), own); assert.equal(b.code, 0, b.text); assert.deepEqual(b.sent, [{ host: "app.example.com", repo: "Acme/shop", sha: SHA }]);
});
test("a pull request: the head commit, never the merge commit; a fork or an unknown head stops", async () => {
  const pr = (repo: unknown) => gh({ GITHUB_EVENT_NAME: "pull_request", GITHUB_SHA: MERGE, GITHUB_EVENT_PATH: event({ pull_request: { head: { sha: HEAD, repo } } }) });
  for (const extra of [[], ["--sha", MERGE]]) { const a = await run(["check", "start", "--watch", ...extra], pr({ full_name: "acme/shop" }), own, done({ demo: false, sha: HEAD })); assert.equal(a.code, 0, a.text); assert.equal(a.sent[0].sha, HEAD); }
  for (const r of [{ full_name: "other/shop" }, null, { full_name: 7 }]) { const f = await run(["check", "start"], pr(r), own); assert.equal(f.code, 4); assert.equal(f.sent.length, 0); assert.match(f.text, /fork/); }
  const u = await run(["check", "start"], gh({ GITHUB_EVENT_NAME: "pull_request", GITHUB_SHA: MERGE }), own); assert.equal(u.code, 4); assert.equal(u.sent.length, 0);
});
test("anywhere else: --repo and --sha, and without them nothing is sent", async () => {
  const a = await run(["check", "start", "--repo", "acme/shop", "--sha", SHA.toUpperCase(), "--watch"], {}, own); assert.equal(a.code, 0, a.text); assert.deepEqual(a.sent, [{ repo: "acme/shop", sha: SHA }]);
  for (const argv of [["check", "start", "app.example.com", "--watch"], ["check", "start", "--repo", "acme/shop"], ["check", "start", "--repo", "acme/shop", "--sha", "abc1234"]]) { const r = await run(argv, {}, own); assert.equal(r.code, 4, argv.join(" ")); assert.equal(r.sent.length, 0); assert.match(r.text, /^STOPPED, your commit was not tested/); }
});
test("the owner has not turned Credits on: exit code 4 and the console's own words", async () => {
  const r = await run(["check", "start", "--watch"], gh(), () => [409, { error: { code: "source_via_api_off", message: "An owner can turn it on in the console under Settings, Credits for checks your CI starts." } }]);
  assert.equal(r.code, 4); assert.match(r.text, /STOPPED, your commit was not tested: .*An owner can turn it on/);
});
test("an answer about something else never passes: a demo check, another commit, or a console that does not say", async () => {
  for (const data of [{ id: ID, demo: true }, { id: ID, demo: false, sha: HEAD }, { id: ID, demo: false }, { id: ID }]) assert.equal((await run(["check", "start", "--watch"], gh(), () => [201, { data }])).code, 4, JSON.stringify(data));
  for (const s of [{ demo: true, sha: SHA }, { demo: false, sha: HEAD }, { sha: SHA }]) assert.equal((await run(["check", "start", "--watch"], gh(), own, done(s))).code, 4, JSON.stringify(s));
  assert.equal((await run(["check", "watch", ID], gh(), own, done({ demo: false, sha: HEAD }))).code, 4); assert.equal((await run(["check", "watch", ID], gh(), own)).code, 0);
  assert.equal((await run(["check", "watch", ID], {}, own, done({ demo: true }))).code, 4); assert.equal((await run(["check", "watch", ID], {}, own)).code, 0);
});
test("--demo: the first line says so and it never ends with 0", async () => {
  const demo = (b: Record<string, unknown>): [number, unknown] => [201, { data: { id: ID, demo: true, host: b.host, consoleUrl: null } }];
  for (const w of [[], ["--watch"]]) { const r = await run(["check", "start", "app.example.com", "--demo", ...w], gh(), demo, done({ demo: true, result: "demo" })); assert.equal(r.code, 4, r.text); assert.match(r.out[0], /^DEMO CHECK: .*sample app/); assert.deepEqual(r.sent, [{ host: "app.example.com", demo: true }]); }
  assert.equal((await run(["check", "start", "--demo"], gh(), demo)).sent.length, 0);
});
test("an origin that cannot be read or is a fork stops, also with --repo and --sha, and another workflow's run is compared", async () => {
  const wf = (repo: unknown) => gh({ GITHUB_EVENT_NAME: "workflow_run", GITHUB_SHA: MERGE, GITHUB_EVENT_PATH: event({ workflow_run: { head_sha: HEAD, head_repository: repo } }) });
  const a = await run(["check", "start", "--watch"], wf({ full_name: "acme/shop" }), own, done({ demo: false, sha: HEAD })); assert.equal(a.code, 0, a.text); assert.equal(a.sent[0].sha, HEAD);
  for (const env of [wf({ full_name: "evil/shop" }), wf(null), gh({ GITHUB_EVENT_NAME: "pull_request" }), { CI_MERGE_REQUEST_IID: "1" }, { BUILD_REASON: "PullRequest" }, { CIRCLECI: "true" }, { CIRCLECI: "true", CIRCLE_BRANCH: "pull/3" }, { CHANGE_ID: "1" }, { CHANGE_ID: "1", CHANGE_BRANCH: "x", CHANGE_FORK: "evil" }, { BITBUCKET_PR_ID: "1" }] as Record<string, string>[]) {
    const r = await run(["check", "start", "--repo", "acme/shop", "--sha", SHA], env, own); assert.equal(r.code, 4, JSON.stringify(env)); assert.equal(r.sent.length, 0); assert.match(r.text, /fork/);
  }
});

test("a check that was only started is 5 and says so, one in which no attack ran is 4", async () => {
  for (const env of [gh(), { ...gh(), CI: "true" }]) { const r = await run(["check", "start"], env, own); assert.equal(r.code, 5, r.text); assert.match(r.text, /NO RESULT YET/); assert.equal(r.sent.length, 1); }
  const none = await run(["check", "start", "--watch"], gh(), own, done({ demo: false, sha: SHA, attacks: { ran: 0, planned: 24 }, complete: false })); assert.equal(none.code, 4, none.text); assert.match(none.text, /not one attack ran/);
  assert.equal((await run(["check", "start", "--watch"], gh(), own, done({ demo: false, sha: SHA, attacks: { ran: 23, planned: 24 }, complete: false }))).code, 0);
});
