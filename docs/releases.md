# Release and trust contract

Actions and MANTRA CLI versions advance independently. Each release of the actions has a fixed tag such as `v1.0.0`, and `v1` moves to the newest compatible one. Pin the full commit SHA, and name the CLI by exact version, where results must stay reproducible. Never regenerate baselines automatically during an upgrade.

A commit from before 1.0.0 can be replaced by v1 without other changes. Exact versions, declaration schema 1, reports and baselines are the same. `setup` now also takes `latest`, partial versions, a tag with its `v` and a `token`.

| Actions | MANTRA | Verified targets | Evidence |
| --- | --- | --- | --- |
| 1.0.0 | 0.1.0 | `linux-x64`, `linux-arm64`, `darwin-x64`, `darwin-arm64`, `win32-x64`, `win32-arm64` | [Consumer matrix](https://github.com/mantra-opnca/mantra-actions/actions/runs/53215529462) with the signed release, synthetic fit and simulation |

Failed analyses and drift in a reproduction are tested with a stand-in executable, on Linux x64.

## Publisher interface

The installer uses the runner Node process platform and architecture. It reads `manifest.json` and a raw Ed25519 signature `manifest.json.sig` under `https://github.com/mantra-opnca/mantra/releases/download/v<VERSION>/`. The signature covers the exact bytes of the manifest. A sample entry follows. Replace the placeholder with 64 lowercase hex digits.

```json
{"schema":1,"version":"0.1.0","assets":[{"platform":"linux-x64","name":"mantra-linux-x64","sha256":"<digest>"}]}
```

Supported naming patterns use linux, darwin or win32, a hyphen, then x64 or arm64. Windows adds .exe. The six asset names are `mantra-linux-x64`, `mantra-linux-arm64`, `mantra-darwin-x64`, `mantra-darwin-arm64`, `mantra-win32-x64.exe` and `mantra-win32-arm64.exe`. The manifest has no fields beyond those in the sample, and `manifest.json.sig` is the 64 signature bytes without any text encoding. Only raw executables are accepted. Archives are refused. The installer checks signature, version, unique target, fixed filename, optional additional digest, actual digest and executable version before changing PATH. No binary cache is used. A request is made up to three times after a network error or HTTP status 408, 429 or 5xx, and a final failure names the status.

Review the public key independently of the downloaded manifest. Add each approved key to `trustedKeys` in `src/setup.ts` as a PEM `PUBLIC KEY` string, run `npm run build` and `npm test`, and commit `setup/index.cjs`, `run/index.cjs`, `check/index.cjs` and `dist/local.cjs` with the source in a reviewed PR. During rotation, ship both reviewed keys before switching signing keys, then retire the old key in the next pin. If compromised, withdraw affected pins and review affected baselines. Test keys never enter the production trust list.

## Choosing a release

`setup` turns its `version` input into one exact version before it reads a manifest. An exact version or tag needs no lookup. `latest` asks the GitHub API for the release marked as latest. A partial version reads the whole release list and takes the highest stable `vX.Y.Z` with that prefix. Drafts, prereleases and other tags are never chosen this way.

The API's answer is not signed. Whoever controls it could choose an older signed release, but not an executable that MANTRA did not sign, because the signed manifest must name the chosen version. An exact version removes that choice, and `digest` also fixes the bytes.

## Before a target is advertised

Run the [consumer matrix](ci.md#consumer-matrix) against the signed release. Exercise unsupported versions, bad signatures, wrong pins, a failed analysis and a baseline with drift. Compare local and CI results. Record tested versions, supported platforms, digest provenance and migration notes before tagging. Update example pins after reviewing the onboarding commit.

## Pull request safety

Use a read-only token, checkout without saved credentials and ephemeral isolated runners. Never use pull_request_target or secrets for untrusted work. Pin the actions independently of the PR. Obtain the baseline from a trusted revision outside the candidate checkout. Use public synthetic data only for untrusted runs. Keep runner and CLI paths under workflow control. Never execute a binary from an untrusted checkout. Check that a proposed workflow change cannot alter protected required checks before relying on its result.
