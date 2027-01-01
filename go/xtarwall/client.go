// Code generated from the public OpenAPI document (https://console.xtarwall.com/api/v1/openapi.json). DO NOT EDIT.

// Package xtarwall is a dependency-free client for the Xtarwall public API 1.0.0 (standard library only).
// Every call returns the JSON answer as json.RawMessage; decode it into your own struct or use Decode.
package xtarwall

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const (
	// SDKVersion is the version of this module.
	SDKVersion = "0.2.0"
	// OpenAPISHA256 is the sha256 of the copy of the OpenAPI document this client was generated from (the served copy is laid out differently).
	OpenAPISHA256 = "b409c36397c041f285210db7508616d9d4a19c2c5044cc4aea63cf9e5f60b1e7"
	// GeneratorVersion is the version of the generator that wrote this file.
	GeneratorVersion = "1.2.0"
	// APIVersion is info.version of the OpenAPI document.
	APIVersion = "1.0.0"
	// DefaultBaseURL is the hosted console.
	DefaultBaseURL = "https://console.xtarwall.com"
	// DefaultMaxResponseBytes is how much of a response body is read when Client.MaxResponseBytes is 0 (16 MiB).
	DefaultMaxResponseBytes = 16 << 20
	// DefaultTimeout is how long one call may take, redirects and body included, when Client.Timeout is 0.
	DefaultTimeout = 30 * time.Second
)

// APIError is a non-2xx answer: the HTTP status, and the API's error code and message when it sent one. Status 0 means the
// client itself refused or gave up (for example Code "timeout"). RetryAfter is how long the API asked to wait, or 0.
type APIError struct {
	Status     int
	Code       string
	Message    string
	Body       []byte
	RetryAfter time.Duration
}

func (e *APIError) Error() string { return fmt.Sprintf("%d %s: %s", e.Status, e.Code, e.Message) }

// Client holds one organisation API key (xwk_...) for one console. The key is sent as a bearer token and never logged:
// printing a Client (any fmt verb, String, GoString) or marshalling it to JSON never shows the key. A redirect is
// followed only to the same scheme, host and port (any other target fails the call with Code "cross_origin_redirect"),
// also with a caller's own HTTPClient. MaxResponseBytes caps how much of a body is read (0 = DefaultMaxResponseBytes).
// Timeout limits one call (0 = the HTTPClient's own limit, or DefaultTimeout when it has none). BaseURL must be https, or
// http on this machine. A call that changes something is never sent a second time by this client.
type Client struct {
	BaseURL          string
	key              *secret
	HTTPClient       *http.Client
	Headers          map[string]string
	MaxResponseBytes int64
	Timeout          time.Duration
}

// secret holds the API key behind a pointer: fmt prints an unexported pointer field as an address, never its contents,
// so a Client held by value in an unexported field of another struct cannot leak the key through %v, %+v or %#v.
type secret struct{ v string }

// SetAPIKey sets (or replaces) the organisation API key (xwk_...). White space around it is dropped; a key no header can
// carry makes every call that needs it fail with Code "bad_api_key" before anything is sent.
func (c *Client) SetAPIKey(key string) { c.key = &secret{v: strings.TrimSpace(key)} }

var (
	keyChars  = regexp.MustCompile("^[\x21-\x7e]+$")
	localHost = regexp.MustCompile("^(localhost|127\\.0\\.0\\.1|\\[::1\\])(:[0-9]{1,5})?$")
)

// checkBase accepts https, or http on this machine. The address itself is never repeated: it may hold a password.
func checkBase(raw string) error {
	u, err := url.Parse(raw)
	if err != nil || u.Hostname() == "" || u.User != nil || strings.ContainsAny(raw, "?#\\") || !(u.Scheme == "https" || (u.Scheme == "http" && localHost.MatchString(strings.ToLower(u.Host)))) {
		return &APIError{Code: "bad_base_url", Message: "the console address must start with https:// (http:// only for localhost, 127.0.0.1 and [::1]) and hold no user name, password, query or fragment"}
	}
	return nil
}

// String describes the client without its API key.
func (c Client) String() string {
	key := ""
	if c.key != nil && c.key.v != "" {
		key = "[redacted]"
	}
	return fmt.Sprintf("xtarwall.Client{BaseURL: %q, APIKey: %q}", c.BaseURL, key)
}

// GoString is String, so %#v never shows the API key either.
func (c Client) GoString() string { return c.String() }

