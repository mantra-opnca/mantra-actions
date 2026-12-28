# MANTRA Actions before v1

Create 21 GitHub issues after approval. Each entry below gives its ID, type, area, prerequisites and acceptance test. Use one milestone, one type label and one area label per issue. Map IDs to issue numbers in docs/ROADMAP.md and link dependencies on GitHub.

Use a private organization board with Blocked, Ready, In progress, In review and Done. Each issue records the user goal, exclusions, failure behavior and evidence. Link pull requests to their issues. Keep [MANTRA #492](https://github.com/jprybylski/mantra/issues/492) open for the public acceptance work.

## M0 · Private repository and workflow

**M0.1 · Create the repository** (infra, repo). Initialize the private repository with engineering guidelines, contribution rules and issue and PR templates. Verify privacy and a clean checkout.

**M0.2 · Set up tracking** (infra, roadmap). Requires M0.1. Create milestones, labels, issues and the private board. Verify every card has a milestone, labels and the correct blockers.

**M0.3 · Establish local checks** (infra, tooling). Requires M0.1. Pin the Node toolchain and dependencies. Verify install, type checks, formatting, tests and build from a fresh checkout. Confirm an invalid fixture fails.

## M1 · One declaration for local and CI use

**M1.1 · Define the contract** (feature, schema). Requires M0.3. Version the orchestration schema at proposed default `.mantra/actions.json` with a path override. Validate stable IDs, dependencies, inputs, seeds where needed, expected outputs and comparison rules. Accept project and standalone examples.

**M1.2 · Validate before execution** (feature, runner). Requires M1.1. Resolve selected IDs and their dependencies once in stable order. Reject unknown or duplicate IDs, cycles, missing files, empty selections, paths escaping the workspace and shell instructions before launching any run.

**M1.3 · Execute a local analysis** (feature, runner). Requires M1.2. Use the [project workflow](https://github.com/jprybylski/mantra/blob/HEAD/docs/project-guide.md) and a validated command and argument list. Run the same synthetic fit from both input forms with the installed CLI. Compare declared outputs and verify the original project is unchanged.

## M2 · Verified setup

**M2.1 · Specify the release contract** (feature, setup). Requires M0.3. Define signed manifest bytes, trusted keys, rotation, version, OS, architecture, archive layout and digests. Resolve synthetic targets and reject unknown, ambiguous or incorrectly signed entries. Keep test keys out of production trust.

**M2.2 · Install a verified binary** (feature, setup). Requires M2.1. Verify asset bytes and any caller pin before extraction. Reject unsafe archive paths, unexpected binaries, wrong versions and digest mismatches. Confirm a failed install leaves PATH unchanged.

**M2.3 · Expose setup** (feature, setup). Requires M2.2. Package the action with explicit CLI version and runner detection. Verify PATH, binary path, resolved version and digest outputs in a fixture job. Document provenance and any cache keys.

## M3 · Declared runs and evidence

**M3.1 · Schedule runs** (feature, runner). Requires M1.3. Execute the selected dependency graph in isolated directories. Test a failed prerequisite, a blocked dependent and an independent run. Retain every outcome in the report.

**M3.2 · Capture provenance and outcomes** (feature, reporting). Requires M3.1. Record source revision, build digest, inputs, seeds, numerical mode, runtime, output paths and actual objective. Demonstrate separate execution and acceptance statuses for partial results, nonconvergence and failed replicates with denominators intact.

**M3.3 · Expose run** (feature, reporting). Requires M3.2. Accept the declaration and optional IDs with an installed CLI. Compare local and action reports. Ensure failures leave machine-readable evidence and a safe job summary without raw data or sensitive output.

## M4 · Reproducibility checks

**M4.1 · Verify integrity** (feature, check). Requires M1.3. Use verify-bundle and required evidence checks. Accept intact evidence without executing analyses. Fail on tampering or missing evidence and identify the mode.

**M4.2 · Compare scientific results** (feature, check). Requires M3.2. Define immutable baseline references and exact invariants, including same-build strict thread invariance. Require justified tolerances for allowed variation. Test tolerance boundaries, missing fields and volatile metadata. Record ID, expected value, actual value and rule in local diagnostics.

**M4.3 · Expose check** (feature, check). Requires M4.1 and M4.2. Require an explicit mode. Reproduce with pinned inputs in fresh output directories. Prove integrity can pass while reproduction fails. Reject missing baselines and failed required runs. Verify baseline bytes never change.

## M5 · Pre-v1 verification and documentation

**M5.1 · Exercise a consumer fixture** (test, integration). Requires M2.3, M3.3 and M4.3. Keep synthetic consumer files separate from action code. Test setup, subset selection, matching reproduction and all failure cases in #492. Retain sanitized failure reports. Distinguish real local CLI results from simulated releases.

**M5.2 · Check pull requests** (infra, ci). Requires M5.1. Run build, tests and bundled entry point checks on Blacksmith with read-only permissions and synthetic inputs. Exercise untrusted changes without secrets, privileged triggers, arbitrary commands or automatic data uploads. Report unavailable runners as blocked.

**M5.3 · Publish usage guidance in the private repo** (docs, release). Requires M5.1. Provide setup-only, selected-run and PR reproduction examples pinned to real action commit SHAs. Document local use, baseline creation outside checks, trusted PR baselines, compatibility, migration and independent action and CLI versions. Label unverified platforms and provisional release assumptions.

## M6 · Public acceptance gates

**M6.1 · Confirm publisher integration** (test, release). Requires M2.3 and public signed MANTRA assets. Confirm production trust, names, signatures, digests and platform mappings against live releases. Exercise a bad digest. Document only verified targets.

**M6.2 · Run the clean consumer matrix** (test, integration). Requires M6.1, M5.2 and M5.3. Exercise a separate consumer on each supported runner with real downloads. Compare local and CI outcomes, including negative cases and failure reports. Keep unsupported runner combinations visible.

**M6.3 · Prepare public release** (docs, release). Requires M6.2. Review the compatibility table, migration notes, SHA pins and evidence before public visibility and tagged releases. Keep publication and closure of #492 pending that review.
