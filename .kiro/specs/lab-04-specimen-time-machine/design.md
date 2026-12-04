# Design: Lab 04, Specimen and Time Machine

## Overview

Two new pieces and a set of small hooks into the existing instruments.

- `SpecimenChamber.vue` fills the right-hand aside from 1150 px: a glass jar with a corn ear rendered by three.js, a scan beam and a pedestal. It is decorative (`aria-hidden`) and heavy, so it is hydrated only on wide screens and loads three.js and the 6.4 MB model only after it mounts.
- `TimeMachine.vue` is a radio group of seasons. Selecting a season calls one store function, `selectYear`, which sets the year, bumps a replay counter and surges the arcs. Every instrument already reads `store.year`; the counter adds the "replay" feel (needles swing again, bars regrow, the chamber glitches).

Visual values are in `.kiro/steering/design-system.md` and `requirements.md`. This document records structure, algorithms and decisions.

## Stack and hosting

| Concern | Choice |
|---|---|
| Framework | Astro 5, static output (unchanged) |
| Interactive UI | Vue 3 islands. `ReplayBanner` with `client:load`. `SpecimenChamber` and the aside `TimeMachine` with `client:media="(min-width: 1150px)"`. The hero `TimeMachine` with `client:media="(max-width: 1149.98px)"` |
| 3D | `three` 0.187, imported dynamically after mount. Types from `@types/three` (dev) so `astro check` passes |
| Styling | Tailwind v4 tokens. Component CSS in scoped `<style>` blocks. Selectors that start with `html.js` stay in unscoped blocks |
| Hosting | Cloudflare Pages, static. `corn.glb` is 6.4 MB, under the 25 MB file limit |
| Later | The pipeline round replaces the fixture imports in the store. Nothing here changes |
| Tooling | Everything runs in Docker. Nothing is installed on the host |

**Dependencies added.**

- `three` (runtime): renders the corn ear. It is only ever loaded through a dynamic import on screens of 1150 px and wider, so it does not enter the first-load bundle.
- `@types/three` (dev): three ships no TypeScript types. Without it, `astro check` fails on the dynamic imports.

The model file is a plain glTF 2.0 binary (no Draco, meshopt or KTX2): one mesh, two materials (a textured husk and a flat green one), one texture. The standard `GLTFLoader` is enough and no decoder files are needed.

## File plan

```
public/assets/corn.glb                         (add to the commit, unedited)
package.json, package-lock.json                (three, @types/three)
src/lib/replay.ts + replay.test.ts             (new: timestamp text, banner text, health factor, keyboard moves)
src/lib/season-store.ts + season-store.test.ts (edit: currentYear, isReplaying, replayToken, selectYear)
src/lib/parse-report.ts + parse-report.test.ts (edit: exactly one "now" season)
src/lib/use-needle.ts                          (edit: forced swing on replayToken)
src/components/hero/AnalogGauge.vue            (edit: pass the token)
src/components/hero/FusionChamber.vue          (edit: glitch)
src/components/hero/Hero.astro                 (edit: time machine slot, banner slot, spacing)
src/components/hero/ReplayBanner.vue           (new)
src/components/TimeMachine.vue                 (new)
src/components/specimen/SpecimenChamber.vue    (new)
src/components/sections/Oscilloscope.vue       (edit: regrow on replay)
src/components/sections/TestTubeChecklist.vue  (edit: replay state)
src/components/header/TopBar.vue               (edit: timestamp text)
src/layouts/LabLayout.astro                    (edit: named slot, no aria-hidden, header offset)
src/pages/index.astro                          (edit: fill the aside slot)
docs/screenshots/lab-04-specimen-time-machine/ (new)
```

Untouched: `src/data/types.ts`, `baseline*.ts`, `InfoTip.vue`, `HistoricalChart.vue`, both fixtures, the three round 1 items left for the polish round.

## Architecture

