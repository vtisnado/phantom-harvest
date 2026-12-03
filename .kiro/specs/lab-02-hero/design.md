# Design: Lab 02, Hero

## Overview

The hero is a stack of Vue islands fed by one shared store. `FusionChamber.vue` (main gauge, electrodes, verdict, arc canvas) and the two `Instrument.vue` cards hydrate on load. `Hero.astro` holds the static copy and mounts the islands. All numbers come from `src/fixtures/seasons.sample.json` through `parseReportFile` and the Season_Store. The visual values are in `.kiro/steering/design-system.md` and `requirements.md`; this document records structure, algorithms and decisions.

## Stack and hosting

| Concern | Choice |
|---|---|
| Framework | Astro 5, static output (unchanged) |
| Interactive UI | Vue 3 islands: `FusionChamber`, `Instrument` (and the existing header island) |
| Styling | Tailwind v4 tokens from `tokens.css`. Gauge, chamber and arc CSS lives in scoped `<style>` blocks |
| Hosting | Cloudflare Pages, static |
| Later | The GitHub Actions pipeline writes `/data/latest.json` in the `ReportFile` shape. Only the import line in `season-store.ts` changes. Pages Functions give the live refresh. Neither is built here |
| Tooling | Everything runs in Docker. `fast-check` is installed inside the container volume, nothing on the host |

**Dependency added: `fast-check` (dev).** Reason: the owner asked for property-based tests of the gauge helpers (monotonic angle, zone boundaries, bounded spring settling) and of the bolt builder. Hand-picked examples cannot cover the whole 0 to 100 range as well. No runtime dependency is added.

## File plan

```
src/data/report-types.ts                 (new: contract)
src/lib/parse-report.ts                  (new: validator)
src/lib/parse-report.test.ts             (new)
src/lib/season-store.ts                  (new)
src/lib/season-store.test.ts             (new)
src/lib/gauge.ts                         (new: angle, zone, spring, arc math)
src/lib/gauge.test.ts                    (new: property tests)
src/lib/lightning.ts                     (new: bolt builder, injectable RNG)
src/lib/lightning.test.ts                (new)
src/lib/count-label.ts                   (new: "N observations", signed percent)
src/lib/count-label.test.ts              (new)
src/lib/use-needle.ts                    (new: spring, tremble, visibility, replay)
src/components/NeckBolt.vue              (new: extracted from LabNav)
src/components/hero/AnalogGauge.vue      (new)
src/components/hero/ZonePill.vue         (new: pill shared by verdict and instruments)
src/components/hero/FusionChamber.vue    (new)
src/components/hero/ArcCanvas.vue        (new)
src/components/hero/Instrument.vue       (new)
src/components/hero/Hero.astro           (new: copy, sample note, islands)
src/layouts/LabLayout.astro              (edit: inline `js` script, stop passing `updated`)
src/pages/index.astro                    (edit: hero, counts from store, drop .placeholder on #overview)
src/components/header/TopBar.vue         (edit: read timestamp from store, drop `updated` prop)
src/components/header/LabNav.vue         (edit: use NeckBolt)
src/data/shell-content.ts                (edit: remove placeholder timestamp and counts)
docs/screenshots/lab-02-hero/            (new)
```

Untouched: `src/data/types.ts`, `src/lib/baseline*.ts`, `InfoTip.vue`, `HistoricalChart.vue`, `src/fixtures/seasons.sample.json`.

## Architecture

```mermaid
flowchart TD
  FX[fixtures/seasons.sample.json] --> PR[parseReportFile]
  PR --> ST[season-store.ts reactive]
  ST --> TB[TopBar island: Updated label]
  ST --> HERO[Hero.astro, build time: counts, sample note]
  HERO --> FC[FusionChamber island, client:load]
  HERO --> I1[Instrument soil, client:load]
  HERO --> I2[Instrument news, client:load]
  FC --> AG1[AnalogGauge main + readout]
  FC --> AC[ArcCanvas]
  I1 --> AG2[AnalogGauge 130px]
  I2 --> AG3[AnalogGauge 130px]
  AG1 & AG2 & AG3 --> UN[use-needle.ts]
  UN --> GJ[gauge.ts pure math]
  AC --> LB[lightning.ts pure]
  AG1 -- hover settled --> ST
  I1 & I2 -- hover settled --> ST
  ST -- surgeUntil --> AC
```

