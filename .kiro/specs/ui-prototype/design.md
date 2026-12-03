# Design: UI Prototype

## Overview

A single static page rendered by Astro. Vue is used for the two components: `InfoTip` (interactive, hydrated) and `HistoricalChart` (server-rendered only, no client directive, so it ships no JavaScript). All content comes from a typed `sample-report.ts` module. There is no backend and no network call.

## Delivery order

1. `prototype/`: pure HTML/CSS version for fast visual review (no build, no JS; native `popover` for info tips). This is the look-and-feel gate.
2. After approval, the same design is ported to Astro + Vue + Tailwind as described below.

## Tooling rule

No installs on the host machine. All `npm` commands run in Docker through `docker-compose.yml`.

## Stack (applies to the whole project, reflected here)

| Concern | Choice |
|---|---|
| Framework | Astro 5, static output |
| Interactive UI | Vue 3 via `@astrojs/vue` |
| Styling | Tailwind CSS 4 via `@tailwindcss/vite` |
| Hosting | Cloudflare Pages (static; no adapter needed for this spec) |
| Later phases | Cloudflare Pages Functions (`/functions`) for the live NASS call; GitHub Actions cron writes `/data/latest.json` and `/data/historical.json`; Astro reads them at build time |

The prototype swaps cleanly for real data later: `sample-report.ts` is replaced by a loader that reads `/data/latest.json` and `/data/historical.json` and produces the same `Report` type. Components do not change.

## Architecture

```mermaid
flowchart LR
  S[src/data/sample-report.ts<br/>typed Report] --> P[src/pages/index.astro]
  P --> RS[RiskSummary.astro]
  P --> CL[ClaimList.astro]
  P --> HC[HistoricalChart.vue x3, SSR only]
  P --> SC[SourceCard.astro x3]
  P --> RC[Recommendation.astro]
  CL -.uses.-> IT[InfoTip.vue, client:load]
  HC -.uses.-> IT
  SC -.uses.-> IT
  L[src/lib/baseline.ts] --> HC
```

## Visual design system

Tone: professional and trustworthy first, Halloween second. The spooky element lives only in the project name and a faint violet glow in the page background. No costumes, no jokes, no decorative imagery. The prototype (`prototype/styles.css`) is the source of truth for these values; the Astro build ports them into Tailwind theme tokens (`@theme` in `global.css`) with the same names.

### Typography

| Role | Font | Notes |
|---|---|---|
| Display (h1, h2, h3, wordmark, big numbers, tooltip titles) | Space Grotesk 500/600/700 | Tight tracking (-0.01 to -0.02em) on large sizes |
| Body | Inter 400/500/600, fallback `system-ui` | Base 16 px, line-height 1.55 |

Scale: h1 2rem (2.6rem at 40rem+), risk word 1.75rem, h2 1.35rem, chart value 2.1rem, claims and recommendation 1.05 to 1.15rem, small text never below 0.7rem (axis year labels only). Fonts load from Google Fonts in the prototype. In the Astro build they are self-hosted (`@fontsource`) to avoid a third-party request and to work on Cloudflare Pages without layout shift. System fonts remain the fallback so the page is readable if fonts fail.

### Color tokens (dark base, always on)

| Token | Value | Use |
|---|---|---|
| `bg-0` / `bg-1` | `#0f1410` / `#1a1f1a` | Page gradient |
| `card` / `card-2` | `#1c2420` / `#232d27` | Cards / popovers |
| `text` | `#e8efe7` | Body text (13.6:1 on card) |
| `text-soft` | `#a9b8a9` | Secondary text (7.6:1) |
| `green` / `green-deep` | `#4ade80` / `#22c55e` | Normal or positive, links, focus ring |
| `green-text` | `#86efac` | Green used as text (11.3:1) |
| `amber` / `amber-text` | `#f59e0b` / `#fcd34d` | Moderate risk, below-or-above-normal values |
| `red` / `red-text` | `#ef4444` / `#fca5a5` | High risk, failed source. `#ef4444` is for borders, glows and fills only; text uses `red-text` because `#ef4444` is 4.2:1 on card and fails AA |
| `bar-past` | `rgb(190 200 190 / 0.5)` | Past-year bars (about 3.3:1 against card, meets the 3:1 graphics minimum) |
| `avg-line` | `#d9e6d9` | Historical average line and label |

