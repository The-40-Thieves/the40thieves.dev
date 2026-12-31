---
version: alpha
name: The 40 Thieves
description: Open-source tools for coding agents, built by one developer.
colors:
  background: '#090e14'
  on-background: '#f6f4ee'
  surface: '#151a21'
  surface-raised: '#1b222d'
  soft-base: '#171d25'
  muted: '#aeb9c9'
  outline: '#2b3442'
  primary: '#c62838'
  on-primary: '#ffffff'
  primary-hover: '#b72132'
  gold: '#d7bd8a'
  marker: '#ec4939'
  supporting: '#b8bdc2'
  graph-ink: '#89c9df'
  board-ink: '#edab83'
  light-background: '#f7f5ef'
  light-on-background: '#1b2023'
  light-surface: '#ffffff'
  light-surface-raised: '#edece8'
  light-soft-base: '#f1efe9'
  light-muted: '#4d5a6b'
  light-outline: '#d9d6ce'
  light-primary: '#b51e33'
  light-on-primary: '#ffffff'
  light-primary-hover: '#9f1529'
  light-gold: '#815516'
  light-marker: '#b6261b'
  light-supporting: '#4a5155'
  light-graph-ink: '#116080'
  light-board-ink: '#983f15'
typography:
  display:
    fontFamily: Inter
    fontWeight: 510
    lineHeight: 1.1
  body:
    fontFamily: Inter
    fontSize: 16px
  label:
    fontFamily: ui-monospace
    fontSize: 12px
    lineHeight: 1.5
rounded:
  control: 100px
  panel: 1.375rem
spacing:
  space-4: 4px
  space-8: 8px
  space-12: 12px
  space-16: 16px
  space-20: 20px
  space-24: 24px
  space-32: 32px
  space-48: 48px
  space-64: 64px
components:
  page:
    backgroundColor: '{colors.background}'
    textColor: '{colors.on-background}'
  panel:
    backgroundColor: '{colors.soft-base}'
    rounded: '{rounded.panel}'
    textColor: '{colors.on-background}'
  divider:
    backgroundColor: '{colors.outline}'
  metadata:
    textColor: '{colors.muted}'
  link:
    textColor: '{colors.gold}'
  button-secondary:
    backgroundColor: '{colors.soft-base}'
    textColor: '{colors.on-background}'
    rounded: '{rounded.control}'
  button-primary:
    backgroundColor: '{colors.primary}'
    textColor: '{colors.on-primary}'
    rounded: '{rounded.control}'
  button-primary-hover:
    backgroundColor: '{colors.primary-hover}'
    textColor: '{colors.on-primary}'
  hero-action:
    backgroundColor: '{colors.on-background}'
    textColor: '{colors.background}'
    rounded: '{rounded.control}'
  file-history:
    textColor: '{colors.graph-ink}'
  handoff:
    textColor: '{colors.board-ink}'
  light-page:
    backgroundColor: '{colors.light-background}'
    textColor: '{colors.light-on-background}'
  light-panel:
    backgroundColor: '{colors.light-soft-base}'
    rounded: '{rounded.panel}'
    textColor: '{colors.light-on-background}'
  light-divider:
    backgroundColor: '{colors.light-outline}'
  light-metadata:
    textColor: '{colors.light-muted}'
  light-link:
    textColor: '{colors.light-gold}'
  light-button-secondary:
    backgroundColor: '{colors.light-soft-base}'
    textColor: '{colors.light-on-background}'
    rounded: '{rounded.control}'
  light-button-primary:
    backgroundColor: '{colors.light-primary}'
    textColor: '{colors.light-on-primary}'
    rounded: '{rounded.control}'
  light-button-primary-hover:
    backgroundColor: '{colors.light-primary-hover}'
    textColor: '{colors.light-on-primary}'
  light-hero-action:
    backgroundColor: '{colors.light-on-background}'
    textColor: '{colors.light-background}'
    rounded: '{rounded.control}'
  light-file-history:
    textColor: '{colors.light-graph-ink}'
  light-handoff:
    textColor: '{colors.light-board-ink}'
---

## Overview

The 40 Thieves is one developer's collection of open-source tools for coding agents. Write in the first person singular. Give the homepage its own introduction before the repository directory. The first two actions are Explore projects and GitHub.

