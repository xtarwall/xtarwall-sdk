// A pipeline may pass only on the customer's own commit: what "check start" sends, and every way it stops (exit code 4).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { main } from "../src/cli.ts";

const KEY = "xwk_" + "k".repeat(43), ID = "11111111-1111-4111-8111-111111111111", SHA = "a".repeat(40), MERGE = "b".repeat(40), HEAD = "c".repeat(40);
const ZERO = { confirmed: 0, bySeverity: { low: 0, medium: 0, high: 0, critical: 0, unrated: 0 } };
const done = (o: object) => ({ data: { done: true, state: "finished", label: "Finished", text: "x", result: "available", findings: ZERO, attacks: { ran: 24, planned: 24 }, ...o } });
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
  const wf = (repo: unknown) => gh({ GITHUB_EVENT_NAME: "workflow_run", GITHUB_SHA: MERGE, GITHUB_EVENT_PATH: event({ workflow_run: { event: "pull_request", head_sha: HEAD, head_repository: repo } }) });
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

test("an empty --sha or --repo is a name that is missing: code 4, nothing is sent and no result is believed", async () => {
  const other = done({ demo: false, sha: HEAD }), mine = done({ demo: false, sha: SHA });
  for (const env of [{}, { CI: "true" }, gh()] as Record<string, string>[]) for (const empty of [["--sha", ""], ["--sha="], ["--sha", " "], ["--repo", ""], ["--repo", "", "--sha", SHA], ["--repo", "acme/shop", "--sha", ""]]) {
    for (const state of [other, mine]) { const w = await run(["check", "watch", ID, ...empty], env, own, state); assert.equal(w.code, 4, `${JSON.stringify(env)} ${empty}`); assert.match(w.text, /^STOPPED, your commit was not tested: --(sha|repo) is empty/); }
    const s = await run(["check", "start", "--watch", ...empty], env, own); assert.equal(s.code, 4); assert.equal(s.sent.length, 0);
  }
});
test("check watch in any pipeline needs the commit: without one a result of another commit could pass", async () => {
  for (const env of [{ CI: "true" }, { CI: "1" }, { GITLAB_CI: "true", CI_PIPELINE_SOURCE: "push" }, { TF_BUILD: "True" }, { JENKINS_URL: "https://ci.example" }, { CIRCLECI: "true", CIRCLE_BRANCH: "x" }] as Record<string, string>[]) {
    assert.equal((await run(["check", "watch", ID], env, own, done({ demo: false, sha: HEAD }))).code, 4, JSON.stringify(env));
    assert.equal((await run(["check", "watch", ID, "--sha", SHA], env, own)).code, 0, JSON.stringify(env));
  }
  assert.equal((await run(["check", "watch", ID, "--repo", "acme/shop"], {}, own)).code, 4);
});
test("GitHub events: only those whose GITHUB_SHA is the commit in question, every other one is code 4, also with --sha", async () => {
  for (const name of ["push", "create", "release", "merge_group", "schedule", "workflow_dispatch", "deployment", "deployment_status"]) { const r = await run(["check", "start", "--watch"], gh({ GITHUB_EVENT_NAME: name }), own); assert.equal(r.code, 0, name); assert.equal(r.sent[0].sha, SHA); }
  const comment = { issue: { number: 7, pull_request: { url: "https://api.github.com/repos/acme/shop/pulls/7" } }, comment: { body: "/check" }, repository: { full_name: "acme/shop" } };
  for (const name of ["issue_comment", "issues", "repository_dispatch", "check_run", "check_suite", "status", "delete", "registry_package", "discussion_comment", "watch", "new_event", ""]) for (const sha of [[], ["--sha", SHA], ["--sha", HEAD]]) {
    const env = gh({ GITHUB_EVENT_NAME: name, GITHUB_EVENT_PATH: event(comment) });
    const s = await run(["check", "start", "--watch", ...sha], env, own); assert.equal(s.code, 4, name); assert.equal(s.sent.length, 0); assert.match(s.text, /does not say which commit/);
    assert.equal((await run(["check", "watch", ID, ...sha], env, own)).code, 4, name);
  }
  const none = gh(); delete (none as Record<string, string>).GITHUB_EVENT_NAME; assert.equal((await run(["check", "start", "--watch"], none, own)).code, 4);
  // an event nobody knows yet that carries the head of a pull request of our own is fine
  const fresh = (full_name: string) => gh({ GITHUB_EVENT_NAME: "new_event", GITHUB_SHA: MERGE, GITHUB_EVENT_PATH: event({ pull_request: { head: { sha: HEAD, repo: { full_name } } } }) });
  const ok = await run(["check", "start", "--watch"], fresh("acme/shop"), own, done({ demo: false, sha: HEAD })); assert.equal(ok.code, 0, ok.text); assert.equal(ok.sent[0].sha, HEAD);
  assert.equal((await run(["check", "start", "--watch"], fresh("evil/shop"), own)).code, 4);
  assert.equal((await run(["check", "start", "--watch"], gh({ GITHUB_EVENT_PATH: event({ deleted: true }) }), own)).code, 4, "a deleted branch");
});
test("a workflow after another one: only when the first was started by an event that names the commit", async () => {
  const wf = (name: unknown) => gh({ GITHUB_EVENT_NAME: "workflow_run", GITHUB_SHA: MERGE, GITHUB_EVENT_PATH: event({ workflow_run: { event: name, head_sha: HEAD, head_repository: { full_name: "acme/shop" } } }) });
  for (const name of ["push", "pull_request", "pull_request_target"]) assert.equal((await run(["check", "start", "--watch"], wf(name), own, done({ demo: false, sha: HEAD }))).code, 0, name);
  for (const name of ["issue_comment", "workflow_run", "repository_dispatch", undefined, 7]) { const r = await run(["check", "start", "--watch"], wf(name), own, done({ demo: false, sha: HEAD })); assert.equal(r.code, 4, String(name)); assert.equal(r.sent.length, 0); }
});
test("GitLab: a chat command, a scan of its own and an unknown source name no change", async () => {
  const named = ["check", "start", "--repo", "acme/shop", "--sha", SHA, "--watch"];
  for (const src of ["push", "web", "schedule", "trigger"]) assert.equal((await run(named, { GITLAB_CI: "true", CI_PIPELINE_SOURCE: src }, own)).code, 0, src);
  for (const src of ["chat", "ondemand_dast_scan", "external", "", "later"]) { const r = await run(named, { GITLAB_CI: "true", CI_PIPELINE_SOURCE: src }, own); assert.equal(r.code, 4, src); assert.equal(r.sent.length, 0); }
});
test("other empty or unknown values: no option and no word may be empty, and a count nobody knows is not a pass", async () => {
  for (const argv of [["check", "start", "", "--watch"], ["check", "watch", ""], ["check", "start", "--watch", "--id", ""], ["check", "start", "--watch", "--fail-on", ""], ["findings", ""], ["findings", "--limit", ""], ["evidence", "--out", ""], ["mute", ID, "--reason", ""], ["check", "start", "app.example.com", "--demo", "--sha", ""]]) { const r = await run(argv, gh(), own); assert.equal(r.code, 2, argv.join(" ")); assert.equal(r.sent.length, 0); }
  for (const attacks of [null, undefined, {}, { ran: null }, { ran: "24" }]) { const r = await run(["check", "start", "--watch"], gh(), own, done({ demo: false, sha: SHA, attacks })); assert.equal(r.code, 4, JSON.stringify(attacks)); assert.match(r.text, /does not say that any attack ran/); }
  const demo = await run(["check", "start", "app.example.com", "--demo", "--watch"], gh(), () => [201, { data: { id: ID, demo: true } }]); assert.equal(demo.code, 4, "a demo start is never 0, also when the console then answers with something else");
});