The Vite client bundle puts `season-store.ts` in one shared chunk, so every island imports the same instance. Task 22 proves this in a browser: hovering an Instrument must change `surgeUntil` as seen by the chamber.

The Instruments use `client:load` instead of `client:visible` so that all three gauges leave the "not yet live" state together (see Server rendering). They share the Vue runtime with the chamber, so the extra cost is small.

## Data contract and parser

`report-types.ts` is the brief's code verbatim, plus nothing else.

`parseReportFile(input: unknown): ReportFile` checks, in this order, and throws `ReportParseError(path, problem)` on the first failure:

- Top level has `_note`, `updatedLabel`, `seasons` (non-empty), `history`, `actions`.
- Each season: integer `year` (unique), non-empty strings, `tone` in `bad|good|warn|now`, `risk.score` and `soil.gauge` and `news.gauge` numbers in 0 to 100, `zone` fields in `low|mod|high` and equal to `valueToZone(value)`, `news.count` and `windowDays` non-negative integers, `specimenHealth` in 0 to 1, `observations` with `source` in `weather|market|news` and non-empty `headline`, `detail`, `citation`.
- History: `years` strictly ascending integers, `rain`, `price`, `yield` the same length, each entry a finite number or `null`.
- Actions: non-empty `id`, `title`, `detail`, `due`.

The parser does not require exactly 4 observations (the real pipeline may differ). The fixture test asserts 4 for the sample. It never repairs a value: `null` stays `null` (principle: never invent).

## Season store

```ts
export const store = reactive({
  year: 2026,
  history, actions, updatedLabel,        // from parseReportFile(fixture)
  isSample: true,                        // derived from DATA_SOURCE === 'fixture'
  surgeUntil: 0,
  get season(): SeasonReport { /* find by year, else throw */ },
});
export function surge(ms = 900) { store.surgeUntil = performance.now() + ms; }
```

`surgeUntil` uses `performance.now()` so it is monotonic. Both the setter and the arc loop use the same clock. `DATA_SOURCE` is a constant `'fixture'`, so the pipeline round flips one line. The year is fixed at 2026 in this round: no setter is exposed beyond the field itself (the time machine adds it in round 4).

## Header and section counts

- `TopBar.vue` reads `store.updatedLabel` and renders `Updated ${label}` in both the Top_Bar and the Sub_Bar. The `updated` prop is removed from `TopBar.vue` and from `LabLayout.astro`. The rendered text stays "Updated Jul 15, 2026 · 6:00 AM", so there is no visible change.
- `shell-content.ts` drops `updatedLabel` and the `count` strings. It keeps icons, eyebrows and titles, and a `sourceCount = 3` constant.
- `index.astro` builds each count at build time from the store with `countLabel(n, 'observation')`. `SectionHead` stays static. Round 4 will make the observation count follow the selected year; that needs a small Vue head or a store-driven update then.

## Gauge math (`gauge.ts`)

Pure functions, no Vue:

- `valueToAngle(v)`: `-90 + clamp(v,0,100) * 1.8` (needle rotation in degrees).
- `valueToRadians(v)`: `PI - clamp(v,0,100)/100 * PI` (arc and tick coordinates).
- `valueToZone(v)`: `'low'` below 33, `'mod'` from 33 to below 66, `'high'` from 66.
- `polar(v, r)`: `{ x: 100 + r*cos(valueToRadians(v)), y: 100 - r*sin(valueToRadians(v)) }`.
- `arcPath(v0, v1, r)`: SVG arc path between two values (sweep flag 1, small arc).
- Zone arcs: `[0+.8, 33-.8]`, `[33+.8, 66-.8]`, `[66+.8, 100-.8]`. The ".8 shorter" is read in value units (0.8 of 100), not pixels or degrees.
- Ticks: values 0, 5, ..., 100. Major when `v % 25 === 0`. Normal ticks run from r-11 to r-16, major from r-11 to r-22.
- `stepSpring({a, vel}, target)`: one step of the steering formula. `isSettled({a, vel}, target)`: the steering rule.
- `readoutValue(a)`: `clamp(round((a + 90) / 1.8), 0, 100)`.

