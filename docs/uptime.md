# Site uptime

[Site uptime](../.github/workflows/uptime.yml) runs the same read-only checks as `node scripts/check-uptime.ts` using the Node version in `.nvmrc`. It requires no package installation or service credentials.

| Public target                                                | What must be present in the HTTP 200 response       |
| ------------------------------------------------------------ | --------------------------------------------------- |
| [Homepage](https://the40thieves.dev/)                        | Main content element and the homepage canonical URL |
| [Reliquary docs](https://docs.the40thieves.dev/reliquary-tc) | Canonical URL of the Reliquary landing page         |
| [Hub](https://the40thieves.dev/healthz)                      | Healthy status and a commit identifier              |
| [MCP](https://the40thieves.dev/mcp/healthz)                  | Healthy status and a readable generation timestamp  |
| [Hooks](https://hooks.the40thieves.dev/healthz)              | Healthy status                                      |
| [Relay](https://relay.the40thieves.dev/v1/healthz)           | Healthy, configured and unpaused                    |

The checks run in parallel. Redirects fail. Each request has a ten-second timeout. A failing target gets up to two retries, ten seconds apart. The script prints the URL, result and attempt count and exits with code 1 if any failure persists. It omits response bodies and exception messages. These probes do not submit forms, send webhooks or exercise authenticated operations.

## Schedule and email verification

The [GitHub schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) takes effect on the default branch only. It requests runs at minutes 07, 22, 37 and 52 of each hour UTC. GitHub can delay or drop runs under load and disables scheduled workflows after 60 days of inactivity in public repositories. A missed run cannot report an outage.

1. After merge, confirm a scheduled run appears under **Actions → Site uptime** and all six URLs pass.
2. The person responsible for alerts should enable email for failed Actions runs in [notification settings](https://github.com/settings/notifications). Check the [notification rules](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs) and who last changed the cron schedule. A repository watch alone does not establish delivery.
3. To check the triggering account's email, manually run **Site uptime** on `main` with `test_notification` enabled. This deliberately fails before checkout or any site requests. Confirm receipt and record the run link. Run again with the option off to check the site normally.
4. Track scheduled delivery separately. A successful manual email test alone cannot confirm which mailbox receives scheduled failures.

## Responding to failures

Check the failed step first. Separate a manual notification test or runner setup error from a failed site probe. For a site failure, rerun the script locally and compare the affected endpoint with the most recent production deployment. For a relay pause, verify the operator's intent before taking action. Confirm recovery with a passing run. Each failing run can generate a new notification.
