# GitHub organization controls

The December 13, 2026 review covered the public repositories in [The 40 Thieves](https://github.com/The-40-Thieves). This log distinguishes the hub's settings from policies that require organization approval. Keep account lists, exception reports and credential details in the private owner record.

## Verified on December 13, 2026

| Scope              | Control                                                                                                   | Evidence                                                                              |
| ------------------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Hub default branch | Pull requests, required checks, signed commits and linear history. Force pushes and deletion are blocked. | [Branch rules](https://github.com/The-40-Thieves/the40thieves.dev/rules)              |
| Hub repository     | Secret scanning and push protection are enabled.                                                          | GitHub repository security settings                                                   |
| Hub workflows      | External actions use full Git commit IDs.                                                                 | Run `pnpm check:actions` at the repository root.                                      |
| Public site        | The edge configuration check covers `the40thieves.dev`.                                                   | [Site check](../scripts/edge-config.ts) and [Reliquary handoff](reliquary-handoff.md) |

## Organization controls verified December 18, 2026

- The GitHub Actions organization policy requires full commit SHA pins. The preflight
  covered all 73 workflow and action files on the 13 public default branches, excluding
  test fixtures. Keep the hub's narrower publisher list in place. Before restricting
  the organization to verified publishers, check every required external action,
  including nested actions and release jobs.
- All 13 public repositories have secret scanning and push protection enabled.
  The **Public repository secret protection** configuration defaults both on for new
  public repositories. It leaves unrelated features unset. Check the effective
  repository settings on onboarding. Configuration readback does not test a push.
- The **Protect public default branch history** organization ruleset blocks deletion
  and force pushes on all 13 public default branches. It targets repository names.
  Check the ruleset after additions or renames.
- Keep the project approval counts, signing requirements, checks and merge
  queues when changing the organization rules. See the publishing paths below.
- Organization-wide two-factor enforcement and the secure-methods-only option
  remain off. Review access impact before enabling either option.

## Contributor agreement enforcement

On December 18, 2026 (Eastern time), all 13 public default branches required a
pull request and the `license/cla` status from the CLA Assistant GitHub App.
The profile publisher has the scoped exception below. The new rules do not
require a second reviewer.

| Scope                       | Required check and publishing behavior                                                                                                                                                                                                                                      |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Eleven project repositories | The project CLA rule has no bypass actors. Existing approval counts and merge queues still apply.                                                                                                                                                                           |
| Organization profile        | Only the organization App can bypass the profile PR and CLA requirements. It publishes the generated README. The docs publishing branch is outside the default-branch rule.                                                                                                 |
| Homebrew tap                | The tap CLA rule has no bypass actors. [The update workflow](https://github.com/The-40-Thieves/homebrew-tap/blob/main/.github/workflows/bump-reliquary-tc.yml) prepares a versioned branch. A maintainer opens the PR from the run summary and reviews the formula changes. |

See [Contributor agreement operations](cla-operations.md) for pending checks, bot exemptions, corporate rosters, signature exports and agreement updates.

## Workflow pins

On December 14, 2026, the default branches of [Aetheris](https://github.com/The-40-Thieves/aetheris-rs/pull/11) and [Agent Graph](https://github.com/The-40-Thieves/agent-graph/pull/29) passed the pin check after their updates merged. [Alexandria MCP #63](https://github.com/The-40-Thieves/alexandria-mcp/pull/63) passed the same check on its proposed changes and was awaiting review.

On December 15, 2026, after Alexandria MCP #63 and [the hub checker update](https://github.com/The-40-Thieves/the40thieves.dev/pull/35) merged, the checker found no unpinned references in 71 workflow and action files across the 13 public repositories. The scan included eight composite actions.

From the hub root, run `node scripts/check-pinned-actions.ts "<path-to-checkout>/.github"` to check another checkout. Include the full `.github` directory so the check also covers composite actions under `.github/actions`. The script checks block-style `uses` entries in YAML files. It does not execute the workflows or confirm organization policy settings.
