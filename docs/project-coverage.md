# Project sources and Wiki status

Edit the guide in its project repository. For a site override, edit the JSON file named after
the repository in [apps/hub/content/hub](../apps/hub/content/hub/). A root `hub.json` takes
precedence once it lands. The first tasks in [reading.ts](../apps/hub/src/lib/reading.ts)
are shared by HTML and Markdown. Keep versioned facts in the source project.

| Project                                                                                                | Catalog source | Guide source                                     | Reader entry                                                                              | Wiki decision  |
| ------------------------------------------------------------------------------------------------------ | -------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------- | -------------- |
| [aetheris-rs](https://github.com/The-40-Thieves/aetheris-rs)                                           | Site override  | `docs/guides/ssd-writes.mdx`                     | [SSD writes](https://docs.the40thieves.dev/aetheris-rs/ssd-writes)                        | Off            |
| [agent-graph](https://github.com/The-40-Thieves/agent-graph)                                           | hub.json       | docs/                                            | [Build a graph](https://docs.the40thieves.dev/agent-graph)                                | On, maintain   |
| [alexandria-mcp](https://github.com/The-40-Thieves/alexandria-mcp)                                     | hub.json       | docs/sources.md                                  | [Verify a citation](https://docs.the40thieves.dev/alexandria-mcp)                         | Off            |
| [audio-forge](https://github.com/The-40-Thieves/audio-forge)                                           | hub.json       | docs/ARCHITECTURE_AND_ENGINEERING_GUIDE.md       | [Check delivery](https://docs.the40thieves.dev/audio-forge)                               | Off            |
| [caravanserai](https://github.com/The-40-Thieves/caravanserai)                                         | hub.json       | docs/standalone.mdx                              | [Board hosts](https://docs.the40thieves.dev/caravanserai)                                 | Off            |
| [codecalc](https://github.com/The-40-Thieves/codecalc)                                                 | hub.json       | docs/contract/                                   | [Execution contract](https://docs.the40thieves.dev/codecalc)                              | Off            |
| [deepmind-math-ds](https://github.com/The-40-Thieves/deepmind-math-ds)                                 | Site override  | `docs/first-graph.mdx`                           | [First graph](https://docs.the40thieves.dev/deepmind-math-ds/first-graph)                 | Off            |
| [github](https://github.com/The-40-Thieves/.github)                                                    | README         | CONTRIBUTING.md                                  | [Contributing](https://github.com/The-40-Thieves/.github/blob/main/CONTRIBUTING.md)       | Off            |
| [scoop-bucket](https://github.com/The-40-Thieves/scoop-bucket)                                         | Site override  | README                                           | [Install on Windows](https://github.com/The-40-Thieves/scoop-bucket#install)              | Off            |
| [homebrew-tap](https://github.com/The-40-Thieves/homebrew-tap)                                         | Site override  | README                                           | [Install](https://github.com/The-40-Thieves/homebrew-tap#install)                         | Off            |
| [own-the-house](https://github.com/The-40-Thieves/own-the-house)                                       | README         | docs/00-provision-oci.md                         | [Host provisioning](https://docs.the40thieves.dev/own-the-house)                          | Off            |
| [reliquary-tc](https://github.com/The-40-Thieves/reliquary-tc)                                         | hub.json       | docs/src/content/docs/getting-started/install.md | [Connect a vault](https://docs.the40thieves.dev/reliquary-tc)                             | On, maintain   |
| [specter](https://github.com/The-40-Thieves/specter)                                                   | README         | README                                           | [Quick Start](https://github.com/The-40-Thieves/specter#quick-start)                      | On, use README |
| [morgiana](https://github.com/The-40-Thieves/morgiana)                                                 | Source only    | src/                                             | [Source tree](https://github.com/The-40-Thieves/morgiana/tree/main/src)                   | On, use source |
| [suavecitos-soundboost-ai-toolkit](https://github.com/The-40-Thieves/Suavecitos-Soundboost.AI-Toolkit) | Site override  | `docs/first-audit.mdx`                           | [First audit](https://docs.the40thieves.dev/suavecitos-soundboost-ai-toolkit/first-audit) | Off            |
| [the40thieves-dev](https://github.com/The-40-Thieves/the40thieves.dev)                                 | README         | README                                           | [Publishing](https://github.com/The-40-Thieves/the40thieves.dev#publishing)               | Off            |

## Publication checks

[Agent Graph](https://github.com/The-40-Thieves/agent-graph/wiki)
and [Reliquary](https://github.com/The-40-Thieves/reliquary-tc/wiki) publish Wikis.
Specter has the Wiki feature enabled and uses its [README Quick Start](https://github.com/The-40-Thieves/specter#quick-start)
as the site reference. Morgiana also has the Wiki feature enabled and links directly to its
source tree until a guide is published. The other 12 public repositories have the Wiki disabled. Scoop keeps its Windows
installation instructions in the [bucket README](https://github.com/The-40-Thieves/scoop-bucket#install).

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
