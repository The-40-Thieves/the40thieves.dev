# Hub design system

## Brand and layout

The homepage gives Reliquary-TC the only flagship slot. Agent Graph and Caravanserai share a quieter list beneath it. The order lives in [catalog.ts](../apps/hub/src/lib/catalog.ts). Keep project status and install options tied to the catalog data.

Use the Veil lockup in the header and the joined wordmark in the footer. Both have dark and light variants under [public/brand](../apps/hub/public/brand). Use Thieves Incised for display headings, Inter for controls and reading, and monospace for commands and short metadata.

## Shared styles

[tokens.css](../apps/hub/src/styles/tokens.css) defines both palettes. [global.css](../apps/hub/src/styles/global.css) imports them and maps them to Tailwind and shadcn. Dark is the default. The theme switch saves the visitor's choice locally. Use ink on paper for body text, slate for secondary text, gold for links and focus, and red for primary actions or the active graph node.

Use semantic variables such as `var(--primary-hover)` for component colors. Keep literal colors in `tokens.css`. Run `pnpm lint:styles` to check hub stylesheets and Astro style blocks. CI runs the same check through `pnpm lint`. The rule covers hex, named colors, system colors and common color functions including `device-cmyk()`. Define any forced-color overrides in the token file. It allows `transparent`, `currentColor` and `color-mix()` with tokens. Inline SVG attributes and JavaScript styles are outside this check.

[components.css](../apps/hub/src/styles/components.css) defines the shared panel, dialog, labels, actions and tab treatments. Panels use an 8px radius and 16–24px of padding. Interactive controls generally have a 44px minimum height. The navigation collapses at 960px. Verify wrapping at 320px, including long install commands.

### Type and spacing

Use the shared scales in `tokens.css` for font sizes, padding, margins and gaps. Fixed scales use pixel values as keys, so `--type-14` sets 14px text and `--space-16` sets 16px of space. Responsive values have names that describe where they belong, such as `--type-hero` and `--space-nav-gap`. Use `--code-family` for compact labels and `--ui-mono` for code in shared panels.

Stylelint checks lengths and percentages on these properties in CSS and Astro, including shorthand values and fallbacks. Unitless zero, `auto`, font weights and line-height ratios are allowed. Keep layout dimensions, breakpoints and illustration coordinates local to the component.

## Interactions

Keep CSS animation and transition times in `tokens.css`. Use `--ui-fast` for color feedback and `--motion-control` for small movements. The design library's category summaries also use `--motion-control` to preserve their 200 ms color transition. The other durations are named for their effects. Stylelint checks shorthand, duration and delay declarations in CSS and Astro. The reduced-motion rule disables transitions and animations, including on pseudo-elements.

- Open search with the header button, Ctrl+K or ⌘K. Arrow keys change selection, Enter follows the destination and Escape closes the dialog. MiniSearch loads the generated index on demand.
- Keep the static vault preview usable before the graph opens. The interactive graph loads Cytoscape on demand and provides a topic selector as a keyboard alternative to clicking a node.
- Use the local [shadcn components](../apps/hub/src/components/ui) for command results and tabs. Every available install command remains in the initial HTML for visitors without JavaScript.
- Label example data explicitly. The file timeline and task board run locally. Apply Motion transitions only after interaction and respect reduced motion.

## Verification

[Lighthouse CI](../lighthouserc.cjs) runs five desktop loads each for the homepage, CodeCalc and the Alexandria playground. A separate run with `HUB_LIGHTHOUSE_MOBILE=1` measures five mobile homepage loads. CI saves the reports as `lighthouse` and `lighthouse-mobile`.

Each category must score at least 95 on the representative desktop run and at the median of the five mobile scores. Mobile Best Practices requires a median of 100. On the representative run for each device, Largest Contentful Paint must stay at or below 2.5 seconds, Cumulative Layout Shift at or below 0.1 and initial JavaScript transfer at or below 150,000 bytes. Scripts loaded only after interaction are outside this initial-load budget.

Interaction to Next Paint needs real interactions. Check the 200 ms target separately with field data. A passing navigation audit cannot establish it.

The [reduced-motion checks](../apps/hub/e2e/reduced-motion.spec.ts) visit all ten sitemap pages with motion reduction enabled and check the initial render and a theme switch.

Run the hub build before the unit and Playwright suites. [Product experience tests](../apps/hub/e2e/product-experience.spec.ts) cover search, graph navigation and sample data. [Accessibility tests](../apps/hub/e2e/a11y.spec.ts) check both themes.
