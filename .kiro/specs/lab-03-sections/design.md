# Design: Lab 03, Sections

## Overview

Five Vue islands fill the sections: `LabNotebook` (#why), `TestTubeChecklist` (#actions), three `Oscilloscope` (#history), `KnifeSwitchSubscribe` (Subscribe) and `SourceBoard` (#sources). Each reads the shared Store from round 2 and uses `computed` values, so a change of `store.year` redraws everything (round 4 depends on this). All data logic sits in small pure modules under `src/lib/` that are tested without a browser. Visual values are in `.kiro/steering/design-system.md` and `requirements.md`; this document records structure, formulas and decisions.

## Stack and hosting

| Concern | Choice |
|---|---|
| Framework | Astro 5, static output (unchanged) |
| Interactive UI | Vue 3 islands, `client:visible` (scopes with a 200 px root margin, see Scope hydration) |
| Styling | Tailwind v4 tokens from `tokens.css`. Instrument CSS in scoped `<style>` blocks. Selectors that start with `html.js` go in an unscoped `<style>` block |
| Hosting | Cloudflare Pages, static |
| Later | The pipeline writes the same shapes (`ReportFile`, `SourcesFile`). Only the fixture imports in `season-store.ts` change. The subscribe form gets a Pages Function in a later round; this round sends nothing |
| Tooling | Everything runs in Docker. No new dependency |

## File plan

```
src/data/report-types.ts                      (edit: add SourceStatus, SourcesFile)
src/lib/parse-report.ts                       (edit: parseSourcesFile, season year must be in history)
src/lib/parse-report.test.ts                  (edit)
src/lib/season-store.ts                       (edit: add store.sources)
src/lib/season-store.test.ts                  (edit)
src/lib/scope.ts + scope.test.ts              (new: average, percent, chip, bars, axis, formats)
src/lib/checklist.ts + checklist.test.ts      (new: saved ids, progress, safe storage)
src/lib/source-view.ts + source-view.test.ts  (new: cable and copy per source)
src/components/sections/LabNotebook.vue       (new)
src/components/sections/TestTubeChecklist.vue (new)
src/components/sections/Oscilloscope.vue      (new)
src/components/sections/KnifeSwitchSubscribe.vue (new)
src/components/sections/SourceBoard.vue       (new)
src/components/hero/Instrument.vue            (edit: pill margin-top .7rem)
src/pages/index.astro                         (edit: mount islands, drop placeholder class)
src/layouts/LabLayout.astro                   (edit: delete .placeholder rule)
docs/screenshots/lab-03-sections/             (new)
```

Untouched: `src/data/types.ts`, `src/lib/baseline*.ts`, `InfoTip.vue`, `HistoricalChart.vue`, both fixtures, rounds 1 and 2 components other than the two named edits.

## Architecture

```mermaid
flowchart TD
  SF[sources.sample.json] --> PS[parseSourcesFile]
  FX[seasons.sample.json] --> PR[parseReportFile]
  PS --> ST[season-store.ts]
  PR --> ST
  ST -- season.observations, year --> LN[LabNotebook]
  ST -- actions --> TT[TestTubeChecklist]
  ST -- history, year --> OS[Oscilloscope x3]
  ST -- sources --> SB[SourceBoard]
  KS[KnifeSwitchSubscribe] -. no network .-> X[(nothing sent)]
  TT --> CL[checklist.ts + localStorage ph-actions]
  OS --> SC[scope.ts]
  SB --> SV[source-view.ts]
```

## Contract, parser and store

- `report-types.ts` gets `SourceStatus` and `SourcesFile` exactly as in the brief.
- `parseSourcesFile(input)`: checks `_note` (non-empty string), `sources` (non-empty array), and for each source: `id` in `weather|market|news` and unique, non-empty `name`, `provides`, `endpoint`, `status` in `retrieved|unavailable`. It throws `ReportParseError` with the path, for example `sources[1].id: duplicate id "weather"`.
- `parseReportFile` gets one more check: every `seasons[i].year` must exist in `history.years`, with the path `seasons[i].year`. This guarantees the selected year always has a Bar. The sample fixture passes (2012, 2016, 2019, 2020, 2026 are all in 2012 to 2026).
- `season-store.ts` imports `sources.sample.json`, parses it and exposes `store.sources`. Adding it to the store keeps one place to read from, and the pipeline round replaces one import.

## Scope logic (`scope.ts`)

Pure functions, no Vue.

| Function | Rule |
|---|---|
| `averageExcluding(values, index)` | Mean of every entry except `index` that is not null. `null` when there is none, or when the mean is 0 |
| `percentVsAverage(value, avg)` | `Math.round((value - avg) / avg * 100) + 0` (the `+ 0` turns -0 into 0). `null` when either input is null |
| `chipFor(kind, value, avg)` | `value` null gives "Not published" (faint). Then `avg` null gives "No average yet" (faint). Then the percent: 0 gives "Right on average", negative "N% below average", positive "N% above average". Tone: price and yield are `bad` when percent < 0; rain is `bad` when abs(percent) > 15; otherwise `good` |
| `barHeights(values)` | `value / (max * 1.08) * 100`, clamped to 0 to 100, with `max` over non-null values. Null years give 0. All 0 when there is no non-null value or the max is 0 |
| `baselineHeight(avg, values)` | Same scale as the Bars: `avg / (max * 1.08) * 100`, clamped. `null` when no average |
| `axisLabels(years, selectedIndex)` | Per year: `label` (last two digits), `visible` (even index or the selected index), `selected` |
| `formatValue(kind, v)` | rain `6.7`, price `$4.15`, yield `188`. The unit is separate: "in", "/bu", "bu/ac" |
| `tooltipText(kind, year, value, selected)` | `{year}{ (selected)} · {formatted} {unit}`, or `{year} · not published` for null |
| `altText(kind, year, value, avg)` | `Rainfall 2026: 6.7 in, average 8.9 in`. "not published" when null. The average is left out when none |

The ".08" interpretation: the brief says "value over the series max times 1.08". Read literally as `value / max * 1.08` the tallest Bar would pass 100%, and the test requires 0 to 100. So the height is `value / (max * 1.08)`, which leaves the tallest Bar at about 92.6% and some headroom.

With the sample data in 2026 the Chip for all three Scopes is red ("24% below average", "7% below average", "1% below average"), computed from the Average of the other 14, 14 and 13 years.

## Oscilloscope.vue

- Props: `kind: 'rain' | 'price' | 'yield'`. Reads `store.history` and `store.year`. The selected index is `history.years.indexOf(store.year)`, which the parser guarantees exists.
- Markup: bezel, two screws, title, value row, Chip, screen (CH1 tag, Bars, Baseline with chip), axis. All values are `computed`.
- Bars: a flex row; each Bar is a `div` with `height` in percent and a class for selected. Null years render a `div` with height 0.
- Baseline: absolutely positioned line at `bottom: {baselineHeight}%`, dashed 2 px; the label chip sits at the right end, vertically centered on the line.
- Axis: flex row with the same gap as the Bars; each label is a flex-1 cell, hidden ones use `visibility: hidden` so cells keep their width.
- Tooltip: one `div` per Scope, `position: fixed`, positioned from the last pointer event. Placement follows the reference: `left = x + 14`, `top = y - 12`, so its top edge sits 12 px above the pointer and it hangs to the right of the pointer, with no `translateY(-100%)`. After it renders, if its right edge passes the viewport, it flips to `left = x - 14 - width`. Motion: hidden is `opacity: 0; transform: translateY(4px)`, shown is `opacity: 1; transform: translateY(0)`, with `transition: opacity .1s, transform .1s` (removed under Reduced_Motion). It stays in the DOM and toggles a class so the transition can run; `visibility` and `pointer-events: none` keep it inert while hidden. It hides on `pointerleave` of the screen. On touch (`pointerType === 'touch'`), a tap on a Bar shows it, and a document `pointerdown` outside any Bar hides it.
- Accessibility: the screen has `role="img"` and an `aria-label` from `altText`. Bars are inside it, so they are not exposed one by one. The tooltip is `aria-hidden`.
- The tooltip is per Scope, not one for the whole page. The three Scopes are separate islands, so a page-wide singleton would need another shared module. Only one tooltip can be visible at a time, because each hides on pointer leave and on any outside tap.

### Scope hydration and the grow animation

The Bars are drawn at full height in the static HTML, so the page is true without scripts. With scripts, they should start at zero and grow when 30% of the screen is visible, without a flash. This reuses the round 2 `js` class (absent under Reduced_Motion).

1. Scopes hydrate with `client:visible={{ rootMargin: '200px' }}`, so they are hydrated before they scroll into view.
2. Unscoped CSS:
   - `html.js .scope:not([data-grown]) .bar { transform: scaleY(0) }`
   - `html.js .scope:not([data-armed]) .bar { animation: reveal 0s linear 6s forwards }` with `@keyframes reveal { to { transform: none } }`. If a Scope is still not hydrated 6 s after load, the Bars show at full height instead of staying at zero.
   - `.scope[data-grown] .bar { animation: grow .6s cubic-bezier(.2,.8,.2,1) both }` with `@keyframes grow { from { transform: scaleY(0) } to { transform: scaleY(1) } }`. A keyframe animation is used instead of a transition so that arming never animates.
   - Bars use `transform-origin: bottom`.
3. On mount the component sets `data-armed`. An `IntersectionObserver` with threshold .3 sets `data-grown` the first time the screen is that visible, then disconnects.
4. Under Reduced_Motion or without scripts, `js` is absent, nothing hides the Bars, and `animation: none` applies in a reduced-motion media block.

The 5 s head script from round 2 is left as it is. It only watches gauges, because scopes are legitimately unhydrated while off screen.

## LabNotebook.vue

- Renders `store.season.observations` as `details` elements, keyed by year and index, so a new year remounts them and the first one is open. Without scripts the native `details` works.
- `open` is set on the first entry with `:open="i === 0"` only at mount. The user can open and close entries freely. They are not exclusive.
- Margin line: a `::before` on the Notebook at `left: 2.7rem`, 1 px, `rgba(251,113,133,.4)`. At 640 px and below it moves to 1.7 rem, padding-left 2.4 rem, label at left -2.3 rem.
- The clip is an inline SVG with ids from `useId()` so two instances never collide.
- Summary: `list-style: none` and `::-webkit-details-marker { display: none }`. The chevron rotates and turns lime with `details[open] > summary .chev`.
- Labels are "OBS " plus the zero-padded index. The badge letter comes from the source: weather W, market M, news N. Source tokens: `--src-weather`, `--src-market`, `--src-news` and their `-dim` variants.

## TestTubeChecklist.vue and `checklist.ts`

- `checklist.ts`:
  - `STORAGE_KEY = 'ph-actions'`.
  - `parseStored(raw, validIds)`: returns the saved ids that are in `validIds`, in list order. Returns `[]` for `null`, invalid JSON, a non-array, or non-string entries (entries that are not strings are dropped, the rest kept).
  - `toggle(ids, id)`, `progress(checked, total)` returning `{ done, total, percent }` (percent 0 when total is 0).
  - `loadChecked(validIds)` and `saveChecked(ids)` wrap `localStorage` in `try/catch` and never throw.
- Component state: `checked = ref<string[]>([])`. On `onMounted`, `checked.value = loadChecked(ids)`. So the server HTML and the first client render are both "nothing checked". Each toggle saves.
- `done` is computed from `checked` filtered by the current ids, so "N of M done" and the Progress_Tube cannot disagree with the list even if the list changes.
- Each card is `<label class="card">` with a real `<input type="checkbox">` positioned over the Tube with `opacity: 0`; the Tube is a sibling `span` styled from `input:checked + .tube`, and `input:focus-visible + .tube` draws the outline.
- The Progress_Tube liquid has the bubble layer as the first background layer and an animation of `background-position` moving 13 px per 1.1 s. Reduced motion removes the animation and the width and height transitions.
- Done cards: opacity .5 and `text-decoration: line-through` on the title.

## KnifeSwitchSubscribe.vue

- State: `thrown = ref(false)`, `ready = ref(false)` (set in `onMounted`), `email = ref('')`.
- The submit button has `:disabled="!ready"`, so before hydration a click cannot submit the form natively (which would send the email in a URL query without any script). The disabled look is not styled differently.
- `@submit.prevent`: the browser's own validation runs first for `required` and `type="email"`, so the handler runs only for a valid address. The handler sets `thrown = true` and does nothing else: no `fetch`, no storage.
- The lever: a `button` with the SVG inside. The handle group has `transform-box: view-box; transform-origin: 20px 40px; transform: rotate(-58deg)`. On `button:hover:not(.thrown)` it is `-40deg`. When `.thrown` it is `0deg`. Transition `.45s cubic-bezier(.5,1.9,.5,1)`.
- The spark is hidden by default. With `.thrown` it plays `flash .5s steps(2) 3` and ends hidden (`animation-fill-mode: forwards` with a final keyframe at opacity 0).
- Under Reduced_Motion: no transition, and the spark never shows. The handle jumps to 0 deg, and the glow, label and note carry the thrown state.
- The note sits in a `div aria-live="polite"` that exists from the start, with its text added after the switch is thrown.
- The two checkboxes are decorative inputs (checked, `accent-color: var(--lab)`) with proper labels. They change nothing in this round.

## SourceBoard.vue and `source-view.ts`

- `describeSource(source)` returns `{ kind, cableDashed, statusLabel, statusTone, unavailableCopy }`:
  - `kind` is the id: weather, market or news.
  - `cableDashed` is `status === 'unavailable'`.
  - `statusLabel` is "✓ Retrieved" or "✕ Unavailable"; `statusTone` is `teal` or `red`.
  - `unavailableCopy` is `We could not reach ${name}, so no ${kind} signal appears anywhere in this report. We never guess a value when a source fails.`
- The cable is a 26 px by 3 px element. Retrieved: solid source color with `box-shadow: 0 0 8px` of the same color. Unavailable: `repeating-linear-gradient(90deg, color 0 5px, transparent 5px 9px)`, opacity .6, no shadow.
- The `details` elements are closed by default (the brief gives no open state). The status is in the summary, so nothing important is hidden.

## Page wiring

`index.astro` keeps `SectionHead` and the counts from round 2 and adds, per section, the island with `client:visible` (scopes with the root margin). The `placeholder` class goes from all five sections and the `.placeholder` rule is deleted from `LabLayout.astro`. The Subscribe section keeps `aria-label="Subscribe"` and no id.

## Reduced motion

One `@media (prefers-reduced-motion: reduce)` block per component. Static results: Bars full, Tubes and Progress_Tube without transitions or bubbles, no spark, handle without transition, chevron without transition.

## Error handling strategy

- Invalid fixture data (bad source id, duplicate, bad status, a season year missing from the history): the parser throws with the field path, so the build fails loudly.
- A source that is `unavailable`: the Board draws it dashed with the plain-language copy, and names the kind of signal that is missing. No value is invented. (Today's fixture has all three retrieved, so the state is covered by a test and a runtime check in the browser.)
- A null history value (yield 2021): the Bar is empty, the tooltip says "not published", and the value is never counted in an Average. The selected year being null shows "n/a" and "Not published".
- No other year with a value: "No average yet", no Baseline.
- `localStorage` blocked or full: the Checklist works for the session.
- No JavaScript: static content shows. The Checklist tubes are unchecked and not saved. The Subscribe button is disabled. Notebook and Board `details` work natively.
- Failed hydration of a Scope: after 6 s the Bars show at full height.

## Testing strategy

- Vitest + fast-check on `scope.ts`: the average ignores the selected year and nulls; the axis always shows the selected year; Bar heights stay within 0 to 100 with nulls; "Right on average" exactly when the rounded percent is 0. Examples: the three 2026 Chips and labels from the real fixture.
- Vitest on `parse-report.ts`: sources fixture parses; bad id and duplicate id throw with paths; bad status; a season year missing from the history.
- Vitest on `source-view.ts`: for each kind, an unavailable source gives the dashed cable and the copy containing "no {kind} signal".
- Vitest on `checklist.ts`: count matches checked ids; unknown ids ignored; malformed storage gives `[]`; storage that throws does not throw.
- Vitest on the store: `store.sources` exposed.
- Browser (Playwright image, no package added):
  - Persistence: check two tubes, reload, same two checked, "2 of 4 done" and the Progress_Tube width match.
  - Knife switch: submit a valid email, handle at 0 deg, label "It's alive ✓", note shown, and the request log shows no new request. Invalid email keeps the switch at rest.
  - 2026 values: chips, labels, tooltips (yield 2021 "not published").
  - Reactivity: set `store.year` through the built store chunk (as in round 2) to 2019 and check the Notebook entries, Scope values, Chip and selected Bar change; then set an unavailable source on `store.sources` and check the dashed cable and the copy.
  - No horizontal scroll at 375, 768, 1280, 1440; reduced motion; contrast from rendered pixels; no network request other than the page and fonts.
  - Rounds 1 and 2 scripts rerun.

## Open questions (owner decisions)

| # | Question | Default used in this spec |
|---|---|---|
| 1 | Bar height "value over the series max times 1.08" | `value / (max * 1.08)`, so the tallest Bar is about 92.6% and never passes 100% |
| 2 | Baseline height | Same scale as the Bars |
| 3 | Where the sources live | In the store as `store.sources`, so every component reads from one place |
| 4 | A season year missing from the history | The parser throws (fail loudly) |
| 5 | Average equal to 0 | Treated as "no usable average" to avoid dividing by zero |
| 6 | Tooltip | One per Scope (the Scopes are separate islands). Reference placement (top edge at pointer y minus 12 px, no upward shift), flips left near the right edge, fades in over .1 s from 4 px lower. Owner confirmed the placement and motion |
| 7 | Subscribe button before hydration | Disabled, so a native form submit cannot send the email in a URL |
| 8 | Reduced motion on the spark | The spark does not show. The thrown state shows through the handle, glow, label and note |
| 9 | Scopes pre-hydration | Bars at zero with scripts on, hydrated 200 px before they appear, and shown at full height if not hydrated after 6 s |
| 10 | Source rows | Closed by default (the brief gives no open state) |
| 11 | Unavailable state | Covered by a unit test and a runtime check in the browser, not by the fixture |
| 12 | Round 2 is not committed yet | The working tree still holds all of round 2. It must be committed before this round starts, so each round keeps its own commit |

## Deviations and findings from verification

| # | Finding | What was done |
|---|---|---|
| 1 | The subscribe note in `--ink-faint` measured 4.37:1 on the lime-tinted corner of the panel gradient | Uses `--ink-soft` (6.4:1). Same approach as the round 2 electrode caption |
| 2 | Done cards at opacity .5, as specified, put the detail text and due tag at 2.8:1. The title is 4.5:1 | Kept as specified. Raising the done text to about opacity .7 would pass AA. Owner decision |
| 3 | The decorative OBS label (specified color, `aria-hidden`) is 3.25:1 at 375 px | Kept as specified. It repeats the entry order and carries no information |
| 4 | The round 1 footer "Methodology" summary is 33 px tall on touch | Not changed, it is a round 1 component. A padding increase would fix it |
| 5 | At 375 px the round 1 `SectionHead` wraps long titles into three lines next to the count | Not changed. Letting the count wrap under the title below about 480 px would fix it |
| 6 | `top: -20px` on the clip is measured from the padding edge, so it sits 19 px above the border box | Kept as specified |
| 7 | The thrown glow lost to the hover glow while the pointer rested on the button | Fixed: the thrown rule also covers `:hover` |
| 8 | The scope unit lost its leading space ("6.7in") | Fixed with an explicit space |
| 9 | The spark `steps(2)` timing would give a half-opacity step | Implemented as a hard on/off keyframe, 3 flashes of .5 s |
| 10 | The raised lever handle is taller than the 56-unit viewBox | The SVG has `overflow: visible`, so the grip rises about 4 px above the button |
| 11 | The bar class `empty` clashed by name with the select menu's `.empty` in the round 1 script | Renamed to `unpublished` |
| 12 | A Vue scoped rule `:global(html.js) .x` collapsed to a bare `html.js` in round 2 | The scope rules use an unscoped `<style>` block from the start |

## Requirements traceability

| Requirement | Covered by |
|---|---|
| 1 | Task 2 |
| 2 | Tasks 3, 4 |
| 3 | Tasks 17, 18 |
| 4, 5 | Task 8 |
| 6, 7, 8 | Tasks 9, 10, 11 |
| 9, 10, 11, 12 | Tasks 12, 13, 14 |
| 13, 14 | Task 15 |
| 15 | Task 16 |
| 16 | Tasks 4, 20 |
| 17 | Tasks 21, 22 |
| 18 | Task 17 |
| 19 | Tasks 3, 4, 5, 6, 7 |
| 20 | Tasks 19, 23, 24, 25 |
