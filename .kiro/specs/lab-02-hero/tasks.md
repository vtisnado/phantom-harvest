# Implementation Plan: Lab 02, Hero

Tasks are grouped into waves. Tasks in one wave do not depend on each other and can run in any order, unless a task lists a dependency. A wave starts only after the previous wave is complete. Each task is small enough to review on its own.

All commands run in Docker (`docker compose run --rm app ...`). Nothing is installed on the host. Follow `.kiro/steering/git-workflow.md`: no commit until the owner approves the file list and message (task 26).

## Wave 1: Baseline and dependency

- [x] 1. Baseline the repository
  - Confirm `git status` shows only the untracked fixture and `corn.glb`. Record the `sha256` of `src/fixtures/seasons.sample.json` in the task notes for the audit in task 25
  - Run `npm run check`, `npm test`, `npm run build` in Docker and record that they pass before any change
  - Result: all green (0 errors, 15 tests, build ok). Fixture sha256 `953b3973bca22a55938437470df3bddcaa20eb0def3f35972f4ff9d3b5ccdda3`
  - _Requirements: 1.3, 1.4_
- [x] 2. Add `fast-check` as a dev dependency, in Docker
  - `docker compose run --rm app npm install -D fast-check`
  - Record the reason: property-based tests for the gauge helpers and the bolt builder
  - Result: `fast-check` ^4.11.0 added to devDependencies. `npm audit` still reports the 11 dev-toolchain findings from round 1; not addressed
  - _Requirements: 16.1_

## Wave 2: Contract and pure logic (depends on 1, 2)

- [x] 3. Create `src/data/report-types.ts`
  - The brief's types exactly, importing `SourceId` from `./types`
  - _Requirements: 1.1, 1.2_
- [x] 4. Create `src/lib/gauge.ts` and `src/lib/gauge.test.ts`
  - `valueToAngle`, `valueToRadians`, `valueToZone`, `polar`, `arcPath`, zone arc ranges, tick list, `stepSpring`, `isSettled`, `readoutValue`
  - fast-check properties: angle monotonic, 0 to -90 and 100 to 90, zone boundaries, spring settles within 400 steps for any target 0 to 100, readout within 0 to 100
  - _Requirements: 8.2, 8.7, 9.1, 10.2, 16.2, 16.3, 16.4_
- [x] 5. Create `src/lib/lightning.ts` and `src/lib/lightning.test.ts`
  - `buildBolt` with injected RNG, 6 passes, halving displacement, random offset `(rng - .5) * d` per axis, clamp `y <= floorY` only when `from.y <= floorY`, endpoints unchanged
  - fast-check properties: 65 points, endpoints unchanged, no inner point below the floor for any RNG when `from.y <= floorY`, no clamp when `from.y > floorY`
  - _Requirements: 12.5, 12.6, 16.5_
- [x] 6. Create `src/lib/count-label.ts` and its test (depends on nothing else)
  - "N observations", "N actions", singular when N is 1
  - _Requirements: 4.6_

## Wave 3: Parser and store (depends on 3, 4)

- [x] 7. Create `src/lib/parse-report.ts` and `src/lib/parse-report.test.ts`
  - Validator with field paths in errors, zone equals computed zone, `null` history preserved
  - Tests: fixture parses to 5 seasons, each with exactly 4 observations that have a source and a citation; error cases for missing field, out-of-range score, wrong zone, bad source, empty citation, mismatched history length
  - _Requirements: 2.1 to 2.7, 16.6_
- [x] 8. Create `src/lib/season-store.ts` and `src/lib/season-store.test.ts` (depends on 7)
  - Reactive store, default 2026, `isSample`, `surgeUntil`, `surge()`, throws on unknown year
  - _Requirements: 3.1 to 3.8_

## Wave 4: Replace round 1 placeholders (depends on 6, 8)

