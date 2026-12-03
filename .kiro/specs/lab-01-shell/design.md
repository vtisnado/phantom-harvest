# Design: Lab 01, Shell

## Overview

Round 1 adapts the existing Astro scaffold into the "Frankenstein field lab" frame. Static markup is `.astro`. Only the parts that need state are Vue islands: the Top_Bar (with Lab_Select and Lab_Nav inside it) and nothing else. The footer, section heads, dividers and ghost are static Astro.

Visual values are defined once in `.kiro/steering/design-system.md`. This document does not repeat them. It records structure, boundaries, behavior and the decisions that the brief left open.

## Stack and hosting

| Concern | Choice |
|---|---|
| Framework | Astro 5, `output: 'static'`, existing `astro.config.mjs` unchanged |
| Interactive UI | Vue 3 via `@astrojs/vue`, hydrated with `client:load` for the header only |
| Styling | Tailwind v4 via `@tailwindcss/vite`. Tokens in `tokens.css`, exposed with `@theme`. Instrument CSS lives in scoped `<style>` blocks |
| Hosting | Cloudflare Pages, static, no adapter |
| Later | Pages Functions for the live NASS call and GitHub Actions cron for JSON data. Not touched in this round |
| Tooling | All installs and commands run in Docker (`docker-compose.yml`). Nothing runs on the host |

**Dependencies added this round: none.** Fonts load from Google Fonts. Logic tests use the existing Vitest. Browser measurements use the `mcr.microsoft.com/playwright` Docker image ad hoc, so no Playwright package is added to `package.json`.

## File plan

```
.kiro/steering/design-system.md          (new, exact copy)
src/styles/tokens.css                    (new)
src/styles/global.css                    (replaced)
src/layouts/LabLayout.astro              (new)
src/pages/index.astro                    (new)
src/components/GhostMark.astro           (new)
src/components/StitchDivider.astro       (new)
src/components/SectionHead.astro         (new)
src/components/Footer.astro              (new)
src/components/header/TopBar.vue         (new)
src/components/header/LabSelect.vue      (new)
src/components/header/LabNav.vue         (new)
src/data/shell-content.ts                (new: crops, zones, nav, section meta, placeholder timestamp)
src/lib/filter-options.ts                (new: pure keyword filter)
src/lib/filter-options.test.ts           (new)
src/lib/active-section.ts                (new: pure helper that picks the active id)
src/lib/active-section.test.ts           (new)
```

Untouched: `src/data/types.ts`, `src/lib/baseline.ts`, `src/lib/baseline.test.ts`, `src/components/InfoTip.vue`, `src/components/HistoricalChart.vue`, `.kiro/specs/ui-prototype/`, `prototype/`, `.kiro/steering/product-principles.md`.

`astro check` still type-checks the untouched files. They must keep compiling. If `HistoricalChart.vue` fails the check for reasons unrelated to this round, record it and leave the file alone (later rounds reconcile it).

## Architecture

```mermaid
flowchart TD
  IDX[pages/index.astro] --> LL[LabLayout.astro]
  LL --> FOG[Fog + Vignette layers]
  LL --> TB[TopBar.vue island, client:load]
  TB -. slot brand .-> GM[GhostMark.astro]
  TB --> LS1[LabSelect: Crop]
  TB --> LS2[LabSelect: Zone]
  TB --> LN[LabNav]
  LL --> GRID[Two-column grid]
  GRID --> MAIN[Sections + StitchDividers + SectionHeads]
  GRID --> ASIDE[Specimen aside placeholder, 1150px+]
  LL --> FT[Footer.astro]
  SC[data/shell-content.ts] --> TB
  SC --> IDX
```

### Astro to Vue boundary

Astro components cannot be imported inside a Vue file. `GhostMark.astro` is therefore passed into `TopBar.vue` as a named slot from `LabLayout.astro`:

```astro
<TopBar client:load crops={...} zones={...} nav={...} updated={...}>
  <GhostMark slot="brand" />
</TopBar>
```

The ghost markup is server-rendered inside the island and its scoped Astro CSS still applies. The brand name text lives in `TopBar.vue`.

## Tokens

`tokens.css` has two parts:

1. `:root { --bg: ...; ... }` with every token from the steering table, including the `-dim` variants and `--radius` and `--shadow`.
2. `@theme inline { --color-bg: var(--bg); --color-ink: var(--ink); ... --radius-lab: var(--radius); --shadow-lab: var(--shadow); --font-display: ...; --font-ui: ...; --font-mono: ...; }` so utilities such as `bg-card`, `text-ink-soft` and `font-display` exist and hand-written CSS uses the same variables.

