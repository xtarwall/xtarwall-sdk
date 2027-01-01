// GENERATED from the public OpenAPI document (https://console.xtarwall.com/api/v1/openapi.json). Do not edit by hand.
// Xtarwall public API 1.0.0. No dependencies: it uses the runtime's own fetch.
export const SDK_VERSION = "0.2.0";
/** sha256 of the copy of the OpenAPI document this client was generated from (the served copy is laid out differently). */
export const OPENAPI_SHA256 = "b409c36397c041f285210db7508616d9d4a19c2c5044cc4aea63cf9e5f60b1e7";
export const GENERATOR_VERSION = "1.2.0";
export const API_VERSION = "1.0.0";
/** How much of a response body is read by default (16 MiB); past it a call fails with "response_too_large". */
export const DEFAULT_MAX_RESPONSE_BYTES = 16 * 1024 * 1024;
/** How long one call may take by default, redirects and body included; past it the call fails with "timeout". */
export const DEFAULT_TIMEOUT_MS = 30000;

export type KeyOne = { data: { orgId: string; keyPrefix: string; expiresAt: string | null; rights: KeyRight[]; notGiven: KeyRight[]; humanOnly: { id: string; action: string; message: string }[] } };
export type KeyRight = { id: string; label: string };
export type OverviewOne = { data: { generatedAt: string; apps: number; freshnessStatus: string; openFindings: { total: number; bySeverity?: { [key: string]: number }; byProduct?: { [key: string]: number } }; findings: { proven?: number; detected?: number; noIssue?: number; notAssessed?: number; openConfirmed?: number; closedConfirmed?: number; total?: number } } };
export type App = { app: string; openConfirmed: number; suspected: number; lastCompletedAt: string | null; freshness: string; lastRun: { id?: string; status?: string; trigger?: string; startedAt?: string | null; finishedAt?: string | null } | null };
export type AppList = { data: App[]; total: number; listLimit: number };
export type FreshnessOne = { data: { generatedAt: string; status: string; unmeasured: string[]; summary: { totalApps?: number; fresh?: number; due?: number; stale?: number; breached?: number } | null; apps: { app: string; status: string; lastAssessedAt?: string | null; nextDueAt?: string | null; overdue?: boolean; reasons?: string[] }[] }; listLimit?: number };
export type AppRun = { id: string | null; app: string | null; status: string | null; trigger: string | null; startedAt: string | null; finishedAt: string | null };
export type AppRunList = { data: AppRun[]; listLimit: number };
export type IncidentTimeline = { id: string; detectedAt: string; sinceDetectionSeconds: number; lastSeq?: number; truncated?: boolean; entriesTruncated?: boolean; entries: { seq?: number; thisHash?: string; action?: string; at?: string | null; role?: "detection" | "follow_up"; payloadSha256?: string | null }[]; verification: { verified?: boolean; break?: string | null; signaturesChecked?: boolean; span?: { first?: number; last?: number }; rowsChecked?: number }; clocks: { id?: string; label?: string; minutes?: number; warnMinutes?: number; dueAt?: string; state?: "running" | "due_soon" | "overdue" | "done"; secondsLeft?: number; done?: { at?: string; by?: string; note?: string | null; afterDue?: boolean } | null }[] };
export type IncidentTimelineSummary = { id: string; detectedAt: string; sinceDetectionSeconds: number; lastSeq?: number; entryCount: number; truncated: boolean; clocks: { id?: string; label?: string; dueAt?: string; state?: "running" | "due_soon" | "overdue" | "done"; secondsLeft?: number }[] };
export type IncidentTimelineList = { data: IncidentTimelineSummary[]; now?: string; clocksConfigured?: boolean; listLimit?: number; degraded?: boolean; note?: string };
export type IncidentTimelineOne = { data: IncidentTimeline; now?: string; clocksConfigured?: boolean; degraded?: boolean; note?: string };
export type TlogBusyError = { error: { code: "rate_limited" | "busy" | "too_large" | "log_inconsistent" | "unavailable"; message: string; retryAfter?: number } };
/** v2 (every head signed since 0097) signs the full 32-byte org hash (`orgHash`); v1 (older heads) signed only the 16-hex `logId`, which is always the first 16 hex of orgHash. Verify both. */
export type TlogSth = { v: 1 | 2; logId: string; treeSize: number; orgHash?: string; timestamp: number; rootHash: string; logKid: string; signature: string };
export type TlogHead = { data: { sth: TlogSth; logPublicKey?: string; format: { leaf?: string; sth?: string; sthV2?: string; tree?: string } } };
export type TlogInclusion = { data: { seq: number; leafIndex: number; treeSize: number; leaf: { kid?: string; seq?: number; rowHash?: string }; leafHash: string; proof: string[]; sth: TlogSth } };
export type TlogConsistency = { data: { first: number; second: number; proof: string[]; firstSth: TlogSth; secondSth: TlogSth } };
export type TlogStamp = { data: { state: "waiting" | "confirmed"; treeSize: number; stampedAt: string; bitcoin: { height?: number; time?: string } | null; file: string; ots: string; sth: TlogSth } };
export type AppSizeList = { data: AppSize[]; applied: false; thresholds: { version?: string; draft?: boolean }; note?: string; listLimit?: number };
export type AppSize = { app: string; checkId: string; measuredAt: string; proposedSize: "S" | "M" | "L" | "XL"; applied: false; reasons: string[]; thresholds: string; facts: { sourceFiles?: number; sourceBytes?: number; byLanguage?: { [key: string]: number }; routes?: number; services?: number; buildMinutes?: number | null; truncated?: boolean } };
export type ApiErrorBody = { error: { code: string; message: string } };
/** A finding as a viewer may see it: exploit detail is always removed. */
export type Finding = { id: string; orgId: string; runId: string; applicationId: string; state: string; class: string | null; severity: "critical" | "high" | "medium" | "low" | null; reach: "anyone" | "any-account" | "any-member" | null; impact: string | null; moneyDataImpact: string | null; remediationState: string; exploitDetailRedacted: true; demo?: true; exploitArtifact?: { digest?: string; capturedAt?: string; lastProvenAt?: string }; muted?: boolean; mute?: { reason?: "accepted_risk" | "false_positive" | "wont_fix" | "other" | null; mutedAt?: string } | null };
export type TeamUploadRequest = { uploadKey: string; repo: string; ref?: string | null; commit?: string | null; source?: "ci"; scan?: { runId: string; affected: number; assessed: number; mode?: "active" | "passive" | "static"; candidatesConfigured?: number; changeSetComplete?: boolean }; findings: { key?: string; candidate?: string; state: "confirmed" | "suspected" | "no_issue" | "not_assessed"; class?: string | null; summary: string; proof?: string }[] };
export type TeamUploadAnswer = { id: string; replayed: boolean; verdict: "pass" | "warn" | "fail"; reasons: string[]; policyVersion: number; exitCode: 0 | 1; counts?: { confirmed?: number; suspected?: number; notAssessed?: number; other?: number } };
export type FindingMuteRequest = { findingId: string; muted?: boolean; reason?: "accepted_risk" | "false_positive" | "wont_fix" | "other" };
export type FindingMute = { findingId: string; muted: boolean; reason: string | null; mutedBy?: string; mutedAt?: string; unmutedBy?: string | null; unmutedAt?: string | null; via?: "api-v1" | "mcp" | "a2a" | "console"; ledgerSeq?: number };
export type FindingMuteOne = { data: FindingMute; replayed?: boolean };
export type FindingMuteList = { data: FindingMute[]; listLimit: number };
export type GuardState = { data: { mode: "observe" | "block"; disabledRules: string[]; events: { id?: string; incidentId?: string; ruleId?: string; action?: "observed" | "blocked"; method?: string | null; observedAt?: string; hits?: number }[] }; listLimit: number };
export type FindingList = { data: Finding[]; total: number; limit: number; offset: number; exploitDetail: false };
export type FindingOne = { data: Finding; exploitDetail: false };
/** An XGuard check: state and outcome only (no billing flag, credits, rates or runner fault). */
export type Check = { id: string; host: string; app: string; size: string; state: string; demo?: boolean; stopReason: string | null; outcome: string | null; reason: string | null; queuedAt: string | null; startedAt: string | null; endedAt: string | null; attacks?: { ran?: number; planned?: number; didNotApply?: { id?: string; name?: string; needs?: string }[] } | null; complete?: boolean | null; note?: string; result?: { findings?: number | null; summary?: { executor?: string | number | boolean; checks?: string | number | boolean; reached?: string | number | boolean; copy?: string | number | boolean; unsigned?: string | number | boolean } } | null };
export type CheckList = { data: Check[]; listLimit: 100 };
export type CheckOne = { data: Check };
export type EvidencePack = { data: Record<string, unknown>; exploitDetail: false };
export type Incident = { id: string; openedAt: string; lastSeenAt: string; events: number; blocked: number; rules: string[]; country: string | null; asn: number | null; reportOnly?: true; leak?: true };
export type IncidentList = { data: Incident[]; listLimit: 100 };
export type IncidentOne = { data: Incident & { recorded: { id: string; ruleId: string; action: "observed" | "blocked"; method: string | null; observedAt: string; hits: number }[]; recordedLimit: number; truncated: boolean } };
export type MarkerTouch = { id: string; markerId: string; markerType: "key" | "route" | "record" | "other"; firstSeenAt: string; lastSeenAt: string; hits: number; country: string | null; asn: number | null };
export type WafExport = { data: { kind: "xtarwall.waf-export"; version: 1; provider: "aws" | "cloudarmor" | "azure"; definition: "decoy-trip-v2"; orgId: string; generatedAt: string; expiresAt: string; window: Record<string, unknown>; limits: Record<string, unknown>; counts: Record<string, unknown>; rules: Record<string, unknown>; review: Record<string, unknown>[]; provenance: Record<string, unknown>; signature: Record<string, unknown> } };
export type MarkerTouchList = { data: MarkerTouch[]; listLimit: 100 };
/** An active slam. The route it denies is never returned. */
export type Slam = { id: string; findingId: string; scope: "path" | "rule"; until: string; auto: boolean };
export type SlamState = { data: Slam[]; slammable: { findingId: string; class: string | null; severity: string | null }[]; limits: { maxActive?: number; defaultSeconds?: number; minSeconds?: number; maxSeconds?: number } };
/** {repo, sha} with an optional host for your own app, or {host, demo: true} for a demo check on the sample app */
export type RunStartRequest = { host?: string; repo?: string; sha?: string; demo?: true };
export type RunStarted = { data: { id: string; state?: string | null; replayed: boolean; demo?: boolean; host?: string; repo?: string; sha?: string; consoleUrl: string | null } };
export type Run = { id: string; host: string; demo?: boolean; sha?: string | null; state: string; label: string; text: string; active: boolean; done: boolean; outcome: string | null; queuedAt: string; startedAt: string | null; endedAt: string | null; findings: null | { confirmed: number; bySeverity: { critical?: number; high?: number; medium?: number; low?: number; unrated?: number }; suspected: number | null; notAssessed: number | null }; result: "available" | "demo" | "unavailable" | null; resultReason: string | null; attacks?: { ran?: number; planned?: number; didNotApply?: { id?: string; name?: string; needs?: string }[] } | null; complete?: boolean | null; consoleUrl: string | null; exploitDetail: false };
export type RunOne = { data: Run };
export type ProfileProposeRequest = { applicationId: string; stack?: string[]; surfaces?: string[] };
export type ProfileProposal = { id?: string; applicationId?: string; version?: number; proposed?: { stack?: string[] | null; surfaces?: string[] | null }; previous?: { stack?: string[]; surfaces?: string[] }; agentWritten?: true; status?: "unreviewed" | "accepted" | "rejected"; reviewed?: boolean; writtenBy?: string; via?: "api-v1" | "mcp" | "a2a"; createdAt?: string; reviewedAt?: string | null; ledgerSeq?: number; contentSha256?: string };
export type ProfileProposalOne = { data?: ProfileProposal; replayed?: boolean };
export type ProfileProposalList = { data?: ProfileProposal[]; listLimit?: number };
export type SlamApplyRequest = { findingId: string; seconds?: number };
export type SlamApplied = { applied: boolean; alreadyActive?: boolean; data: Slam; ledgerSeq?: number };
/** one JSON-RPC 2.0 message (MCP) */
export type JsonRpcMessage = { jsonrpc: "2.0"; id?: string | number | null; method?: string; params?: Record<string, unknown>; result?: unknown; error?: Record<string, unknown> };