- [x] 9. Read the header timestamp from the store
  - `TopBar.vue` renders "Updated " plus `store.updatedLabel` in the Top_Bar and the Sub_Bar. Remove the `updated` prop from `TopBar.vue` and `LabLayout.astro`
  - Confirm the rendered text is unchanged
  - _Requirements: 4.1_
- [x] 10. Drive section counts from the store
  - Remove the PLACEHOLDER timestamp and counts from `shell-content.ts`, add `sourceCount = 3`, build counts in `index.astro` with `countLabel` and the history years
  - _Requirements: 4.2 to 4.5, 4.7_

## Wave 5: Shared building blocks (depends on 4)

- [x] 11. Create `NeckBolt.vue` and use it in `LabNav.vue`
  - Props: `angle`. Position by passed style. Re-capture the mobile nav screenshot and confirm no visible change
  - _Requirements: 6.4_
- [x] 12. Create `AnalogGauge.vue`, static geometry
  - SVG, zone arcs, ticks, optional labels, needle group, hub, center dot, `aria-label` with value and zone in words. Needle at the target angle (server render). Wrapper with `data-gauge`, SVG with optional `data-hub`
  - Scoped `html.js` rules: needle at -90 deg and readout number hidden until `data-live`
  - _Requirements: 8.1 to 8.8_
- [x] 13. Create `use-needle.ts` and wire it into `AnalogGauge.vue` (depends on 12)
  - Fixed-step spring, 40% visibility start, tremble when settled, pause off screen, `replay()` only when settled, Reduced_Motion path, zero and `live` set in one update on mount
  - Add the inline `js` class script to `LabLayout.astro` (skipped under Reduced_Motion), with the 5 s fallback that removes `js` if a gauge never goes live
  - _Requirements: 9.1 to 9.4, 9.8 to 9.14_
- [x] 14. Add the readout to `AnalogGauge.vue` (depends on 13)
  - Space Grotesk 2.2 rem number, "/ 100", zone color with .4 s transition, count along with the needle, clamped, exact when settled, hidden from assistive tech with a static text alternative
  - _Requirements: 10.1 to 10.5_

## Wave 6: Fusion chamber (depends on 11, 14)

- [x] 15. Create `FusionChamber.vue` layout
  - Container grid with `align-items: center`, background, border, shadow, two neck bolts, three columns, verdict column (h2, paragraph, `ZonePill`) with the reference spacing, single column below 860 px (gap 1.25 rem, padding-top 2 rem). Create `ZonePill.vue` here
  - _Requirements: 6.1 to 6.3, 6.5, 11.1 to 11.4, 14.1_
- [x] 16. Add the input electrodes column (depends on 15)
  - "INPUTS" caption, flex column with gap 1.2 rem (not resized), three rows with gap .75 rem, names and sources, electrodes right of labels with glow and the 50% pulse keyframe, delays 0, .6 s, 1.2 s. Row of three cells below 860 px (`space-between`, gap .5 rem, cell gap .45 rem), caption hidden
  - _Requirements: 7.1 to 7.7, 14.2_
- [x] 17. Create `ArcCanvas.vue` (depends on 5, 16)
  - Canvas sizing with DPR cap, `ResizeObserver`, visibility pause, 85 ms loop, skip probability, `buildBolt`, glow and core strokes, surge mode, Reduced_Motion static lines, `aria-hidden`
  - _Requirements: 12.1 to 12.11_
- [x] 18. Connect the main gauge hover to the store (depends on 13, 17)
  - `pointerenter` on the whole main gauge wrapper (SVG plus readout): if `replay()` ran, call `surge(900)`
  - _Requirements: 9.5 to 9.7_

## Wave 7: Instruments and hero page (depends on 13)

- [x] 19. Create `Instrument.vue`
  - Flex card, 130 px gauge without labels, tag, h3 row with the rain icon, value with small unit, `ZonePill` by zone, hover replay and surge, static drops under Reduced_Motion
  - _Requirements: 13.1 to 13.9_