```mermaid
flowchart TD
  TM[TimeMachine x2: hero and aside] -- selectYear --> ST[season-store]
  BN[ReplayBanner: Back to now] -- selectYear currentYear --> ST
  ST -- year --> ALL[Notebook, Scopes, verdict, instruments, header]
  ST -- replayToken --> UN[use-needle: forced swing x3]
  ST -- replayToken --> OS[Oscilloscope x3: regrow]
  ST -- replayToken --> FC[FusionChamber: glitch]
  ST -- surgeUntil 1200ms --> AC[ArcCanvas]
  ST -- season.specimenHealth --> SP[SpecimenChamber: color lerp]
  ST -- isReplaying --> CK[Checklist dim + disabled]
  ST -- isReplaying --> BN
  SP --> TH[three, GLTFLoader, corn.glb: dynamic import after mount]
```

## Store additions

```ts
const currentYear = file.seasons.find((s) => s.tone === 'now')!.year;   // parser guarantees exactly one

export const store = reactive({
  year: currentYear,
  replayToken: 0,                                   // grows on every season change
  get currentYear() { return currentYear; },
  get isReplaying() { return this.year !== currentYear; },
  /* existing: season, history, actions, sources, updatedLabel, isSample, surgeUntil */
});

export function selectYear(year: number): void {
  if (year === store.year) return;                  // the active stop does nothing
  if (!file.seasons.some((s) => s.year === year)) throw new Error(`No season for year ${year}`);
  store.year = year;
  store.replayToken += 1;
  surge(1200);
}
```

`parseReportFile` gets one more check: exactly one season has `tone: 'now'`, reported with the path `seasons`. The sample fixture passes (2026).

The current year comes from the data, not from the literal 2026, so the real pipeline can move "now" without a code change.

## Pure helpers (`replay.ts`)

| Function | Rule |
|---|---|
| `timestampText(replaying, updatedLabel, asOf)` | `Replaying ${asOf}` when replaying, otherwise `Updated ${updatedLabel}` |
| `bannerText(label, asOf, isSample)` | `⏪ Replaying ${label} as of ${asOf}.` plus, when sample, ` Sample values for design review; the real build pulls them from Open-Meteo, USDA and GDELT.` |
| `healthFactor(health)` | `clamp(1 - health, 0, 1)`. 0 when health is 1 |
| `moveSelection(key, index, length)` | ArrowRight and ArrowDown give the next index, ArrowLeft and ArrowUp the previous one, both wrapping; Home gives 0; End gives `length - 1`. Any other key gives `null` |

## Replay pipeline

Selecting a Stop calls `selectYear`. Each consumer reacts on its own.

- **Gauges.** `use-needle.ts` gets a third argument, a ref to `store.replayToken`. A watcher on the token, when the gauge is live and has started, resets the state to `a = -90`, `vel = 0`, `settled = false`, shows 0 in the readout and restarts the loop. It runs after the existing value watcher, so when both fire in one tick the swing from zero wins. It runs even when the value did not change and even when the needle was moving. Under Reduced_Motion it only sets the angle and number to the target. A gauge that has not been seen yet (`started` false) keeps waiting and will swing to the new value at first sight. `AnalogGauge.vue` passes `toRef(store, 'replayToken')`. The readout color already follows the zone of the target value and has a .4 s transition.
- **Arcs.** `selectYear` calls `surge(1200)`.
- **Glitch.** `FusionChamber.vue` watches the token. It sets a `glitch` class off, waits one frame (`nextTick` then `requestAnimationFrame`) and sets it on, so the CSS animation restarts every time; `animationend` clears it. CSS: `animation: glitch .55s steps(2)` on the chamber, with the keyframes from the brief (the `filter` and `transform` apply to the whole chamber, canvas included). A reduced-motion block sets `animation: none`.
- **Scopes.** `Oscilloscope.vue` re-arms its grow observer on every token change: `grown` goes false (bars drop to zero under the `html.js` rule), a fresh `IntersectionObserver` with threshold .3 sets it true again, which restarts the grow animation. If the scope is on screen, the observer fires at once. If not, the bars grow when it is next 30% visible. Under Reduced_Motion the `js` class is absent, so nothing hides or animates the bars.
- **Header.** `TopBar.vue` computes its timestamp with `timestampText(store.isReplaying, store.updatedLabel, store.season.asOf)`. Both the Top_Bar and the Sub_Bar read it.
- **Replay banner.** `ReplayBanner.vue` renders a polite live region that is always in the DOM. Inside, the banner `div` shows only while `store.isReplaying`. "Back to now" calls `selectYear(store.currentYear)`.
- **Checklist.** `TestTubeChecklist.vue` computes `replaying = store.isReplaying`. While true it renders the note above the strip, adds a `replaying` class to the strip and the cards grid (opacity .38, `filter: grayscale(.6)`, `pointer-events: none`) and sets `disabled` on every checkbox. The `checked` array is untouched, so returning shows the same tubes. Under Reduced_Motion the existing no-transition rules apply.
- **Sections.** The verdict, instruments, notebook, scopes and counts already read the store (round 3). The section counts are built at build time for 2026 and every season has 4 observations, so they stay correct.

