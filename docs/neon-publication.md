# Repository and documentation history

The [production deploy](../.github/workflows/deploy.yml) records the hub after the live header checks. The GitHub loader captures listed repository URLs and default branch commit IDs from the same response used for the build. The recorder checks the catalog revision against the generated guide index. One transaction stores the deployment and, on fresh builds, the verified public guide metadata. Identical guide sets share a revision. The Actions run ID and attempt identify a deployment.

Neon holds no guide bodies, search excerpts, private repository data or visitor records. Page requests and MCP calls do not connect to Neon.

## Recovery

Before building, the production job stages a validated recovery file under the runner's temporary directory. Only the staging step receives the reader credential. A normal build still requires agreement between the Mintlify sitemap, index and full feed. The large feed has a 30-second deadline per attempt and one timeout retry.

During an outage the loader can use the staged snapshot even if the public index is unreachable. A newer verified public index takes precedence. Otherwise the loader honors withdrawals from the public index and any current sitemap or agreeing feeds. It applies current catalog visibility, preserves the verification timestamp, marks the result stale and omits excerpts. When neither fallback validates, the build stops.

Stale deployments record the remaining IDs and cannot certify a new guide set. The recovery view uses the last verified set and the most recent deployment's restrictions. The integration monitor continues to report stale data until a fresh publication succeeds.

## Operations

For an empty database, apply [publication.sql](../infra/neon/publication.sql) once as its owner. Give separate login roles membership in `publication_reader` and `publication_recorder`, respectively. Keep their connection strings in the [production environment secrets](secrets-inventory.md) only. The reader can select the recovery view. The recorder can insert metadata. Neither login needs ownership or permission to change existing records.

Check both Neon steps in the Deploy job. The first deployment can report no recovery point. Subsequent runs should stage a revision, then log a deployment ID and verified or stale status. A Neon error is a warning so website and MCP releases can continue. A missed recording leaves a gap until the next successful deploy. Check role grants, connectivity and artifact consistency before a normal rebuild. Do not mark a fallback fresh manually.

Use this read-only query as an operator to check the latest records.

```sql
SELECT deployment, deployed_at, site_sha, repositories, guide_revision,
       verified_at, verified_revision IS NOT NULL AS verified
FROM publication.deployments
ORDER BY deployed_at DESC
LIMIT 5;
```

To revert the integration, revert its workflow and loader changes together. The public index remains the standalone fallback. Preserve the history when rolling back.
