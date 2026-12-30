// The API key never leaves its origin on a redirect, is never shown when the client is printed,
// dot ids never reach another endpoint, and a response body is read up to a cap. Two local servers, no network.
package xtarwall

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"
)

type hits struct {
	mu   sync.Mutex
	list []seen
}

func (h *hits) add(r *http.Request) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.list = append(h.list, seen{url: r.URL.RequestURI(), auth: r.Header.Get("Authorization")})
}

func (h *hits) get() []seen {
	h.mu.Lock()
	defer h.mu.Unlock()
	return append([]seen(nil), h.list...)
}

func TestCrossOriginRedirectRefused(t *testing.T) {
	var bh, ah hits
	b := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		bh.add(r)
		_, _ = w.Write([]byte(`{"data":[]}`))
	}))
	defer b.Close()
	bu, _ := url.Parse(b.URL)
	target := ""
	a := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ah.add(r)
		switch r.URL.Path {
		case "/api/v1/findings":
			http.Redirect(w, r, target, http.StatusFound)
		case "/api/v1/checks":
			http.Redirect(w, r, "/api/v1/checks-moved", http.StatusFound)
		default:
			_, _ = w.Write([]byte(`{"at":"` + r.URL.Path + `"}`))
		}
	}))
	defer a.Close()
	ctx := context.Background()
	c := NewClient(a.URL, "xwk_SECRET")
	// the same host on another port (the reviewer's Go repro), and another host
	for _, tg := range []string{b.URL + "/api/v1/findings", "http://localhost:" + bu.Port() + "/api/v1/findings"} {
		target = tg
		var ae *APIError
		_, err := c.ListFindings(ctx, nil)
		if !errors.As(err, &ae) || ae.Code != "cross_origin_redirect" || ae.Status != http.StatusFound || strings.Contains(err.Error(), "xwk_SECRET") {
			t.Fatalf("%s: want cross_origin_redirect, got %v", tg, err)
		}
	}
	if got := bh.get(); len(got) != 0 {
		t.Fatalf("the other origin received %d requests: %+v", len(got), got)
	}
	// a caller's own http.Client (no CheckRedirect) gets the guard too
	c2 := NewClient(a.URL, "xwk_SECRET")
	c2.HTTPClient = &http.Client{}
	var ae *APIError
	if _, err := c2.ListFindings(ctx, nil); !errors.As(err, &ae) || ae.Code != "cross_origin_redirect" || len(bh.get()) != 0 {
		t.Fatalf("custom http.Client: %v", err)
	}
	raw, err := c.ListChecks(ctx)
	if err != nil || string(raw) != `{"at":"/api/v1/checks-moved"}` {
		t.Fatalf("same-origin redirect: %v %s", err, raw)
	}
	all := ah.get()
	for _, h := range all[len(all)-2:] {
		if h.auth != "Bearer xwk_SECRET" {
			t.Fatalf("a same-origin hop must keep the key: %+v", all)
		}
	}
}

func TestKeyNeverPrinted(t *testing.T) {
	c := NewClient("http://127.0.0.1:1", "xwk_SECRET")
	c.HTTPClient = nil // a *http.Client cannot be marshalled; without it the struct can, and must not carry the key
	j, err := json.Marshal(c)
	if err != nil || !strings.Contains(string(j), "127.0.0.1:1") {
		t.Fatalf("marshal: %v %s", err, j)
	}
	for _, s := range []string{fmt.Sprintf("%v", c), fmt.Sprintf("%+v", c), fmt.Sprintf("%#v", c), fmt.Sprintf("%s", c), fmt.Sprintf("%v", *c), fmt.Sprintf("%+v", *c), c.String(), c.GoString(), string(j)} {
		if strings.Contains(s, "xwk_SECRET") {
			t.Fatalf("key shown: %s", s)
		}
	}
}

func TestDotIDsRefused(t *testing.T) {
	var h hits
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h.add(r)
		_, _ = w.Write([]byte(`{}`))
	}))
	defer srv.Close()
	c := NewClient(srv.URL, "k")
	for _, id := range []string{"", ".", ".."} {
		var ae *APIError
		if _, err := c.GetFinding(context.Background(), id); !errors.As(err, &ae) || ae.Code != "bad_path_param" {
			t.Fatalf("%q: %v", id, err)
		}
	}
	if len(h.get()) != 0 {
		t.Fatal("a refused id must send nothing")
	}
	if _, err := c.GetFinding(context.Background(), "..."); err != nil || h.get()[0].url != "/api/v1/findings/..." {
		t.Fatalf("only the exact dot segments are refused: %v", err)
	}
}

