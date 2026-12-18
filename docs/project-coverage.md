# Project sources and Wiki statuss

Edit the guide in its project repository. For a site override, edit the JSON file named after
the repository in [apps/hub/content/hub](../apps/hub/content/hub/). A root `hub.json` takes
precedence once it lands. The first tasks in [reading.ts](../apps/hub/src/lib/reading.ts)
are shared by HTML and Markdown. Keep versioned facts in the source project.

| Project                                                                                                | Catalog source | Guide source                                     | Reader entry                                                                                  | Wiki decision |
| ------------------------------------------------------------------------------------------------------ | -------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------- | ------------- |
| [aetheris-rs](https://github.com/The-40-Thieves/aetheris-rs)                                           | Site override  | README                                           | [Getting Started](https://github.com/The-40-Thieves/aetheris-rs#getting-started)              | Off           |
| [agent-graph](https://github.com/The-40-Thieves/agent-graph)                                           | hub.json       | docs/                                            | [Build a graph](https://docs.the40thieves.dev/agent-graph)                                    | On, maintain  |
| [alexandria-mcp](https://github.com/The-40-Thieves/alexandria-mcp)                                     | hub.json       | docs/sources.md                                  | [Verify a citation](https://docs.the40thieves.dev/alexandria-mcp)                             | Off           |
| [audio-forge](https://github.com/The-40-Thieves/audio-forge)                                           | hub.json       | docs/ARCHITECTURE_AND_ENGINEERING_GUIDE.md       | [Check delivery](https://docs.the40thieves.dev/audio-forge)                                   | Off           |
| [caravanserai](https://github.com/The-40-Thieves/caravanserai)                                         | hub.json       | docs/standalone.mdx                              | [Board hosts](https://docs.the40thieves.dev/caravanserai)                                     | Off           |
| [codecalc](https://github.com/The-40-Thieves/codecalc)                                                 | hub.json       | docs/contract/                                   | [Execution contract](https://docs.the40thieves.dev/codecalc)                                  | Off           |
| [deepmind-math-ds](https://github.com/The-40-Thieves/deepmind-math-ds)                                 | Site override  | README                                           | [Installation](https://github.com/The-40-Thieves/deepmind-math-ds#installation)               | Off           |
| [github](https://github.com/The-40-Thieves/.github)                                                    | README         | CONTRIBUTING.md                                  | [Contributing](https://github.com/The-40-Thieves/.github/blob/main/CONTRIBUTING.md)           | Off           |
| [homebrew-tap](https://github.com/The-40-Thieves/homebrew-tap)                                         | Site override  | README                                           | [Install](https://github.com/The-40-Thieves/homebrew-tap#install)                             | Off           |
| [own-the-house](https://github.com/The-40-Thieves/own-the-house)                                       | README         | docs/00-provision-oci.md                         | [Host provisioning](https://docs.the40thieves.dev/own-the-house)                              | Off           |
| [reliquary-tc](https://github.com/The-40-Thieves/reliquary-tc)                                         | hub.json       | docs/src/content/docs/getting-started/install.md | [Connect a vault](https://docs.the40thieves.dev/reliquary-tc)                                 | On, maintain  |
| [suavecitos-soundboost-ai-toolkit](https://github.com/The-40-Thieves/Suavecitos-Soundboost.AI-Toolkit) | Site override  | README                                           | [Quick start](https://github.com/The-40-Thieves/Suavecitos-Soundboost.AI-Toolkit#quick-start) | Off           |
| [the40thieves-dev](https://github.com/The-40-Thieves/the40thieves.dev)                                 | README         | README                                           | [Publishing](https://github.com/The-40-Thieves/the40thieves.dev#publishing)                   | Off           |

## Publication checks

As of December 18, 2026, [Agent Graph](https://github.com/The-40-Thieves/agent-graph/wiki)
and [Reliquary](https://github.com/The-40-Thieves/reliquary-tc/wiki) publish Wikis.
The other 11 public repositories have the Wiki disabled.

- Compare the built manifest, project page, Markdown and search with production before
  promoting a source. Check the source of counts, install commands and guide URLs.
  Use the published Mintlify index for availability. Keep the Own the House essay and
  Reliquary documentation Website fields intact.
- For Reliquary, render the generated regions in CI. Sync only the seed files from
  `docs/wiki/` to the separate Wiki repository. Keep the migration guide accessible.
- For Agent Graph, review `node scripts/wiki.mjs preview` before merging. Keep the
  ownership comment in `wiki/Home.md` and check the ci-wiki run on main after a change.
- In either repository, run `node scripts/wiki.mjs verify` against the public page after
  publication, including when the job reports no changes. Check the rendered links and
  any unmanaged pages. A skipped job alone does not establish publication.
- The Wiki is an output. Keep its commits out of the source feeds. Never use the Wiki
  to update the project README, mint a release or trigger the website.
