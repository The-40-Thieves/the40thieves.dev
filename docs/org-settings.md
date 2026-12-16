# GitHub organization controls

The December 13, 2026 review covered the public repositories in [The 40 Thieves](https://github.com/The-40-Thieves). This log distinguishes the hub's settings from policies that require organization approval. Keep account lists, exception reports and credential details in the private owner record.

## Verified on December 13, 2026

| Scope              | Control                                                                                                   | Evidence                                                                              |
| ------------------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Hub default branch | Pull requests, required checks, signed commits and linear history. Force pushes and deletion are blocked. | [Branch rules](https://github.com/The-40-Thieves/the40thieves.dev/rules)              |
| Hub repository     | Secret scanning and push protection are enabled.                                                          | GitHub repository security settings                                                   |
| Hub workflows      | External actions use full Git commit IDs.                                                                 | Run `pnpm check:actions` at the repository root.                                      |
| Public site        | The edge configuration check covers `the40thieves.dev`.                                                   | [Site check](../scripts/edge-config.ts) and [Reliquary handoff](reliquary-handoff.md) |

## Organization review

Record the effective date and verification result here when each organization change takes effect. The December 13 review did not change enforcement.

| Control                             | Verification                                                                                                                                                |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two-factor authentication           | Have an owner check member, collaborator and automation access before confirming enforcement.                                                               |
| Secret scanning and push protection | Check new-repository defaults separately from existing repositories. Use a designated test repository and synthetic test data for validation.               |
| GitHub Actions                      | Review publisher eligibility and full commit pins separately. Verify scheduled jobs and release jobs as well as pull request workflows.                     |
| Default branch rules                | Confirm effective rules on each public default branch, including required reviews, signed commits, force push protection and access for release automation. |

## Contributor agreements

See [Contributor agreement operations](cla-operations.md) for pending checks, bot exemptions, corporate rosters, signature exports and agreement updates.

## Workflow pins

On December 14, 2026, the default branches of [Aetheris](https://github.com/The-40-Thieves/aetheris-rs/pull/11) and [Agent Graph](https://github.com/The-40-Thieves/agent-graph/pull/29) passed the pin check after their updates merged. [Alexandria MCP #63](https://github.com/The-40-Thieves/alexandria-mcp/pull/63) passed the same check on its proposed changes and was awaiting review.

On December 15, 2026, after Alexandria MCP #63 and [the hub checker update](https://github.com/The-40-Thieves/the40thieves.dev/pull/35) merged, the checker found no unpinned references in 71 workflow and action files across the 13 public repositories. The scan included eight composite actions.

From the hub root, run `node scripts/check-pinned-actions.ts "<path-to-checkout>/.github"` to check another checkout. Include the full `.github` directory so the check also covers composite actions under `.github/actions`. The script checks block-style `uses` entries in YAML files. It does not execute the workflows or confirm organization policy settings.
