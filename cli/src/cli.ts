// Xtarwall command line. It talks to the public API through @xtarwall/sdk and holds no rules of its own: the console
// decides what the key may do. The key is read from XTARWALL_API_KEY only, so it never lands in a shell history or a
// process list, and it is never printed.
// Exit codes: 0 = done, or a check that finished with nothing proven at the --fail-on level
//             1 = a check finished and proved a finding at that level or above
//             2 = no answer: wrong use, no key, refused, unavailable, stopped or timed out. Never treat 2 as a pass.
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { XtarwallClient, XtarwallError, type Run } from "@xtarwall/sdk";

export const VERSION = "0.1.0";
const HELP = `xtarwall ${VERSION}

  xtarwall whoami                      what your key may do
  xtarwall overview                    apps and open findings at a glance
  xtarwall apps                        your apps, last run and freshness
  xtarwall freshness                   how fresh each app's last assessment is
  xtarwall runs                        your newest runs
  xtarwall findings [id]               findings, or one of them
  xtarwall mute <finding id>           mute a finding (--reason accepted_risk, false_positive, wont_fix or other)
  xtarwall unmute <finding id>         undo it
  xtarwall checks [id]                 checks, or one of them
  xtarwall check start <host>          start a check (--watch waits for the result)
  xtarwall check watch <id>            wait for a check that is already running
  xtarwall incidents [id]              live defense incidents, or one of them
  xtarwall timelines [id]              incident timelines, or one of them
  xtarwall evidence                    the evidence pack (--from, --to, --out file.json)
  xtarwall slams                       holes that are closed right now
  xtarwall slam <finding id> --yes     close one proven hole (--seconds 300 to 2592000)

Options
  --json               print the API's answer as JSON
  --url <address>      a console of your own (or XTARWALL_URL)
  --limit, --offset    page through findings
  --fail-on <level>    any (default), low, medium, high or critical. Unrated findings always count
  --timeout <minutes>  how long --watch waits (default 60)
  --id <text>          the same text on every retry of one start, so a retry never starts a second check

The key comes from XTARWALL_API_KEY. Make one in the console under Connect.
Exit codes: 0 nothing proven, 1 a finding was proven, 2 no answer (never a pass).
`;
const HUMAN: Record<string, string> = { approve: "Approvals", approvals: "Approvals", contain: "Contained", release: "Contained", consent: "Get started", domain: "Get started", domains: "Get started", members: "Members", keys: "Connect", billing: "Billing", delete: "Data deletion" };
const LEVELS = ["low", "medium", "high", "critical"] as const;

interface Io { out(s: string): void; err(s: string): void; env: Record<string, string | undefined>; sleep(ms: number): Promise<void>; now(): number; fetch?: typeof fetch }
class Usage extends Error {}
/** text from the API may not move the cursor or recolour the terminal */
const clean = (v: unknown) => String(v ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ");

function table(head: string[], rows: unknown[][]): string {
  if (!rows.length) return "Nothing to show.";
  const all = [head, ...rows.map((r) => r.map((c) => (c === null || c === undefined || c === "" ? "-" : clean(c))))];
  const w = head.map((_, i) => Math.max(...all.map((r) => String(r[i]).length)));
  return all.map((r) => r.map((c, i) => (i === r.length - 1 ? String(c) : String(c).padEnd(w[i]))).join("  ")).join("\n");
}
/** The key goes only to https, or to this machine. */
function address(raw: string): string {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Usage("--url must be a full address like https://console.example.com"); }
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]";
  if (u.username || u.password || (u.protocol !== "https:" && !(u.protocol === "http:" && local))) throw new Usage("--url must start with https:// (http:// only for this machine)");
  return u.origin;
}
/** 0, 1 or 2 for a finished run. Anything that is not a readable result is 2. */
export function verdict(r: Run, failOn: string): number {
  if (r.done !== true || r.result !== "available" || !r.findings || typeof r.findings.confirmed !== "number") return 2;
  if (r.findings.confirmed === 0) return 0;
  if (failOn === "any") return 1;
  const by = (r.findings.bySeverity ?? {}) as Record<string, unknown>;
  const n = (k: string) => (typeof by[k] === "number" ? by[k] as number : NaN);
  const counted = [...LEVELS, "unrated"].reduce((a, k) => a + n(k), 0);
  if (counted !== r.findings.confirmed) return 1; // counts that do not add up are never a pass
  return n("unrated") > 0 || LEVELS.slice(LEVELS.indexOf(failOn as typeof LEVELS[number])).some((k) => n(k) > 0) ? 1 : 0;
}

