# Site uptime

## GitHub integration

The Cloudflare timer also triggers the integration checks for the [hub sitemap index](https://the40thieves.dev/sitemap-index.xml), its generated sitemap and the [docs sitemap](https://docs.the40thieves.dev/sitemap.xml). The monitor verifies sitemap coverage for the homepage, Projects directory, each listed project and every listed Mintlify overview. On the hub pages it checks canonical links and looks for Google indexing blocks in robots and Googlebot meta tags and X-Robots-Tag headers. Search Console reports actual indexing separately.

The monitor compares the guide URLs and content revisions in Mintlify’s sitemap, `llms.txt` and `llms-full.txt` with the [website guide index](https://the40thieves.dev/guide-index.json). It opens each overview and checks its canonical URL. It also checks the [directory](https://docs.the40thieves.dev/) for links to the overviews, contributing and security policies, Homebrew and Scoop installation instructions and site publishing, including the GitHub heading anchors.

Each comparison uses one fresh query key for the three Mintlify feeds and the website index. This avoids reusing an older Markdown feed from a regional cache. A mismatch reports the first 12 characters of the website and Mintlify index revisions.

If a guide revision differs, compare the latest scheduled Combine docs run with the latest website deployment. Mintlify can publish before the site rebuild finishes. Check the next scheduled probe before intervening. A fallback index marked stale also fails this check.

The integration check also verifies that the public activity feed has repository rows and a browser cache lifetime of at most 60 seconds. A failed activity request, including HTTP 204, leaves the profile, release, page, sitemap and deployment checks running.

The same job annotates runs starting seven days before a committed WebMCP token expires. Check the [Edge](https://developer.microsoft.com/microsoft-edge/origin-trials) and [Chrome](https://developer.chrome.com/origintrials/) registrations for `https://the40thieves.dev`. Replace only the affected public token in `security/origin-trials.json`, update the pinned expiry in `apps/hub/tests/origin-trials.test.ts` and verify the deployed meta tag after release. These warnings do not trigger an outage or send email.

The hooks Worker refreshes GitHub activity every five minutes. Filter its logs for `cron=github-activity`. A `refreshed` entry follows a completed KV write. A `failed` entry records a failed refresh attempt. If both disappear, inspect the timer and Worker exceptions. The separate `site-uptime` event confirms a dispatch, and the Actions run records its outcome.

An independent HTTP probe can check [hub health](https://the40thieves.dev/healthz) for HTTP 200 and `status=ok`, and [GitHub activity](https://the40thieves.dev/activity.json) for **exactly HTTP 200**. A 204 means the site intentionally retains its build snapshot. The hub rejects empty feeds, invalid timestamps, snapshots at least 15 minutes old and timestamps over a minute in the future. It limits browser caching to the remaining freshness window. A healthy feed does not confirm that GitHub checks ran or that an email reached the owner.

The separate integration job on each normal uptime run checks the public catalog against the organization profile, the release feed, each project page, the cached GitHub activity and the latest completed deployment. Run `node scripts/check-integration.ts` locally for the public checks. The deployment check also needs a read-only Actions token in `GH_TOKEN`. The manual notification failure test skips the integration job.

On an activity failure, check the hooks Worker timer and read-only App token. On a catalog mismatch, compare the last successful deployment with the current manifest and generated profile. Changes belong in `scripts/render-org-readme.ts` and the shared project copy in `apps/hub/src/lib/identity.ts`. A public repo can supply its own hub.json, which takes precedence over the website fallback.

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

The [hooks Worker](../workers/rebuild-dispatch/src/index.ts) uses its existing one-minute Cloudflare timer. At minutes 07, 22, 37 and 52 UTC it sends a [repository dispatch](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#repository_dispatch) of type `site-uptime` through the existing GitHub App. The workflow runs on the default branch. Only `rebuild` events start deployments. No GitHub cron or extra credentials are needed.

1. After the Worker deploys, check [automatic runs](https://github.com/The-40-Thieves/the40thieves.dev/actions/workflows/uptime.yml?query=event%3Arepository_dispatch). Verify the App initiated the run and all six URLs passed. A manual dispatch does not verify the timer.
2. Check [notification settings](https://github.com/settings/notifications) and the [GitHub notification rules](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs). The App initiates automatic runs, so a personal email preference alone cannot establish delivery for these failures.
3. To check the triggering account's email, manually run **Site uptime** on `main` with `test_notification` enabled. This deliberately fails before checkout or any site requests. Confirm receipt and record the run link. Run again with the option off to check the site normally.
4. Verify automatic email delivery separately by matching a failure notice to an App-triggered run.

If no automatic run appears, check the Worker timer and logs for `site-uptime` and its UTC `scheduledAt` value. A successful dispatch means GitHub accepted the event. Check the run result separately. An outage that prevents the Worker from dispatching or GitHub from running the job cannot generate a workflow failure alert.

## Independent fallback

When either primary job fails, a fresh runner probes the same six public targets and
`/activity.json` using its bundled Node runtime. It downloads no actions, requests no
token permissions and retries a failed request once after five seconds. Read the job
summary for the original probe outcomes and each fallback result. A blank or skipped
probe can indicate a setup failure. The fallback checks basic page and service health.
It checks expected canonical markup on the generated pages. Full HTML parsing,
the organization profile and deployment history still require the primary jobs.
A green fallback leaves the failed run red. Cancellation, a missing dispatch, a
GitHub scheduling outage or the manual notification test will not run this fallback.

## Automatic check history

[Uptime history](../.github/workflows/uptime-history.yml) runs independently of the Worker at minutes 14 and 44 UTC and on manual dispatch from main. It reads the latest 100 automatic Site uptime runs on main. The latest completed run must have passed and started less than 45 minutes ago. Pending runs and manual tests cannot clear failures. A history API error fails the job separately.

GitHub may delay scheduled jobs. Check the run timestamps if both workflows go quiet. This check records a result in Actions only. It has no delivery integration and does not change account notification settings.

## Offline notification draft

[prepareNotification](../scripts/uptime-notification.ts) takes a successful query of
Site uptime history, the current time in milliseconds and the last delivered incident
key. Supply at least 45 minutes of runs. It ignores manual checks, separates failed,
incomplete and overdue checks, and prepares a recovery after a passing run.
It allows 60 seconds of clock skew. Invalid IDs, invalid dates and runs farther in
the future are ignored. With no usable rows the draft reports an overdue check.
Never interpret a failed history query as empty history. The delivery draft has no trigger,
recipient, credentials, persistence or delivery connection. Exercise it with the
[offline tests](../tests/uptime-notification.test.ts).

## Responding to failures

Check the failed step first. Separate a manual notification test or runner setup error from a failed site probe. For a site failure, rerun the script locally and compare the affected endpoint with the most recent production deployment. For a relay pause, verify the operator's intent before taking action. Confirm recovery with a passing run. Each failing run can generate a new notification.
