# Xtarwall for Go

A client for the [Xtarwall](https://xtarwall.com) public API. It starts a check of a host you own, reads its state and findings and mutes a
finding. It has one method for every operation in the public
[OpenAPI document](https://console.xtarwall.com/api/v1/openapi.json) and adds no other packages.

Needs Go 1.22 or newer. It uses only the standard library.

## Install

```bash
go get github.com/xtarwall/xtarwall-sdk/go
```

## Example: start a check, read the findings, mute one

```go
package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"strconv"
	"time"

	"github.com/xtarwall/xtarwall-sdk/go/xtarwall"
)

func main() {
	ctx := context.Background()
	xw := xtarwall.NewClient(os.Getenv("XTARWALL_BASE_URL"), os.Getenv("XTARWALL_API_KEY"))
	repo, sha, build := os.Args[1], os.Args[2], os.Getenv("BUILD_ID") // owner/name and the full commit id
	if build == "" {
		build = strconv.FormatInt(time.Now().Unix(), 10)
	}

	var run struct {
		Data struct {
			ID, State string
			Done      bool
		}
	}
	// One id per build (BUILD_ID is your pipeline's build number): a retry with the same id never starts a second check.
	raw, err := xw.StartRun(ctx, xtarwall.StartRunParams{IdempotencyKey: "check-" + sha + "-" + build}, map[string]any{"repo": repo, "sha": sha})
	if err == nil {
		err = xtarwall.Decode(raw, &run)
	}
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println("check", run.Data.ID, run.Data.State)

	if raw, err = xw.GetRun(ctx, run.Data.ID); err == nil {
		err = xtarwall.Decode(raw, &run)
	}
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println("now", run.Data.State, "done:", run.Data.Done)

	limit := 20
	var page struct {
		Data []struct{ ID, Class, Severity string }
	}
	if raw, err = xw.ListFindings(ctx, &xtarwall.ListFindingsParams{Limit: &limit}); err == nil {
		err = xtarwall.Decode(raw, &page)
	}
	if err != nil {
		log.Fatal(err)
	}
	for _, f := range page.Data {
		fmt.Println(f.Severity, f.Class, f.ID)
	}

	if len(os.Args) > 3 {
		if _, err = xw.SetFindingMute(ctx, map[string]any{"findingId": os.Args[3], "muted": true, "reason": "accepted_risk"}); err != nil {
			log.Fatal(err)
		}
		fmt.Println("muted", os.Args[3])
	}
}
```

Save it, then run it with your key in the environment. The finding id is optional:

```bash
XTARWALL_API_KEY=xwk_... go run . owner/name $(git rev-parse HEAD) [finding-id]
```

## Before it works on your account

- An owner or admin creates an API key in the console under Connect. Keep it on a server: never put it in a web page or an app.
- Starting a check needs a key with the right "Start a check" (`runs:start`). The site must be verified in the console and an owner or admin must have
  confirmed the authorization to test it. If something is missing, the error says what.
- A check of your own app names `repo` and `sha` and uses Credits. An owner first turns on "Credits for checks your CI starts" in the console under
  Settings. Add `host` when the repository is not linked to a site.
- `host` with `demo` set to true starts a free demo check on the Xtarwall sample app. It says nothing about your app: never let a build pass on it. A
  `host` alone, as in version 0.1.0, starts nothing.
- Muting needs a key with the right "Mute and unmute a finding" (`findings:mute`). A muted finding is still listed and counted.

## Good to know

- Method names are the operation ids in the OpenAPI document, for example `ListIncidents`. Every call returns the raw JSON: `xtarwall.Decode` reads it into your own struct.
- An answer that is not a success returns `*xtarwall.APIError` with `Status`, `Code` and `Message`.
- `RetryAfter` on the error is how long the API asked you to wait, or 0.
- A call ends after 30 seconds with the code `timeout`. Change it with `Client.Timeout` or your context.
- A start is never sent a second time for you. After a timeout or a dropped connection, call again with the same idempotency key: it is safe.
- A dropped connection returns Go's own error, not `*xtarwall.APIError`.
- The key is sent only to the console you set, over https (http only on this machine). A redirect to another address is refused.
- `XTARWALL_BASE_URL` in the example is only for a self-hosted console. Leave it out for the hosted one.

Licence: Apache-2.0. Issues: https://github.com/xtarwall/xtarwall-sdk/issues