## Time machine (`TimeMachine.vue`)

- Props: `placement: 'hero' | 'aside'`. Reads `store.year` and the season list. The season list is the fixture's seasons in year order, exposed from the store as `store.seasonStops` (year, event, tone) so the component does not parse the fixture itself.
- Markup: a wrapper with the label block (eyebrow plus hint) and the track (`role="radiogroup"`, `aria-label="Season"`). Each Stop is `<button role="radio" :aria-checked :tabindex="active ? 0 : -1">` with the year and the event word. Its accessible name is its text, for example "2012 Drought".
- Tones map to tokens: `bad` `--red`, `good` `--teal`, `warn` `--amber`, `now` `--lab`. A CSS variable `--tone` set per Stop drives the event word, the active mix and the dot: `color-mix(in srgb, var(--tone) 15%, transparent)` for the background, 55% for the border, 30% for the glow.
- Keyboard: `keydown` on the track calls `moveSelection(key, activeIndex, length)` for ArrowRight, ArrowDown, ArrowLeft, ArrowUp, Home and End, and prevents the default scroll for those keys. A non-null result selects that Stop with `selectYear`, then moves focus to its button after the DOM updates. Click selects. Space and Enter on a focused Stop select it (native button behavior).
- Centering: a watcher on the active year scrolls the track with `track.scrollTo({ left: stop.offsetLeft - (track.clientWidth - stop.offsetWidth) / 2, behavior })`. This scrolls only the track, never the page. `behavior` is `'smooth'` unless Reduced_Motion.
- Placement: both instances are in the page. CSS shows the hero one below 1150 px and the aside one from 1150 px. The hidden one is `display: none`, so it is also out of the accessibility tree.
- Hydration: the hero instance is mounted with `client:media="(max-width: 1149.98px)"` and the aside instance with `client:media="(min-width: 1150px)"`, so each hydrates only where it is visible. If the window crosses the breakpoint, the other one hydrates then. Both render the same static HTML on the server, so nothing changes visually before hydration.

### Placement CSS

