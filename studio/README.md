# The 40 Thieves Studio

[Open Studio](https://the40thieves.sanity.studio/) · [Editorial guide](../docs/editorial-publishing.md)

This folder contains the single-workspace editor for the `the40thieves` dataset in Sanity project `cfnvp6ru`. Its application ID is pinned in `sanity.cli.ts`. The workspace uses the name `default` so schema clients can distinguish it from the legacy registration. Existing project permissions and the private Cloudinary plugin configuration still apply.

## Local development

Run these commands from the repository root with Node 26 and pnpm 12.15.0.

```sh
cd studio
pnpm install --frozen-lockfile
pnpm check
pnpm dev
```

Local editing uses the live dataset. Keep test changes in drafts. The Studio has its own lockfile and package policy. Run dependency commands inside this directory.

## Releases

[Editorial Studio](https://github.com/The-40-Thieves/the40thieves.dev/actions/workflows/studio.yml) checks pull requests that touch this folder or its workflow. It validates types, schema and media rules, audits dependencies and builds the editor. Merging these changes to `main` publishes the Studio. To retry, run the workflow manually on `main`. For a rollback, revert the Studio change through a pull request.

The `studio-production` GitHub environment allows only `main`. Its `SANITY_AUTH_TOKEN` uses Sanity's project-level Deploy Studio role. Only the deploy step receives it. When rotating the token, keep that role and update the environment secret. Never add credentials to the Studio bundle.

Changes confined to Studio, its workflow and the editorial guide skip the public site's push deployment. The website still rebuilds on editorial publication. If a new field needs rendering support, update the hub's schemas, loader and UI before publishing content that depends on it.