/** A non-2xx answer: the HTTP status, and the API's error code and message when it sent one. Status 0 = the client itself
 *  refused or gave up (for example "timeout"). retryAfter = the seconds the API asked to wait (Retry-After), or null. */
export class XtarwallError extends Error {
  readonly status: number;
  readonly code: string;
  readonly body: unknown;
  readonly retryAfter: number | null;
  constructor(status: number, code: string, message: string, body: unknown, retryAfter: number | null = null) {
    super(`${status} ${code}: ${message}`);
    this.name = "XtarwallError";
    this.status = status; this.code = code; this.body = body; this.retryAfter = retryAfter;
  }
}

/** A path id: "", "." and ".." are refused (escaped or not, a dot segment reaches a different endpoint). */
function seg(name: string, v: unknown): string {
  const s = String(v);
  if (s === "" || s === "." || s === "..") throw new XtarwallError(0, "bad_path_param", `${name} must not be empty, "." or ".."`, null);
  return encodeURIComponent(s);
}

/** Reads a body up to cap bytes; past it the read is cancelled and the call fails. */
async function readCapped(r: Response, cap: number): Promise<string> {
  if (!r.body) return "";
  const reader = r.body.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > cap) { await reader.cancel(); throw new XtarwallError(r.status, "response_too_large", `the response body is over ${cap} bytes`, null); }
    parts.push(value);
  }
  const all = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.byteLength; }
  return new TextDecoder().decode(all);
}

