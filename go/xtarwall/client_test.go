// The Go client against a local mock (no network).
package xtarwall

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
)

func TestOpenAPISHA256Stamp(t *testing.T) {
	if !regexp.MustCompile(`^[0-9a-f]{64}$`).MatchString(OpenAPISHA256) {
		t.Fatal(OpenAPISHA256)
	}
	if !regexp.MustCompile(`^\d+\.\d+\.\d+$`).MatchString(GeneratorVersion) {
		t.Fatal(GeneratorVersion)
	}
}

type seen struct{ method, url, auth, idem, ct, body string }

func TestAgainstLocalMock(t *testing.T) {
	var got []seen
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		got = append(got, seen{r.Method, r.URL.RequestURI(), r.Header.Get("Authorization"), r.Header.Get("Idempotency-Key"), r.Header.Get("Content-Type"), string(b)})
		w.Header().Set("Content-Type", "application/json")
		switch {
		case strings.HasPrefix(r.URL.Path, "/api/v1/findings/missing"):
			w.WriteHeader(404)
			_, _ = w.Write([]byte(`{"error":{"code":"not_found","message":"no such finding"}}`))
		case r.URL.Path == "/api/v1/slams":
			w.WriteHeader(402)
			_, _ = w.Write([]byte(`{"error":"plan needed"}`))
		case r.URL.Path == "/api/v1/runs" && r.Method == "POST":
			w.WriteHeader(201)
			_, _ = w.Write([]byte(`{"data":{"id":"r1","replayed":false}}`))
		default:
			_, _ = w.Write([]byte(`{"data":[]}`))
		}
	}))
	defer srv.Close()
	ctx := context.Background()
	c := NewClient(srv.URL+"/", "xwk_test")
	five := 5
	if _, err := c.ListFindings(ctx, &ListFindingsParams{Limit: &five}); err != nil {
		t.Fatal(err)
	}
	if g := got[0]; g.method != "GET" || g.url != "/api/v1/findings?limit=5" || g.auth != "Bearer xwk_test" {
		t.Fatalf("%+v", g)
	}
	if _, err := c.GetFinding(ctx, "a/b c"); err != nil {
		t.Fatal(err)
	}
	if got[1].url != "/api/v1/findings/a%2Fb%20c" {
		t.Fatalf("path id not escaped: %s", got[1].url)
	}
	raw, err := c.StartRun(ctx, StartRunParams{IdempotencyKey: "ci-run-0001"}, map[string]string{"host": "app.example"})
	if err != nil {
		t.Fatal(err)
	}
	var run struct {
		Data struct {
			ID       string `json:"id"`
			Replayed bool   `json:"replayed"`
		} `json:"data"`
	}
	if err := Decode(raw, &run); err != nil || run.Data.ID != "r1" {
		t.Fatalf("%v %+v", err, run)
	}
	if g := got[2]; g.method != "POST" || g.idem != "ci-run-0001" || g.ct != "application/json" || g.body != `{"host":"app.example"}` {
		t.Fatalf("%+v", g)
	}
	all := "true"
	if _, err := c.ListFindingMutes(ctx, &ListFindingMutesParams{All: &all}); err != nil || got[3].url != "/api/v1/finding-mutes?all=true" {
		t.Fatalf("%v %s", err, got[3].url)
	}
	if _, err := NewClient(srv.URL, "").GetOpenApi(ctx); err != nil || got[4].auth != "" {
		t.Fatalf("the OpenAPI document must be fetched without a key: %v %q", err, got[4].auth)
	}
	var ae *APIError
	if _, err := c.GetFinding(ctx, "missing"); !errors.As(err, &ae) || ae.Status != 404 || ae.Code != "not_found" || ae.Message != "no such finding" {
		t.Fatalf("%v", err)
	}
	if _, err := c.ListSlams(ctx); !errors.As(err, &ae) || ae.Status != 402 || ae.Code != "http_402" || ae.Message != "plan needed" {
		t.Fatalf("%v", err)
	}
	n := len(got)
	if _, err := NewClient(srv.URL, "").ListFindings(ctx, nil); !errors.As(err, &ae) || ae.Code != "no_api_key" || len(got) != n {
		t.Fatalf("a call without a key must send nothing: %v", err)
	}
}
