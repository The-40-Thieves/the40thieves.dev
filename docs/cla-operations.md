# Contributor agreement operations

The 40 Thieves uses [CLA Assistant](https://cla-assistant.io/) for the `license/cla` check. The organization publishes the [individual agreement](https://github.com/The-40-Thieves/.github/blob/main/CLA.md), [corporate agreement](https://github.com/The-40-Thieves/.github/blob/main/CLA-CORPORATE.md) and [contributor instructions](https://github.com/The-40-Thieves/.github/blob/main/CONTRIBUTING.md). Use the linked agreement in the dashboard to identify the version being checked.

## Required check on public default branches

GitHub requires the `license/cla` status from [CLA Assistant](https://github.com/apps/cla-assistant)
on all 13 public default branches. The required integration ID is `128106`. The
`cla-assistant[bot]` account ID is a different identifier. Keep the integration ID
on the check when editing a rule. A status from another publisher cannot satisfy it.

The three CLA rulesets target repository IDs and the default branch.
When adding a repository, check its visibility, active publishers and default branch,
then verify the applied rule in that repository. Renaming a repository does not
change its ID. Verify the separate name-based history rules after a rename.

For a PR created before installation, a missing result may persist until a new
event. Confirm the latest head commit, then use the CLA Assistant recheck link
with maintainer authorization. If no comment exists, replace the placeholders in
`https://cla-assistant.io/check/The-40-Thieves/REPO?pullRequest=NUMBER` and open
the URL once. Rechecking can post a public prompt. Verify the new status against
the same commit on GitHub. A redirect alone does not confirm success.

On a queued merge, inspect the merge group commit as well as the PR head. Keep existing DCO,
queue and review requirements in place.

## Investigate a pending check

1. Open the PR's **Checks** tab. Confirm the check belongs to the latest commit. Follow the CLA Assistant comment to recheck an existing signature.
2. Review all commit authors. The PR opener, a commit author and the account that pushed the branch can differ. A pending status alone does not identify the missing signer.
3. For a person, ask the contributor to use the signing link on their PR. If the agreement was already accepted, verify the GitHub account and agreement revision. Keep personal details out of the PR.
4. For automation, verify the exact bot login, numeric ID and account type against the GitHub App and its generated commit. Record the owner decision before changing any exemption.
5. Recheck the current PR. Confirm `license/cla` reports success and review the other required checks separately. Keep any repository-specific DCO checks in place.

## Change a bot exemption

An organization maintainer opens the existing **The-40-Thieves** link in CLA Assistant and records the current allowlist privately. Add only the approved, exact login, preserving punctuation such as `[bot]`. Avoid wildcards. Leave the agreement, signature records, repository coverage and other entries unchanged.

Save, reopen the link and compare the allowlist with the original. Recheck the affected PR. If the result remains pending, check the other authors and the linked revision before taking further action. To roll back an incorrect addition, remove only that entry and recheck the PR. Keep the PR link, date, account ID and outcome in the maintainer record.

## Verify coverage

For each active public repository, record the default branch and a recent PR targeting it. On the latest commit, check the exact `license/cla` status and its publisher. Include an automation PR and a human contribution in the overall sample. Record missing, pending and successful results separately.

Inspect both the active rulesets for the default branch and its classic branch protection. Look for `license/cla` among the required status checks and confirm which app can provide it. A successful sample shows the app ran. It does not prove GitHub requires the check before merging. If a rule cannot be read, mark enforcement unverified. Keep the dated evidence private and escalate unexpected gaps to the owner before changing branch rules.

### Verify first-time signing

Use a consenting contributor's first PR under the linked agreement. Record
the PR number, head commit and initial CLA Assistant result in the private
maintainer record. Confirm the check blocks merging while acceptance is missing.
The contributor reads and accepts the agreement themselves.

Without pushing another commit, verify the same App reports success on the
same head. Record whether a manual recheck was needed. If the head changed,
an exemption was added or the initial result was already green, the PR does
not demonstrate the transition. Keep this check separate from DCO sign-off
and GitHub commit verification.

## Corporate contributions

Use sections 4 and 6 and Schedule A of the corporate agreement. Receive the signed agreement and employee list privately from the authorized representative. Match each designated employee's GitHub username to their commits. Keep the signed copy, version, names, addresses and written roster changes in restricted storage. Record when each change was received and preserve the earlier roster for historical contributions. Refer uncertain cases to the owner for review.

## Monthly export

1. In CLA Assistant, open the organization's linked agreement and export the signee list as CSV. Record the export date, agreement revision and count.
2. Save the file in the owner's restricted private archive under a dated name. Keep CSVs, signature records and Schedule A out of Git, CI artifacts and public tickets.
3. Verify the archived file opens and the row count matches the dashboard. Compare with the preceding export and investigate unexpected changes. Record the result privately.
4. Retrieve the archived copy in a separate restricted location. Compare its
   SHA-256 digest with the original export and parse it as CSV, counting data
   records rather than lines. Confirm the expected columns, agreement revision
   and record count. Do not import it back into the live agreement.
5. Record the restore date and result privately. If verification fails, preserve
   the last good backup and repeat the export. Keep filenames, hashes, counts
   and contributor details out of public logs and tickets.

## Changing the agreement

Obtain owner and legal review of the proposed text. Before publishing, archive the existing revision and signature export. Review the diff against the published organization documents, including the corporate link. Publish the approved revision and update the contributor instructions together.

[CLA Assistant's documentation](https://github.com/cla-assistant/cla-assistant#readme) describes how changing the linked Gist prompts contributors to sign again on subsequent PRs. Preserve prior versions and signatures. Check the new revision with a consenting contributor, confirm the pending check clears after their acceptance and verify a permitted bot PR separately. A bot exemption alone does not require editing the agreement.
