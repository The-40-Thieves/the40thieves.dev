# Hub workflow secret inventory

Reviewed December 13, 2026. This inventory covers the names referenced by the [GitHub Actions workflows](../.github/workflows) for `the40thieves.dev` and its independent Studio. Each environment has its own GitHub Actions secret store. A repeated name can refer to different credentials.

| Workflow name                   | GitHub Actions store    | Use                                                                                                |
| ------------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_ACCOUNT_ID`         | `production`, `preview` | Select the Cloudflare account for deployment.                                                      |
| `CLOUDFLARE_API_TOKEN`          | `production`, `preview` | Deploy Workers and assets within the corresponding environment. Production also updates MCP data.  |
| `CLOUDFLARE_DRIFT_TOKEN`        | Repository              | Read the site zone configuration for drift checks.                                                 |
| `CODE_MAP_WEBHOOK_SECRET`       | `production`            | Verify GitHub deliveries on the `/code-map` route of the rebuild Worker.                           |
| `GH_APP_ID`                     | Repository              | Identify the [GitHub App](github-app.md) when requesting installation tokens.                      |
| `GH_APP_PRIVATE_KEY`            | Repository              | Mint scoped installation tokens in Actions and the rebuild Worker.                                 |
| `NEON_PUBLICATION_READER`       | `production`            | Stage the [verified guide index](neon-publication.md) from the recovery view before the hub build. |
| `NEON_PUBLICATION_RECORDER`     | `production`            | Append repository heads and documentation revision metadata after the hub deploys.                 |
| `PREVIEW_ORIGIN_SUFFIX`         | `production`            | Configure the preview gateway Worker.                                                              |
| `PUBLIC_HYGIENE_PATTERNS`       | Repository              | Check the tree and incoming commits for private values.                                            |
| `REBUILD_GITHUB_WEBHOOK_SECRET` | `production`            | Verify GitHub deliveries as `GITHUB_WEBHOOK_SECRET` in the rebuild Worker.                         |
| `REBUILD_SANITY_WEBHOOK_SECRET` | `production`            | Verify Sanity deliveries as `SANITY_WEBHOOK_SECRET` in the rebuild Worker.                         |
| `RELAY_OPERATOR_KEYS`           | `production`            | Optional provider keys for quota sources. The relay receives them as `OPERATOR_KEYS`.              |
| `RELAY_SESSION_SECRET`          | `production`            | Sign relay sessions.                                                                               |
| `SANITY_AUTH_TOKEN`             | `studio-production`     | Publish the [dedicated Studio](../.github/workflows/studio.yml).                                   |
| `SANITY_READ_TOKEN`             | Repository              | Optional for public, published editorial content. Used by the hub build and checks.                |
| `SENTRY_AUTH_TOKEN`             | `production`            | Upload server source maps before deployment.                                                       |
| `TURNSTILE_SECRET_KEY`          | `production`            | Verify Turnstile responses in the relay.                                                           |

GitHub supplies the job token at run time. App installation tokens expire and are issued per job or request. Neither requires a stored token value in this table.

## Verification and rotation

Compare the names above with the repository and environment settings. For credentials copied to Workers, check the [deployment mappings](../.github/workflows/deploy.yml) and verify the affected service after deployment. The [webhook guide](../workers/rebuild-dispatch/README.md) and [relay guide](../workers/relay/README.md) describe their respective checks.

Keep credential values, provider identifiers, retirement evidence and rotation dates in the private owner record. GitHub's last update date alone cannot establish when a previous key was revoked. Record a completed rotation only after verifying the replacement and retirement of the prior credential.
