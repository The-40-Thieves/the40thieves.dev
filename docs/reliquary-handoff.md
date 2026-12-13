# Reliquary-TC documentation handoff

[The-40-Thieves/reliquary-tc](https://github.com/The-40-Thieves/reliquary-tc) publishes the npm package `reliquary-tc`. The [install guide](https://docs.the40thieves.dev/reliquary-tc/getting-started/install) uses `npx reliquary-tc /path/to/vault`. The optional local embedder is `@the-40-thieves/reliquary-tc-embedder-local`.

The [November 13, 2026 migration](https://github.com/The-40-Thieves/reliquary-tc/pull/1521) replaced the GitHub Pages publishing workflow. The [docs job](https://github.com/The-40-Thieves/reliquary-tc/blob/main/.github/workflows/ci-docs.yml) pushes changed output to `docs-site` and sends `docs-updated` to the [Mintlify hub](https://docs.the40thieves.dev). The hub also runs a scheduled sync.

## Redirect contract

Cloudflare redirects both former documentation hosts directly to `https://docs.the40thieves.dev`. Keep the exact sitemap rule before the path rules. The [hub shortcuts](../apps/hub/public/_redirects) use the same sitemap destination under `/reliquary-tc/docs/`.

The table below is the test fixture. It covers the 44 authored pages from the [October 28 source snapshot](https://github.com/The-40-Thieves/reliquary-tc/tree/931773b907c610c97facdb49ff37611fc436b6d8/docs/src/content/docs) and three sitemap aliases. The original sitemap export was unavailable. Generated pages outside that snapshot are outside this check.

Run `node scripts/check-docs-redirects.ts <first-host> <second-host>` from the repository root, passing both former hostnames without schemes or paths. Each legacy URL must return one 301 to its listed destination. Each target must return 200, with a matching canonical link for HTML or a Reliquary entry for the XML sitemap. Check Search Console separately after a domain move.

| Legacy path                                 | Destination path                                        |
| ------------------------------------------- | ------------------------------------------------------- |
| `/`                                         | `/reliquary-tc`                                         |
| `/configuration/config-reference/`          | `/reliquary-tc/configuration/config-reference`          |
| `/configuration/config-yaml/`               | `/reliquary-tc/configuration/config-yaml`               |
| `/configuration/embedding-model-migration/` | `/reliquary-tc/configuration/embedding-model-migration` |
| `/configuration/embeddings/`                | `/reliquary-tc/configuration/embeddings`                |
| `/configuration/inference-gateway/`         | `/reliquary-tc/configuration/inference-gateway`         |
| `/configuration/telemetry/`                 | `/reliquary-tc/configuration/telemetry`                 |
| `/contributing/`                            | `/reliquary-tc/contributing`                            |
| `/deployment/`                              | `/reliquary-tc/deployment`                              |
| `/deployment/client-recipes/`               | `/reliquary-tc/deployment/client-recipes`               |
| `/deployment/docker/`                       | `/reliquary-tc/deployment/docker`                       |
| `/deployment/fly/`                          | `/reliquary-tc/deployment/fly`                          |
| `/deployment/home-server/`                  | `/reliquary-tc/deployment/home-server`                  |
| `/deployment/hosted-clients/`               | `/reliquary-tc/deployment/hosted-clients`               |
| `/deployment/openapi-bridge/`               | `/reliquary-tc/deployment/openapi-bridge`               |
| `/deployment/railway/`                      | `/reliquary-tc/deployment/railway`                      |
| `/deployment/render/`                       | `/reliquary-tc/deployment/render`                       |
| `/deployment/self-hosted-paas/`             | `/reliquary-tc/deployment/self-hosted-paas`             |
| `/deployment/vps/`                          | `/reliquary-tc/deployment/vps`                          |
| `/getting-started/compare/`                 | `/reliquary-tc/getting-started/compare`                 |
| `/getting-started/compatibility/`           | `/reliquary-tc/getting-started/compatibility`           |
| `/getting-started/concepts/`                | `/reliquary-tc/getting-started/concepts`                |
| `/getting-started/first-run/`               | `/reliquary-tc/getting-started/first-run`               |
| `/getting-started/install/`                 | `/reliquary-tc/getting-started/install`                 |
| `/getting-started/mcp-clients/`             | `/reliquary-tc/getting-started/mcp-clients`             |
| `/getting-started/memory-you-own/`          | `/reliquary-tc/getting-started/memory-you-own`          |
| `/guides/external-capture-import/`          | `/reliquary-tc/guides/external-capture-import`          |
| `/guides/vault-conventions/`                | `/reliquary-tc/guides/vault-conventions`                |
| `/licensing/`                               | `/reliquary-tc/licensing`                               |
| `/observability/morgiana/`                  | `/reliquary-tc/observability/morgiana`                  |
| `/observability/otel/`                      | `/reliquary-tc/observability/otel`                      |
| `/observability/performance-benchmarks/`    | `/reliquary-tc/observability/performance-benchmarks`    |
| `/observability/prometheus/`                | `/reliquary-tc/observability/prometheus`                |
| `/roadmap/`                                 | `/reliquary-tc/roadmap`                                 |
| `/security/acls/`                           | `/reliquary-tc/security/acls`                           |
| `/security/auth-model/`                     | `/reliquary-tc/security/auth-model`                     |
| `/security/hitl-elicit/`                    | `/reliquary-tc/security/hitl-elicit`                    |
| `/security/rate-limit-backends/`            | `/reliquary-tc/security/rate-limit-backends`            |
| `/security/write-provenance/`               | `/reliquary-tc/security/write-provenance`               |
| `/tools/`                                   | `/reliquary-tc/tools`                                   |
| `/tools/api-reference/`                     | `/reliquary-tc/tools/api-reference`                     |
| `/tools/error-catalog/`                     | `/reliquary-tc/tools/error-catalog`                     |
| `/tools/tool-catalog/`                      | `/reliquary-tc/tools/tool-catalog`                      |
| `/v2-preview/`                              | `/reliquary-tc/v2-preview`                              |
| `/sitemap.xml`                              | `/sitemap.xml`                                          |
| `/sitemap-index.xml`                        | `/sitemap.xml`                                          |
| `/sitemap-0.xml`                            | `/sitemap.xml`                                          |