## Needle engine (`use-needle.ts`)

`useNeedle(target: Ref<number>)` returns `{ angle, display, live, settled, replay }`. `target` is the target value 0 to 100.

- Initial state, on the server and on the first client render: `angle = valueToAngle(target)`, `display = target`, `live = false`. This keeps the static HTML true.
- On mount, unless Reduced_Motion: set `angle = -90`, `display = 0`, `settled = false` and `live = true` in the same tick, so Vue applies them in one DOM update. Then wait for visibility.
- Under Reduced_Motion (or without `IntersectionObserver`): set `live = true`, `settled = true`, and leave the target values. No loop.
- An `IntersectionObserver` with `threshold: .4` starts the first swing. A second observer (threshold 0) pauses the loop while off screen.
- The loop is `requestAnimationFrame` with a fixed-step accumulator at 1/60 s (frame gaps above 100 ms are capped), so a 120 Hz screen does not run the spring twice as fast. It calls `stepSpring` per step.
- Once `isSettled`, `a` snaps to the exact target and `settled` becomes true. The displayed angle is then `target + sin(t/90)*.3 + sin(t/37)*.15` with `t` the frame timestamp, and the loop keeps running (only while visible) to animate the tremble.
- `replay()`: if `settled` and not Reduced_Motion, set `a = -90`, `vel = 0`, `settled = false` and restart. It returns whether it ran, so callers know to call `surge()`.
- A change of `target` while live restarts the swing from the current angle (used by the time machine in round 4).
- The needle is a `<g transform="rotate(angle 100 100)">`. The readout number only updates when the rounded value changes.

## Server rendering and the `js` class

Goal: no script shows the true value, a visitor with scripts starts at zero and swings, and nothing jumps.

1. `LabLayout.astro` has a tiny `<script is:inline>` in the head:
   `classList.add('js')` unless the user prefers reduced motion (those users get the true static values from the first paint and no zero-start), plus a fallback: after 5000 ms, if a `[data-gauge]:not([data-live])` element still exists (hydration failed), it removes `js` again so the static true values show. Without scripts the `js` class never exists.
2. `AnalogGauge.vue` renders the needle with `transform="rotate(target 100 100)"` and the readout with the target number. The wrapper has `data-gauge` and, once mounted, `data-live`.
3. A separate, unscoped `<style>` block in `AnalogGauge.vue` holds the two `html.js` rules. They are not scoped because Vue's scoped compiler turns `:global(html.js) .x` into a bare `html.js` rule, which hid and rotated the whole page when first tried:
   - `html.js .gauge-wrap:not([data-live]) .needle { transform: rotate(-90deg); transform-origin: 100px 100px }`. The needle uses the SVG `transform` attribute, and a CSS `transform` overrides a presentation attribute, so no `!important` is needed.
   - `html.js .gauge-wrap:not([data-live]) .num { visibility: hidden }`.
4. On mount, `useNeedle` moves the needle to zero and sets `live = true` in one update. The CSS zero position and the attribute zero position are the same, so nothing moves on screen. The readout reappears showing 0 and counts up with the swing.

Result by case:

| Case | What the visitor sees |
|---|---|
| No script | True needle and number, no animation |
| Script, before hydration | Needle at zero, number hidden |
| Script, hydrated | Needle at zero, number 0, swing when 40% visible |
| Reduced motion | The `js` class is never added. Needle and number show the true value from the first paint, live on mount |
| Hydration fails | After 5 s the `js` class is removed and the true static values show |

## Fusion chamber layout

