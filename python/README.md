# xtarwall-sdk for Python

A client for the [Xtarwall](https://xtarwall.com) public API. It starts a check of a host you own, reads its state and findings and mutes a
finding. It has one method for every operation in the public
[OpenAPI document](https://console.xtarwall.com/api/v1/openapi.json) and adds no other packages.

Needs Python 3.9 or newer. It uses only the standard library.

## Install

```bash
pip install xtarwall-sdk
```

## Example: start a check, read the findings, mute one

```python
import os
import sys
import time

from xtarwall_sdk import DEFAULT_BASE_URL, XtarwallClient, XtarwallError

xw = XtarwallClient(api_key=os.environ["XTARWALL_API_KEY"], base_url=os.environ.get("XTARWALL_BASE_URL", DEFAULT_BASE_URL))
repo, sha = sys.argv[1], sys.argv[2]  # owner/name and the full commit id
try:
    # One id per build (BUILD_ID is your pipeline's build number): a retry with the same id never starts a second check.
    started = xw.start_run({"repo": repo, "sha": sha}, idempotency_key=f"check-{sha}-{os.environ.get('BUILD_ID') or int(time.time())}")
    print("check", started["data"]["id"], started["data"]["state"])

    run = xw.get_run(started["data"]["id"])
    print("now", run["data"]["state"], "done:", run["data"]["done"])

    for f in xw.list_findings(limit=20)["data"]:
        print(f["severity"], f["class"], f["id"])

    if len(sys.argv) > 3:
        mute = xw.set_finding_mute({"findingId": sys.argv[3], "muted": True, "reason": "accepted_risk"})
        print("muted", mute["data"]["findingId"])
except XtarwallError as e:
    sys.exit(f"{e.status} {e.code} {e.message}")
```

Save it, then run it with your key in the environment. The finding id is optional:

```bash
XTARWALL_API_KEY=xwk_... python check.py owner/name $(git rev-parse HEAD) [finding-id]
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

- Method names are the operation ids in the OpenAPI document in snake case, for example `list_incidents`. Every call returns the parsed JSON.
- An answer that is not a success raises `XtarwallError` with `status`, `code` and `message`.
- `retry_after` on the error is how many seconds the API asked you to wait, or None.
- A call fails with the code `timeout` when the console stays silent for 30 seconds or a body takes longer than that. Change it with `timeout`.
- Nothing is ever sent a second time for you. After a timeout or a dropped connection, call again with the same idempotency key: it is safe.
- A dropped connection raises Python's own error, not `XtarwallError`.
- The key is sent only to the console you set, over https (http only on this machine). A redirect to another address is refused.
- The package has type information (`py.typed`). Arguments are typed. Answers are the parsed JSON, typed `Any`.
- `XTARWALL_BASE_URL` in the example is only for a self-hosted console. Leave it out for the hosted one.

Licence: Apache-2.0. Issues: https://github.com/xtarwall/xtarwall-sdk/issues
