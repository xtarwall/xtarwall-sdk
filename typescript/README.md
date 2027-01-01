# @xtarwall/sdk

A client for the [Xtarwall](https://xtarwall.com) public API. It starts a check of a host you own, reads its state and findings and mutes a
finding. It has one method for every operation in the public
[OpenAPI document](https://console.xtarwall.com/api/v1/openapi.json) and adds no other packages.

Needs Node.js 20 or newer. TypeScript types are included.

## Install

```bash
npm install @xtarwall/sdk
```

## Example: start a check, read the findings, mute one

```js
import { XtarwallClient, XtarwallError } from "@xtarwall/sdk";

const xw = new XtarwallClient({ apiKey: process.env.XTARWALL_API_KEY, baseUrl: process.env.XTARWALL_BASE_URL });
const [repo, sha, findingToMute] = process.argv.slice(2); // owner/name and the full commit id
try {
  // One id per build (BUILD_ID is your pipeline's build number): a retry with the same id never starts a second check.
  const started = await xw.startRun({ idempotencyKey: `check-${sha}-${process.env.BUILD_ID ?? Date.now()}` }, { repo, sha });
  console.log("check", started.data.id, started.data.state);

  const run = await xw.getRun({ id: started.data.id });
  console.log("now", run.data.state, "done:", run.data.done);

  const page = await xw.listFindings({ limit: 20 });
  for (const f of page.data) console.log(f.severity, f.class, f.id);

  if (findingToMute) {
    const mute = await xw.setFindingMute({ findingId: findingToMute, muted: true, reason: "accepted_risk" });
    console.log("muted", mute.data.findingId);
  }
} catch (e) {
  if (!(e instanceof XtarwallError)) throw e;
  console.error(e.status, e.code, e.message);
  process.exitCode = 1;
}
```

Save it, then run it with your key in the environment. The finding id is optional:

```bash
XTARWALL_API_KEY=xwk_... node check.mjs owner/name $(git rev-parse HEAD) [finding-id]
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

- Method names are the operation ids in the OpenAPI document, for example `listIncidents`.
- An answer that is not a success throws `XtarwallError` with `status`, `code` and `message`.
- `retryAfter` on the error is how many seconds the API asked you to wait, or null.
- A call ends after 30 seconds with the code `timeout`. Change it with `timeoutMs`, or stop every call of a client with `signal`.
- Nothing is ever sent a second time for you. After a timeout or a dropped connection, call again with the same idempotency key: it is safe.
- A dropped connection throws the runtime's own error, not `XtarwallError`.
- The key is sent only to the console you set, over https (http only on this machine). A redirect to another address is refused.
- `XTARWALL_BASE_URL` in the example is only for a self-hosted console. Leave it out for the hosted one.

Licence: Apache-2.0. Issues: https://github.com/xtarwall/xtarwall-sdk/issues
