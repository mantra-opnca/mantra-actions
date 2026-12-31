# Release and trust contract

Actions and MANTRA CLI versions advance independently. Pin actions to reviewed full commit SHAs. Select a CLI by exact version, without the v prefix. No tag of the actions has been published. Migration from version 0.1.0 will require reviewing changes to schema 1, release trust and CLI compatibility before changing pins. Never regenerate baselines automatically during an upgrade.

| Layer | Evidence | Remaining gate |
| --- | --- | --- |
| Actions 0.1.0 | Linux x64 workflow with a stand-in executable | [Consumer matrix](ci.md#consumer-matrix) |
| MANTRA 0.1.0 local build | macOS arm64 synthetic fit and simulation | Verify the specific published binary |
| Linux, macOS and Windows on x64 and arm64 | Target routing only | Signed assets and a passing matrix job for each target |

## Publisher interface

The installer uses the runner Node process platform and architecture. It reads `manifest.json` and a raw Ed25519 signature `manifest.json.sig` under `https://github.com/mantra-opnca/mantra/releases/download/v<VERSION>/`. The signature covers the exact bytes of the manifest. A sample entry follows. Replace the placeholder with 64 lowercase hex digits.

```json
{"schema":1,"version":"0.1.0","assets":[{"platform":"linux-x64","name":"mantra-linux-x64","sha256":"<digest>"}]}
```

Supported naming patterns use linux, darwin or win32, a hyphen, then x64 or arm64. Windows adds .exe. The six asset names are `mantra-linux-x64`, `mantra-linux-arm64`, `mantra-darwin-x64`, `mantra-darwin-arm64`, `mantra-win32-x64.exe` and `mantra-win32-arm64.exe`. The manifest has no fields beyond those in the sample, and `manifest.json.sig` is the 64 signature bytes without any text encoding. Only raw executables are accepted. Archives are refused. The installer checks signature, version, unique target, fixed filename, optional additional digest, actual digest and executable version before changing PATH. No binary cache is used.

Review the public key independently of the downloaded manifest. Add each approved key to `trustedKeys` in `src/setup.ts` as a PEM `PUBLIC KEY` string, run `npm run build` and `npm test`, and commit `setup/index.cjs`, `run/index.cjs`, `check/index.cjs` and `dist/local.cjs` with the source in a reviewed PR. During rotation, ship both reviewed keys before switching signing keys, then retire the old key in the next pin. If compromised, withdraw affected pins and review affected baselines. Test keys never enter the production trust list.

## Before a target is advertised

Run the [consumer matrix](ci.md#consumer-matrix) against the signed release. Exercise unsupported versions, bad signatures, wrong pins, a failed analysis and a baseline with drift. Compare local and CI results. Record tested versions, supported platforms, digest provenance and migration notes before tagging. Update example pins after reviewing the onboarding commit.

## Pull request safety

Use a read-only token, checkout without saved credentials and ephemeral isolated runners. Never use pull_request_target or secrets for untrusted work. Pin the actions independently of the PR. Obtain the baseline from a trusted revision outside the candidate checkout. Use public synthetic data only for untrusted runs. Keep runner and CLI paths under workflow control. Never execute a binary from an untrusted checkout. Check that a proposed workflow change cannot alter protected required checks before relying on its result.