func TestResponseBodyCap(t *testing.T) {
	if DefaultMaxResponseBytes != 16<<20 {
		t.Fatal(DefaultMaxResponseBytes)
	}
	big := `{"pad":"` + strings.Repeat("x", 4096) + `"}`
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/v1/slams" {
			w.WriteHeader(500)
		}
		_, _ = w.Write([]byte(big))
	}))
	defer srv.Close()
	c := NewClient(srv.URL, "k")
	c.MaxResponseBytes = 1024
	var ae *APIError
	if _, err := c.ListFindings(context.Background(), nil); !errors.As(err, &ae) || ae.Code != "response_too_large" || ae.Status != 200 {
		t.Fatalf("2xx: %v", err)
	}
	if _, err := c.ListSlams(context.Background()); !errors.As(err, &ae) || ae.Code != "response_too_large" || ae.Status != 500 {
		t.Fatalf("5xx: %v", err)
	}
	c.MaxResponseBytes = 0
	if raw, err := c.ListFindings(context.Background(), nil); err != nil || len(raw) != len(big) {
		t.Fatalf("under the default cap the body is read whole: %v %d", err, len(raw))
	}
}

// A Client held by value in an unexported field of another struct is expanded field by field by fmt
// (it cannot call Format there), so the key must sit behind something fmt never opens.
func TestKeyNeverPrintedInsideOtherStruct(t *testing.T) {
	c := NewClient("http://127.0.0.1:1", "xwk_SECRET")
	c.HTTPClient = nil
	type holder struct{ c Client }
	type holderPtr struct{ c *Client }
	h := holder{c: *c}
	hp := holderPtr{c: c}
	j, _ := json.Marshal(struct{ C Client }{*c})
	for _, s := range []string{fmt.Sprintf("%v", h), fmt.Sprintf("%+v", h), fmt.Sprintf("%#v", h), fmt.Sprintf("%v", hp), fmt.Sprintf("%+v", hp), fmt.Sprintf("%#v", hp), string(j)} {
		if strings.Contains(s, "xwk_SECRET") {
			t.Fatalf("key shown: %s", s)
		}
	}
	c2 := &Client{BaseURL: "http://x"}
	c2.SetAPIKey("xwk_OTHER")
	if strings.Contains(fmt.Sprintf("%#v", holder{c: *c2}), "xwk_OTHER") {
		t.Fatal("key shown after SetAPIKey")
	}
}

func TestSetAPIKeySendsKey(t *testing.T) {
	var got string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got = r.Header.Get("Authorization")
		_, _ = w.Write([]byte("{}"))
	}))
	defer srv.Close()
	c := &Client{BaseURL: srv.URL}
	c.SetAPIKey("xwk_K")
	if _, err := c.do(context.Background(), "GET", "/api/v1/findings", nil, nil, nil, true); err != nil || got != "Bearer xwk_K" {
		t.Fatalf("%v %q", err, got)
	}
}

var testKey = "xwk_" + strings.Repeat("S", 43)

func refused(t *testing.T, code string, err error, never ...string) *APIError {
	t.Helper()
	var ae *APIError
	if !errors.As(err, &ae) || ae.Code != code {
		t.Fatalf("want %s, got %v", code, err)
	}
	for _, x := range append(never, testKey) {
		if strings.Contains(fmt.Sprintf("%v %+v %#v", err, err, err), x) {
			t.Fatalf("%s repeats a secret", code)
		}
	}
	return ae
}