export async function main(argv: string[], io: Io): Promise<number> {
  try {
    const { values: o, positionals: a } = (() => {
      try {
        return parseArgs({ args: argv, allowPositionals: true, strict: true, options: {
          json: { type: "boolean" }, help: { type: "boolean", short: "h" }, version: { type: "boolean" }, url: { type: "string" }, limit: { type: "string" }, offset: { type: "string" },
          reason: { type: "string" }, watch: { type: "boolean" }, "fail-on": { type: "string" }, timeout: { type: "string" }, id: { type: "string" }, from: { type: "string" }, to: { type: "string" }, out: { type: "string" }, yes: { type: "boolean" }, seconds: { type: "string" } } });
      } catch (e) { throw new Usage(e instanceof Error ? e.message.split("\n")[0] : "wrong options"); }
    })();
    if (o.version) { io.out(VERSION); return 0; }
    if (o.help || a[0] === "help" || !a.length) { io.out(HELP); return a.length || o.help ? 0 : 2; }
    const cmd = a[0];
    if (Object.hasOwn(HUMAN, cmd)) { io.err(`This is only for a signed-in person. Do it in the console under ${HUMAN[cmd]}. No key can do it.`); return 2; }
    const int = (v: string | undefined, name: string, min: number, max: number) => {
      if (v === undefined) return undefined;
      if (!/^[0-9]{1,8}$/.test(v) || Number(v) < min || Number(v) > max) throw new Usage(`--${name} must be a whole number from ${min} to ${max}`);
      return Number(v);
    };
    const args = (n: number, m = n) => { if (a.length < n || a.length > m) throw new Usage(`wrong number of words after "${cmd}"`); };
    const failOn = o["fail-on"] ?? "any";
    if (failOn !== "any" && !(LEVELS as readonly string[]).includes(failOn)) throw new Usage("--fail-on must be any, low, medium, high or critical");
    const timeoutMin = int(o.timeout, "timeout", 1, 1440) ?? 60;
    const base = address(o.url ?? (io.env.XTARWALL_URL || "https://console.xtarwall.com"));
    const known = ["whoami", "overview", "apps", "freshness", "runs", "findings", "mute", "unmute", "checks", "check", "incidents", "timelines", "evidence", "slams", "slam"];
    if (!known.includes(cmd)) throw new Usage(`there is no command "${clean(cmd)}"`);
    const key = (io.env.XTARWALL_API_KEY ?? "").trim();
    if (!key) { io.err("Set XTARWALL_API_KEY first. An owner or admin makes a key in the console under Connect."); return 2; }
    if (!/^xwk_[A-Za-z0-9_-]{43}$/.test(key)) { io.err("XTARWALL_API_KEY does not look like an Xtarwall key. Copy it again from the console."); return 2; }
    const ci = io.env.CI === "true" || io.env.CI === "1";
    const x = new XtarwallClient({ baseUrl: base, apiKey: key, headers: { "user-agent": `xtarwall-${ci ? "ci" : "cli"}/${VERSION}` }, ...(io.fetch ? { fetch: io.fetch } : {}) });
    const show = (v: unknown, text: () => string) => { io.out(o.json ? JSON.stringify(v, null, 2) : text()); return 0; };
    const raw = (v: unknown) => show(v, () => JSON.stringify(v, null, 2).replace(/[\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " "));

    const watch = async (id: string): Promise<number> => {
      const end = io.now() + timeoutMin * 60_000;
      let last = "", misses = 0, pause = 15_000;
      for (;;) {
        let r: Run | null = null;
        pause = 15_000;
        try { r = (await x.getRun({ id })).data ?? {}; misses = 0; }
        catch (e) {
          // a short network or server fault is retried; a refusal (4xx other than 429) is the answer
          if (e instanceof XtarwallError && e.status >= 400 && e.status < 500 && e.status !== 429) throw e;
          if (++misses >= 5) throw e;
          if (e instanceof XtarwallError && e.retryAfter !== null) pause = Math.max(pause, e.retryAfter * 1000);
        }
        if (r) {
          if (r.done) {
            const code = verdict(r, failOn);
            if (o.json) io.out(JSON.stringify(r, null, 2));
            else {
              const by = Object.entries((r.findings?.bySeverity ?? {}) as Record<string, number>).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${k}`).join(", ");
              io.out(code === 2 ? `No result: ${clean(r.label)}. ${clean(r.text)} (${clean(r.resultReason ?? r.state)})` : `${clean(r.label)}. Proven findings: ${r.findings?.confirmed}${by ? ` (${by})` : ""}.`);
              if (r.consoleUrl) io.out(clean(r.consoleUrl));
            }
            return code;
          }
          if (r.label !== last) { last = String(r.label ?? ""); io.err(`${clean(r.label)}...`); }
        }
        if (io.now() >= end) { io.err(`Still running after ${timeoutMin} minutes. Carry on with: xtarwall check watch ${clean(id)}`); return 2; }
        await io.sleep(Math.min(pause, Math.max(1000, end - io.now())));
      }
    };

    switch (cmd) {
      case "whoami": { args(1); const v = await x.getKey(); return show(v, () => `Key ${clean(v.data.keyPrefix)}...${v.data.expiresAt ? `, expires ${clean(v.data.expiresAt).slice(0, 10)}` : ", no expiry"}\nIt may:\n${v.data.rights.map((r) => `  ${clean(r.label)}`).join("\n")}\nOnly a signed-in person can:\n${v.data.humanOnly.map((h) => `  ${clean(h.action)}`).join("\n")}`); }
      case "overview": { args(1); const v = await x.getOverview(); return show(v, () => `Apps: ${v.data.apps}\nOpen proven findings: ${v.data.openFindings.total}\n${Object.entries(v.data.openFindings.bySeverity ?? {}).map(([k, n]) => `  ${clean(k)}: ${n}`).join("\n")}`); }
      case "apps": { args(1); const v = await x.listApps(); return show(v, () => table(["APP", "OPEN", "SUSPECTED", "FRESHNESS", "LAST DONE"], v.data.map((r) => [r.app, r.openConfirmed, r.suspected, r.freshness, r.lastCompletedAt]))); }
      case "freshness": { args(1); const v = await x.getFreshness(); return show(v, () => table(["APP", "STATUS", "LAST ASSESSED", "NEXT DUE"], v.data.apps.map((r) => [r.app, r.status, r.lastAssessedAt, r.nextDueAt]))); }
      case "runs": { args(1); const v = await x.listAppRuns(); return show(v, () => table(["RUN", "APP", "STATUS", "STARTED", "FINISHED"], v.data.map((r) => [r.id, r.app, r.status, r.startedAt, r.finishedAt]))); }
      case "findings": {
        args(1, 2);
        if (a[1]) return raw(await x.getFinding({ id: a[1] }));
        const v = await x.listFindings({ limit: int(o.limit, "limit", 1, 200), offset: int(o.offset, "offset", 0, 1_000_000) });
        return show(v, () => `${table(["FINDING", "SEVERITY", "STATE", "CLASS", "APP"], v.data.map((f) => [f.id, f.severity ?? "not rated", f.state, f.class, f.applicationId]))}\n${v.data.length} of ${v.total}`);
      }
      case "mute": case "unmute": {
        args(2);
        const reason = o.reason as "accepted_risk" | "false_positive" | "wont_fix" | "other" | undefined;
        const v = await x.setFindingMute({ findingId: a[1], muted: cmd === "mute", ...(cmd === "mute" && reason ? { reason } : {}) });
        return show(v, () => `${cmd === "mute" ? "Muted" : "Unmuted"} ${clean(a[1])}${v.replayed ? " (it already was)" : ""}.`);
      }
      case "checks": { args(1, 2); if (a[1]) return raw(await x.getCheck({ id: a[1] })); const v = await x.listChecks(); return show(v, () => table(["CHECK", "HOST", "STATE", "OUTCOME", "QUEUED"], v.data.map((c) => [c.id, c.host, c.state, c.outcome, c.queuedAt]))); }
      case "check": {
        args(3);
        if (a[1] === "watch") return await watch(a[2]);
        if (a[1] !== "start") throw new Usage('use "check start <host>" or "check watch <id>"');
        const startId = o.id ?? `cli-${randomUUID()}`;
        const v = await x.startRun({ idempotencyKey: startId }, { host: a[2] }).catch((e: unknown) => {
          if (!(e instanceof XtarwallError) || e.status === 0) io.err(`The answer was lost. Try again with --id ${clean(startId)} so that no second check starts.`);
          throw e;
        });
        const id = v.data?.id;
        if (!id) { io.err("The console did not name the check it started."); return 2; }
        if (!o.watch) return show(v, () => `${v.data?.replayed ? "Already started" : "Started"}: ${clean(id)}\nFollow it with: xtarwall check watch ${clean(id)}`);
        io.err(`${v.data?.replayed ? "Already started" : "Started"}: ${clean(id)}`);
        return await watch(id);
      }
      case "incidents": { args(1, 2); if (a[1]) return raw(await x.getIncident({ id: a[1] })); const v = await x.listIncidents(); return show(v, () => table(["INCIDENT", "OPENED", "LAST SEEN", "REQUESTS", "BLOCKED"], v.data.map((i) => [i.id, i.openedAt, i.lastSeenAt, i.events, i.blocked]))); }
      case "timelines": { args(1, 2); if (a[1]) return raw(await x.getIncidentTimeline({ id: a[1] })); const v = await x.listIncidentTimelines(); return show(v, () => table(["INCIDENT", "DETECTED", "STEPS"], v.data.map((t) => [t.id, t.detectedAt, t.entryCount]))); }
      case "evidence": {
        args(1);
        const v = await x.getEvidencePack({ from: o.from, to: o.to });
        if (!o.out) return raw(v);
        try { writeFileSync(o.out, JSON.stringify(v, null, 2) + "\n", { flag: "wx", mode: 0o600 }); } catch { io.err(`Could not write ${clean(o.out)}. The file may already exist.`); return 2; }
        io.out(`Saved ${clean(o.out)}`); return 0;
      }
      case "slams": { args(1); const v = await x.listSlams(); return show(v, () => table(["SLAM", "FINDING", "UNTIL"], v.data.map((s) => [s.id, s.findingId, s.until]))); }
      default: {
        args(2);
        const seconds = int(o.seconds, "seconds", 300, 2_592_000);
        if (!o.yes) { io.err("This closes the proven route on your live app. Add --yes to go ahead."); return 2; }
        const v = await x.applySlam({ findingId: a[1], ...(seconds === undefined ? {} : { seconds }) });
        return show(v, () => `${v.alreadyActive ? "Already closed" : "Closed"} until ${clean(v.data.until)}.`);
      }
    }
  } catch (e) {
    if (e instanceof Usage) { io.err(`${e.message}\nRun xtarwall --help to see every command.`); return 2; }
    if (e instanceof XtarwallError) { io.err(clean(e.message)); return 2; }
    io.err(`Could not reach the console${e instanceof Error && e.name === "TimeoutError" ? " in time" : ""}. Check the address and your connection.`);
    return 2;
  }
}