Status colors are neutral-meaning only when paired with a word and an icon. Color is never the sole signal.

Contrast rule: every text/background pair must be at least 4.5:1, and meaningful graphics at least 3:1. Verified for the pairs above on 2026 prototype review; re-check when a token changes.

Background: a fixed vertical gradient (`bg-0` to `bg-1`) with two faint radial glows, green at top left and violet (`rgb(124 92 190 / 0.12)`) at top right.

### Depth and shape

- Cards have no hard border. They use a 1 px inner highlight (`inset 0 0 0 1px rgb(255 255 255 / .07)`) plus a two-layer soft drop shadow, and a faint top-down white gradient.
- Radii: cards 1rem, risk summary 1.25rem, pills 999px.
- Status glow: the risk summary, recommendation and failure card replace the highlight with a 1 px accent ring and a soft accent glow (amber, green, red respectively).
- Hover: cards lift 2px with a larger shadow (0.2s ease).

### Charts

- Zero-based bars, so differences are not exaggerated.
- Past years: translucent gray (`bar-past`) with a 1 px top highlight.
- Current year: vertical gradient that reflects its risk level, with a matching glow. `ok` is green (`#4ade80` to `#15803d`), `warn` is amber (`#fbbf24` to `#b45309`), `bad` is red (`#f87171` to `#b91c1c`). The class comes from the comparison result: about normal gives `ok`, a moderate gap gives `warn`, a large gap gives `bad`. The exact thresholds are set by risk-fusion; the prototype hard-codes `warn`.
- The current-year bar pulses its glow (2.6 s loop).
- Average line: dashed `avg-line` with a floating pill label ("Avg 9.2 in") above the line at the right edge, so the line is readable without the legend.
- Missing years show "n/a" and no bar.
- The plot keeps `role="img"` with a full text `aria-label`, plus a visually hidden list of every year.

### Info icon

One inline SVG `<symbol id="icon-info">` (circle, stem, dot, 2 px stroke, `currentColor`), referenced with `<use>` everywhere. Visible size 1.25rem inside a 1.5rem button, with a pseudo-element extending the hit area to about 44 px. Color `green-text`; hover adds a soft green glow. In Vue this is the icon inside `InfoTip.vue`, with no per-use variants.

### Tooltip motion

Popover opens with opacity 0 to 1 and scale 0.94 to 1 over 0.18 s, and the backdrop fades and blurs slightly. Implemented with `@starting-style` and `transition-behavior: allow-discrete` on `display` and `overlay`. Browsers without those features show the popover instantly, which is acceptable. Position stays fixed and centered so the popover is always inside a 360 px viewport.

### Motion rules

- Allowed: card hover lift, tooltip fade/scale, current-bar pulse, citation hover glow.
- `prefers-reduced-motion: reduce` disables all animation, transitions and hover movement.
- Focus ring: 3 px `green`, 2 px offset, on all links and buttons.

### Branding

- Wordmark: leaf glyph (inline SVG symbol `icon-leaf`, `green-deep`) followed by "Phantom" in `text` and "Harvest" in `green`, set in Space Grotesk 600.
- Favicon: `favicon.svg`, a leaf with veins on a `bg-0` rounded square.

### Tailwind mapping (for the Astro port)

Define the tokens above under `@theme` (`--color-card`, `--color-text-soft`, `--font-display`, and so on) and express component styles with utilities. Keep the custom keyframes (`pulse`) and the popover transition in `global.css`, since they use `@starting-style`.

## Components

| File | Kind | Responsibility |
|---|---|---|
| `src/data/types.ts` | TS | `Report`, `Claim`, `Source`, `Series` types. `Claim.sourceIds` is a non-empty tuple type so uncited claims fail type-check (Req 2.4). |
| `src/data/sample-report.ts` | TS | Placeholder content, clearly labeled sample. |
| `src/lib/baseline.ts` | TS | `computeBaseline(points)` (mean of prior-year non-null values) and `compare(current, baseline)` returning `{ pct, label }` with the 5% "about normal" band. Pure functions. |
| `src/components/InfoTip.vue` | Vue | The only tooltip implementation (Req 5). |
| `src/components/HistoricalChart.vue` | Vue (SSR) | SVG bar chart with baseline line and text summary. |
| `src/components/SourceCard.astro` | Astro | One source: name, description, query link, retrieved date, status. |
| `src/components/RiskSummary.astro` | Astro | Risk word, icon, headline. |
| `src/components/ClaimList.astro` | Astro | Claims with numbered citation links. |
| `src/components/Recommendation.astro` | Astro | Short recommendation with citations. |
| `src/layouts/Layout.astro` | Astro | HTML shell, global CSS. |
| `src/pages/index.astro` | Astro | Composes the page and the sample-data banner. |