`global.css` order: `@import "tailwindcss"; @import "./tokens.css";` then base rules: body uses `background: var(--bg); color: var(--ink); font-family: var(--font-ui); line-height: 1.5`. Headings use `font-display` with `letter-spacing: -.01em`. `button, input, select, textarea { font-family: inherit }` is deliberately avoided; each control sets `font-family: var(--font-ui)` explicitly as the steering file requires.

Fonts are loaded by `<link>` tags in `LabLayout.astro` (`preconnect` plus one stylesheet request with `display=swap`).

## Layout

- `LabLayout.astro` renders, in order: fog layer, vignette layer, `<TopBar>` (which includes the Sub_Bar markup), then `.page` (max width 80 rem, padding-inline 1.25 rem), then `<Footer>`.
- `.page` is a grid. At `min-width: 1150px` it is `grid-template-columns: 1fr 25rem`. The aside is `position: sticky; top: 0; height: 100vh; display: flex; align-items: center`. Below 1150 px the aside is `display: none`. It holds no 3D code in this round, so "no library loaded" holds trivially. Round 4 loads the library only when `matchMedia('(min-width:1150px)')` matches.
- Fog and vignette use `position: fixed; inset: 0; pointer-events: none; z-index` below the header. Blob drift is a `transform` keyframe, alternate, with durations 40, 48 and 56 s.
- The header z-index is above fog and content, below the Lab_Nav overlay.
- Header height varies by breakpoint (top bar only at 1200 px and up, plus sub bar below). The steering file fixes `scroll-margin-top: 8.5rem`, which covers the taller case.

## Section skeleton

`index.astro` composes, in order, with a `<StitchDivider />` between each pair:

| Block | Element | Head |
|---|---|---|
| Overview | `<section id="overview">` | none |
| Why | `<section id="why" aria-labelledby="why-h">` | flask, EXP. 02 |
| Actions | `<section id="actions" ...>` | pipette, EXP. 03 |
| History | `<section id="history" ...>` | pulse, EXP. 04 |
| Subscribe | `<section aria-label="Subscribe">` | none |
| Sources | `<section id="sources" ...>` | plug, EXP. 05 |

`SectionHead.astro` props: `id`, `icon` (`'flask' | 'pipette' | 'pulse' | 'plug'`), `eyebrow`, `title`, `count`. The four icon paths are inline in the component, keyed by name, using the exact paths from the brief. The icon SVG is `aria-hidden`. The eyebrow is `aria-hidden` as well, since it repeats the title as decoration; the h2 carries the name and the count stays readable text.

`StitchDivider.astro` is `role="presentation"` and `aria-hidden`.

### Placeholder section height

Empty sections are only as tall as their head (or zero for Overview and Subscribe). With a thin observer band (10% of the viewport), those sections would almost never be "in view", and Overview would never highlight, so "nav links highlight the section in view" could not be verified. Decision: each Placeholder_Section gets a class `placeholder` with `min-height: 60vh` defined in one place in `LabLayout.astro`. This is layout only, adds no visible element, and is removed by each later round when the section gets real content. It is listed as an open question below because the brief did not describe it.

## Header

### TopBar.vue

Props: `crops`, `zones`, `nav`, `updated`. Slot: `brand`. State: `openMenu: 'crop' | 'zone' | null`, `navOpen`, `installEvent`, `activeId`.

Markup, in order inside `<header class="topbar">`:

1. Row: `<a href="#overview" aria-label="Phantom Harvest">` wrapping the `brand` slot and the name.
2. `<LabSelect kind="crop">` and `<LabSelect kind="zone">`, each bound to `openMenu` through `v-model:open`-style props, so opening one closes the other (Req 6.13).
3. `<nav aria-label="Sections">` with five anchors, pushed right with `margin-left:auto`.
4. Timestamp and install button group (shown at 1200 px and up).
5. Hamburger button (shown below 700 px).
6. Sub_Bar `<div class="subbar">` containing the same timestamp text and install button (shown below 1200 px).

The timestamp and install button are rendered twice and toggled with CSS, so the Sub_Bar needs no DOM moving. One `installEvent` ref serves both buttons. The hidden copy is `display:none`, so it is not in the accessibility tree.

The Top_Bar background is a `::before` with `position:absolute; inset:0; z-index:-1`, so `backdrop-filter` does not create a containing block for fixed children (the Lab_Nav and the mobile menus).

### Install button

On mount, listen for `beforeinstallprompt`, call `preventDefault()`, store the event and show the button. On click, call `event.prompt()` and clear the stored event. Without a web app manifest, browsers never fire this event, so **the button stays hidden in this round**. A manifest is not described in the brief and is not added. This matches Req 8.5.

### LabSelect.vue

Props: `kind: 'crop' | 'zone'`, `items`, `open`, `label`, `shortLabel?`. Emits: `update:open`, `select`.