`FusionChamber.vue` markup. The grid is on the chamber itself; the canvas is absolutely positioned, so it takes no grid cell.

```
<section class="chamber">          // grid, position: relative, overflow visible
  <NeckBolt ... />  <NeckBolt ... />   // absolute
  <ArcCanvas />                        // absolute, z-index 0
  <div class="inputs"> caption + 3 rows </div>      // z-index 1
  <div class="gauge-col"> AnalogGauge (labels, readout, hub) </div>
  <div class="verdict"> h2, p, ZonePill </div>
</section>
```

### Input column

Reference layout: the chamber grid uses `align-items: center`, and the inputs column is a flex column with gap 1.2 rem. The column is not resized or spread to the gauge height. At 1280 px the News electrode sits about 32 px below the Hub. Each row is `[label block (right-aligned)] [electrode]` with gap .75 rem. The label sits to the left of the Electrode, so arcs leave to the right and never cross text.

The caption "INPUTS" is mono 600, .66 rem, .12 em, uppercase, `--ink-faint`, right-aligned. Electrodes carry `data-electrode` and `--c`. The pulse keyframe goes from the base shadow (`0 0 0 4px` at 18% mix plus `0 0 16px`) at 0% and 100% to `0 0 0 7px` at 8% mix plus `0 0 28px` at 50%.

Below 860 px the chamber is one column (gap 1.25 rem, padding-top 2 rem). The inputs column becomes a row with `justify-content: space-between` and gap .5 rem. Each row becomes a column cell (gap .45 rem, centered, label above the Electrode), and the caption is hidden.

### Verdict column

`h2` (1.35 rem, margin-bottom .4 rem), paragraph (`--ink-soft`, margin 0), `ZonePill` (margin-top .7 rem, padding .22 rem .65 rem, .78 rem, weight 700). Colors per zone: `low` uses `--teal` on `--teal-dim`, `mod` uses `--amber` on `--amber-dim`, `high` uses `--red` on `--red-dim`. The `risk.title` field contains an emoji in the fixture ("⚠️ Moderate risk"); it is shown as supplied.

### Gauge column

`AnalogGauge` with labels on, readout on and `hub` on (adds `data-hub` to the SVG). The wrapper (SVG plus readout) is the hover target. The readout has margin-top .2 rem and line height 1; "/ 100" has margin-left .2 rem and weight 500.

## Arc canvas (`ArcCanvas.vue`, `lightning.ts`)

`lightning.ts` exports `buildBolt(from, to, opts)` and `boltDisplacement(from, to, surging)`:

- `opts = { passes: 6, displacement: number, floorY: number, rng: () => number }`.
- Start with `[from, to]`. For each pass, insert a displaced midpoint into every segment: the segment midpoint plus `((rng() - .5) * d, (rng() - .5) * d)`, so each axis moves by at most d/2. Then `d /= 2`. Initial `d = distance(from, to) * .2` (or `.3` while surging).
- Clamp rule: `clampActive = from.y <= floorY`. When active, every inserted point gets `y = min(y, floorY)`. Canvas y grows downward, so this keeps arcs from going below the Hub. When `from.y > floorY` (the Electrode is below the Hub, as News is at 1280 px), no clamp is applied, because clamping would flatten the bolt onto the Hub line. The two endpoints are never changed.
- The result has `2^6 + 1 = 65` points.
- The RNG is injected so tests are deterministic and property tests can feed any sequence.

`ArcCanvas.vue`:

- Finds its host (`parentElement`), the electrodes (`[data-electrode]`) and the hub target (`[data-hub]`) with `querySelector`. It reads each Electrode's color from the computed `--c`.
- Canvas size = host size times `min(devicePixelRatio, 2)`. A `ResizeObserver` on the host reapplies size. Positions are re-read each frame, so layout changes are followed without extra state.
- Points: electrode center from `getBoundingClientRect()` relative to the host. Hub = svg rect left + width/2, top + height * 100/110.
- Timer: `setInterval(draw, 85)`. An `IntersectionObserver` on the host starts and stops it. `visibilitychange` also stops it while the tab is hidden.
- Draw: clear, then per Electrode: if not surging and `Math.random() < .2`, skip. `n = surging ? 2 : 1` bolts. For each bolt: glow pass (`strokeStyle` rgba of the source color at alpha .85, width 2.4 or 3.6, `shadowColor` the source color, `shadowBlur` 16 or 28), then core pass (`rgba(255,255,255,.9)`, width .8 or 1.2, `shadowBlur` 0). Line join and cap are round.
- Surging: `performance.now() < store.surgeUntil`.
- Reduced_Motion: no timer. One straight glow-plus-core line per Electrode, drawn on mount and on every resize.
- The canvas has `aria-hidden="true"` and `pointer-events: none`.

## Secondary instruments (`Instrument.vue`)

Props: `kind: 'soil' | 'news'`. It reads the season from the store. Layout: a flex row, gap 1 rem, items centered. The 130 px gauge is on the left, the text on the right. The grid of two cards becomes one column below 640 px; each card keeps the 130 px gauge on the left.

| | soil | news |
|---|---|---|
| Gauge value | `soil.gauge` | `news.gauge` |
| Tag | WEATHER VS. NORMAL | PEST & DAMAGE SIGNAL |
| Title | Soil moisture + rain icon | `news.title` |
| Value | `soil.deltaPct`, e.g. "-24%", "+12%", "0%" | "{count} / {windowDays} days" |
| Pill | `soil.pill`, zone `soil.zone` | `news.pill`, zone `news.zone` |

The tag is mono, .66 rem, weight 700, .12 em. The h3 is a flex row (gap .4 rem, margin .2 rem 0 .3 rem) so the rain icon sits next to the title. In the value, the small unit (`%` or `/ N days`) is weight 500, .8 rem, `--ink-soft`. The sign uses the ASCII hyphen-minus to match the brief.

Rain icon: a container 1.1 rem wide and 1 rem tall with three 2 px by 7 px drops (radius 2 px, `--src-weather`) at left 0, 7 px and 14 px, top -2 px. Keyframe, linear, 1.1 s: 0% `translateY(-4px)` opacity 0, 25% opacity 1, 100% `translateY(10px)` opacity 0. Delays 0, .35 s, .7 s. Under Reduced_Motion the drops are static.

`pointerenter` on the card calls `replay()` on its gauge and, if it ran, `surge(900)`. A tap on touch fires `pointerenter`. The decorative gauge in an Instrument is `aria-hidden`, because the value and pill beside it carry the same information in words.

## Hero copy (`Hero.astro`)

Static markup: eyebrow, h1 with a `<span class="stitched">risk</span>`, lead paragraph, Sample_Note (only when `store.isSample`), then `<FusionChamber client:load />` and the two-card grid with `<Instrument client:load kind="soil" />` and `<Instrument client:load kind="news" />`.

Spacing from the reference: eyebrow margin-bottom .6 rem, h1 line height 1.1, lead margin .6 rem 0 0, Sample_Note margin .5 rem 0 0, chamber margin-top 1.6 rem, instrument grid margin-top 1 rem and gap 1 rem.

The eyebrow is uppercase because the steering file says mono labels are uppercase. The stitched word: `display: inline-block; font-family: var(--font-mono); font-style: italic; color: var(--lab); transform: rotate(-2.5deg) translateY(1px); margin: 0 .06em`. `#overview` uses `aria-labelledby` pointing at the h1.

## Reduced motion

One `@media (prefers-reduced-motion: reduce)` block per component, plus the JS checks above. Static results: Electrodes do not pulse, rain drops are fixed, needles sit at target, no tremble, no hover replay, no surge, arcs are straight lines.

## Error handling strategy

