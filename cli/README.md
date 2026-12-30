# @xtarwall/cli

[Xtarwall](https://xtarwall.com) from your terminal and your build pipeline. Read your findings, start a check of a host you own, wait for
the result and stop a build when a hole is proven.

Needs Node.js 20 or newer. It uses one other package, our own [`@xtarwall/sdk`](https://www.npmjs.com/package/@xtarwall/sdk).

## Install

```bash
npm install -g @xtarwall/cli
```

## First steps

An owner or admin creates an API key in the console under Connect. Put it in the environment, then ask what it may do:

```bash
export XTARWALL_API_KEY=xwk_...
xtarwall whoami
xtarwall findings
```

Start a check and wait for the result:

```bash
xtarwall check start app.example.com --watch
```

Starting a check needs a key with the right "Start a check" (`runs:start`). The host must be verified in the console and an owner or admin must
have confirmed the authorization to test it. If something is missing, the error says what.

## In a build pipeline

Keep the key in your pipeline's secrets and give each build its own id. A retry with the same id never starts a second check:

```bash
xtarwall check start app.example.com --watch --fail-on high --id "build-$BUILD_ID"
```

| Exit code | Meaning |
|---|---|
| 0 | Done, or the check finished with nothing proven at your `--fail-on` level |
| 1 | The check finished and proved a finding at that level or above |
| 2 | No answer: wrong use, no key, refused, not reachable, stopped or out of time. Never treat it as a pass |

`--fail-on` takes `any` (the default), `low`, `medium`, `high` or `critical`. A proven finding without a severity always counts.

## Commands

| Command | What it does |
|---|---|
| `xtarwall whoami` | What your key may do |
| `xtarwall overview` | Apps and open findings at a glance |
| `xtarwall apps`, `freshness`, `runs` | Your apps, how fresh their last assessment is and your newest runs |
| `xtarwall findings [id]` | All findings, or one of them |
| `xtarwall mute <finding id>`, `unmute <finding id>` | Mute a finding with `--reason`, or undo it |
| `xtarwall checks [id]` | All checks, or one of them |
| `xtarwall check start <host>`, `check watch <id>` | Start a check, or wait for one that is running |
| `xtarwall incidents [id]`, `timelines [id]` | Live defense incidents and their timelines |
| `xtarwall evidence --out file.json` | Save the evidence pack |
| `xtarwall slams` | Holes that are closed right now |
| `xtarwall slam <finding id> --yes` | Close one proven hole on your live app |

Add `--json` to print the API's answer as JSON. `xtarwall --help` lists every option.

## Good to know

- The key is read from `XTARWALL_API_KEY` only, so it does not end up in your shell history through an option. It is never printed.
- The key is sent only to the console you set, over https (http only on this machine).
- For a console of your own, set `XTARWALL_URL` or add `--url https://console.example.com`.
- Some things only a signed-in person can do in the console, for example consent, members, keys and billing. The command line says so.

Licence: Apache-2.0. Issues: https://github.com/xtarwall/xtarwall-sdk/issues