func TestKeyTrimmedOrRefused(t *testing.T) {
	var h hits
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h.add(r)
		_, _ = w.Write([]byte("{}"))
	}))
	defer srv.Close()
	if _, err := NewClient(srv.URL, " \t"+testKey+"\r\n").ListFindings(context.Background(), nil); err != nil || h.get()[0].auth != "Bearer "+testKey {
		t.Fatalf("%v", err)
	}
	for _, tail := range []string{"\n" + testKey, "\r\nx: y", " " + testKey, "\u00e9", "\x00", "\u200b"} {
		_, err := NewClient(srv.URL, testKey+tail).ListFindings(context.Background(), nil)
		refused(t, "bad_api_key", err)
	}
	_, err := NewClient(srv.URL, " \n").ListFindings(context.Background(), nil)
	refused(t, "no_api_key", err)
	if len(h.get()) != 1 {
		t.Fatal("a refused key must send nothing")
	}
}

func TestOnlyHTTPSOrThisMachine(t *testing.T) {
	for _, bad := range []string{"http://console.example.com", "http://127.0.0.1.example.com", "http://localhost.example.com", "http://localhost@example.com", "http://[::1].example.com", "http://0.0.0.0", "https://user:PASSWORD@console.example.com", "ftp://localhost", "//console.example.com", "console.example.com", "https://", "https://console.example.com?a=1", "https://console.example.com#a", "http://user:PASSWORD@[::1"} {
		_, err := NewClient(bad, testKey).ListFindings(context.Background(), nil)
		refused(t, "bad_base_url", err, "PASSWORD")
	}
	for _, ok := range []string{"https://console.example.com", "https://console.example.com/xtarwall/", "http://localhost:8787", "http://127.0.0.1", "http://[::1]:8787"} {
		if err := checkBase(ok); err != nil {
			t.Fatalf("%s: %v", ok, err)
		}
	}
}

func TestTimeLimitAndOneStart(t *testing.T) {
	if DefaultTimeout != 30*time.Second {
		t.Fatal(DefaultTimeout)
	}
	var h hits
	done := make(chan struct{})
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h.add(r)
		switch {
		case r.Method == "POST" && len(h.get()) > 1:
			c, _, _ := w.(http.Hijacker).Hijack()
			_ = c.Close()
			return
		case r.URL.Path == "/api/v1/checks" || r.Method == "POST":
			_, _ = w.Write([]byte("{}"))
			return
		case r.URL.Path == "/api/v1/slams":
			_, _ = w.Write([]byte("{"))
			w.(http.Flusher).Flush()
		}
		<-done
	}))
	defer srv.Close()
	defer close(done)
	ctx := context.Background()
	c := NewClient(srv.URL, testKey)
	// a kept connection first: net/http resends a request with an Idempotency-Key only on one that was used before
	if _, err := c.ListChecks(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := c.StartRun(ctx, StartRunParams{IdempotencyKey: "once-0001"}, map[string]string{"host": "app.example"}); err == nil {
		t.Fatal("the connection was dropped")
	}
	time.Sleep(100 * time.Millisecond)
	if n := len(h.get()); n != 2 {
		t.Fatalf("a dropped start was sent again: %d requests", n)
	}
	c.Timeout = 150 * time.Millisecond
	_, err := c.ListFindings(ctx, nil)
	refused(t, "timeout", err)
	_, err = c.ListSlams(ctx)
	refused(t, "timeout", err)
	c.Timeout, c.HTTPClient = 0, &http.Client{Timeout: 150 * time.Millisecond}
	_, err = c.ListFindings(ctx, nil)
	refused(t, "timeout", err)
	short, cancel := context.WithTimeout(ctx, 50*time.Millisecond)
	defer cancel()
	c.HTTPClient = nil
	if _, err = c.ListFindings(short, nil); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("the caller's own deadline stays the caller's error: %v", err)
	}
}

func TestRetryAfterOnTheError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/v1/slams" {
			w.Header().Set("Retry-After", "7")
		}
		w.WriteHeader(429)
		_, _ = w.Write([]byte(`{"error":{"code":"rate_limited","message":"wait"}}`))
	}))
	defer srv.Close()
	c := NewClient(srv.URL, testKey)
	_, err := c.ListFindings(context.Background(), nil)
	if ae := refused(t, "rate_limited", err); ae.RetryAfter != 7*time.Second {
		t.Fatal(ae.RetryAfter)
	}
	_, err = c.ListSlams(context.Background())
	if ae := refused(t, "rate_limited", err); ae.RetryAfter != 0 {
		t.Fatal(ae.RetryAfter)
	}
}