- Invalid or missing fixture data: `parseReportFile` throws with the field path. During `astro build` this fails the build loudly. The page is never built with a guessed value.
- Unknown year: the store throws instead of showing another season.
- Missing history value (`null`, for example yield 2021): kept as `null`. This round only reads the first and last year of the history, but nothing converts `null` to a number.
- Canvas unsupported or `getContext` returns null: the arc layer draws nothing. The gauges and text still show every number.
- JavaScript off: the static HTML shows the true gauge, readout, verdict and instruments. Arcs and animation are absent.
- Hydration fails: after 5 s the inline script removes the `js` class, so the true static values show instead of a false zero.
- IntersectionObserver or ResizeObserver missing: gauges mark themselves live at target and arcs draw statically.
- Sample data: always labeled by the Sample_Note while `isSample` is true.

## Testing strategy

- Vitest + fast-check: `gauge.test.ts` (angle monotonic and endpoints; zone boundaries at 32.99, 33, 65.99, 66; spring settles within 400 steps for any target 0 to 100 starting from rest; readout always within 0 to 100), `lightning.test.ts` (65 points, endpoints unchanged, for any RNG every inner point has `y <= floorY` when `from.y <= floorY`, and no clamp when `from.y > floorY`).
- Vitest examples: `parse-report.test.ts` (fixture parses, 5 seasons, 4 observations each with source and citation, `null` yield preserved, error cases with field paths), `season-store.test.ts` (default 2026, `isSample`, unknown year throws, `surge`), `count-label.test.ts`.
- `npm run check` and `npm run build` in Docker.
- Browser verification in the Playwright Docker image (no package added): above-the-fold at 1280x720, needle sampling for overshoot, settle and tremble, hover replay and surge, shared-store check, the `js` class sequence (no jump), geometry of electrodes and labels, reduced motion, screenshots at 375, 768, 1280 and 1440.
- Contrast: computed from rendered pixels, including the chamber gradient and the pills.

## Owner decisions

| # | Question | Decision |
|---|---|---|
| 1 | Hero numbers show no citation this round | Accepted. The Sample_Note labels the data. Citations arrive in round 3 |
| 2 | Info icons for terms and source names | Accepted. None this round |
| 3 | Jump to zero on hydration | Resolved: static HTML keeps the true value, `html.js` CSS starts gauges at zero, `data-live` releases them. No jump |
| 4 | Electrodes above the Hub | Resolved: reference layout, no resizing. The clamp applies only when the Electrode is at or above the Hub |
| 5 | Hero spacing | Resolved: reference values (see Hero copy) |
| 6 | ".8 shorter" unit | Value units. Accepted |
| 7 | Readout during overshoot | Clamped to 0 to 100. Accepted |
| 8 | Replay start | From the zero position. Accepted |
| 9 | Touch hover | `pointerenter`, which a tap triggers. Accepted |
| 10 | Spring on 120 Hz | Fixed 1/60 s steps. Accepted |
| 11 | Fixture is untracked | Included in this round's commit, unedited. Accepted |
| 12 | Emoji in `risk.title` | Shown as supplied. Accepted |

Small additions beyond the owner's answers, for review (also: the head script skips the `js` class under reduced motion; in the one-column layout the electrode source caption uses `--ink-soft` because `--ink-faint` measured 4.35:1 on the lighter corner of the chamber gradient): the 5 s fallback that removes the `js` class if hydration fails (so a failure never shows a false zero), `client:load` for the Instruments (so all gauges leave the "not live" state together), and `text-transform: uppercase` on the eyebrow (steering rule for mono labels).

## Requirements traceability

| Requirement | Covered by |
|---|---|
| 1 | Tasks 1, 3, 25 |
| 2 | Task 7 |
| 3 | Task 8 |
| 4 | Tasks 6, 9, 10 |
| 5 | Task 20 |
| 6 | Tasks 11, 15 |
| 7 | Tasks 16, 22 |
| 8 | Tasks 4, 12 |
| 9 | Tasks 4, 13, 18, 22 |
| 10 | Task 14 |
| 11 | Task 15 |
| 12 | Tasks 5, 17, 22 |
| 13 | Task 19 |
| 14 | Tasks 15, 16, 20, 22 |
| 15 | Task 23 |
| 16 | Tasks 2, 4, 5, 7, 21 |
| 17 | Tasks 21, 24, 25, 26 |
