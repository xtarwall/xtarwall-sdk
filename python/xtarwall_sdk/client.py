# GENERATED from the public OpenAPI document (https://console.xtarwall.com/api/v1/openapi.json). Do not edit by hand.
"""Xtarwall public API 1.0.0: a dependency-free client (Python 3.9+, standard library only)."""
from __future__ import annotations

import json
import re
import socket
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, Optional

SDK_VERSION = "0.2.0"
# sha256 of the copy of the OpenAPI document this client was generated from (the served copy is laid out differently)
OPENAPI_SHA256 = "b409c36397c041f285210db7508616d9d4a19c2c5044cc4aea63cf9e5f60b1e7"
GENERATOR_VERSION = "1.2.0"
API_VERSION = "1.0.0"
DEFAULT_BASE_URL = "https://console.xtarwall.com"
# how much of a response body is read by default (16 MiB); past it a call fails with "response_too_large"
DEFAULT_MAX_RESPONSE_BYTES = 16 * 1024 * 1024
# how many seconds the console may stay silent, and a body may take, before a call fails with "timeout"
DEFAULT_TIMEOUT = 30.0


class XtarwallError(Exception):
    """A non-2xx answer: the HTTP status, and the API's error code and message when it sent one. Status 0 = the client itself
    refused or gave up (for example "timeout"). retry_after = the seconds the API asked to wait (Retry-After), or None."""

    def __init__(self, status: int, code: str, message: str, body: Any = None, retry_after: Optional[int] = None) -> None:
        super().__init__(f"{status} {code}: {message}")
        self.status = status
        self.code = code
        self.message = message
        self.body = body
        self.retry_after = retry_after


def _q(v: Any) -> str:
    return ("true" if v else "false") if isinstance(v, bool) else str(v)


def _seg(name: str, v: Any) -> str:
    """A path id: "", "." and ".." are refused (escaped or not, a dot segment reaches a different endpoint)."""
    s = str(v)
    if s in ("", ".", ".."):
        raise XtarwallError(0, "bad_path_param", "%s must not be empty, '.' or '..'" % name)
    return urllib.parse.quote(s, safe="")


def _origin(url: str) -> Optional[str]:
    try:
        p = urllib.parse.urlsplit(url)
        scheme = p.scheme.lower()
        return "%s://%s:%s" % (scheme, (p.hostname or "").lower(), p.port or {"http": 80, "https": 443}.get(scheme))
    except ValueError:
        return None


def _check_base(raw: str) -> str:
    """The console address: https, or http on this machine. The address itself is never repeated: it may hold a password."""
    m = re.fullmatch(r"(https?)://([^/?#@\\\s]+)(/[^?#\\\s]*)?", str(raw), re.IGNORECASE | re.ASCII)
    local = m is not None and re.fullmatch(r"(localhost|127\.0\.0\.1|\[::1\])(:[0-9]{1,5})?", m.group(2), re.IGNORECASE | re.ASCII)
    if m is None or not (m.group(1).lower() == "https" or local):
        raise XtarwallError(0, "bad_base_url", "the console address must start with https:// (http:// only for localhost, 127.0.0.1 and [::1]) and hold no user name, password, query or fragment")
    return str(raw).rstrip("/")


def _check_key(raw: Optional[str]) -> Optional[str]:
    """White space around a key (a file's last line break) is dropped; a key no header can carry is refused and never repeated."""
    key = "" if raw is None else str(raw).strip()
    if not key:
        return None
    if not re.fullmatch(r"[\x21-\x7e]+", key):
        raise XtarwallError(0, "bad_api_key", "the API key holds a space, a line break or another character that a key never has; copy it again from the console")
    return key


def _read(r: Any, cap: int, until: float) -> bytes:
    """Reads up to cap + 1 bytes and gives up when the time is over, also when a body arrives a few bytes at a time."""
    some = getattr(r, "read1", None) or r.read
    parts, n = [], 0
    while n <= cap:
        part = some(min(65536, cap + 1 - n))
        if not part:
            break
        parts.append(part)
        n += len(part)
        if time.monotonic() > until:
            raise socket.timeout("timed out")
    return b"".join(parts)


