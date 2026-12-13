# Publishing on The 40 Thieves

Open [The 40 Thieves Studio](https://the40thieves.sanity.studio/) and sign in with your Sanity account. The dedicated editor uses the existing `the40thieves` dataset and Cloudinary library. Use this editor for all homepage, showcase and article changes. Older Studio bookmarks may open a workspace with fewer fields.

The [Studio source and release instructions](../studio/README.md) live in this repository. A Studio release updates the editor. Publishing content triggers a separate website rebuild.

## What to edit

| Studio document  | Where it appears                                                                                         |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| Homepage         | The Reliquary introduction, team profiles in editor order, homepage title, description and sharing image |
| Project showcase | Project introduction, formatted overview, screenshots, silent video clips and sharing metadata           |
| Spotlight        | The most recently published feature on the homepage                                                      |
| Changelog post   | The changelog, site search and up to four recent updates on the associated project page                  |

Open the dedicated Homepage entry to edit Introduction, Team, or Search and sharing. It uses one document with ID `hubHome`. A homepage introduction takes priority over the flagship showcase summary. Missing content falls back to the existing project copy and layout.

For articles, journal entries, announcements and roadmaps, select the corresponding entry type on a Changelog post. The homepage shows the latest three of these entries. Choose Update for a regular changelog entry. A project slug links the post to its project.

## Publish a Reliquary showcase

1. Create a Project showcase. Enter `reliquary-tc` as the repository slug. Edit the existing document if that slug is already in use.
2. Write a short introduction and an optional overview. Use the gallery for screenshots or videos. The first item spans the page column. Subsequent items form pairs on larger screens.
3. Choose public assets from the connected Cloudinary library. Enter a meaningful description for each. For video, describe the demonstrated steps and outcome. The player uses a still preview and loads a silent clip on demand.
4. Optionally set a search title, description and social image. Publish when ready. Verify the introduction on the homepage and the showcase on the [project page](https://the40thieves.dev/reliquary-tc/) after the rebuild.

## Choose and replace media

If a page has no editorial sharing image or gallery fallback, the site uses its [page-specific card](../apps/hub/src/lib/share-cards.ts) when available. A project editor can override that card by setting the social image in Studio. To replace a static card, update its Cloudinary public ID, version and image description together. Check the link preview on the PR before merging.

Use public uploads in Cloudinary account `dlju18kt4`. Use IDs made of letters, numbers, hyphens and underscores, with slashes for folders. Avoid spaces. Studio checks the selected asset type, public ID and delivery account before publication. Verify the actual image or clip in the site preview as well.

| Placement                             | Delivery behavior                                                                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gallery, Spotlight and article images | Responsive sizes up to the known original width, automatic format and quality                                                                     |
| Team portrait                         | Automatic square crop at 80 or 160 pixels. Check that the face remains visible                                                                    |
| Link preview                          | A padded 1200 × 630 JPEG preserves the edges of screenshots. A custom image takes priority over the first gallery image or the homepage Spotlight |
| Video                                 | A still preview and a silent MP4 on demand, limited to 640 pixels on narrow screens or 1200 pixels on larger screens                              |

When replacing an asset under the same public ID, select it again in Studio and republish. The hub includes the asset version saved in Sanity in each delivery URL. An overwrite in Cloudinary alone leaves the previous version in Sanity. Older entries without a version still work.

## Verify a release

1. Confirm the `the40thieves` workspace and the intended repository slug. Review the preview, alt text and captions. Make sure product screenshots contain no private notes or credentials.
2. After publishing, check the rebuild status. Verify the image on both a narrow screen and a desktop. Inspect the version in the selected image URL if the old asset persists.
3. Check the sharing image, the project's Markdown link and site search. On a video page, test playback on both device sizes. The local browser suite substitutes sample media, so real delivery, transformations and playback need a published asset.
4. Review transformation and bandwidth usage in the Cloudinary console before adding many variants or large clips. No account administration credentials are needed by the public site.

## Project media tools

Run these commands at the hub repository root. The capture script reads the local Astro build and uses Playwright Chromium. Cloudinary commands use the signed-in CLI. Generated files go under `test-results/media` and stay out of Git.

| Command                                                                 | Result                                                                                                                                               |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node apps/hub/scripts/media-library.mjs report`                        | Shows shared account usage and hub-only asset totals. Missing assets or mismatched metadata return a nonzero exit code.                              |
| `node apps/hub/scripts/media-library.mjs report --delivery --originals` | Also checks the live URLs and compares local file sizes and hashes with the upload metadata. Requesting new variants can use transformation credits. |
| `node apps/hub/scripts/media-library.mjs prepare`                       | Writes local draft records to `showcase-drafts.ndjson` and versioned links to `delivery.json`. This makes no Sanity changes.                         |

To recreate the media, build the hub with sample data first. The following commands regenerate local images, capture the Graph, Note and Recall views, then encode a silent MP4.

```sh
node apps/hub/scripts/capture-media.mjs --frames
ffmpeg -f concat -safe 1 -i test-results/media/frames/timeline.txt -vf "fps=25,format=yuv420p" -c:v libx264 -crf 16 -an -movflags +faststart test-results/media/reliquary-tc-walkthrough.mp4
```

Review the screenshots, clip, tags, captions and alt text in [the project media catalog](../apps/hub/scripts/showcase-content.json) before upload. The descriptions are reviewed copy. The script applies them automatically without invoking a paid AI add-on.

Running `node apps/hub/scripts/media-library.mjs upload` makes new files public in the configured account. Each project gets a folder under `the40thieves`. The uploader skips identical media and stops on a conflict. For a revised asset use a new public ID and update the reference in Studio. Publish only after reviewing the corresponding drafts in a Studio with the project showcase schema.

## Delivery

Publishing a document sends a webhook to the rebuild Worker. GitHub Actions builds the hub with the published Sanity perspective and deploys it to Cloudflare. Drafts stay out of the build. If changes are missing, check the [rebuild Worker](../workers/rebuild-dispatch/README.md) and [deployment workflow](../.github/workflows/deploy.yml). Duplicate showcase slugs and invalid media fields fail validation.

The repository catalog controls project visibility. A showcase cannot list a new repository or change release versions, measured claims, install commands or documentation targets. The interactive demos, brand artwork and fonts stay in the hub repository.