The headline leads. The stacked Veil anchors the artwork. Leave clear space around the original mark. Keep the joined wordmark in the header and footer. Use the supplied SVGs and fonts from `apps/hub/public/`. Keep letters, proportions and the silhouette intact in artwork, video and small previews.

## Colors

Use the unprefixed palette for dark mode. For light mode substitute the corresponding `light-` token for each role. Dark mode pairs ivory type with a near-black ground. Light mode pairs dark ink with warm paper. Use slate for supporting text, gold for links and fine details, and red for markers and selected states. Use the high-contrast hero action on introductions. Reserve crimson buttons for explicit actions inside tools. Preserve the site's visible gold focus ring in both themes.

Each project can tell a different story within this palette. Use gold for a recalled note in Reliquary, blue for file history in Agent Graph and copper for a handoff in Caravanserai. Pair color with labels or shapes so the meaning survives without color.

## Typography

Use Inter for editorial headings, body text and controls. Reserve the custom lettering for brand artwork. Set the main headline in medium weight with tight tracking and the project title in the same style. Use monospace for commit IDs, commands and short metadata. Prefer a short heading that wraps naturally to shrinking its letters. Preserve repository names exactly. Keep all copy and commands selectable.

## Layout

On wide screens place the introduction on the left and the stacked Veil inside a fine compass on the right. On phones show the introduction and actions first, then the compass above the ridge. Give both themes equally detailed mountain engravings. The Commit Atlas connects alphabetical project points with a hairline. Reveal a point’s number on hover, keyboard focus or selection. Keep the project picker, motion controls and map legend inside Explore the map. Offer the same field notes as a list on touch screens. Home and Projects both offer filtering. Projects adds full descriptions, sorting and the project guide. Give each repository its own page with its purpose, available demos, documentation, install commands and releases. Omit empty sections.

Use a project’s own illustration in place of the homepage mark. For Reliquary-TC, keep the interactive vault dial, link the revision to GitHub and put the sample notes after the section navigation. The numbered link restores the selection in the Commit Atlas. The miniature ridge and commit ID link to GitHub.

Align names and metadata on wide screens. Collapse navigation at 960px. At 320px let actions and long names wrap and contain horizontal scrolling within code blocks. Keep controls at least 44px tall where possible.

## Elevation & Depth

Keep reading areas, navigation and controls quiet. Concentrate texture in the sky, terrain and project illustration. Use matching day and night artwork, with a small crop for phones. Keep the mountain horizon clear of text. Use fine tick marks and subtle highlights on the dial. Load the articulated compass and interactive project ridges only on request. Keep the still compass and the two-dimensional revision profile available without WebGL. Use neumorphism on controls and interactive panels. Light each surface from the upper left. Give buttons a soft highlight there and a darker shadow below and to the right. Reverse the shadows inside fields, switch tracks and pressed buttons. A selected segment sits above its track. Give it a visible marker that works without shadows.

## Shapes

Use pill shapes for single-line actions and fields, circles for icon buttons and the panel radius for tools and dialogs. Separate lists with hairlines and whitespace. Keep the angular geometry of the Veil in the artwork.

## Components

Use free Hugeicons Stroke Rounded for controls. Match the surrounding text color and keep the visible label or accessible name on the control. Preserve the custom project glyphs and Veil artwork. Allow at least 44 by 44 pixels for touch controls. In the CodeCalc demo, wrap the 16 bits into four columns when eight keys and their gaps no longer fit.

Use the existing Astro and shadcn components. Fill the main hero action with the theme’s text color and set its label in the page color. Pair it with a quieter raised secondary action. Keep focus visible even against glass. The search dialog supports keyboard navigation and returns focus on close.

Use subtle reflections or motion to acknowledge interaction. Preserve a static first frame, keyboard access, a still poster and a reduced-motion experience. In Tesseract, keep artwork, logo and type on separate layers. In HyperFrames, animate those same assets and keep navigation and live project data in Astro.

## Do's and Don'ts

- Keep all projects equally prominent. Avoid featured rankings and invented activity.
- Use a single landscape for the homepage. Keep suns, camels and traveler illustrations out of it.
- Use real repository metadata and label illustrative examples. Keep install commands available without JavaScript.
- Check dark and light layouts on desktop and mobile. Test keyboard focus, long names, reduced motion and the static fallback before sharing a design.
