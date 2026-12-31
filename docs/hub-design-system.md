# Hub design system

## Neumorphic controls

Use `--soft-base` for a solid surface. The upper-left light source stays fixed when the theme
changes. Pair `--soft-face` and `--soft-key` on raised buttons. Use `--soft-well` inside
fields and tracks, or while pressing a button. Put the shadow on the wrapper of a composite
field and keep its input transparent. Reserve `--soft-panel` for interactive surfaces.
Keep project rows, reading areas, charts and navigation links flat.

Keep labels, keyboard outlines and selection marks legible when forced colors remove shadows.
The theme switch and Aetheris selector move only when motion is allowed. Both follow their
existing state directly so switching themes and choosing samples still work without animation.

## Design handoff

[DESIGN.md](../DESIGN.md) is the portable brief for Stitch, design agents and artwork. Its YAML
comes from [tokens.css](../apps/hub/src/styles/tokens.css). Edit the Markdown guidance below the
front matter directly. After a palette, type or spacing change run `pnpm gen:design`, review both
palettes and commit the result. CI runs `pnpm check:design` without credentials or network access.

With Google's DESIGN.md CLI installed, run `designmd lint DESIGN.md` and
`designmd export --format css-tailwind DESIGN.md` to inspect the handoff. Import the file into
Stitch alongside the original logo and reference artwork. Use the unprefixed colors for dark screens
and the matching `light-` colors for light screens. Compare both at mobile and desktop widths.
Keep generated CSS out of the hub build. Implement approved changes in the existing components
and semantic variables so the theme switch, motion preferences and accessibility checks still apply.

### Stitch skill

With the Stitch CLI installed and signed in, run `stitch agent-skills add` once from the repository
root if the skill is missing. Run `pnpm stitch:check` to verify the design tokens and inspect
Canvas and Loop readiness. Check that the workspace belongs to this site before acting on a
proposal. The skill, workspace binding and captures stay local. CI only needs `pnpm check:design`.

To review a page, build the hub with `pnpm build`, then serve it in one terminal with
`pnpm --filter hub preview --ip 127.0.0.1 --port 8787 --var SENTRY_DSN:`. From the repository
root in a second terminal, run `pnpm stitch:capture --route /codecalc/`. Substitute another
public route as needed. Each run replaces the local `.stitch/captured-dom.html` and
`.stitch/verify-capture.png` without uploading them. Stop the preview with Ctrl+C when finished.

Ask the Stitch skill to compare the capture with `DESIGN.md`. Verify Loop findings at the
affected widths with Playwright because the desktop capture alone cannot show mobile behavior.
For the CodeCalc bit grid, run `pnpm --filter hub e2e e2e/project-traces.spec.ts` after rebuilding.

## Brand and layout

The homepage at `/` introduces The 40 Thieves as one developer’s open-source work. Use the emblem from the Veil Stacked logo in the hero and write in the first person singular. The homepage pairs a short task with each project. The directory at `/projects/` adds full descriptions, sorting and the project guide. Visitors can filter and open field notes on both pages. Both views use the same alphabetical [catalog](../apps/hub/src/lib/catalog.ts) and give every repository equal visual weight. Each eligible listed public repository has its own page for demos, documentation, available installs and releases. When hub metadata is absent, use repository facts and the README introduction. Honor explicit opt-outs and the hub-exclude topic.

The Commit Atlas uses a fixed engraved landscape in two themes with smaller mobile crops. Each rebuild samples the ridge once per listed project and shifts each point by up to two percentage points using the first seven hexadecimal digits of that repository’s default branch commit. The numbers follow catalog order and stay fixed during filtering and sorting. A point links to a stable field note by slug. Preserve the ordinary project links, native disclosures and a static example without JavaScript. Keep the compass and logo still when reduced motion is requested.

