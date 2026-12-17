# rebuild-dispatch

The Worker behind `hooks.the40thieves.dev` verifies GitHub and Sanity webhooks. For matching
events it sends a `repository_dispatch` of type `rebuild` to the hub's
[Deploy workflow](../../.github/workflows/deploy.yml).

The same Worker uses its one-minute timer to dispatch `site-uptime` at minutes 07, 22, 37 and 52 UTC. This triggers only the [uptime workflow](../../.github/workflows/uptime.yml). The timer uses the scheduled timestamp and never takes a rebuild lock for an uptime check. Both tasks finish before the Worker reports a failure. See [monitoring verification](../../docs/uptime.md).

## Public project activity

On five-minute boundaries the same timer refreshes open issue, pull request and milestone counts plus the default branch check result. The reader uses a separate read-only, hub-scoped installation token. It intersects public, non-fork, active GitHub repositories with listed entries from the production manifest and excludes the `hub-exclude` topic. Only counts, public repository URLs, check states and commit IDs are cached for 15 minutes. A failed query leaves the previous snapshot to expire.

The hub proxies `GET /activity.json` from the hooks Worker on the same origin as the project pages. The browser requests it as the GitHub section approaches the viewport. Unavailable, stale or older data leaves the original build snapshot intact. The timer does not trigger a deploy to update counts.

## Routes

| Route      | Sender         | Signature                                                                           | Replay key          |
| ---------- | -------------- | ----------------------------------------------------------------------------------- | ------------------- |
| `/github`  | org webhook    | `X-Hub-Signature-256`, HMAC-SHA256 of the raw body                                  | `X-GitHub-Delivery` |
| `/sanity`  | Sanity webhook | `sanity-webhook-signature`, `t=<ms>,v1=<HMAC of "<ms>.<body>">`, five-minute window | `idempotency-key`   |
| `/healthz` | anyone         | none                                                                                |                     |

Responses: `202 {"status":"dispatched"|"coalesced"}`, `204` for a verified event the filter
drops, `401` for a bad or stale signature (logged without the body), `409` for a delivery id seen
in the last 24 hours, `413` over 1 MiB, `500` when a secret is missing, `502` when GitHub refused
the dispatch (the delivery id is released so a redelivery can try again).

## What rebuilds

**GitHub** triggers a rebuild when a repository goes public, a stable release is published,
or another repository receives a push to its default branch. The Worker ignores pushes to
the hub itself because the Deploy workflow handles changes on `main` directly.

**Sanity** sends create, update and delete events for the document types in step 3 below.
The webhook excludes drafts and release versions. The Worker checks the `the40thieves`
dataset, operation and document ID, and also skips IDs starting with `drafts.`.
Publishing a `page` also triggers a build, although the [hub loader](../../apps/hub/src/loaders/sanity.ts)
currently reads only `spotlight`, `changelogPost`, `projectShowcase` and `hubHome`.

## Debounce

The first trigger dispatches at once and takes a 60-second lock in KV. Triggers that arrive while
the lock stands are parked (last one wins); a cron every minute dispatches the parked trigger once
the lock has expired. Ten pushes in a minute therefore cost one build now and one trailing build.
KV is eventually consistent, so a race across colos can at worst add one extra build.

## Owner setup

The existing webhooks are GitHub org webhook `707505920` and Sanity webhook `bKPvV1bvPTygARxv`.
For a filter change, edit the existing webhook and keep its secret. For initial setup or
rotation, the `deploy-rebuild-dispatch` job copies secrets from GitHub's `production`
environment to the Worker on each deployment. During rotation, deliveries can fail until
the sender and Worker use the same value.

1. Generate a separate 32-byte random secret for each sender in a password manager. Run the relevant
   [GitHub CLI command](https://cli.github.com/manual/gh_secret_set) and enter the saved
   value at the prompt. Reuse that value when configuring the corresponding webhook.

   ```bash
   gh secret set REBUILD_GITHUB_WEBHOOK_SECRET --env production --repo The-40-Thieves/the40thieves.dev
   ```

   ```bash
   gh secret set REBUILD_SANITY_WEBHOOK_SECRET --env production --repo The-40-Thieves/the40thieves.dev
   ```

   Wait for the Worker deployment with the updated secret before updating the sender.

2. In the GitHub organization's **Settings → Webhooks**, edit or add the webhook for
   `https://hooks.the40thieves.dev/github`. Choose `application/json`, enter the GitHub
   secret from step 1 and select Releases, Pushes and Repositories. Managing the org
   webhook through `gh` requires the `admin:org_hook` scope.
3. In [Sanity Manage](https://www.sanity.io/manage), open project `cfnvp6ru` and go to
   **API → Webhooks**. Edit the existing webhook for `https://hooks.the40thieves.dev/sanity`
   or create it if missing. Select the `the40thieves` dataset and enable create, update and
   delete. Exclude drafts and release versions. Set the
   [webhook filter](https://www.sanity.io/docs/http-reference/webhooks) to
   `_type in ["spotlight", "changelogPost", "page", "projectShowcase", "hubHome"]`.
   Use projection `{_id, _type}`, HTTP method POST and the Sanity secret from step 1.
4. If the custom domain or Worker route changed, run `pnpm edge-config:export` and commit
   `infra/cloudflare/the40thieves.dev.json` for the edge configuration check.
5. Run `curl -fsS https://hooks.the40thieves.dev/healthz` and expect `{"ok":true}`.
   In the sender's delivery history, look for a recent matching event with HTTP `202`
   and status `dispatched` or `coalesced`. Check the resulting `repository_dispatch` run
   in GitHub Actions. Replaying an accepted delivery within 24 hours can return `409`.

If the production deploy token is refused on the KV binding, add "Workers KV Storage: Edit" to
the token `the40thieves.dev production deploy`.

## Development

```bash
pnpm --filter @the40thieves/rebuild-dispatch test
```

```bash
pnpm --filter @the40thieves/rebuild-dispatch typecheck
```

The tests run under Node against an in-memory store; `wrangler dev` (`pnpm --filter
@the40thieves/rebuild-dispatch preview`) runs the Worker locally with a local KV.
