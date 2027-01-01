# MANTRA Actions before v1

This is the plan that the linked issues were opened from. M0 to M5 were completed before the repository became public, and M6 covers the published release. Issue text records the requirements as first written, including runner and visibility choices that have since changed. Each entry below gives its ID, type, area, prerequisites and acceptance test. Use one milestone, one type label and one area label per issue. GitHub records the blocking dependencies.

Each issue records the user goal, exclusions, failure behavior and evidence. Link pull requests to their issues.

## M0 · Repository and workflow

**[#1](https://github.com/mantra-opnca/mantra-actions/issues/1) M0.1 · Create the repository** (infra, repo). Initialize the private repository with engineering guidelines, contribution rules and issue and PR templates. Verify privacy and a clean checkout.

**[#2](https://github.com/mantra-opnca/mantra-actions/issues/2) M0.2 · Set up tracking** (infra, roadmap). Requires M0.1. Create milestones, labels, issues and the private board. Verify every card has a milestone, labels and the correct blockers.

**[#3](https://github.com/mantra-opnca/mantra-actions/issues/3) M0.3 · Establish local checks** (infra, tooling). Requires M0.1. Pin the Node toolchain and dependencies. Verify install, type checks, formatting, tests and build from a fresh checkout. Confirm an invalid fixture fails.

## M1 · One declaration for local and CI use

**[#4](https://github.com/mantra-opnca/mantra-actions/issues/4) M1.1 · Define the contract** (feature, schema). Requires M0.3. Version the orchestration schema at proposed default `.mantra/actions.json` with a path override. Validate stable IDs, dependencies, inputs, seeds where needed, expected outputs and comparison rules. Accept project and standalone examples.

**[#5](https://github.com/mantra-opnca/mantra-actions/issues/5) M1.2 · Validate before execution** (feature, runner). Requires M1.1. Resolve selected IDs and their dependencies once in stable order. Reject unknown or duplicate IDs, cycles, missing files, empty selections, paths escaping the workspace and shell instructions before launching any run.

**[#6](https://github.com/mantra-opnca/mantra-actions/issues/6) M1.3 · Execute a local analysis** (feature, runner). Requires M1.2. Use the [project workflow](https://github.com/mantra-opnca/mantra/blob/HEAD/docs/project-guide.md) and a validated command and argument list. Run the same synthetic fit from both input forms with the installed CLI. Compare declared outputs and verify the original project is unchanged.

## M2 · Verified setup

**[#7](https://github.com/mantra-opnca/mantra-actions/issues/7) M2.1 · Specify the release contract** (feature, setup). Requires M0.3. Define signed manifest bytes, trusted keys, rotation, version, OS, architecture, archive layout and digests. Resolve synthetic targets and reject unknown, ambiguous or incorrectly signed entries. Keep test keys out of production trust.

**[#8](https://github.com/mantra-opnca/mantra-actions/issues/8) M2.2 · Install a verified binary** (feature, setup). Requires M2.1. Verify asset bytes and any caller pin before extraction. Reject unsafe archive paths, unexpected binaries, wrong versions and digest mismatches. Confirm a failed install leaves PATH unchanged.

**[#9](https://github.com/mantra-opnca/mantra-actions/issues/9) M2.3 · Expose setup** (feature, setup). Requires M2.2. Package the action with explicit CLI version and runner detection. Verify PATH, binary path, resolved version and digest outputs in a fixture job. Document provenance and any cache keys.

## M3 · Declared runs and evidence

**[#10](https://github.com/mantra-opnca/mantra-actions/issues/10) M3.1 · Schedule runs** (feature, runner). Requires M1.3. Execute the selected dependency graph in isolated directories. Test a failed prerequisite, a blocked dependent and an independent run. Retain every outcome in the report.

**[#11](https://github.com/mantra-opnca/mantra-actions/issues/11) M3.2 · Capture provenance and outcomes** (feature, reporting). Requires M3.1. Record source revision, build digest, inputs, seeds, numerical mode, runtime, output paths and actual objective. Demonstrate separate execution and acceptance statuses for partial results, nonconvergence and failed replicates with denominators intact.

**[#12](https://github.com/mantra-opnca/mantra-actions/issues/12) M3.3 · Expose run** (feature, reporting). Requires M3.2. Accept the declaration and optional IDs with an installed CLI. Compare local and action reports. Ensure failures leave machine-readable evidence and a safe job summary without raw data or sensitive output.

## M4 · Reproducibility checks

**[#13](https://github.com/mantra-opnca/mantra-actions/issues/13) M4.1 · Verify integrity** (feature, check). Requires M1.3. Use verify-bundle and required evidence checks. Accept intact evidence without executing analyses. Fail on tampering or missing evidence and identify the mode.

**[#14](https://github.com/mantra-opnca/mantra-actions/issues/14) M4.2 · Compare scientific results** (feature, check). Requires M3.2. Define immutable baseline references and exact invariants, including same-build strict thread invariance. Require justified tolerances for allowed variation. Test tolerance boundaries, missing fields and volatile metadata. Record ID, expected value, actual value and rule in local diagnostics.

**[#15](https://github.com/mantra-opnca/mantra-actions/issues/15) M4.3 · Expose check** (feature, check). Requires M4.1 and M4.2. Require an explicit mode. Reproduce with pinned inputs in fresh output directories. Prove integrity can pass while reproduction fails. Reject missing baselines and failed required runs. Verify baseline bytes never change.

## M5 · Pre-v1 verification and documentation

**[#16](https://github.com/mantra-opnca/mantra-actions/issues/16) M5.1 · Exercise a consumer fixture** (test, integration). Requires M2.3, M3.3 and M4.3. Keep synthetic consumer files separate from action code. Test setup, subset selection, matching reproduction and all failure cases in #492. Retain sanitized failure reports. Distinguish real local CLI results from simulated releases.

**[#17](https://github.com/mantra-opnca/mantra-actions/issues/17) M5.2 · Check pull requests** (infra, ci). Requires M5.1. Run build, tests and bundled entry point checks on Blacksmith with read-only permissions and synthetic inputs. Exercise untrusted changes without secrets, privileged triggers, arbitrary commands or automatic data uploads. Report unavailable runners as blocked.

**[#18](https://github.com/mantra-opnca/mantra-actions/issues/18) M5.3 · Publish usage guidance in the private repo** (docs, release). Requires M5.1. Provide setup-only, selected-run and PR reproduction examples pinned to real action commit SHAs. Document local use, baseline creation outside checks, trusted PR baselines, compatibility, migration and independent action and CLI versions. Label unverified platforms and provisional release assumptions.

## M6 · Public acceptance gates

**[#19](https://github.com/mantra-opnca/mantra-actions/issues/19) M6.1 · Confirm publisher integration** (test, release). Requires M2.3 and public signed MANTRA assets. Confirm production trust, names, signatures, digests and platform mappings against live releases. Exercise a bad digest. Document only verified targets.

**[#20](https://github.com/mantra-opnca/mantra-actions/issues/20) M6.2 · Run the clean consumer matrix** (test, integration). Requires M6.1, M5.2 and M5.3. Exercise a separate consumer on each supported runner with real downloads. Compare local and CI outcomes, including negative cases and failure reports. Keep unsupported runner combinations visible.

**[#21](https://github.com/mantra-opnca/mantra-actions/issues/21) M6.3 · Prepare public release** (docs, release). Requires M6.2. Review the compatibility table, migration notes, SHA pins and evidence before public visibility and tagged releases. Keep publication and closure of #492 pending that review.

**[#23](https://github.com/mantra-opnca/mantra-actions/issues/23) M6.4 · Select a MANTRA release** (feature, setup). Requires M2.3. Let setup name any published release by exact version or tag, `latest` or a partial version. Resolve it to one exact version before the signed manifest is read. Never choose a draft or prerelease unless it is named exactly. Test ordering, several result pages, no match and API failure.
