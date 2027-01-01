# CI and releases

All jobs use GitHub-hosted runners. Third-party actions are pinned by commit SHA.

| Workflow | When it runs | What it does | Token |
| --- | --- | --- | --- |
| [Verify](../.github/workflows/verify.yml) | Pull requests and pushes to `main` | Type check, format, build, unchanged bundles, tests, one fit with a stand-in CLI on Linux x64 | `contents: read` |
| [Consumer matrix](../.github/workflows/consumer.yml) | Manual | Installs a published MANTRA release on Linux, macOS and Windows, x64 and arm64, and by each form of `version` | `contents: read` |
| [Release actions](../.github/workflows/release.yml) | Manual, from `main` | Repeats the Verify checks, then creates a draft or published release of the actions and moves the major tag | `contents: write` in the release job only |

## Consumer matrix

The workflow needs a published MANTRA release and the publisher key in `src/setup.ts`. Start it with `gh workflow run consumer.yml -f version=0.1.0`.

Each target first offers an all-zero digest and requires `setup` to fail with PATH unchanged. It then installs the release, runs the synthetic consumer, compares the action with the local runner, and checks integrity and reproduction. Last, it alters the stored estimates and requires the integrity check to fail. A target counts as verified only after its job passes. A runner that is unavailable remains unverified.

A separate Linux job installs `latest`, a partial version and a tag, and compares each with GitHub's release list. It is skipped for a prerelease.

The consumer lives in this repository. It does not exercise a `uses:` reference from a second repository.

## Release the actions

The actions and the MANTRA CLI have separate version numbers. Publishing `vX.Y.Z` also moves the tag `vX` to the same commit. A prerelease does not move it. No branch may have the name of a release tag, because `@v1` would then find the branch.

1. Set `version` in `package.json` and `package-lock.json`, rebuild and merge to `main`.
2. Run the consumer matrix on that commit. Publishing is refused until it has passed there.
3. Rehearse with `gh workflow run release.yml -f version=X.Y.Z -f draft=true`. A draft creates and moves no tag.
4. Read the draft, then delete it with `gh release delete vX.Y.Z`.
5. Run the workflow again with `draft=false`. It also refuses while the trusted key list is empty.
6. Update the SHA in `examples/reproduction.yml`.