## InfoTip behavior

- Props: `label` (accessible name, e.g. "What is evapotranspiration?") and `text` (plain explanation), plus optional `title`.
- Renders a `<button type="button" aria-expanded aria-controls>` with an "i" icon, and a popover `role="dialog"` element shown only when open.
- Opens and closes on click or tap. Closes on Escape and on pointerdown outside the component. No hover logic.
- Viewport clamping: when opened, measure the popover with `getBoundingClientRect()` and shift it horizontally so it stays at least 8 px from both viewport edges. Width is `min(18rem, 100vw - 16px)`.
- The hit area is about 44 px via padding, with a smaller visible icon.
- Hydrated with `client:load`. The explanation is a prop, so it can move into a content file later.

## HistoricalChart behavior

- Props: `title`, `unit`, `points: { year: number; value: number | null }[]` (last point is the current year), `periodLabel`, `decimals`, optional `tipLabel`/`tipText`.
- Baseline = mean of all points except the last with non-null values, via `computeBaseline`. It is never passed in.
- Comparison label from `compare()`: within +/-5% gives "about normal", otherwise "N% above/below the {n}-year average".
- Rendering: inline SVG with `viewBox` and width 100%, so it scales to 360 px. Prior years are neutral bars, the current year is a distinct color with an outline, the baseline is a dashed line. Null values render an "n/a" marker in an empty slot.
- Accessibility: `role="img"` with an `aria-label` containing the comparison sentence, a visible summary line, and a visually hidden data list of year/value.

## Data model

```ts
type SourceId = 'weather' | 'market' | 'news';
type CitedBy = [SourceId, ...SourceId[]]; // non-empty
interface Source { id: SourceId; name: string; provides: string; queryUrl: string; retrievedOn: string; status: 'retrieved' | 'unavailable'; tipText: string; }
interface Claim { id: string; text: string; sourceIds: CitedBy; }
interface Series { key: string; title: string; unit: string; periodLabel: string; sourceId: SourceId; decimals: number; points: { year: number; value: number | null }[]; tipLabel?: string; tipText?: string; }
interface Report { county: string; crop: string; generatedOn: string; isSample: boolean; risk: 'low'|'moderate'|'high'; headline: string; claims: Claim[]; series: Series[]; sources: Source[]; recommendation: { text: string; sourceIds: CitedBy }; }
```

## Data flow

Build time only: `sample-report.ts` -> `index.astro` -> static HTML. The only client JavaScript is the Vue island for `InfoTip`.

## Error handling strategy

The prototype has no runtime data. Error handling is limited to presenting failure states, which later specs reuse:
- `Source.status === 'unavailable'` makes `SourceCard` show an explicit "could not be reached, no value shown" message and hide all values (Req 3.3, 3.4). The sample page shows all sources as retrieved; the unavailable path is exercised by temporarily flipping one source's status during manual review (task 5.3).
- A null point in a series renders "not available" and is excluded from the baseline (Req 4.7). Nothing is substituted.
- `isSample: true` always renders the sample banner. A real report (`false`) hides it.
- Type-level guard: a Claim without sources does not compile.

## Testing strategy

- `astro check` for type correctness (covers the uncited-claim guard).
- Vitest unit tests for `baseline.ts` (mean, null exclusion, 5% band boundary, wording).
- Manual preview checklist: 360 px width, keyboard-only tab through InfoTips, tap to open/close, Escape, outside tap.

## Requirements traceability

| Requirement | Covered by |
|---|---|
| 1 | RiskSummary, index.astro banner |
| 2 | ClaimList, types.ts |
| 3 | SourceCard |
| 4 | HistoricalChart, baseline.ts |
| 5 | InfoTip |
| 6 | Recommendation |
| 7 | Astro/Vue/Tailwind config, build scripts |
