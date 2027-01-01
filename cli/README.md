# @xtarwall/cli

[Xtarwall](https://xtarwall.com) from your terminal and your build pipeline. Read your findings, check your app at one commit, wait for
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

Check your own app at one commit and wait for the result:

```bash
xtarwall check start --repo owner/name --sha "$(git rev-parse HEAD)" --watch
```

This uses Credits. An owner first turns on "Credits for checks your CI starts" in the console under Settings, and the repository is connected
there. Without a host the site the repository is linked to is used. To try it free, ask for a demo check. It runs on the Xtarwall sample app, says
nothing about your app and never ends with 0:

```bash
xtarwall check start app.example.com --demo --watch
```

Starting a check needs a key with the right "Start a check" (`runs:start`). The site must be verified in the console and an owner or admin must
have confirmed the authorization to test it. If something is missing, the error says what.

## In a build pipeline

Keep the key in your pipeline's secrets and give each build its own id. A retry with the same id never starts a second check:

```bash
xtarwall check start --watch --fail-on high --id "build-$BUILD_ID"
```

In GitHub Actions the repository and the commit are read by themselves, for a pull request its head commit. In every other pipeline add `--repo` and
`--sha`, for example `--repo owner/name --sha "$GIT_COMMIT"`. Without them, or when one of them is empty because a variable is not set, the
command stops with code 4 and starts nothing. `check watch <id>` in a pipeline needs `--sha` too, so that a result of another commit never passes.

GitHub Actions: run it on `push`, `pull_request`, `merge_group`, `schedule`, `workflow_dispatch`, `release`, `create`, `deployment` or
`deployment_status`, or on `workflow_run` after one of these. For other events, such as a comment on a pull request, GitHub names the newest
commit of the main branch and not the change. There the command stops with code 4, also with `--sha`.

| Exit code | Meaning |
|---|---|
| 0 | Done, or the check finished with nothing proven at your `--fail-on` level |
| 1 | The check finished and proved a finding at that level or above |
| 2 | No answer: wrong use, no key, refused, not reachable, stopped or out of time. Never treat it as a pass |
| 4 | Your commit was not tested, or nobody can say that it was: none was named, the event names no commit, no attack ran, no owner turned on Credits for your CI, it was a demo check, or the console did not confirm your commit |
| 5 | The check was only started, without `--watch`. There is no result yet, so it is not a pass |

`--fail-on` takes `any` (the default), `low`, `medium`, `high` or `critical`. A proven finding without a severity always counts.

## Coming from 0.2.0

Version 0.2.0 could pass in two cases it should not: an empty `--sha` switched the comparison of the commit off in `check watch`, and a
workflow started by a comment tested the main branch. 0.2.1 stops with code 4 in both. Please update.

## Coming from 0.1.0

`xtarwall check start <host>` used to start a check of the Xtarwall sample app. It now checks your own app and needs a repository and a commit.
Version 0.1.0 can no longer start checks: the console refuses it and says what to change.

## Commands

| Command | What it does |
|---|---|
| `xtarwall whoami` | What your key may do |
| `xtarwall overview` | Apps and open findings at a glance |
| `xtarwall apps`, `freshness`, `runs` | Your apps, how fresh their last assessment is and your newest runs |
| `xtarwall findings [id]` | All findings, or one of them |
| `xtarwall mute <finding id>`, `unmute <finding id>` | Mute a finding with `--reason`, or undo it |
| `xtarwall checks [id]` | All checks, or one of them |
| `xtarwall check start [host]`, `check watch <id>` | Check your own app at one commit, or wait for a check that is running. `--demo` runs our sample app instead |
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