// Format prints String for every verb, so %v, %+v and %#v never show the API key.
func (c Client) Format(f fmt.State, _ rune) { _, _ = io.WriteString(f, c.String()) }

// checkPathParam refuses "", "." and "..": escaped or not, a dot segment reaches a different endpoint.
func checkPathParam(name, v string) error {
	if v == "" || v == "." || v == ".." {
		return &APIError{Code: "bad_path_param", Message: name + ` must not be empty, "." or ".."`}
	}
	return nil
}

func origin(u *url.URL) string {
	s := strings.ToLower(u.Scheme)
	p := u.Port()
	if p == "" {
		p = map[string]string{"http": "80", "https": "443"}[s]
	}
	return s + "://" + strings.ToLower(u.Hostname()) + ":" + p
}

// sameOrigin wraps a CheckRedirect: a redirect to another scheme, host or port fails the call (never followed, with or
// without the key); within the origin, next decides (nil = Go's default limit of 10 redirects).
func sameOrigin(next func(*http.Request, []*http.Request) error) func(*http.Request, []*http.Request) error {
	return func(req *http.Request, via []*http.Request) error {
		if to := origin(req.URL); to != origin(via[0].URL) {
			status := 0
			if req.Response != nil {
				status = req.Response.StatusCode
			}
			return &APIError{Status: status, Code: "cross_origin_redirect", Message: "refused a redirect to another origin (" + to + "); the API key is not sent there"}
		}
		if next != nil {
			return next(req, via)
		}
		if len(via) >= 10 {
			return errors.New("xtarwall: stopped after 10 redirects")
		}
		return nil
	}
}

// NewClient returns a client for baseURL ("" = DefaultBaseURL).
func NewClient(baseURL, apiKey string) *Client {
	if baseURL == "" {
		baseURL = DefaultBaseURL
	}
	return &Client{BaseURL: strings.TrimRight(baseURL, "/"), key: &secret{v: strings.TrimSpace(apiKey)}, HTTPClient: http.DefaultClient}
}

// Decode unmarshals a raw answer into v.
func Decode(raw json.RawMessage, v any) error { return json.Unmarshal(raw, v) }

func (c *Client) do(ctx context.Context, method, path string, q url.Values, h map[string]string, body any, auth bool) (json.RawMessage, error) {
	base := c.BaseURL
	if base == "" {
		base = DefaultBaseURL
	}
	if err := checkBase(base); err != nil {
		return nil, err
	}
	u := strings.TrimRight(base, "/") + path
	if len(q) > 0 {
		u += "?" + q.Encode()
	}
	var rd io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return nil, err
		}
		rd = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, u, rd)
	if err != nil {
		return nil, err
	}
	// net/http sends a request with an Idempotency-Key again when the connection drops; without GetBody it cannot
	req.GetBody = nil
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "xtarwall-sdk-go/0.2.0")
	for k, v := range c.Headers {
		req.Header.Set(k, v)
	}
	for k, v := range h {
		req.Header.Set(k, v)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if auth {
		if c.key == nil || c.key.v == "" {
			return nil, &APIError{Status: 0, Code: "no_api_key", Message: "this call needs an API key (NewClient or Client.SetAPIKey)"}
		}
		if !keyChars.MatchString(c.key.v) {
			return nil, &APIError{Code: "bad_api_key", Message: "the API key holds a space, a line break or another character that a key never has; copy it again from the console"}
		}
		req.Header.Set("Authorization", "Bearer "+c.key.v)
	}
	hc := c.HTTPClient
	if hc == nil {
		hc = http.DefaultClient
	}
	guarded := *hc
	guarded.CheckRedirect = sameOrigin(hc.CheckRedirect)
	if c.Timeout > 0 {
		guarded.Timeout = c.Timeout
	} else if guarded.Timeout <= 0 {
		guarded.Timeout = DefaultTimeout
	}
	// the client's own limit; a context the caller ended stays the caller's error
	gaveUp := func(err error) error {
		var t interface{ Timeout() bool }
		if ctx.Err() == nil && errors.As(err, &t) && t.Timeout() {
			return &APIError{Code: "timeout", Message: "no full answer within " + guarded.Timeout.String()}
		}
		return err
	}
	res, err := guarded.Do(req)
	if err != nil {
		return nil, gaveUp(err)
	}
	defer res.Body.Close()
	limit := c.MaxResponseBytes
	if limit <= 0 {
		limit = DefaultMaxResponseBytes
	}
	raw, err := io.ReadAll(io.LimitReader(res.Body, limit+1))
	if err != nil {
		return nil, gaveUp(err)
	}
	if int64(len(raw)) > limit {
		return nil, &APIError{Status: res.StatusCode, Code: "response_too_large", Message: "the response body is over " + strconv.FormatInt(limit, 10) + " bytes"}
	}
	if res.StatusCode < 200 || res.StatusCode > 299 {
		e := &APIError{Status: res.StatusCode, Code: "http_" + strconv.Itoa(res.StatusCode), Message: http.StatusText(res.StatusCode), Body: raw}
		if s, err := strconv.Atoi(res.Header.Get("Retry-After")); err == nil && s > 0 && s < 1e9 {
			e.RetryAfter = time.Duration(s) * time.Second
		}
		var env struct {
			Error json.RawMessage `json:"error"`
		}
		if json.Unmarshal(raw, &env) == nil && len(env.Error) > 0 {
			var obj struct {
				Code    string `json:"code"`
				Message string `json:"message"`
			}
			var s string
			if json.Unmarshal(env.Error, &obj) == nil && obj.Code != "" {
				e.Code, e.Message = obj.Code, obj.Message
			} else if json.Unmarshal(env.Error, &s) == nil {
				e.Message = s
			}
		}
		return nil, e
	}
	if len(raw) == 0 {
		return nil, nil
	}
	return json.RawMessage(raw), nil
}