Item shape (from `shell-content.ts`):

```ts
interface SelectItem { id: string; emoji: string; name: string; status: 'live' | 'soon'; keywords: string[] }
```

Behavior:

- Button: `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls`. Its value text comes from the live item. The zone selector renders both "Story County, IA" and "Story Co." and CSS shows one, switching at 700 px. The hidden variant is `display:none`.
- Menu: sticky search `<input type="search">` with an `aria-label` ("Search crops" / "Search counties or states"), followed by `<ul role="listbox">`. Options carry `role="option"`, `aria-selected` (true for the live item), `aria-disabled` (true for Coming soon).
- Filtering: `filterOptions(items, query)` in `src/lib/filter-options.ts`. It lowercases the query, splits on whitespace and keeps items for which every term is a substring of the name or one of its keywords. Empty query returns all items. Pure and unit tested.
- Keyboard: Enter or Space on the button opens and focuses the search input. ArrowDown and ArrowUp move the active option, skipping disabled ones. Enter selects the active live option. Escape closes and returns focus to the button. Tab leaves the menu and closes it.
- Outside click: a `pointerdown` listener on `document` closes the menu when the target is outside the component. Listener is attached on mount and removed on unmount.
- Mobile menu: below 700 px the menu is `position: fixed; left:.75rem; right:.75rem; top: <button bottom + 8px>; max-height: 60vh`. The `top` value is measured with `getBoundingClientRect()` when the menu opens and on `resize`.
- Selecting the live item changes nothing (it is already selected), closes the menu and returns focus. There is no other selectable item, so no state outside the component changes.

### Selector content

Crops: Corn (live), Soybeans, Wheat, Cotton, Rice, Sorghum, Barley, Oats (soon). Zones: Story County, IA (live), Boone, Polk, Linn, Black Hawk, Dallas (each "County, IA", soon), then Illinois, Nebraska, Kansas, Minnesota (soon). Each carries a keyword list, for example Boone: `['boone','iowa','ia']`, Illinois: `['illinois','il']`.

### Section nav and active section

`active-section.ts` exports `pickActive(entries: { id: string; isIntersecting: boolean; top: number }[], current: string | null): string | null`. It returns the intersecting id with the smallest `top` distance to the band, or `current` if none intersect. `TopBar.vue` creates one `IntersectionObserver` with `rootMargin: '-35% 0px -55% 0px'` over the five section elements and feeds entries to `pickActive`. Active link gets the active class and `aria-current="true"`. The observer is disconnected on unmount.

Without JavaScript the links still work as anchors.

### LabNav.vue

Props: `open`, `links`. Emits: `close`. Rendered inside the header with `position: fixed`. No Teleport is needed because the Top_Bar background sits on a pseudo element, and Teleport is awkward with Astro's server rendering.

- `role="dialog"`, `aria-modal="true"`, `aria-label="Section menu"`.
- On open: set `document.body.style.overflow = 'hidden'`, remember the opener, move focus to the close button, trap Tab between the close button and the links, listen for Escape. On close: restore overflow and focus the opener.
- Ignite flicker is a CSS animation on the overlay (`.75s`, keyframes at 0, 10%, 20%, 30%, 40%, 100% giving opacity 0, 1, .15, .9, .3, 1 per the brief).
- Link jolt: each link has `--i` and `animation-delay: calc(350ms + var(--i) * 70ms)`, `animation: jolt .5s cubic-bezier(.2,1.7,.4,1) both`.
- Lightning bolt and the two neck bolts are inline SVG and scoped CSS inside `LabNav.vue`. The neck bolt is defined here, scoped to this component, because the brief lists no separate component. When the fusion chamber round needs it, it is extracted then.
- Link tap: emit `close` without focus restore, then let the native anchor scroll (with `scroll-margin-top` on the target). Escape and the close button restore focus to the hamburger.
- Reduced motion: the overlay and links render in their final state, no flicker, no jolt.

## Ghost mark

`GhostMark.astro` has a tile `div` and the SVG with the exact paths from the steering file. Float is a keyframe on the SVG (translateY 1.5 px to -2.5 px, rotate -3 deg to 3 deg, 3.2 s, ease-in-out, infinite alternate). Blink is a keyframe on the eye ellipses, 5 s, `transform-box: fill-box; transform-origin: center`, scaleY to .1 at 46%. The component takes no props. The tile is 56 px, 40 px below 700 px.

## Footer

`Footer.astro` renders in order: disclaimer paragraph, link list, methodology `<details><summary>`, credit line. Texts are copied exactly from the brief into the component. Link targets:

- "How we get and process this data" points to `#sources`.
- "View raw sources" points to `#sources`.
- "Contact" has no target in the brief. See open questions.

