---
version: alpha
name: The 40 Thieves
description: Open-source tools for coding agents, built by one developer.
colors:
  background: '#080a0d'
  on-background: '#f5f2eb'
  surface: '#151a21'
  surface-raised: '#1b222d'
  muted: '#aeb9c9'
  outline: '#2b3442'
  primary: '#c62838'
  on-primary: '#ffffff'
  primary-hover: '#b72132'
  gold: '#e8c587'
  graph-ink: '#89c9df'
  board-ink: '#edab83'
  light-background: '#f5f2eb'
  light-on-background: '#141b26'
  light-surface: '#ffffff'
  light-surface-raised: '#edece8'
  light-muted: '#4d5a6b'
  light-outline: '#d9d6ce'
  light-primary: '#b51e33'
  light-on-primary: '#ffffff'
  light-primary-hover: '#9f1529'
  light-gold: '#805008'
  light-graph-ink: '#116080'
  light-board-ink: '#983f15'
typography:
  display:
    fontFamily: Thieves Incised
    fontWeight: 490
    lineHeight: 1.15
  body:
    fontFamily: Inter
    fontSize: 16px
  label:
    fontFamily: ui-monospace
    fontSize: 12px
    lineHeight: 1.5
rounded:
  control: 0.625rem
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
    backgroundColor: '{colors.surface}'
    textColor: '{colors.on-background}'
  divider:
    backgroundColor: '{colors.outline}'
  metadata:
    textColor: '{colors.muted}'
  link:
    textColor: '{colors.gold}'
  button-secondary:
    backgroundColor: '{colors.surface-raised}'
    textColor: '{colors.on-background}'
    rounded: '{rounded.control}'
  button-primary:
    backgroundColor: '{colors.primary}'
    textColor: '{colors.on-primary}'
    rounded: '{rounded.control}'
  button-primary-hover:
    backgroundColor: '{colors.primary-hover}'
    textColor: '{colors.on-primary}'
  file-history:
    textColor: '{colors.graph-ink}'
  handoff:
    textColor: '{colors.board-ink}'
  light-page:
    backgroundColor: '{colors.light-background}'
    textColor: '{colors.light-on-background}'
  light-panel:
    backgroundColor: '{colors.light-surface}'
    textColor: '{colors.light-on-background}'
  light-divider:
    backgroundColor: '{colors.light-outline}'
  light-metadata:
    textColor: '{colors.light-muted}'
  light-link:
    textColor: '{colors.light-gold}'
  light-button-secondary:
    backgroundColor: '{colors.light-surface-raised}'
    textColor: '{colors.light-on-background}'
    rounded: '{rounded.control}'
  light-button-primary:
    backgroundColor: '{colors.light-primary}'
    textColor: '{colors.light-on-primary}'
    rounded: '{rounded.control}'
  light-button-primary-hover:
    backgroundColor: '{colors.light-primary-hover}'
    textColor: '{colors.light-on-primary}'
  light-file-history:
    textColor: '{colors.light-graph-ink}'
  light-handoff:
    textColor: '{colors.light-board-ink}'
---

## Overview

The 40 Thieves is one developer's collection of open-source tools for coding agents. Write in the first person singular. Give the homepage its own introduction before the repository directory. The first two actions are Explore projects and GitHub.

The stacked Veil is the focal point of the homepage. Leave clear space around the original mark. Keep the joined wordmark in the header and footer. Use the supplied SVGs and fonts from `apps/hub/public/`. Keep letters, proportions and the silhouette intact in artwork, video and small previews.

## Colors

Use the unprefixed palette for dark mode. For light mode substitute the corresponding `light-` token for each role. Dark mode pairs ivory type with a near-black ground. Light mode pairs dark ink with warm paper. Use muted slate for supporting text, gold for links and fine rules, and crimson for the primary action with white text. Preserve the site's visible gold focus ring in both themes.

Each project can tell a different story within this palette. Use gold for a recalled note in Reliquary, blue for file history in Agent Graph and copper for a handoff in Caravanserai. Pair color with labels or shapes so the meaning survives without color.

## Typography

Use Thieves Incised for display headings, Inter for navigation and reading, and monospace for commands and metadata. Page titles scale from 1.75rem to 3.375rem with the viewport. Prefer a short heading that wraps naturally to shrinking its letters. Preserve repository names exactly. Keep all copy and commands selectable.

## Layout

On wide screens set the introduction on the left and the stacked Veil inside a compass on the right. On narrow screens center the mark above the introduction. Give both themes equally detailed mountain engravings. The Commit Atlas connects equal, alphabetical project points along a red line. Each point opens a field note with a task, source revision and guide. Keep the same numbered list on touch screens. Home and Projects both offer filtering. Projects adds full descriptions, sorting and the project guide. Give each repository its own page with its purpose, available demos, documentation, install commands and releases. Omit empty sections.

Align names and metadata on wide screens. Collapse navigation at 960px. At 320px stack actions and descriptions, let long names wrap and contain horizontal scrolling within code blocks. Keep controls at least 44px tall where possible.

## Elevation & Depth

Use fine paper fibres on the page, directional grain on the header and engraved contour lines that fade toward the text. Frame the Veil with interlaced hairlines. Keep the compass center clear. Use the red route and its numbered points only for project navigation. Keep reflections clear of reading areas. Use the original day and night artwork for the corresponding theme. Reserve translucent surfaces for the artwork and navigation. Give reading panels a solid surface or a quiet gradient with a fine edge.

## Shapes

Use the control radius for buttons and inputs. Raised panels use 1.4 times that radius. Separate lists with hairlines and whitespace. Keep the angular geometry of the Veil in the artwork.

## Components

Use the existing Astro and shadcn components. A filled crimson button marks the main action. Pair it with an outlined secondary control. Keep focus visible even against glass. The search dialog supports keyboard navigation and returns focus on close.

Use subtle reflections or motion to acknowledge interaction. Preserve a static first frame, keyboard access, a still poster and a reduced-motion experience. In Tesseract, keep artwork, logo and type on separate layers. In HyperFrames, animate those same assets and keep navigation and live project data in Astro.

## Do's and Don'ts

- Keep all projects equally prominent. Avoid featured rankings and invented activity.
- Use a single landscape for the homepage. Keep suns, camels and traveler illustrations out of it.
- Use real repository metadata and label illustrative examples. Keep install commands available without JavaScript.
- Check dark and light layouts on desktop and mobile. Test keyboard focus, long names, reduced motion and the static fallback before sharing a design.