- Hero (`Hero.astro`): the instance sits in a wrapper with margin-top 1.3 rem and margin-bottom 1.1 rem, `display: none` from 1150 px. The stage that holds the banner slot and the chamber has margin-top 0 below 1150 px (the time machine's 1.1 rem is the gap) and 1.6 rem from 1150 px (the round 2 spacing).
- Aside: `placement="aside"` styles it as a column with gap .55 rem, margin-top 1.2 rem, centered text, with the Stops at minimum width 0 and padding .45 rem .55 rem .4 rem. The aside itself is already `display: none` below 1150 px.
- Five Stops at the aside padding are about 335 px wide, inside the 25 rem (400 px) column.

## Aside layout (`LabLayout.astro`)

- `<aside class="specimen"><slot name="specimen" /></aside>`, with `aria-hidden` removed.
- A sticky box sits at its natural spot until the page scrolls past it. That spot is below the header and the page's 2 rem top padding, so at scroll 0 the column would start about 113 px down and the time machine would fall below the fold on a 720 px screen. The aside therefore also gets `margin-top: calc(-1 * (var(--header-h) + 2rem))`, which pulls its box up to the top of the viewport. With the header padding below, the content then sits centered in the visible space under the header from the first paint.
- The Jar (400) plus pedestal (66 net) plus time machine (about 134) is about 600 px tall. In a 100vh box centered on the viewport, that would put the top of the Jar under the sticky header at a 720 px height. So the aside gets `box-sizing: border-box` and `padding-top: var(--header-h)`, with `--header-h` set to 81 px from 1200 px (single header bar) and 110 px from 1150 to 1199 px (header plus sub bar). The content then centers in the space under the header. At 1280 by 720, 639 px remain for about 600 px of content.
- The aside keeps `position: sticky; top: 0; height: 100vh`.

## SpecimenChamber.vue

### Structure

```
<div class="specimen-chamber" aria-hidden="true">   // 250px column, centered
  <div class="jar">                                 // 250 x 400, relative
    <div class="beam"/>                             // z 0
    <canvas class="gl"/>                            // z 1
    <div class="scan"><i class="trail"/></div>      // z 2
    <svg class="glass" ...>                         // z 3
    <p class="status">Loading specimen...</p>       // z 4
  </div>
  <svg class="pedestal" ...>
</div>
```

- All SVG geometry, gradients and the ruler follow the requirements verbatim. Gradient ids use `useId()` as a suffix (`glass-fill-${uid}`, `ped-body-${uid}`, `ped-glow-${uid}`).
- CSS animations: `beam` (opacity 1 to .6 to 1, 3.2 s ease-in-out infinite), `scan` (top 12% to 86%, 4.5 s ease-in-out alternate infinite), `ring` (opacity 1 to .45 to 1, 2.6 s ease-in-out infinite). A reduced-motion block removes the beam and ring animation and hides the scan line.
- The clip-path on the beam is applied after its blur, as in the brief, so the beam edges are crisp.

### three.js lifecycle

`onMounted` runs an async `start()` inside `try/catch`:

1. `const THREE = await import('three')` and `const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')`.
2. Renderer: `new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })`, `setPixelRatio(Math.min(devicePixelRatio, 2))`, `setSize(250, 400, false)`, `setClearColor(0x000000, 0)`.
3. Camera: `PerspectiveCamera(30, 250 / 400, .1, 100)` at (0,0,10.5), `lookAt(0,0,0)`.
4. Lights as in the table below.
5. `new GLTFLoader().loadAsync('/assets/corn.glb')`. On success: compute the bounding box, move the model so the box center is the origin, scale so the box height is 4.4, add it to a pivot group, add the group to the scene. Capture each unique material's color once in a `Map`. Apply the current health. Remove the status text. Render.
6. Loop (see below).

If any step throws (no WebGL, import error, 404, parse error), the status text becomes "Could not load the 3D specimen." and the component stops. The rest of the page is unaffected.

`onBeforeUnmount`: cancel the animation frame, remove the visibility listener, dispose geometries, materials and textures, dispose the renderer. A `disposed` flag stops a late load from touching a dead component.

### Lights

| Light | r128 value (reference) | Value used now |
|---|---|---|
| Ambient `0x8890ff` | .7 | `.7 * Math.PI` |
| Directional white at (3,5,6) | 1.3 | `1.3 * Math.PI` |
| Point `0x84cc16` at (-3,-1,5), distance 22 | 1.1 | `1.1 * Math.PI`, decay 1 |
| Point `0xa3e635` at (0,-4.2,1.5), distance 10 | 1.8 | `1.8 * Math.PI`, decay 1 |

Three r155 and later use physically based lighting by default and a different color pipeline, so the same numbers look dimmer. Multiplying by pi and setting `decay` to 1 restores the old falloff. The renderer keeps its default sRGB output. The target is a warm yellow ear, lit from the front, with a lime glow on the lower edge and left side. The first screenshot at 1440 px is compared with that description. Only if it clearly misses is something tuned (intensity, renderer `toneMapping` or `outputColorSpace`), and the change and reason are recorded in the task notes and in this document.

### Frame loop and health

- State: `t = 0`. A fixed-step accumulator at 1/60 s runs `t += .007`, `pivot.rotation.y = t`, `pivot.position.y = Math.sin(t) * 1.3 * .1` and renders once per frame after the steps.
- `requestAnimationFrame` drives the loop. It stops when `document.hidden` and restarts on `visibilitychange`. It stops on unmount.
- Health: a `watch` on `store.season.specimenHealth` calls `applyHealth(h)`, which sets `material.color.copy(original).lerp(new THREE.Color(0x7a5a2e), healthFactor(h))` for each stored material and, under Reduced_Motion, renders one frame. If the model is not loaded yet, the watcher only records the value and the load step applies it.
- The textured husk material has a white base color, so the lerp tints its texture toward brown (the color multiplies the texture). The flat green husk material moves directly toward brown.
- Reduced_Motion: no loop. One frame after load, one more after each health change.

## Error handling strategy

- 3D fails (no WebGL, import error, file missing or corrupt): the status text says so, nothing else changes. The time machine still works.
- `selectYear` with an unknown year throws. The time machine only offers known years.
- Season changes before the model loads: the health is applied on load.
- `localStorage` blocked: unrelated, the checklist keeps its round 3 behavior.
- A hidden tab: the render loop stops and restarts on return.
- A WebGL context loss after load: the last frame stays on the canvas. This is not handled further (decorative).
- No JavaScript: the static HTML has the aside slot, the time machines (as static radios at 2026) and the hero. The specimen is absent and nothing breaks.

## Testing strategy

- Vitest, no browser:
  - `replay.test.ts`: `timestampText` (fast-check: starts with "Updated " exactly when not replaying), `bannerText` with and without sample, `healthFactor` (fast-check: always 0 to 1, 0 at health 1, monotonic), `moveSelection` (ArrowRight, ArrowDown, ArrowLeft and ArrowUp with wrap, Home, End, other keys give null).
  - `season-store.test.ts`: `selectYear` changes the year, bumps the token once, surges, ignores the active year, throws for an unknown year, and a fast-check sequence of years ending in the current year gives a snapshot of derived values equal to the first-load snapshot.
  - `parse-report.test.ts`: zero and two `now` seasons rejected with the path.
- Browser (Playwright image, no package added, WebGL through SwiftShader):
  - 2012: gauge reads 92 in red; all three needles restart from zero; the chamber has the glitch animation; `surgeUntil` is about 1.2 s; the notebook shows 2012 text; the three scopes have the 2012 bar amber and regrow; the header says "Replaying Jul 15, 2012"; the banner shows with the exact text; the checklist is dimmed with disabled inputs; the specimen colors are browner.
  - "Back to now": the 2026 values are restored exactly and the checked tubes are intact.
  - Keyboard: arrows, Home, End, wrap, roving tabindex, focus follows.
  - At 375 and 768 px: no request for three, the loader, the specimen script or `corn.glb`; the time machine is in the hero; the aside is not rendered; no horizontal scroll.
  - At 1280 and 1440 px: the model loads and the status text goes; the Jar is not under the header at 1280 by 720.
  - Reduced motion: no glitch, no swing, no bar regrow, no specimen motion, values change at once.
  - Contrast from rendered pixels for the new text.
  - Rounds 1, 2 and 3 scripts rerun.

## Open questions (owner decisions)

| # | Question | Default used in this spec |
|---|---|---|
| 1 | "Now" and "Back to now" use 2026 in the brief | The current year comes from the season with `tone: 'now'` (2026 here), validated by the parser |
| 2 | Selecting the stop that is already active | Does nothing: no replay, no surge |
| 3 | Up and Down arrows | Added by the owner: Down is next and Up is previous, with the same wrapping as Right and Left, as in the ARIA radio group pattern |
| 4 | `@types/three` | Added as a dev dependency so `astro check` passes |
| 5 | The aside is centered in 100vh, so at 720 px high the Jar would sit under the sticky header | The aside gets a padding-top equal to the header height, so the content centers below the header |
| 6 | "Each frame: t increases by .007" runs twice as fast on 120 Hz | Fixed 1/60 s steps, as in round 2 |
| 7 | The whole specimen is `aria-hidden`, including the status text | Yes, as the brief asks. A failed 3D load is cosmetic |
| 8 | Lighting from r128 versus the current three | Intensities times pi, point decay 1, default sRGB output. Tune only if the screenshot clearly misses, and record it |
| 9 | The scope regrow when the scope is off screen | The bars grow when the scope is next 30% visible |
| 10 | Hero spacing below 1150 px | The time machine's 1.1 rem below replaces the 1.6 rem before the chamber |
| 11 | Which time machine hydrates | Owner decision: the hero instance with `client:media` for max-width 1149.98 px and the aside instance with `client:media` for min-width 1150 px. Each hydrates only where it is visible, and the other one hydrates if the window crosses the breakpoint |
| 12 | WebGL in the headless browser | Software rendering (SwiftShader). A slow render is acceptable for the check |

## Findings from verification

| # | Finding | What was done |
|---|---|---|
| 1 | A sticky box sits at its natural spot at scroll 0, which put the time machine below the fold at 1280 by 720 | The aside is pulled up with a negative top margin (see Aside layout). Requirement 2.6 added |
| 2 | The lighting from the brief (times pi, decay 1) matched the target look on the first render | No tuning. Nothing to record |
| 3 | The 6 px tone dot of the active stop sits close to the year digits in the narrow aside placement (padding .55 rem) | Kept as specified. The dot does not overlap the digits |
| 4 | The "Back to now" pill is 27 px tall, below a comfortable touch size | An invisible `::after` extends its hit area to 42.6 px. The look is unchanged |
| 5 | The track is centered on the active stop on first mount as well as on change | Instant on mount, smooth on change (not smooth under reduced motion). Needed so the 2026 stop is in view on a narrow screen |
| 6 | The specimen's markup is server-rendered, so it is in the HTML below 1150 px | It is hidden with the aside and its island is never hydrated, so no script, three.js or model is downloaded |
| 7 | `three`'s loader reads the model's embedded texture through a `blob:` URL | A local URL, not a network request. The verification scripts ignore `blob:` and `data:` |
| 8 | The class names `status` and `count` are used by several components | Scoped CSS keeps them apart. Verification selectors name their parent |
| 9 | The three round 1 polish items are unchanged: footer "Methodology" 33 px, `SectionHead` wrapping at 375 px, decorative OBS label contrast | Left for the polish round, as decided |

## Requirements traceability

| Requirement | Covered by |
|---|---|
| 1 | Tasks 3, 4 |
| 2 | Tasks 15, 19 |
| 3 | Tasks 2, 17, 19, 22 |
| 4, 5, 6, 7 | Task 16 |
| 8 | Task 17 |
| 9, 10 | Task 18 |
| 11 | Tasks 11, 12 |
| 12 | Tasks 14, 19 |
| 13 | Tasks 4, 6, 7, 8, 9, 21 |
| 14 | Task 13 |
| 15 | Task 10 |
| 16 | Tasks 3, 4, 5 |
| 17 | Tasks 1, 20 to 28 |