class _SameOriginRedirects(urllib.request.HTTPRedirectHandler):
    """Follows a redirect only to the same scheme, host and port, with the key; any other target raises (never followed)."""

    def redirect_request(self, req: Any, fp: Any, code: int, msg: str, headers: Any, newurl: str) -> Any:
        to = _origin(newurl)
        if to is None or to != _origin(req.full_url):
            fp.close()
            raise XtarwallError(code, "cross_origin_redirect", "refused a redirect to another origin (%s); the API key is not sent there" % to)
        new = super().redirect_request(req, fp, code, msg, headers, newurl)
        # close the redirect answer unread: stdlib http_error_302 calls fp.read() with no limit after this returns (a closed fp reads b"")
        fp.close()
        # the key is an unredirected header (so an opener without this handler never forwards it); same origin: carry it
        auth = req.unredirected_hdrs.get("Authorization")
        if new is not None and auth:
            new.add_unredirected_header("Authorization", auth)
        return new


class XtarwallClient:
    """One organisation API key (xwk_...) against one console. The key is sent as a bearer token and never logged."""

    def __init__(self, base_url: str = DEFAULT_BASE_URL, api_key: Optional[str] = None, timeout: float = DEFAULT_TIMEOUT, headers: Optional[Dict[str, str]] = None, opener: Any = None, max_response_bytes: int = DEFAULT_MAX_RESPONSE_BYTES) -> None:
        self.base_url = _check_base(base_url or DEFAULT_BASE_URL)
        self._api_key = _check_key(api_key)
        if not (isinstance(timeout, (int, float)) and timeout > 0):
            raise XtarwallError(0, "bad_timeout", "timeout must be a number of seconds above 0")
        self.timeout = timeout
        self._headers = dict(headers or {})
        self.max_response_bytes = max_response_bytes
        self._own_opener = opener
        self._opener = urllib.request.build_opener(_SameOriginRedirects)
        # plain http is allowed for this machine only: never through a proxy, which would read the key
        self._local_opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), _SameOriginRedirects)

    def __repr__(self) -> str:
        return f"XtarwallClient(base_url={self.base_url!r})"

    def _request(self, method: str, path: str, query: Optional[Dict[str, Any]] = None, headers: Optional[Dict[str, Optional[str]]] = None, body: Any = None, auth: bool = True) -> Any:
        url = _check_base(self.base_url) + path
        q = {k: _q(v) for k, v in (query or {}).items() if v is not None}
        if q:
            url += "?" + urllib.parse.urlencode(q)
        h = {"Accept": "application/json", "User-Agent": "xtarwall-sdk-python/0.2.0"}
        h.update(self._headers)
        for k, v in (headers or {}).items():
            if v is not None:
                h[k] = v
        if auth:
            if not self._api_key:
                raise XtarwallError(0, "no_api_key", "this call needs an API key (api_key=...)")
        data = None
        if body is not None:
            h["Content-Type"] = "application/json"
            data = json.dumps(body).encode("utf-8")
        req = urllib.request.Request(url, data=data, headers=h, method=method)
        if auth:
            # unredirected: urllib copies normal headers onto a redirect to ANY origin (only _SameOriginRedirects re-adds it)
            req.add_unredirected_header("Authorization", "Bearer " + self._api_key)
        cap = self.max_response_bytes
        until = time.monotonic() + self.timeout
        late = XtarwallError(0, "timeout", "no full answer within %g seconds" % self.timeout)
        try:
            try:
                with (self._own_opener or (self._local_opener if req.type == "http" else self._opener)).open(req, timeout=self.timeout) as r:
                    status, raw, final, wait = r.status, _read(r, cap, until), r.geturl(), None
            except urllib.error.HTTPError as e:
                with e:
                    status, raw, final, wait = e.code, _read(e, cap, until), e.geturl(), e.headers.get("Retry-After")
        except socket.timeout:
            raise late from None
        except urllib.error.URLError as e:
            if isinstance(e.reason, socket.timeout):
                raise late from None
            raise
        # a caller's own opener (no _SameOriginRedirects) may follow a redirect elsewhere: the key stayed home, and the answer is refused
        if _origin(final) != _origin(url):
            raise XtarwallError(status, "cross_origin_redirect", "refused an answer from another origin (%s); the API key was not sent there" % _origin(final))
        if len(raw) > cap:
            raise XtarwallError(status, "response_too_large", "the response body is over %d bytes" % cap)
        text = raw.decode("utf-8") if raw else ""
        parsed: Any = None
        if text:
            try:
                parsed = json.loads(text)
            except ValueError:
                parsed = text
        if status < 200 or status > 299:
            err = parsed.get("error") if isinstance(parsed, dict) else None
            code = err.get("code") if isinstance(err, dict) and isinstance(err.get("code"), str) else "http_%d" % status
            msg = err.get("message") if isinstance(err, dict) and isinstance(err.get("message"), str) else (err if isinstance(err, str) else "HTTP %d" % status)
            raise XtarwallError(status, code, msg, parsed, int(wait) if wait and re.fullmatch(r"[0-9]{1,9}", wait) else None)
        return parsed

    def list_findings(self, *, limit: Optional[int] = None, offset: Optional[int] = None) -> Any:
        """List findings. GET /api/v1/findings."""
        return self._request("GET", "/api/v1/findings", query={"limit": limit, "offset": offset}, auth=True)

    def get_finding(self, id: str) -> Any:
        """Get one finding. GET /api/v1/findings/{id}."""
        return self._request("GET", "/api/v1/findings/" + _seg("id", id), auth=True)

    def list_checks(self) -> Any:
        """List XGuard checks. GET /api/v1/checks."""
        return self._request("GET", "/api/v1/checks", auth=True)

    def get_check(self, id: str) -> Any:
        """Get one XGuard check. GET /api/v1/checks/{id}."""
        return self._request("GET", "/api/v1/checks/" + _seg("id", id), auth=True)

    def get_evidence_pack(self, *, from_: Optional[str] = None, to: Optional[str] = None) -> Any:
        """Get the signed evidence pack. GET /api/v1/evidence-pack."""
        return self._request("GET", "/api/v1/evidence-pack", query={"from": from_, "to": to}, auth=True)

    def hosted_mcp(self, body: Dict[str, Any]) -> Any:
        """Hosted MCP endpoint. POST /api/v1/mcp."""
        return self._request("POST", "/api/v1/mcp", body=body, auth=True)

    def list_incidents(self) -> Any:
        """List live-defense incidents. GET /api/v1/incidents."""
        return self._request("GET", "/api/v1/incidents", auth=True)

    def get_incident(self, id: str) -> Any:
        """Get one incident. GET /api/v1/incidents/{id}."""
        return self._request("GET", "/api/v1/incidents/" + _seg("id", id), auth=True)

    def list_marker_touches(self) -> Any:
        """List marker touches. GET /api/v1/marker-touches."""
        return self._request("GET", "/api/v1/marker-touches", auth=True)

    def get_waf_export(self, *, provider: str, window: Optional[str] = None, expires: Optional[str] = None, limit: Optional[int] = None) -> Any:
        """Export proven-hostile sources as WAF rules. GET /api/v1/waf-export."""
        return self._request("GET", "/api/v1/waf-export", query={"provider": provider, "window": window, "expires": expires, "limit": limit}, auth=True)

    def list_slams(self) -> Any:
        """Slam the hole: state. GET /api/v1/slams."""
        return self._request("GET", "/api/v1/slams", auth=True)

    def apply_slam(self, body: Dict[str, Any]) -> Any:
        """Slam the hole for one proven finding. POST /api/v1/slams/apply."""
        return self._request("POST", "/api/v1/slams/apply", body=body, auth=True)

    def list_app_profile_proposals(self, *, status: Optional[str] = None) -> Any:
        """List agent-written app-profile proposals. GET /api/v1/app-profiles."""
        return self._request("GET", "/api/v1/app-profiles", query={"status": status}, auth=True)

    def propose_app_profile(self, body: Dict[str, Any]) -> Any:
        """Propose an application's declared profile tags. POST /api/v1/app-profiles/propose."""
        return self._request("POST", "/api/v1/app-profiles/propose", body=body, auth=True)

    def start_run(self, body: Dict[str, Any], *, idempotency_key: str) -> Any:
        """Start a hosted check from CI. POST /api/v1/runs."""
        return self._request("POST", "/api/v1/runs", headers={"Idempotency-Key": None if idempotency_key is None else str(idempotency_key)}, body=body, auth=True)

    def get_run(self, id: str) -> Any:
        """A started run's status. GET /api/v1/runs/{id}."""
        return self._request("GET", "/api/v1/runs/" + _seg("id", id), auth=True)

    def list_app_sizes(self) -> Any:
        """Measured app sizes (proposed, not applied). GET /api/v1/app-sizes."""
        return self._request("GET", "/api/v1/app-sizes", auth=True)

    def list_incident_timelines(self) -> Any:
        """Recent incident timelines with time since detection and your deadline clocks. GET /api/v1/incident-timelines."""
        return self._request("GET", "/api/v1/incident-timelines", auth=True)

    def get_incident_timeline(self, id: str) -> Any:
        """One incident's timeline. GET /api/v1/incident-timelines/{id}."""
        return self._request("GET", "/api/v1/incident-timelines/" + _seg("id", id), auth=True)

    def get_transparency_log_head(self) -> Any:
        """Your transparency log's newest signed tree head. GET /api/v1/transparency-log."""
        return self._request("GET", "/api/v1/transparency-log", auth=True)

    def get_transparency_log_inclusion(self, id: str, *, tree_size: Optional[int] = None) -> Any:
        """Proof that one ledger row is in the log. GET /api/v1/transparency-log/inclusion/{id}."""
        return self._request("GET", "/api/v1/transparency-log/inclusion/" + _seg("id", id), query={"treeSize": tree_size}, auth=True)

    def get_transparency_log_consistency(self, *, first: int, second: Optional[int] = None) -> Any:
        """Proof that the log only grew between two tree heads. GET /api/v1/transparency-log/consistency."""
        return self._request("GET", "/api/v1/transparency-log/consistency", query={"first": first, "second": second}, auth=True)

    def get_transparency_log_stamp(self, *, tree_size: Optional[int] = None) -> Any:
        """Outside time stamp of one signed tree head. GET /api/v1/transparency-log/stamp."""
        return self._request("GET", "/api/v1/transparency-log/stamp", query={"treeSize": tree_size}, auth=True)

    def list_finding_mutes(self, *, all: Optional[str] = None) -> Any:
        """List muted findings. GET /api/v1/finding-mutes."""
        return self._request("GET", "/api/v1/finding-mutes", query={"all": all}, auth=True)

    def set_finding_mute(self, body: Dict[str, Any]) -> Any:
        """Mute or unmute one finding. POST /api/v1/finding-mutes/set."""
        return self._request("POST", "/api/v1/finding-mutes/set", body=body, auth=True)

    def upload_team_result(self, body: Dict[str, Any]) -> Any:
        """Upload one XWatch result for the team's shared policy (CI). POST /api/v1/team/uploads."""
        return self._request("POST", "/api/v1/team/uploads", body=body, auth=True)

    def get_guard(self) -> Any:
        """XDefend guard state. GET /api/v1/guard."""
        return self._request("GET", "/api/v1/guard", auth=True)

    def get_key(self) -> Any:
        """What this key may do. GET /api/v1/key."""
        return self._request("GET", "/api/v1/key", auth=True)

    def get_overview(self) -> Any:
        """Read the overview. GET /api/v1/overview."""
        return self._request("GET", "/api/v1/overview", auth=True)

    def list_apps(self) -> Any:
        """List apps. GET /api/v1/apps."""
        return self._request("GET", "/api/v1/apps", auth=True)

    def get_freshness(self) -> Any:
        """Read freshness. GET /api/v1/freshness."""
        return self._request("GET", "/api/v1/freshness", auth=True)

    def list_app_runs(self) -> Any:
        """List runs. GET /api/v1/app-runs."""
        return self._request("GET", "/api/v1/app-runs", auth=True)

    def get_open_api(self) -> Any:
        """This document. GET /api/v1/openapi.json (no API key needed)."""
        return self._request("GET", "/api/v1/openapi.json", auth=False)
