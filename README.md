# MANTRA Actions

These GitHub Actions are for a pharmacometrician or analyst who keeps a population PK analysis in a repository and wants to know whether a later run still gives the reviewed result. [MANTRA](https://mantra.tools/) does the fitting and simulation. The actions run the analyses named in a declaration file, then compare a new run with a stored baseline. The methods are described in the [MANTRA book](https://book.mantra.tools/).

| Action | Inputs | Outputs |
| --- | --- | --- |
| `setup` | `version`, optional additional SHA-256 `digest`, optional `token` | Exact `version`, executable `path`, verified `digest`. The executable is added to PATH for later steps. |
| `run` | Optional `declaration` and comma-separated `ids` | `report` path, `mode`, JSON `runs` with status and relative bundle paths |
| `check` | The same selection, a `baseline` directory and a `mode` of `integrity` or `reproduction` | The same outputs, with the requested mode |

`setup` downloads the executable of a published [MANTRA release](https://github.com/mantra-opnca/mantra/releases) and runs it only after the release's signed manifest verifies against the key in [`src/setup.ts`](src/setup.ts) and the download matches its digest. `run` and `check` also work with a `mantra` executable that is already on the runner.

## Choose a MANTRA release

The `version` input of `setup` names any published release.

| `version` | What is installed |
| --- | --- |
| `'0.1.0'` or `v0.1.0` | That release. A prerelease is installed only when it is named this way. |
| `latest` | The release that GitHub marks as the latest |
| `'0.1'` or `'0'` | The newest stable release whose number starts that way |

Put quotes around a number, because YAML reads `0.10` as `0.1`. If nothing matches, the step fails. The `version` output is always the exact version that was installed.

Use an exact version for a reproduction check. `latest` and partial versions change when MANTRA is released, and a baseline made with another executable is refused.

`latest` and partial versions are looked up on api.github.com with the token of the job, which raises GitHub's rate limit. The token needs no permission and is sent nowhere else. On GitHub Enterprise Server the lookup has no token unless `token` gives one for github.com.

## A worked example

The [`consumer`](consumer) directory holds a synthetic oral-dose study. It has 24 simulated subjects, one 100 mg dose each and 288 concentrations. The declaration asks for a one-compartment fit and a two-replicate simulation with seed 44. You need Node 24 and a MANTRA 0.1.0 executable. The bundled runner needs no `npm install`.

```sh
cd consumer
export MANTRA_BIN=/absolute/path/to/mantra
node ../dist/local.cjs run
```

The command prints the location of a report in a temporary directory, followed by one summary per run.

```text
report=/path/to/mantra-results-XXXXXX/report.json
mode=run
runs=[{"id":"fit","state":"completed","accepted":true,"bundle":"fit/bundle"},{"id":"simulation","state":"completed","accepted":true,"bundle":"simulation/bundle"}]
```

In a run on macOS arm64 the fit converged, and `fit/bundle/estimates.json` reported an `objective` of 48.0037 under `LaplaceContinuous`. A value from another platform or build may differ.

After reviewing the results, copy the report and the two bundles to a baseline directory. Replace the first line with the path that was printed.

```sh
report=/path/to/mantra-results-XXXXXX/report.json
mkdir baseline
cp "$report" baseline/
for id in fit simulation; do
  mkdir "baseline/$id"
  cp -R "$(dirname "$report")/$id/bundle" "baseline/$id/"
done
INPUT_BASELINE=baseline INPUT_MODE=integrity node ../dist/local.cjs check
INPUT_BASELINE=baseline INPUT_MODE=reproduction INPUT_IDS=fit node ../dist/local.cjs check
```

Both checks pass. The integrity check reports each run as `verified` without repeating it, and the reproduction check repeats the fit. To see a failure, add one byte to the stored estimates and check again.

```sh
printf ' ' >> baseline/fit/bundle/estimates.json
INPUT_BASELINE=baseline INPUT_MODE=integrity node ../dist/local.cjs check
```

The command exits with status 1. In the new report the `fit` entry has the reason `baseline mismatch`, while `simulation` is still `verified`. Delete `baseline` and repeat the copy to recover.

## Declare the work

The runner reads `.mantra/actions.json` unless `declaration` (or `INPUT_DECLARATION`) names another file within the workspace. All paths in the file are relative to the workspace root. [The full example](consumer/.mantra/actions.json) has both runs described above.

```json
{
  "schema": 1,
  "runs": [
    {
      "id": "base",
      "source": {"project": "study", "step": "fit-base"},
      "outputs": [{"field": "converged"}, {"field": "objective"}]
    },
    {
      "id": "scenario",
      "needs": ["base"],
      "source": {"model": "scenario.json", "events": "trial.events.json", "analysis": "sim.json"},
      "outputs": [{"field": "records"}]
    }
  ]
}
```

A `source` is either a step of a local MANTRA project or a set of standalone files. The standalone form takes a model, bound MANTRA events, a step analysis and an optional `runtime` policy. The runner copies a project before running it, so keep results outside the project directory.

An analysis is either [`fit`](consumer/fit.json), with an optional `--max-iterations`, or [`simulate`](consumer/sim.json), with a required `--seed` and optional `--replicates`. Both accept `--threads`. Values are positive integers, although a seed may be zero. Every other command and argument is refused. The [schema](src/schema.ts) is the definition.

`needs` orders the runs and blocks a dependent after a failure. No estimate passes from one run to the next. `ids` selects runs, and the runs they depend on are included.

`outputs` names dot-separated fields of `estimates.json` or `simulation.json`. Values must match exactly unless a tolerance and a reason are given.

```json
{"field": "objective", "tolerance": {"absolute": 1e-9, "relative": 0, "reason": "Validated error bound for this study"}}
```

The limit is `absolute` plus `relative` times the magnitude of the baseline value. The bound should come from your own validation. In `strict` numerical mode, simulations recorded with different thread counts are still compared exactly.

A run is accepted when the attempt completed, the bundle verified, no failure was recorded and the fit converged or every declared replicate is present. Acceptance says nothing about whether the model suits the data.

## Interpret a check

Both modes require the declaration and the selected inputs to match the baseline, and both call `mantra verify-bundle`. `integrity` stops there. `reproduction` also requires an executable with the same digest, runs the analysis again and compares the declared outputs. An unaltered baseline can therefore pass `integrity` and fail `reproduction`.

The report records the revision, CLI version and digest, input hashes, arguments, runtime policy, numerical mode, attempt ID and outcome. A mismatch lists the run, the expected and actual values and the rule. Job summaries contain run IDs and statuses without scientific values.

## Use in a workflow

The files in [`examples`](examples) show a setup job, a selected run and a pull request check. The tag `v1` follows the compatible releases of the actions. A tag such as `v1.0.0` names one release, and a full commit SHA cannot be moved. Pin the SHA where an analysis must stay reproducible.

```yaml
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
  with:
    persist-credentials: false
- uses: mantra-opnca/mantra-actions/setup@v1
  with:
    version: '0.1.0'
- uses: mantra-opnca/mantra-actions/run@v1
```

## Data and trust

Bundles include the event data. Reports include declared output values when they differ. No action uploads either one, and a public repository should hold synthetic data only. Store a baseline where a pull request cannot change it, and add `baseline/** -text` to `.gitattributes` so that a Windows checkout does not rewrite line endings and break the digests.

The `mantra` process inherits the environment of the job. Give the job a read-only token and no secrets, and never use `pull_request_target`. The [release and trust contract](docs/releases.md) describes how a downloaded executable is checked.

## Compatibility and limits

Within v1, the inputs and outputs of the actions, declaration schema 1 and the existing report fields keep their meaning. New ones may be added. The actions and MANTRA have separate version numbers.

- The [consumer matrix](https://github.com/mantra-opnca/mantra-actions/actions/runs/53215529462) installed MANTRA 0.1.0 and passed on GitHub's Linux, macOS and Windows runners, x64 and arm64. No other MANTRA release has been tested.
- Every pull request is tested on Linux x64 with a stand-in for the CLI. Failed analyses and drift in a reproduction are tested only that way.
- Only `fit` and seeded `simulate` can be declared.
- Reproduction needs the identical executable, so a baseline from one platform cannot be reproduced on another.
- `setup` keeps no cache and downloads the executable in every job.

## Work on the actions

```sh
npm ci
npm run check
npm run build
npm test
REAL_MANTRA=/absolute/path/to/mantra npm test
```

Commit rebuilt entry points with the sources. The last command adds a test against a real CLI. [CI and releases](docs/ci.md) lists what runs when.

Licensed under [Apache-2.0](LICENSE). Bundled dependencies are listed in [the third-party notices](THIRD_PARTY_NOTICES.md). The synthetic consumer is derived from the project example in MANTRA's validation suite.
