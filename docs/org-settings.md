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

The action updates are under review in [Alexandria MCP #63](https://github.com/The-40-Thieves/alexandria-mcp/pull/63), [Aetheris #11](https://github.com/The-40-Thieves/aetheris-rs/pull/11) and [Agent Graph #29](https://github.com/The-40-Thieves/agent-graph/pull/29). Run `node scripts/check-pinned-actions.ts <path-to-checkout>/.github/workflows` from the hub to check another checkout.