/** The console address: https, or http on this machine. The address itself is never repeated: it may hold a password. */
function checkBase(raw: string): string {
  let u: URL | null = null;
  try { u = new URL(raw); } catch { /* refused below */ }
  const local = u !== null && (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]");
  if (u === null || !(u.protocol === "https:" || (u.protocol === "http:" && local)) || u.username || u.password || /[?#]/.test(raw)) throw new XtarwallError(0, "bad_base_url", "the console address must start with https:// (http:// only for localhost, 127.0.0.1 and [::1]) and hold no user name, password, query or fragment", null);
  return raw.replace(/\/+$/, "");
}
/** White space around a key (a file's last line break) is dropped; a key no header can carry is refused and never repeated. */
function checkKey(raw: string | undefined): string | undefined {
  const k = raw === undefined || raw === null ? "" : String(raw).trim();
  if (k === "") return undefined;
  if (!/^[\x21-\x7e]+$/.test(k)) throw new XtarwallError(0, "bad_api_key", "the API key holds a space, a line break or another character that a key never has; copy it again from the console", null);
  return k;
}

export interface ClientOptions {
  /** The console address. Default https://console.xtarwall.com; a self-hosted console serves the same paths. https only (http on this machine). */
  baseUrl?: string;
  /** An organisation API key (xwk_...). Sent as a bearer token; never logged by this client. */
  apiKey?: string;
  /** How much of a response body is read (default DEFAULT_MAX_RESPONSE_BYTES); past it a call fails. */
  maxResponseBytes?: number;
  /** How long one call may take in milliseconds (default DEFAULT_TIMEOUT_MS). */
  timeoutMs?: number;
  /** Aborts every call of this client. */
  signal?: AbortSignal;
  /** A fetch to use instead of the global one. */
  fetch?: typeof fetch;
  /** Extra headers sent with every request. */
  headers?: Record<string, string>;
}

type Query = Record<string, string | number | boolean | undefined | null>;
type RequestParts = { query?: Query; headers?: Record<string, string | undefined>; body?: unknown; auth: boolean };

export class XtarwallClient {
  readonly baseUrl: string;
  readonly maxResponseBytes: number;
  readonly timeoutMs: number;
  private readonly signal: AbortSignal | undefined;
  // an ES private field: util.inspect, JSON.stringify and Object.keys never see the key
  readonly #apiKey: string | undefined;
  private readonly fetchImpl: typeof fetch;
  private readonly extraHeaders: Record<string, string>;

  constructor(opts: ClientOptions = {}) {
    this.baseUrl = checkBase(opts.baseUrl || "https://console.xtarwall.com");
    this.#apiKey = checkKey(opts.apiKey);
    this.timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    if (!(this.timeoutMs > 0 && this.timeoutMs <= 2_147_483_647)) throw new XtarwallError(0, "bad_timeout", "timeoutMs must be a number of milliseconds above 0", null);
    this.signal = opts.signal;
    this.maxResponseBytes = opts.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
    this.fetchImpl = opts.fetch ?? globalThis.fetch.bind(globalThis);
    this.extraHeaders = { ...(opts.headers ?? {}) };
  }

  /** One call under one time limit. Nothing here sends a call again. */
  private async request<T>(method: string, path: string, o: RequestParts): Promise<T> {
    const ac = new AbortController();
    const late = new XtarwallError(0, "timeout", `no full answer within ${this.timeoutMs} ms`, null);
    const outer = () => ac.abort(this.signal?.reason);
    const timer = setTimeout(() => ac.abort(late), this.timeoutMs);
    if (this.signal?.aborted) outer(); else this.signal?.addEventListener("abort", outer, { once: true });
    // the race: a caller's own fetch may ignore the signal
    const stopped = new Promise<never>((_, no) => { const stop = () => no(ac.signal.reason); if (ac.signal.aborted) stop(); else ac.signal.addEventListener("abort", stop, { once: true }); });
    stopped.catch(() => {});
    try { ac.signal.throwIfAborted(); return await Promise.race([this.exchange<T>(method, path, o, ac.signal), stopped]); }
    catch (e) { throw ac.signal.aborted ? ac.signal.reason : e; }
    finally { clearTimeout(timer); this.signal?.removeEventListener("abort", outer); }
  }

  private async exchange<T>(method: string, path: string, o: RequestParts, signal: AbortSignal): Promise<T> {
    let u = new URL(this.baseUrl + path);
    for (const [k, v] of Object.entries(o.query ?? {})) if (v !== undefined && v !== null) u.searchParams.set(k, String(v));
    const h: Record<string, string> = { accept: "application/json", "user-agent": "xtarwall-sdk-typescript/0.2.0", ...this.extraHeaders };
    for (const [k, v] of Object.entries(o.headers ?? {})) if (v !== undefined) h[k] = v;
    if (o.auth) { if (!this.#apiKey) throw new XtarwallError(0, "no_api_key", "this call needs an API key (ClientOptions.apiKey)", null); h.authorization = `Bearer ${this.#apiKey}`; }
    let body: string | undefined;
    if (o.body !== undefined) { h["content-type"] = "application/json"; body = JSON.stringify(o.body); }
    let m = method;
    const send = (to: URL) => this.fetchImpl(to.toString(), { method: m, headers: h, body, redirect: "manual", signal });
    const start = u.origin;
    let r = await send(u);
    for (let hops = 0; ; hops++) {
      if (r.type === "opaqueredirect") throw new XtarwallError(0, "redirect_refused", "the server sent a redirect this runtime does not let the client read, so it was not followed", null);
      const loc = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
      if (loc === null) break;
      await r.body?.cancel();
      const next = new URL(loc, u);
      if (next.origin !== u.origin) throw new XtarwallError(r.status, "cross_origin_redirect", `refused a redirect to another origin (${next.origin}); the API key is not sent there`, null);
      if (hops >= 9) throw new XtarwallError(r.status, "too_many_redirects", "stopped after 10 redirects", null);
      if (r.status === 303 || ((r.status === 301 || r.status === 302) && m === "POST")) { m = "GET"; body = undefined; delete h["content-type"]; }
      u = next;
      r = await send(u);
    }
    // a caller's fetch that ignores redirect "manual" may have followed elsewhere itself: refuse that answer too
    if (r.redirected && r.url && new URL(r.url).origin !== start) throw new XtarwallError(r.status, "cross_origin_redirect", `refused an answer from another origin (${new URL(r.url).origin}); the API key was not sent there`, null);
    const text = await readCapped(r, this.maxResponseBytes);
    let parsed: unknown = null;
    if (text.length > 0) { try { parsed = JSON.parse(text); } catch { parsed = text; } }
    if (!r.ok) {
      const e = (parsed && typeof parsed === "object" ? (parsed as { error?: unknown }).error : undefined);
      const code = e && typeof e === "object" && typeof (e as { code?: unknown }).code === "string" ? (e as { code: string }).code : "http_" + r.status;
      const msg = e && typeof e === "object" && typeof (e as { message?: unknown }).message === "string" ? (e as { message: string }).message : typeof e === "string" ? e : r.statusText;
      const wait = r.headers.get("retry-after") ?? "";
      throw new XtarwallError(r.status, code, msg, parsed, /^[0-9]{1,9}$/.test(wait) ? Number(wait) : null);
    }
    return parsed as T;
  }

  /** List findings. GET /api/v1/findings. */
  async listFindings(params: { limit?: number; offset?: number } = {}): Promise<FindingList> {
    return this.request<FindingList>("GET", `/api/v1/findings`, { query: { "limit": params.limit, "offset": params.offset }, auth: true });
  }

  /** Get one finding. GET /api/v1/findings/{id}. */
  async getFinding(params: { id: string }): Promise<FindingOne> {
    return this.request<FindingOne>("GET", `/api/v1/findings/${seg("id", params.id)}`, { auth: true });
  }

  /** List XGuard checks. GET /api/v1/checks. */
  async listChecks(): Promise<CheckList> {
    return this.request<CheckList>("GET", `/api/v1/checks`, { auth: true });
  }

  /** Get one XGuard check. GET /api/v1/checks/{id}. */
  async getCheck(params: { id: string }): Promise<CheckOne> {
    return this.request<CheckOne>("GET", `/api/v1/checks/${seg("id", params.id)}`, { auth: true });
  }

  /** Get the signed evidence pack. GET /api/v1/evidence-pack. */
  async getEvidencePack(params: { from?: string; to?: string } = {}): Promise<EvidencePack> {
    return this.request<EvidencePack>("GET", `/api/v1/evidence-pack`, { query: { "from": params.from, "to": params.to }, auth: true });
  }

  /** Hosted MCP endpoint. POST /api/v1/mcp. */
  async hostedMcp(body: JsonRpcMessage): Promise<JsonRpcMessage> {
    return this.request<JsonRpcMessage>("POST", `/api/v1/mcp`, { body, auth: true });
  }

  /** List live-defense incidents. GET /api/v1/incidents. */
  async listIncidents(): Promise<IncidentList> {
    return this.request<IncidentList>("GET", `/api/v1/incidents`, { auth: true });
  }

  /** Get one incident. GET /api/v1/incidents/{id}. */
  async getIncident(params: { id: string }): Promise<IncidentOne> {
    return this.request<IncidentOne>("GET", `/api/v1/incidents/${seg("id", params.id)}`, { auth: true });
  }

  /** List marker touches. GET /api/v1/marker-touches. */
  async listMarkerTouches(): Promise<MarkerTouchList> {
    return this.request<MarkerTouchList>("GET", `/api/v1/marker-touches`, { auth: true });
  }

  /** Export proven-hostile sources as WAF rules. GET /api/v1/waf-export. */
  async getWafExport(params: { provider: "aws" | "cloudarmor" | "azure"; window?: string; expires?: string; limit?: number }): Promise<WafExport> {
    return this.request<WafExport>("GET", `/api/v1/waf-export`, { query: { "provider": params.provider, "window": params.window, "expires": params.expires, "limit": params.limit }, auth: true });
  }

  /** Slam the hole: state. GET /api/v1/slams. */
  async listSlams(): Promise<SlamState> {
    return this.request<SlamState>("GET", `/api/v1/slams`, { auth: true });
  }

  /** Slam the hole for one proven finding. POST /api/v1/slams/apply. */
  async applySlam(body: SlamApplyRequest): Promise<SlamApplied> {
    return this.request<SlamApplied>("POST", `/api/v1/slams/apply`, { body, auth: true });
  }

  /** List agent-written app-profile proposals. GET /api/v1/app-profiles. */
  async listAppProfileProposals(params: { status?: "unreviewed" | "accepted" | "rejected" } = {}): Promise<ProfileProposalList> {
    return this.request<ProfileProposalList>("GET", `/api/v1/app-profiles`, { query: { "status": params.status }, auth: true });
  }

  /** Propose an application's declared profile tags. POST /api/v1/app-profiles/propose. */
  async proposeAppProfile(body: ProfileProposeRequest): Promise<ProfileProposalOne> {
    return this.request<ProfileProposalOne>("POST", `/api/v1/app-profiles/propose`, { body, auth: true });
  }

  /** Start a hosted check from CI. POST /api/v1/runs. */
  async startRun(params: { idempotencyKey: string }, body: RunStartRequest): Promise<RunStarted> {
    return this.request<RunStarted>("POST", `/api/v1/runs`, { headers: { "Idempotency-Key": params.idempotencyKey === undefined ? undefined : String(params.idempotencyKey) }, body, auth: true });
  }

  /** A started run's status. GET /api/v1/runs/{id}. */
  async getRun(params: { id: string }): Promise<RunOne> {
    return this.request<RunOne>("GET", `/api/v1/runs/${seg("id", params.id)}`, { auth: true });
  }

  /** Measured app sizes (proposed, not applied). GET /api/v1/app-sizes. */
  async listAppSizes(): Promise<AppSizeList> {
    return this.request<AppSizeList>("GET", `/api/v1/app-sizes`, { auth: true });
  }

  /** Recent incident timelines with time since detection and your deadline clocks. GET /api/v1/incident-timelines. */
  async listIncidentTimelines(): Promise<IncidentTimelineList> {
    return this.request<IncidentTimelineList>("GET", `/api/v1/incident-timelines`, { auth: true });
  }

  /** One incident's timeline. GET /api/v1/incident-timelines/{id}. */
  async getIncidentTimeline(params: { id: string }): Promise<IncidentTimelineOne> {
    return this.request<IncidentTimelineOne>("GET", `/api/v1/incident-timelines/${seg("id", params.id)}`, { auth: true });
  }

  /** Your transparency log's newest signed tree head. GET /api/v1/transparency-log. */
  async getTransparencyLogHead(): Promise<TlogHead> {
    return this.request<TlogHead>("GET", `/api/v1/transparency-log`, { auth: true });
  }

  /** Proof that one ledger row is in the log. GET /api/v1/transparency-log/inclusion/{id}. */
  async getTransparencyLogInclusion(params: { id: string; treeSize?: number }): Promise<TlogInclusion> {
    return this.request<TlogInclusion>("GET", `/api/v1/transparency-log/inclusion/${seg("id", params.id)}`, { query: { "treeSize": params.treeSize }, auth: true });
  }

  /** Proof that the log only grew between two tree heads. GET /api/v1/transparency-log/consistency. */
  async getTransparencyLogConsistency(params: { first: number; second?: number }): Promise<TlogConsistency> {
    return this.request<TlogConsistency>("GET", `/api/v1/transparency-log/consistency`, { query: { "first": params.first, "second": params.second }, auth: true });
  }

  /** Outside time stamp of one signed tree head. GET /api/v1/transparency-log/stamp. */
  async getTransparencyLogStamp(params: { treeSize?: number } = {}): Promise<TlogStamp> {
    return this.request<TlogStamp>("GET", `/api/v1/transparency-log/stamp`, { query: { "treeSize": params.treeSize }, auth: true });
  }

  /** List muted findings. GET /api/v1/finding-mutes. */
  async listFindingMutes(params: { all?: "true" | "false" } = {}): Promise<FindingMuteList> {
    return this.request<FindingMuteList>("GET", `/api/v1/finding-mutes`, { query: { "all": params.all }, auth: true });
  }

  /** Mute or unmute one finding. POST /api/v1/finding-mutes/set. */
  async setFindingMute(body: FindingMuteRequest): Promise<FindingMuteOne> {
    return this.request<FindingMuteOne>("POST", `/api/v1/finding-mutes/set`, { body, auth: true });
  }

  /** Upload one XWatch result for the team's shared policy (CI). POST /api/v1/team/uploads. */
  async uploadTeamResult(body: TeamUploadRequest): Promise<TeamUploadAnswer> {
    return this.request<TeamUploadAnswer>("POST", `/api/v1/team/uploads`, { body, auth: true });
  }

  /** XDefend guard state. GET /api/v1/guard. */
  async getGuard(): Promise<GuardState> {
    return this.request<GuardState>("GET", `/api/v1/guard`, { auth: true });
  }

  /** What this key may do. GET /api/v1/key. */
  async getKey(): Promise<KeyOne> {
    return this.request<KeyOne>("GET", `/api/v1/key`, { auth: true });
  }

  /** Read the overview. GET /api/v1/overview. */
  async getOverview(): Promise<OverviewOne> {
    return this.request<OverviewOne>("GET", `/api/v1/overview`, { auth: true });
  }

  /** List apps. GET /api/v1/apps. */
  async listApps(): Promise<AppList> {
    return this.request<AppList>("GET", `/api/v1/apps`, { auth: true });
  }

  /** Read freshness. GET /api/v1/freshness. */
  async getFreshness(): Promise<FreshnessOne> {
    return this.request<FreshnessOne>("GET", `/api/v1/freshness`, { auth: true });
  }

  /** List runs. GET /api/v1/app-runs. */
  async listAppRuns(): Promise<AppRunList> {
    return this.request<AppRunList>("GET", `/api/v1/app-runs`, { auth: true });
  }

  /** This document. GET /api/v1/openapi.json (no API key needed). */
  async getOpenApi(): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>("GET", `/api/v1/openapi.json`, { auth: false });
  }
}