// ListFindingsParams are the query and header parameters of ListFindings.
type ListFindingsParams struct {
	Limit  *int
	Offset *int
}

// ListFindings: List findings. GET /api/v1/findings.
func (c *Client) ListFindings(ctx context.Context, params *ListFindingsParams) (json.RawMessage, error) {
	path := "/api/v1/findings"
	q := url.Values{}
	var h map[string]string
	if params != nil {
		if params.Limit != nil {
			q.Set("limit", strconv.Itoa(*params.Limit))
		}
		if params.Offset != nil {
			q.Set("offset", strconv.Itoa(*params.Offset))
		}
	}
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// GetFinding: Get one finding. GET /api/v1/findings/{id}.
func (c *Client) GetFinding(ctx context.Context, id string) (json.RawMessage, error) {
	if err := checkPathParam("id", id); err != nil {
		return nil, err
	}
	path := "/api/v1/findings/" + url.PathEscape(id)
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// ListChecks: List XGuard checks. GET /api/v1/checks.
func (c *Client) ListChecks(ctx context.Context) (json.RawMessage, error) {
	path := "/api/v1/checks"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// GetCheck: Get one XGuard check. GET /api/v1/checks/{id}.
func (c *Client) GetCheck(ctx context.Context, id string) (json.RawMessage, error) {
	if err := checkPathParam("id", id); err != nil {
		return nil, err
	}
	path := "/api/v1/checks/" + url.PathEscape(id)
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// GetEvidencePackParams are the query and header parameters of GetEvidencePack.
type GetEvidencePackParams struct {
	From *string
	To   *string
}

// GetEvidencePack: Get the signed evidence pack. GET /api/v1/evidence-pack.
func (c *Client) GetEvidencePack(ctx context.Context, params *GetEvidencePackParams) (json.RawMessage, error) {
	path := "/api/v1/evidence-pack"
	q := url.Values{}
	var h map[string]string
	if params != nil {
		if params.From != nil {
			q.Set("from", *params.From)
		}
		if params.To != nil {
			q.Set("to", *params.To)
		}
	}
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// HostedMcp: Hosted MCP endpoint. POST /api/v1/mcp.
func (c *Client) HostedMcp(ctx context.Context, body any) (json.RawMessage, error) {
	path := "/api/v1/mcp"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "POST", path, q, h, body, true)
}

// ListIncidents: List live-defense incidents. GET /api/v1/incidents.
func (c *Client) ListIncidents(ctx context.Context) (json.RawMessage, error) {
	path := "/api/v1/incidents"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// GetIncident: Get one incident. GET /api/v1/incidents/{id}.
func (c *Client) GetIncident(ctx context.Context, id string) (json.RawMessage, error) {
	if err := checkPathParam("id", id); err != nil {
		return nil, err
	}
	path := "/api/v1/incidents/" + url.PathEscape(id)
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// ListMarkerTouches: List marker touches. GET /api/v1/marker-touches.
func (c *Client) ListMarkerTouches(ctx context.Context) (json.RawMessage, error) {
	path := "/api/v1/marker-touches"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// GetWafExportParams are the query and header parameters of GetWafExport.
type GetWafExportParams struct {
	Provider string // required
	Window   *string
	Expires  *string
	Limit    *int
}

// GetWafExport: Export proven-hostile sources as WAF rules. GET /api/v1/waf-export.
func (c *Client) GetWafExport(ctx context.Context, params GetWafExportParams) (json.RawMessage, error) {
	path := "/api/v1/waf-export"
	q := url.Values{}
	var h map[string]string
	q.Set("provider", params.Provider)
	if params.Window != nil {
		q.Set("window", *params.Window)
	}
	if params.Expires != nil {
		q.Set("expires", *params.Expires)
	}
	if params.Limit != nil {
		q.Set("limit", strconv.Itoa(*params.Limit))
	}
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// ListSlams: Slam the hole: state. GET /api/v1/slams.
func (c *Client) ListSlams(ctx context.Context) (json.RawMessage, error) {
	path := "/api/v1/slams"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// ApplySlam: Slam the hole for one proven finding. POST /api/v1/slams/apply.
func (c *Client) ApplySlam(ctx context.Context, body any) (json.RawMessage, error) {
	path := "/api/v1/slams/apply"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "POST", path, q, h, body, true)
}

// ListAppProfileProposalsParams are the query and header parameters of ListAppProfileProposals.
type ListAppProfileProposalsParams struct {
	Status *string
}

// ListAppProfileProposals: List agent-written app-profile proposals. GET /api/v1/app-profiles.
func (c *Client) ListAppProfileProposals(ctx context.Context, params *ListAppProfileProposalsParams) (json.RawMessage, error) {
	path := "/api/v1/app-profiles"
	q := url.Values{}
	var h map[string]string
	if params != nil {
		if params.Status != nil {
			q.Set("status", *params.Status)
		}
	}
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// ProposeAppProfile: Propose an application's declared profile tags. POST /api/v1/app-profiles/propose.
func (c *Client) ProposeAppProfile(ctx context.Context, body any) (json.RawMessage, error) {
	path := "/api/v1/app-profiles/propose"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "POST", path, q, h, body, true)
}

// StartRunParams are the query and header parameters of StartRun.
type StartRunParams struct {
	IdempotencyKey string // required
}

// StartRun: Start a hosted check from CI. POST /api/v1/runs.
func (c *Client) StartRun(ctx context.Context, params StartRunParams, body any) (json.RawMessage, error) {
	path := "/api/v1/runs"
	var q url.Values
	h := map[string]string{}
	h["Idempotency-Key"] = params.IdempotencyKey
	return c.do(ctx, "POST", path, q, h, body, true)
}

// GetRun: A started run's status. GET /api/v1/runs/{id}.
func (c *Client) GetRun(ctx context.Context, id string) (json.RawMessage, error) {
	if err := checkPathParam("id", id); err != nil {
		return nil, err
	}
	path := "/api/v1/runs/" + url.PathEscape(id)
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// ListAppSizes: Measured app sizes (proposed, not applied). GET /api/v1/app-sizes.
func (c *Client) ListAppSizes(ctx context.Context) (json.RawMessage, error) {
	path := "/api/v1/app-sizes"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// ListIncidentTimelines: Recent incident timelines with time since detection and your deadline clocks. GET /api/v1/incident-timelines.
func (c *Client) ListIncidentTimelines(ctx context.Context) (json.RawMessage, error) {
	path := "/api/v1/incident-timelines"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// GetIncidentTimeline: One incident's timeline. GET /api/v1/incident-timelines/{id}.
func (c *Client) GetIncidentTimeline(ctx context.Context, id string) (json.RawMessage, error) {
	if err := checkPathParam("id", id); err != nil {
		return nil, err
	}
	path := "/api/v1/incident-timelines/" + url.PathEscape(id)
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// GetTransparencyLogHead: Your transparency log's newest signed tree head. GET /api/v1/transparency-log.
func (c *Client) GetTransparencyLogHead(ctx context.Context) (json.RawMessage, error) {
	path := "/api/v1/transparency-log"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// GetTransparencyLogInclusionParams are the query and header parameters of GetTransparencyLogInclusion.
type GetTransparencyLogInclusionParams struct {
	TreeSize *int
}

// GetTransparencyLogInclusion: Proof that one ledger row is in the log. GET /api/v1/transparency-log/inclusion/{id}.
func (c *Client) GetTransparencyLogInclusion(ctx context.Context, id string, params *GetTransparencyLogInclusionParams) (json.RawMessage, error) {
	if err := checkPathParam("id", id); err != nil {
		return nil, err
	}
	path := "/api/v1/transparency-log/inclusion/" + url.PathEscape(id)
	q := url.Values{}
	var h map[string]string
	if params != nil {
		if params.TreeSize != nil {
			q.Set("treeSize", strconv.Itoa(*params.TreeSize))
		}
	}
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// GetTransparencyLogConsistencyParams are the query and header parameters of GetTransparencyLogConsistency.
type GetTransparencyLogConsistencyParams struct {
	First  int // required
	Second *int
}

// GetTransparencyLogConsistency: Proof that the log only grew between two tree heads. GET /api/v1/transparency-log/consistency.
func (c *Client) GetTransparencyLogConsistency(ctx context.Context, params GetTransparencyLogConsistencyParams) (json.RawMessage, error) {
	path := "/api/v1/transparency-log/consistency"
	q := url.Values{}
	var h map[string]string
	q.Set("first", strconv.Itoa(params.First))
	if params.Second != nil {
		q.Set("second", strconv.Itoa(*params.Second))
	}
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// GetTransparencyLogStampParams are the query and header parameters of GetTransparencyLogStamp.
type GetTransparencyLogStampParams struct {
	TreeSize *int
}

// GetTransparencyLogStamp: Outside time stamp of one signed tree head. GET /api/v1/transparency-log/stamp.
func (c *Client) GetTransparencyLogStamp(ctx context.Context, params *GetTransparencyLogStampParams) (json.RawMessage, error) {
	path := "/api/v1/transparency-log/stamp"
	q := url.Values{}
	var h map[string]string
	if params != nil {
		if params.TreeSize != nil {
			q.Set("treeSize", strconv.Itoa(*params.TreeSize))
		}
	}
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// ListFindingMutesParams are the query and header parameters of ListFindingMutes.
type ListFindingMutesParams struct {
	All *string
}

// ListFindingMutes: List muted findings. GET /api/v1/finding-mutes.
func (c *Client) ListFindingMutes(ctx context.Context, params *ListFindingMutesParams) (json.RawMessage, error) {
	path := "/api/v1/finding-mutes"
	q := url.Values{}
	var h map[string]string
	if params != nil {
		if params.All != nil {
			q.Set("all", *params.All)
		}
	}
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// SetFindingMute: Mute or unmute one finding. POST /api/v1/finding-mutes/set.
func (c *Client) SetFindingMute(ctx context.Context, body any) (json.RawMessage, error) {
	path := "/api/v1/finding-mutes/set"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "POST", path, q, h, body, true)
}

// UploadTeamResult: Upload one XWatch result for the team's shared policy (CI). POST /api/v1/team/uploads.
func (c *Client) UploadTeamResult(ctx context.Context, body any) (json.RawMessage, error) {
	path := "/api/v1/team/uploads"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "POST", path, q, h, body, true)
}

// GetGuard: XDefend guard state. GET /api/v1/guard.
func (c *Client) GetGuard(ctx context.Context) (json.RawMessage, error) {
	path := "/api/v1/guard"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// GetKey: What this key may do. GET /api/v1/key.
func (c *Client) GetKey(ctx context.Context) (json.RawMessage, error) {
	path := "/api/v1/key"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// GetOverview: Read the overview. GET /api/v1/overview.
func (c *Client) GetOverview(ctx context.Context) (json.RawMessage, error) {
	path := "/api/v1/overview"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// ListApps: List apps. GET /api/v1/apps.
func (c *Client) ListApps(ctx context.Context) (json.RawMessage, error) {
	path := "/api/v1/apps"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// GetFreshness: Read freshness. GET /api/v1/freshness.
func (c *Client) GetFreshness(ctx context.Context) (json.RawMessage, error) {
	path := "/api/v1/freshness"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// ListAppRuns: List runs. GET /api/v1/app-runs.
func (c *Client) ListAppRuns(ctx context.Context) (json.RawMessage, error) {
	path := "/api/v1/app-runs"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, true)
}

// GetOpenApi: This document. GET /api/v1/openapi.json (no API key needed).
func (c *Client) GetOpenApi(ctx context.Context) (json.RawMessage, error) {
	path := "/api/v1/openapi.json"
	var q url.Values
	var h map[string]string
	return c.do(ctx, "GET", path, q, h, nil, false)
}
