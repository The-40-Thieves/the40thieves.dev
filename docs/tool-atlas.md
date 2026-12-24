# Tool Atlas and Stack Builder

The static page at `/tools/` indexes listed MCP servers. Search, filtering,
configuration, copy and download all work without a database connection.
Adding a server includes all of its available tools. The tool counts describe
the index, since permissions and installed versions can change the runtime list.

## Catalog sources

The publication build already stages the last verified Neon guide snapshot
at `HUB_NEON_RECOVERY`. The Atlas matches reference pages by ID, URL,
revision, title and summary against the current public guide collection.
Only current entries appear. Missing history simply removes the verification
note. Current guide references and MCPB tool lists take precedence over
the reviewed fallback inventory in `apps/hub/src/lib/tool-atlas.ts`.

| Server           | Source for tool names                                                   |
| ---------------- | ----------------------------------------------------------------------- |
| Agent Graph      | Repository README tool list                                             |
| Alexandria MCP   | Registrations in `src/index.ts`                                         |
| Audio Forge      | Repository README tool table                                            |
| Caravanserai     | `docs/reference/tools.mdx`                                              |
| CodeCalc         | `docker/mcp-catalog/tools.json`                                         |
| DeepMind Math DS | [Published tools](https://docs.the40thieves.dev/deepmind-math-ds/tools) |
| Reliquary-TC     | Published guides under `reliquary-tc/tools/reference/`                  |
| The 40 Thieves   | `HUB_MCP_TOOLS` from the manifest package                               |

Review fallback names and launch commands against the upstream documentation
when releases change them. Keep the server IDs in `stack.ts` and the Neon
function allowlist in sync. Existing databases require a forward migration.
Configuration recipes are local constants. Review setup, file paths, board
URLs and permissions before merging downloaded JSON into an existing file.
The page never runs a server or sends credentials. Install links for individual
servers open the chosen client only on request.

SoundBoost.ai Toolkit is searchable using the 26 MCP registrations in its published source. The setup link points to the project guide. It has no shared launch recipe. Reliquary-TC names come from the verified Mintlify tool catalog with individual references layered on top. The verified catalog page carries its tool names in the recovery snapshot. If the feeds fail, the Atlas retains those names while the catalog remains visible. Older snapshots without a name list still supply individual references.

## Client checks

The export tests exercise every nonempty combination of the eight configurable servers for each
client. They check the emitted fields and decode the VS Code and Cursor installation links against
the corresponding file entries. SoundBoost remains browse-only. The tests never launch a client,
start a server or write to a user profile. Confirm the prompts separately in the installed editors
when checking a client release.

## Anonymous links

The builder keeps the current selection in browser storage when available.
Share posts only client and server IDs to `/stacks.json`. The Worker checks
the origin, content type, size and allowlist, then calls `atlas.share`.
A shared URL contains an opaque UUID fragment. Opening it reads the selection
through `atlas.open_stack` and rebuilds the configuration from current recipes.
Anyone with the link can read that selection. Editing creates a local copy.
Identical combinations reuse a link. With eight servers and three clients
the table holds at most 765 distinct combinations.

For a new environment, apply `infra/neon/stacks.sql` once on the intended
Neon branch. Use a dedicated unprivileged login with membership in
`atlas_links` and no other application grants. Supply its connection URL
through the Worker secret `NEON_STACKS_URL` or an ignored local
`apps/hub/.dev.vars` for preview. Never use the publication writer or an
owner login. Keep the `STACK_LIMIT` binding from `apps/hub/wrangler.jsonc`.
Sharing is disabled on public PR previews to isolate them from the production database. A missing binding or unavailable database disables sharing. Links require
the corresponding database and site origin, so preview links stay in preview.

Before release, exercise Share in a browser, open the link in a fresh profile,
and compare the client and selected servers. Confirm that editing one selection
leaves the original link intact and that downloads work without sharing.