- [x] 20. Create `Hero.astro` and mount it in `index.astro` (depends on 15, 18, 19)
  - Eyebrow, h1 with stitched "risk", lead paragraph, Sample_Note while `isSample`, all with the reference spacing, chamber island, two instrument islands (`client:load`) in the grid (one column below 640 px), remove `placeholder` from `#overview` only
  - _Requirements: 5.1 to 5.7, 13.1_

## Wave 8: Verification (depends on Wave 7)

- [x] 21. Run `npm run check`, `npm test`, `npm run build` in Docker
  - Confirm no network request to a data API and no key in the bundle
  - Result: check 0 errors (29 files), 55 tests pass (15 before), build ok. No data-API string or key in `dist`
  - _Requirements: 16.6, 17.2_
- [x] 22. Browser verification in the Playwright Docker image
  - 1280x720: gauge, number and verdict visible without scrolling
  - Needle sampled over time: overshoot, settle, tremble. Hover on a settled gauge replays the swing and raises `surgeUntil`; hover while swinging does nothing
  - `js` class sequence: with scripts the needle is at zero before and after mount with no jump, without scripts the true value shows
  - Shared store: import the store chunk URL from the page and confirm an Instrument hover changes `surgeUntil`
  - Geometry: every label's right edge left of its Electrode, and the Electrode and Hub positions recorded (News about 32 px below the Hub at 1280), at 375, 768, 1150, 1280, 1440. Arcs of Electrodes at or above the Hub never dip below it
  - No horizontal scroll at 375, 768, 1280, 1440
  - Result: 69 checks pass. At 1280x720 gauge bottom 472, readout 511, pill 506. Needle: starts at zero with no jump, overshoots to 50.2 deg against an 18 deg target, settles, trembles within 17.6 to 18.4 deg. Hover replay and surge work; hover while swinging is ignored. Instrument hover raised `surgeUntil` as seen through the built store chunk, and the chamber drew 12 polylines (surge). 556 bolts from electrodes at or above the hub: 0 below the hub. News electrode sits 32 px below the hub at 1280 and 1440, 46 px at 1150. Arcs come no closer than 20 px to the label edge. The browser script lives in `/tmp/verify/hero.mjs`, not in the repo
  - _Requirements: 7.7, 9.3, 9.5 to 9.7, 12.9, 14.3, 14.4_
- [x] 23. Reduced motion pass and contrast check
  - Emulate Reduced_Motion: final states, static arcs, no pulse, no drops, no hover replay
  - Contrast from rendered pixels for readout, verdict text, pills, tags, Sample_Note and the electrode captions
  - Result: every text at least 4.5:1 at 1280, 768 and 375 px (lowest: electrode source 5.05 at 1280). At 375 and 768 the electrode source caption measured 4.35 on the lighter gradient corner, so it uses `--ink-soft` in the one-column layout (6.49 and 6.74). Reduced motion: the `js` class is not added, true values show from the first paint, no tremble, straight 2-point arcs, no hover effect
  - _Requirements: 9.10, 12.10, 13.9, 15.1, 15.2_
- [x] 24. Save screenshots at 375, 768, 1280 and 1440 px to `docs/screenshots/lab-02-hero/` and review them
  - _Requirements: 17.6_
- [x] 25. Scope audit
  - Result: clean. Changed files are the 5 round 1 files named in the file plan plus `package.json` and `package-lock.json`. Protected files and the fixture are unchanged. Round 1 mobile nav screenshot is byte-identical to the committed one
  - `git diff` shows only the files in this spec's file plan. The fixture `sha256` equals the task 1 record. `types.ts`, `baseline.ts`, `baseline.test.ts`, `InfoTip.vue`, `HistoricalChart.vue` are unchanged. No season selector, no extra copy, no rejected direction. Round 1 mobile nav unchanged
  - _Requirements: 1.3, 1.4, 17.1, 17.3, 17.4_
- [ ] 26. Propose one commit and wait for the owner's approval
  - Show the file list (`git status --short`) and the exact message. Commit only after approval. No push
  - _Requirements: 17.7_
