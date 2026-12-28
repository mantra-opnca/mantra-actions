# MANTRA Actions

Run a declared MANTRA analysis locally or on GitHub Actions, then verify stored evidence or reproduce scientific outputs in a fresh directory.

**Private pre-v1 preview.** `run` and `check` work with an installed CLI. `setup` refuses installation until the publisher supplies a signed release and we review its public key. No released binary or platform is certified yet.

[Roadmap](docs/ROADMAP.md) · [Private board](https://github.com/orgs/mantra-opnca/projects/2) · [Release contract](docs/releases.md) · [Consumer workflows](examples)

| Action | Inputs | Outputs |
| --- | --- | --- |
| setup | Exact `version`, optional additional SHA-256 `digest` | `version`, executable `path`, verified `digest`, PATH for later steps |
| run | Optional `declaration` and comma-separated `ids` | `report` path, `mode`, JSON `runs` with status and relative bundle paths |
| check | Same selection plus required `baseline` directory and `mode` of `integrity` or `reproduction` | Same outputs, with the requested mode |

## Try the synthetic consumer

Use Node 24 and a trusted absolute MANTRA path or an installation on PATH. The bundled runner needs no npm install. In a fresh clone, run the following commands.

```sh
cd consumer
export MANTRA_BIN=/absolute/path/to/mantra
node ../dist/local.cjs run
```

The command prints a private report path. Review the report before accepting any baseline. For this synthetic example only, replace the path below with the printed one. Copy only the report and materialized bundles to a new location. Keep the entire run directory private.

```sh
set -eu
report=/absolute/path/to/report.json
mkdir baseline
cp "$report" baseline/
for id in fit simulation; do
  mkdir "baseline/$id"
  cp -R "$(dirname "$report")/$id/bundle" "baseline/$id/"
done
INPUT_BASELINE=baseline INPUT_MODE=integrity node ../dist/local.cjs check
INPUT_BASELINE=baseline INPUT_MODE=reproduction INPUT_IDS=fit node ../dist/local.cjs check
```

Baseline creation is a separate trust decision. Protect the report and bundle bytes together by pinning their reviewed source revision. Checks never update them. For real work, use protected storage and a clean, read-only baseline checkout. Bundles may include raw data. No action uploads them.

## Declare the work

Start with [the full example](consumer/.mantra/actions.json). By default the runner reads `.mantra/actions.json`. Pass a different workspace-relative path via `declaration` or `INPUT_DECLARATION`. All referenced files use the workspace root, including when the declaration is elsewhere.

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

- A project source points to a local project and a step with the standard relative resolver. The runner snapshots the project, including its files, so use a stable input tree and keep results outside it. A standalone source uses an explicit model, already bound MANTRA events, a step analysis and an optional separate `runtime` policy file. Bind raw data upstream. The runner creates a temporary project for standalone work.
- Version 1 accepts [fit](consumer/fit.json) with optional positive `--max-iterations` and [simulate](consumer/sim.json) with required `--seed` and optional positive `--replicates`. Both accept positive `--threads`. Arguments are decimal safe integers. Other commands, file arguments and shell instructions are refused. See [the executable schema](src/schema.ts).
- Use lowercase run IDs starting with a letter. Omit IDs to select all. Dependencies run once before their dependents and gate execution. They never transfer estimates implicitly. Preflight rejects cycles and unknown IDs, and stages selected inputs before execution. Failed runs block dependents while independent runs continue.
- Outputs are dot-separated fields within `estimates.json` or `simulation.json`. Choose scientific fields, excluding volatile metadata. Equality is exact by default. For a permitted numeric difference use a rule such as `{"field":"objective","tolerance":{"absolute":1e-9,"relative":0,"reason":"Validated absolute error bound for this fixture"}}`. Choose bounds from your own validation. The limit is absolute plus relative times the magnitude of the baseline value. Strict simulation comparisons across different recorded thread counts stay exact.
- A successful process can produce a partial attempt. Acceptance requires a completed attempt, a successful verified bundle, zero recorded failures and a converged fit or all declared simulation replicates. This is an execution and evidence gate. Assess scientific suitability separately.

## Interpret a check

Both modes require the declaration and selected inputs to match the baseline, verify bundle bytes and call `mantra verify-bundle`. Integrity stops there. Reproduction also requires the same executable digest, runs again from the pinned inputs and compares declared outputs. An intact baseline can pass integrity and fail reproduction.

The report preserves revision, CLI version and digest, input hashes, analysis arguments, runtime settings, numerical mode, attempt ID, outcome and evidence paths. Mismatches include run ID, expected and actual values and the rule. Read those locally. Job summaries omit scientific data. A nonzero exit fails the step. Use `if: always()` for local follow-up steps without printing the report. Remove temporary results in accordance with your data policy.

## Work on the actions

```sh
npm ci
npm run check
npm run build
npm test
REAL_MANTRA=/absolute/path/to/mantra npm test
```

Commit rebuilt entry points alongside sources. Blacksmith checks the bundle diff and exercises a synthetic CLI. The optional real CLI test runs both input forms, a matching rerun and a strict simulation thread comparison. The synthetic consumer comes from MANTRA's validation/project_example inputs. See [contribution rules](AGENTS.md).