Credit line is mono, `--ink-soft` (the brief gives no color, and `--ink-faint` fails AA). The `<summary>` text is "Methodology" because the brief gives the body text but no label.

## Reduced motion

A single `@media (prefers-reduced-motion: reduce)` block per component stops animations (`animation: none`) and sets final states: no fog drift, ghost still with eyes open, Lab_Nav fully visible with links in place. Menu open and close in Lab_Select has no transition to begin with.

## Error handling strategy

This round has no data. Failure behavior is limited to the shell:

- Fonts fail to load: system fonts take over via the fallback stacks, layout keeps working.
- `beforeinstallprompt` never fires: install button stays hidden.
- JavaScript fails or is slow: header renders server-side. Links work as anchors. Menus and the hamburger need JS and do not open. The `brand` slot and static content are already in the HTML.
- `IntersectionObserver` unavailable: no active link is marked. No error.
- No placeholder displays a fabricated reading. The only invented values are the section counts and the timestamp, covered below.

## Testing strategy

- Vitest: `filterOptions` (empty query, case, multi-term, keyword match, no match) and `pickActive` (none, one, several, fallback to current). Both are pure.
- `npm run check` and `npm run build` in Docker.
- Browser verification in Docker with the Playwright image against `astro preview`: at 375, 768, 1280 and 1440 px assert `document.documentElement.scrollWidth <= innerWidth`, measure the header paddings, tile size, font sizes and the breakpoint swaps (sub bar, brand name, aside), and capture screenshots for the owner to review.
- Manual keyboard pass: tab order, listbox arrows, Escape, one menu open at a time, Lab_Nav focus trap, reduced motion (DevTools emulation).

## Open questions (owner decisions)

| # | Question | Default used in this spec |
|---|---|---|
| 1 | The header timestamp and the section counts are hard-coded in the brief ("Updated Jul 15, 2026 · 6:00 AM", "4 observations"...). `product-principles.md` says placeholder content must be visibly labeled as sample data, and says every claim needs a source. | Keep the exact text. Store each in `shell-content.ts` under a `PLACEHOLDER` comment. No visible label is added because the brief forbids extra copy. Later rounds replace them with real values from the data files. Say if you want a visible "sample" marker now. |
| 2 | The footer methodology text names Open-Meteo, USDA NASS QuickStats and GDELT. The principles say source names a farmer might not know need an info icon. | No icon in this round (it would be an element the brief does not describe, and `InfoTip.vue` is still light-themed and off limits). Add it in the round that reconciles `InfoTip.vue`. |
| 3 | "Contact" has no destination. | Rendered as a link with `href="#"` and a code comment. Give me an email or URL and it becomes a real link. |
| 4 | Empty sections would be too short for the nav highlight to work. | `min-height: 60vh` on Placeholder_Sections, removed as each section is built. |
| 5 | The Zone list reads "Boone, Polk, Linn, Black Hawk and Dallas counties IA". | Five separate Coming soon items named "Boone County, IA" and so on. |
| 6 | The brief uses both "Story County IA" (menu) and "Story County, IA" (button). | "Story County, IA" in both places. |
| 7 | The steering file's front matter has blank lines between its keys, and its tables have blank lines between rows (Markdown renders those as separate tables). Some parentheses are also missing in the Atmosphere and Motion text. | Copied exactly as supplied, as asked. Tell me if you want a whitespace-only cleanup. |
| 8 | "Install app" needs a web app manifest before browsers fire `beforeinstallprompt`. | No manifest this round, so the button never shows. Owner confirmed: the manifest comes in round 5. |
| 9 | `--ink-faint` (#6d72a0) is 4.23:1 on `--bg` and 3.48:1 on the header, below AA 4.5:1. The brief uses it for section counts and the header timestamp. | Resolved: owner changed the token to `#868bb8` (5.92:1 on `--bg`, 4.87:1 on the header) in `tokens.css` and the steering file. |
| 10 | No favicon was described, and the earlier leaf favicon conflicts with the ghost brand. | None added. |

Owner answers received: questions 1 to 8 accepted as proposed.

## Requirements traceability

| Requirement | Covered by |
|---|---|
| 1 | Task 1 |
| 2 | Tasks 2, 3, 4, 12, 26 |
| 3 | Tasks 12, 13, 22 |
| 4 | Tasks 5, 9, 10, 13 |
| 5 | Tasks 8, 16, 21 |
| 6 | Tasks 5, 6, 14, 15, 16 |
| 7 | Tasks 7, 17 |
| 8 | Tasks 5, 18 |
| 9 | Tasks 19, 20 |
| 10 | Task 11 |
| 11 | Tasks 22, 24, 25 |
| 12 | Tasks 2, 23, 26 |
