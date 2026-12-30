# Xtarwall API clients and command line

Clients for the [Xtarwall](https://xtarwall.com) public API in three languages. All three are generated from the same public
[OpenAPI document](https://console.xtarwall.com/api/v1/openapi.json), have one method for every operation in it and use only the language's
own standard library.

| Language | Package | Folder | Needs |
|---|---|---|---|
| TypeScript and JavaScript | `@xtarwall/sdk` | [typescript](typescript) | Node.js 20 or newer |
| Python | `xtarwall-sdk` | [python](python) | Python 3.9 or newer |
| Go | `github.com/xtarwall/xtarwall-sdk/go` | [go](go) | Go 1.22 or newer |

There is also a command line, `xtarwall`, for your terminal and your build pipeline. It is the npm package `@xtarwall/cli` in the folder
[cli](cli), needs Node.js 20 or newer and uses the TypeScript client.

The README of each client has a working example that starts a check, reads the findings and mutes one.

The code of the three clients is generated, so a change to it by hand is overwritten. Please open an issue instead.

Found a security problem? Please read [SECURITY.md](SECURITY.md) first.

Licence: Apache-2.0