Use a flat page and masthead in both themes. The Obsidian Instrument sits beside the introduction on desktop and above it on phones. The mountain landscape and Commit Atlas follow the hero. Mouse movement or a wheel gesture over the hero starts the desktop Three.js view. On touch devices, small screens and data-saving connections, the 3D button starts it on request. Pause stops the instrument and landscape. The renderer sleeps when the instrument dissolves or leaves the viewport.

Run `pnpm --filter hub dev:motion` from the repository root to open the free Anime.js editor at [localhost](http://127.0.0.1:4408/). Stop any existing hub Astro dev server first. Scrub **Obsidian to Commit Atlas** to inspect the eight tracks. The editor scans [the homepage timeline](../apps/hub/src/lib/atlas-motion.ts) and is excluded from the ordinary dev server and production build.

Native scroll sets the timeline position in either direction. Small movements track directly. For large wheel steps, the artwork fills in intermediate frames without delaying the page. The instrument renders at up to 30 fps while the contour layer follows the browser's frame rate. The rings open into contours sampled from the current SVG route. The final line and pins belong to the same accessible map. Keep the text and controls outside the animation.

When adjusting the timing, try reversing a wheel step, changing themes midway, moving between pins and switching to reduced motion. Check that the mobile picker still selects the same project after a resize and that returning to the top restores the fully assembled instrument.

Define custom CSS Bézier curves in `tokens.css`. Use `--ease-glass` for controls and heading transitions, `--ease-scene` for shared artwork between pages, `--ease-swatch` for the color fan and `--ease-dial` for the spring motion of the Reliquary dial. Stylelint checks CSS and Astro styles for inline curves.

On desktop, follow the homepage Design Library link from the compact header. The small color fan should move into the larger library illustration over 520 ms. The destination header appears immediately so the two sets of links never overlap. The `page-navigation` transition type limits this rule to page changes. Switching themes on one page retains the header crossfade. With reduced motion, navigation is immediate.

Run [the instrument generator](../scripts/obsidian.py) with Blender 4.5 from the repository root using `blender -b --factory-startup -P scripts/obsidian.py -- apps/hub/public/brand`. It turns the case and gimbal, extrudes the original emblem and produces a gzip-compressed GLB in `obsidian.bin`. With the hub dev server on port 4399, run `node scripts/render-obsidian.mjs` from `apps/hub` to capture both themes at 1024 and 540 pixels.

Each project's 3D ridge opens an interactive relief using the seven samples in its commit stamp. These peaks describe an identifier, never a ranking. Drag or use the arrow keys to turn and tilt. The slider separates the case, sighting ring and bearing.

[Project ridge Blender source](../scripts/render-survey.py) generates the model and the transparent poster in an empty working directory with Blender's Python 4.5 LTS. Export with Z facing the camera and retain the Case, Limb and Bearing node names. The deployed files are `survey.glb` and a 576 px WebP derived from `survey.png` at quality 91. The poster and SVG profile remain usable without a GPU. Load the renderer and model only on request. Cancel pending downloads on close, dispose GPU resources, and draw only in response to input, resizing or theme changes. Keep the still frame usable under reduced motion, opaque navigation under reduced transparency and a readable alternative in forced colors.

The shared [project introduction](../apps/hub/src/components/ProjectHero.astro) displays repository metadata, the project name, its purpose and available actions. Use the original project illustration on the right, or below the copy on phones. Reliquary-TC uses a working vault dial. Its decorative links suggest connections between notes. The actual sample graph is in the demo. Each [project illustration](../apps/hub/src/components/ProjectPlate.astro) has a [task label](../apps/hub/src/lib/project-plates.ts) and links to the example or the first task. Use a native link for both the illustration and its visible label. Keep interactive values in the demo controls and mirror them in decorative artwork only. New projects can use the repository glyph until their own illustration is ready. Keep the Atlas number stable while filtering or sorting and link the revision to the matching commit.

Use the joined wordmark in the header and footer. Both reuse the same [brand asset](../apps/hub/public/brand/Joined-Wordmark-Ivory.svg) with theme-aware contrast. Reserve the stacked Veil for the homepage. Separate sections with thin gold rules. Use the bookmarked note, open book and swatches to connect each destination to its content. Use Inter for headings, controls and reading. Keep custom lettering in the brand and use monospace for commands and revisions.

## Shared styles

The 3px focus ring and two-sided search marker are always available, including in forced colors. The [visual tests](../apps/hub/visual/interactive-states.spec.ts) exercise these defaults at 390px and 1280px.

At 320 × 140, the search field and one selected result fit above the fold.
The [dark](../apps/hub/visual/baselines/win32/search-short-dark.png) and
[light](../apps/hub/visual/baselines/win32/search-short-light.png) captures
show the second result after ArrowDown. When a guide arrives late and moves
the selected destination, keep it visible if the input still has focus.
Respect a visitor who has scrolled away to browse other matches.

Analytics preferences opens at the heading, including when reopened after
scrolling. At 320 × 210, check that Tab brings each action into view and that
Close returns focus to the footer without changing consent.

[tokens.css](../apps/hub/src/styles/tokens.css) defines both palettes. [global.css](../apps/hub/src/styles/global.css) imports them and maps them to Tailwind and shadcn. Dark is the default. The theme switch saves the visitor's choice locally. Use ink on paper for body text, slate for secondary text, gold for links and focus, and red for selected states and tool actions. The `.folio-actions` group uses the foreground color on the primary hero action and a plain secondary link.

Use semantic variables such as `var(--primary-hover)` for component colors. Keep literal colors in `tokens.css`. Run `pnpm lint:styles` to check hub stylesheets and Astro style blocks. CI runs the same check through `pnpm lint`. The rule covers hex, named colors, system colors and common color functions including `device-cmyk()`. Define any forced-color overrides in the token file. It allows `transparent`, `currentColor` and `color-mix()` with tokens. Inline SVG attributes and JavaScript styles are outside this check.

[components.css](../apps/hub/src/styles/components.css) defines the shared panel, dialog, labels, actions and tab treatments. Use the shared `--radius` for controls and 1.4 times that radius for raised panels. `--card` is a solid shadcn surface. Use `--panel-fill` for a gradient and `--accent-soft` behind gold text. Interactive controls generally have a 44px minimum height. The navigation collapses at 960px. Verify wrapping at 320px, including long install commands.

Opening Menu reveals the links from 4px above their resting position at 55% opacity using `--motion-note` and `--ease-glass`. Reduced motion shows the final state immediately. An underline beneath the current page number stays visible while the inset focus ring moves between rows. Tabbing past the last link closes the panel without moving focus back.

Test an interruption by pressing Ctrl+K or ⌘K on a navigation link as the panel opens. Search should replace the panel immediately. Escape returns focus to Menu on phones and to the original link on desktop. Check the first and last rows on a short screen and compare both themes against the [mobile menu captures](../apps/hub/visual/baselines/win32).

### Type and spacing

Use the shared scales in `tokens.css` for font sizes, padding, margins and gaps. Fixed scales use pixel values as keys, so `--type-14` sets 14px text and `--space-16` sets 16px of space. Responsive values have names that describe where they belong, such as `--type-hero` and `--space-nav-gap`. Use `--code-family` for compact labels and `--ui-mono` for code in shared panels.

Stylelint checks lengths and percentages on these properties and outline offsets in CSS and Astro, including shorthand values and fallbacks. Unitless zero, `auto`, font weights and line-height ratios are allowed. Keep layout dimensions, breakpoints and illustration coordinates local to the component.

Use `--touch-target` for 44px controls. Stylelint checks the physical and logical minimum sizes.
Use the spacing scale for outline offsets, including inward rings such as `calc(-1 * var(--space-2))`.
Give native radio labels a visible outline with `:focus-within` so arrow-key navigation keeps the
indicator on the active choice even when WebKit drops `:focus-visible`.

## Project identity

Use the shared focus color for all controls. Gold traces a recalled note, cool blue marks Agent Graph file history, and warm copper marks Caravanserai handoffs. The vault search story is illustrative. Its examples are independent. Only named sample IDs belong in vault fragments.

The design library keeps public filters in `q`, `category` and `use`. The Alexandria playground keeps its questions and keys out of the URL. Example buttons populate the query without submitting it. Keep Search before optional credentials and source configuration.

## Interactions

Open **Project guide** on `/projects/` or search for it with Ctrl+K or ⌘K. The link `/projects/#guide` opens the same dialog. The React controls load on demand. The ordinary repository list and project pages remain available without the guide.

**By client** lists only projects that publish setup for that client. **Compare** shows two distinct projects and the setup each publishes. **Setup** displays the selected project's exact snippet, or offers published alternatives. Mentioning a client in a description does not establish setup support.

The command palette, guide, MCP and WebMCP share project slugs and task phrases from `packages/manifest/src/project-lookup.ts`. For example, “file history” finds Agent Graph. The palette also indexes docs and demos. WebMCP uses the existing read-only MCP tool `search_projects`. Each surface looks up only projects in its published catalog.

When the browser reports an installed local LanguageModel, typing in **Ask on this device** can start one session. The guide waits for submission before sending a question to that session. An unused session expires after 30 seconds. Clearing the field, closing the dialog or choosing a manual control discards preparation. Each submitted question gets a fresh context.

Explicit client lists, named setup requests and named comparisons resolve directly from the catalog. For free-form questions the guide looks up relevant summaries locally, using the full catalog when nothing matches. It never requests a model download or sends the question to a remote endpoint. Only a validated view, listed IDs and client can change the display. All snippets and links come from the catalog.

Keep CSS animation and transition times in `tokens.css`. Use `--ui-fast` for color feedback and `--motion-control` for small movements. The design library's category summaries also use `--motion-control` to preserve their 200 ms color transition. The other durations are named for their effects. Stylelint checks shorthand, duration and delay declarations in CSS and Astro. The reduced-motion rule disables transitions and animations, including on pseudo-elements.

- Open search with the header button, Ctrl+K or ⌘K. Arrow keys change selection, Enter follows the destination and Escape closes the dialog. The first keystrokes are retained while the results load. The palette only remembers the last four eligible public page paths on this device. It omits fragments, queries and search contents.
- Keep the static vault preview usable before the graph opens. The interactive graph loads Cytoscape on demand and provides a topic selector as a keyboard alternative to clicking a node.
- Use the local [shadcn components](../apps/hub/src/components/ui) for command results, tabs and playground cards. Use `buttonVariants` on hero links and `badgeVariants` on release tags so Astro can render them without client scripts. Every available install command remains in the initial HTML for visitors without JavaScript.
- Label example data explicitly. The file timeline and task board run locally. Apply Motion transitions only after interaction and respect reduced motion.

## Mobile font delivery

The shared layout preloads Inter only. The wordmark is an SVG and the editorial headings use Georgia. Thieves Incised remains available on demand through CSS. At widths up to 800px, both font families use compact subsets with their variable axes, common punctuation, arrows and the é in Bézier. The browser can fetch the full fonts for other characters. Wider screens use the full fonts.

After updating either source font, regenerate its subset from `apps/hub/public/fonts` with FontTools and Brotli. Keep the ranges in sync with the mobile faces in `global.css`. Check the full Inter face’s coverage if its symbols change.

```sh
pyftsubset ThievesIncised-Variable.woff2 --unicodes=U+0020-007E,U+00A0,U+00B7,U+00E9,U+2000-206F,U+2190-2193,U+2212 --layout-features='*' --flavor=woff2 --output-file=ThievesIncised-core.woff2
pyftsubset inter-latin.woff2 --unicodes=U+0020-007E,U+00A0,U+00B7,U+00D7,U+00E9,U+2000-206F,U+2191,U+2193,U+2212 --layout-features='*' --flavor=woff2 --output-file=inter-core.woff2
```

### Secondary pages

The [shared header](../apps/hub/src/components/PageIntro.astro) keeps the illustration beside the title on phones. Let the description run across the full width beneath it. Place search, filters and the editor immediately after the introduction. The Alexandria pages share a navigation row before the controls.

At widths up to 480px, the Alexandria playground loads only the visible edge of the mountains. The mask hides the left half and fades out at 79% of the header height. With the background scaled to 105% and positioned at 12% vertically, the fade ends around source row 310. Keep the original height so the ridge stays aligned.

To rebuild the two `summit-edge` images in Sharp, extract the top right 400 × 320 pixels from `summit-day-small.webp` and `summit-night-small.webp`. Extend the bottom by 89 pixels in the corresponding background color (`#f7f5ef` by day and `#090e14` by night). Encode as WebP at quality 82 and effort 6. If the mask or scaling changes, check that the padding stays hidden and that the preload in `theme.js` matches the CSS breakpoint.

On Reliquary-TC at widths up to 480px, the mountain spans the full header width. Keep the same framing in both themes. Generate `summit-vault-{day,night}-small.webp` from the corresponding `summit-{day,night}-small.webp` in Sharp with `.resize(768).webp({ quality: 74, effort: 6 })`. Keep the 480px breakpoint in `ProjectHero.astro` and `theme.js` in sync so the preload and background share a single request.

Use the [section illustrations](../apps/hub/src/components/SectionPlate.astro) for navigation and reference pages. The two playgrounds reuse their project illustrations. Both sets share the metal gradients and engraved tick marks in [Engraving](../apps/hub/src/components/Engraving.astro). Include one illustration per page so that each SVG definition has a unique ID. The illustrations are decorative. Keep headings, controls and instructions available when artwork is hidden.

These pages preload Inter only. On phones, use the small summit image for the active theme. The Alexandria playground keeps analytics disabled. Preview the calculator with both local Workers and the origin mapping in the [sandbox test](../apps/hub/e2e/sandbox.spec.ts).

### Alexandria cold loads

The playground sends the form in the initial HTML. Its React code normally
starts loading after first contentful paint. Focusing or pressing inside the
form starts the download immediately. If paint entries are unavailable the
page uses two animation frames. A one-second timer bounds the wait for a
signal once the directive is running.

Run `node apps/hub/scripts/measure-alexandria.mjs` from the repository root with
Playwright Chromium installed. It opens the live playground ten times in fresh
browser processes, alternating saved themes at 390 × 844 with 4× CPU slowdown,
60 ms latency and 9 Mbps download speed. Five seconds after page load and font
readiness, the browser presses Escape to end LCP observation without submitting a
search. `inputMs` records that cutoff from navigation start.

Each local JSON line includes a UTC start time for matching a slow sample to Worker
logs. DNS, connection (including TLS) and request wait are durations. TTFB, resource
completion and LCP are measured from navigation start. The request wait includes
network time. Compare cold runs with the same settings and keep the slow samples.
The operating system and Cloudflare may still have warm caches. Only same-origin
assets contribute to the timing fields. A timeout, unexpected status or incomplete
sample produces a timestamped failure record. The command finishes all ten attempts
and exits with a nonzero status if any failed.

To isolate automatic proxy discovery, run
`node apps/hub/scripts/measure-alexandria.mjs --compare-proxy` only on a
network that permits direct connections. This runs ten matched pairs. Each
pair uses the same theme, and the order reverses every two pairs. Only the
temporary Chromium processes labelled `routing: direct` start with
`--no-proxy-server`. Windows settings, the regular browser and the deployed
site stay unchanged. Both halves use the same request interception to limit
page requests to the site origin. Compare within the paired run and keep
failures and the first cold result. A faster direct visit alone cannot
distinguish discovery from a warm OS cache.

Compare `firstContentfulPaintMs` with `searchStartMs` (the TryApp module
request) to see when the form starts loading relative to paint. Missing
entries are null. The default ten visits keep system routing and do not
intercept requests.

For a slow visit, compare `requestStartMs` with `waitMs`. Together they account
for time to first byte, allowing for rounding. Read the intervals before the
request in order.

1. `fetchStartMs` from navigation start, then `beforeDnsMs` until lookup begins.
2. `dnsMs`, `beforeConnectMs` and `connectMs`. TLS is part of the connection.
3. `afterConnectMs` from the end of the connection until the request starts.

The `network` object uses Chromium's separate clock for the main document.
`dispatchToNetworkMs` measures the gap between the dispatch event and the network
timing baseline. `networkToSendMs` runs from that baseline until sending begins.
Check `proxyMs` for proxy resolution inside that interval. `sendToHeadersMs`
includes transit time. These diagnostics overlap the page timings. Do not add
them to TTFB. A null value means the browser did not supply that timing.

For failures, `stage` records progress through setup, navigation, dispatch, headers,
load and measurement. Direct error pages retain navigation timings. Redirects
fail the visit and preserve the original response status and network timing,
even when the destination times out. Correlate a long response wait with the same UTC window in
Worker logs. A delay before sending occurs before the Worker can handle this
request. Keep the first visit after idle in the sample.

The build places a preload for the generated site stylesheet before the theme script
on this page only. Keep the actual stylesheet in cascade order and verify a single
download when updating the build.

## Reliquary search dial

On the project hero, changing the theme or recalling a match sweeps a reflection across the vault. Repeated input restarts the sweep without resetting the dial angle. The reflection layer rests after the sweep and disappears when reduced motion is enabled. Restoring motion should leave it still until the next interaction.

Open `/reliquary-tc/#search-dial` to search 200 synthetic Markdown notes in a same-origin worker.
The red arc shows the fraction that match. The gold marker tracks the selected result.
Tap the face, turn the rim, or use the arrow buttons. The original `#sample-vault-search`
bookmark still opens the two-session memory example.

The search code comes from [Reliquary-TC's browser entry](https://github.com/The-40-Thieves/reliquary-tc/tree/f8fda712d90172cfe572a48a22f5daa3172ba1d9/packages/server/src/browser).
To refresh it, use a clean upstream checkout and its pinned Bun version (1.4.4 for this revision).
Run `bun build packages/server/src/browser/index.ts --target browser --outfile browser.mjs`
in that checkout. Copy the result to `apps/hub/src/vendor/reliquary/`, update its provenance
comment and declaration, then format with Prettier. Refresh `apps/hub/public/reliquary/LICENSE.txt`
and `NOTICE.txt`. Keep the approved business attribution in the website notice and link to
the full upstream NOTICE at the same revision as the bundle. Check retrieval, network isolation
and keyboard controls with the search-dial tests before accepting an update.

To regenerate the two faces in a fresh HeyGen Computer media sandbox, put
[`heygen-dial.sh`](../scripts/heygen-dial.sh) and [`render-dial.py`](../scripts/render-dial.py)
in the same empty folder and run `sh heygen-dial.sh`. This uses uv to create a local Python
3.11 environment with Blender 4.5.18 LTS and Pillow. Save the two editable .blend scenes
and the four WebP exports to the HeyGen library before the session expires. Only the four
WebP files belong in `apps/hub/public/brand/`. The face uses a 4.8-unit orthographic camera.
Keep its center and 200 divisions aligned with the component's 480-unit SVG.

## Sharing and release feeds

For Home, Projects, Tool Atlas, Scoop and the two benchmark reports, the default social image is a
1200 × 630 JPEG in `apps/hub/public/og/summit/`. Editorial images and existing Cloudinary cards take
priority. To refresh the artwork, build the hub, run `pnpm --filter hub exec node scripts/render-summit-cards.mjs`,
review the six images, then build again to include the new files. The renderer uses local fonts, the
Summit landscape and the site's existing illustrations. It runs offline.

Every listed project links its own `/<slug>/releases.xml` in the repository links, page metadata
and Markdown. Each feed uses the latest release in the catalog and stays empty until the first release.
The global `/releases.xml` keeps one latest release per listed project. A new deployment refreshes
both from the same snapshot. These feeds do not require an account or an email address.

## Verification

[Lighthouse CI](../lighthouserc.cjs) runs five desktop loads each for the homepage, Projects, Reliquary-TC, CodeCalc and the Alexandria playground. A separate run with `HUB_LIGHTHOUSE_MOBILE=1` measures five mobile loads each for the homepage, Projects, Reliquary-TC and the Alexandria playground. CI saves the reports as `lighthouse` and `lighthouse-mobile`.

Each category must score at least 95 on the representative desktop run and at the median of the five mobile scores. Mobile Best Practices requires a median of 100. On the representative run for each device, Largest Contentful Paint must stay at or below 2.5 seconds, Cumulative Layout Shift at or below 0.1 and initial JavaScript transfer at or below 150,000 bytes. Scripts loaded only after interaction are outside this initial-load budget.

Interaction to Next Paint needs real interactions. Check the 200 ms target separately with field data. A passing navigation audit cannot establish it.

The [reduced-motion checks](../apps/hub/e2e/reduced-motion.spec.ts) visit representative pages with motion reduction enabled and check the initial render and a theme switch.

Run the hub build before the unit and Playwright suites. [Product experience tests](../apps/hub/e2e/product-experience.spec.ts) cover search, graph navigation and sample data. [Accessibility tests](../apps/hub/e2e/a11y.spec.ts) check both themes.

## Visual comparisons

Use the recorded catalog for comparisons. The empty Stack Builder, project map and benchmark score lines have
paired dark and light baselines. The research preset captures at 390 and 1280 px also show keyboard focus
on the first removal control. At 320 px, long package names wrap inside the preview and keep one line
number per JSON source line. The export test checks all three clients against the text shown in the preview.
Check the category filter in WebKit on both sides of 620 px. The compact control must retain its
focus outline without the native option label widening the page. The benchmark tests also check the
unit stays beside the score at the 660 px layout switch, on tablets and on wide displays.
The Reliquary indexing-rate captures include the outer keyboard focus ring at 320, 390 and
1280 px. Keep the notes-per-second unit and the host calibration note visible. A throughput
reading has no percentage scale.
The measurement label keeps its focus ring as the arrow keys move between native radio buttons,
including in WebKit with JavaScript disabled.

After building the hub, run `pnpm --filter hub visual` on Windows with Playwright Chromium. It compares the landing artwork, repository list, workflow, full search, project-only search during an index outage, expanded benchmark controls, compact header and vault in both themes against [the reviewed captures](../apps/hub/visual/baselines/win32). The comparison uses reduced motion to keep the frames stable. The baselines use the recorded GitHub catalog and Windows reduced transparency. Review differences before intentionally updating with `pnpm --filter hub visual --update-snapshots`. Other platforms need their own baseline because fonts and system rendering vary.

For a repeatable build, set `HUB_GITHUB_FIXTURE` and `HUB_SANITY_FIXTURE` to the absolute paths of `apps/hub/tests/fixtures/github-org.json` and `apps/hub/tests/fixtures/sanity.json` before building. If text wraps differently in the search preview or project introduction, check the recorded summaries against the published copy before replacing screenshots. The Alexandria source list uses a fixed clock and simulated responses so checking its retry time never consumes an OpenAlex request.

Open Reliquary-TC from the directory and choose the vault search example. Follow the matching branch to the file history, then start and finish the sample task. The demonstration works locally and does not change an actual repository or board.
