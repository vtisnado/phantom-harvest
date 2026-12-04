# Implementation Plan: Lab 04, Specimen and Time Machine

Tasks are grouped into waves. Tasks in one wave do not depend on each other and can run in any order, unless a task lists a dependency. A wave starts only after the previous wave is complete. Each task is small enough to review on its own.

All commands run in Docker (`docker compose run --rm app ...`). Nothing is installed on the host. Follow `.kiro/steering/git-workflow.md`: no commit until the owner approves the file list and message (task 28).

## Wave 1: Gate, baseline and dependencies

- [x] 1. Confirm the baseline
  - Gate: `git log` shows round 3 as `5338280` and `git status` lists only `public/assets/corn.glb` as untracked
  - Record the `sha256` of both fixtures and of `corn.glb`, for the audit in task 27
  - Result: baseline green (check 0 errors, 97 tests, build ok). `seasons.sample.json` 953b3973...cdda3, `sources.sample.json` 4602cc97...ff5d3, `corn.glb` 1279b5f4...6ee
  - Run `npm run check`, `npm test`, `npm run build` in Docker and record that they pass before any change
  - _Requirements: 1.8, 17.4_
- [x] 2. Add `three` and `@types/three` in Docker
  - `docker compose run --rm app npm install three` and `npm install -D @types/three`
  - Record the reasons: `three` renders the corn ear and is only loaded through a dynamic import; `@types/three` keeps `astro check` passing
  - Result: `three` ^0.187.0 and `@types/three` ^0.187.0 installed in Docker. `npm audit` still reports the same 11 dev-toolchain findings; not addressed
  - _Requirements: 3.1, 3.5_

## Wave 2: Parser, store and pure logic (depends on 1)

- [x] 3. Parser: exactly one `now` season, with tests
  - Throw with the field path for zero or two `now` seasons. The sample fixture still parses
  - _Requirements: 1.1, 16.5_
- [x] 4. Store: `currentYear`, `isReplaying`, `replayToken`, `selectYear`, with tests (depends on 3)
  - `selectYear` changes the year, bumps the token once, calls `surge(1200)`, ignores the active year, throws for an unknown year. Add `seasonStops` for the time machine
  - fast-check: any sequence of years ending in the current year gives derived values equal to the first-load snapshot
  - Result: 121 tests pass (97 before, 24 new: 13 replay helpers, 8 store, 3 parser)
  - _Requirements: 1.2 to 1.7, 13.1, 13.4, 16.1, 16.6_
- [x] 5. Create `src/lib/replay.ts` and `replay.test.ts`
  - `timestampText`, `bannerText`, `healthFactor`, `moveSelection`
  - fast-check: timestamp starts with "Updated " exactly when not replaying; health factor within 0 to 1 and 0 at health 1. Unit: the four arrows with wrap, Home, End
  - _Requirements: 9.4, 13.9, 13.10, 14.3, 14.4, 16.2, 16.3, 16.4_

## Wave 3: Replay hooks in existing instruments (depends on 4)

- [x] 6. Forced needle swing on the replay token
  - `use-needle.ts` takes the token. A change resets the needle to zero and swings, even when moving and even when the value is unchanged. Wire it from `AnalogGauge.vue`. Reduced motion: values at once
  - _Requirements: 13.2, 13.3, 13.12_
- [x] 7. Scope bars regrow on every season change
  - Re-arm the observer in `Oscilloscope.vue` on a token change. Selected year amber (already). Reduced motion: no regrow
  - _Requirements: 13.6, 13.7, 13.12_
- [x] 8. Chamber glitch
  - `FusionChamber.vue` class toggled off, one frame, on; `.55s steps(2)` with the five keyframes; cleared on `animationend`; none under reduced motion
  - _Requirements: 13.5, 13.12_
- [x] 9. Header timestamp
  - `TopBar.vue` shows `timestampText(...)` in the Top_Bar and the Sub_Bar
  - _Requirements: 13.9, 13.10_
- [x] 10. Checklist replay state
  - Note above the strip, strip and cards dimmed (opacity .38, grayscale .6, no pointer events), checkboxes disabled, checked state kept
  - _Requirements: 15.1 to 15.5_

## Wave 4: Time machine and banner (depends on 4, 5)

- [x] 11. Build `TimeMachine.vue`: structure, stops and styles
  - Label and hint, radiogroup track, one radio Stop per season in year order, tone colors, active style with dot, hover, aside placement styles
  - _Requirements: 11.1 to 11.8, 11.14, 12.3_
- [x] 12. Add keyboard and centering to `TimeMachine.vue` (depends on 11)
  - Roving tabindex, the four arrows with wrap (Right and Down next, Left and Up previous), Home, End, focus follows selection, track centering without page scroll, smooth unless reduced motion
  - _Requirements: 11.9 to 11.13_
- [x] 13. Build `ReplayBanner.vue`
  - Always-present polite live region, banner only while replaying, exact text with the sample suffix, "Back to now"
  - _Requirements: 14.1 to 14.7_
- [x] 14. Place the time machine and banner in `Hero.astro` (depends on 11, 13)
  - Hero instance mounted with `client:media="(max-width: 1149.98px)"`, with 1.3 rem and 1.1 rem margins below 1150 px, hidden from 1150 px. The stage keeps 1.6 rem from 1150 px and 0 below. Banner inside the stage above the chamber
  - _Requirements: 12.1, 12.2, 12.4, 12.5, 14.1_

## Wave 5: Aside and specimen (depends on 2, 5)

- [x] 15. `LabLayout.astro`: named slot, no `aria-hidden`, header offset
  - `<slot name="specimen" />`, remove `aria-hidden` from the aside, padding-top equal to the header height from 1150 px (110 px to 1199 px, 81 px from 1200 px)
  - _Requirements: 2.1 to 2.5_
- [x] 16. Build the static layers of `SpecimenChamber.vue`
  - Jar, glass SVG, beam, scan line with trail, pedestal SVG, status text, unique gradient ids, animations, reduced motion, `aria-hidden`
  - _Requirements: 4.1 to 4.4, 5.1 to 5.7, 6.1 to 6.7, 7.1 to 7.8, 2.3_
- [x] 17. Add the 3D scene to `SpecimenChamber.vue` (depends on 2, 16)
  - Dynamic imports after mount, renderer, camera, lights (times pi, decay 1), load `corn.glb`, center and scale to height 4.4, pivot group
  - _Requirements: 3.3, 8.1 to 8.6_
- [x] 18. Add the loop, health and failure handling to `SpecimenChamber.vue` (depends on 5, 17)
  - Fixed-step loop, bob and rotation, stop on hidden and unmount, health color lerp with original colors stored once, apply on load, reduced motion single render, status text and failure message, disposal
  - _Requirements: 9.1 to 9.7, 10.1 to 10.3_
- [x] 19. Fill the aside in `index.astro` (depends on 14, 15, 18)
  - `SpecimenChamber` with `client:media="(min-width: 1150px)"`, then the aside `TimeMachine` with `client:media="(min-width: 1150px)"`
  - _Requirements: 2.1, 3.2, 12.1, 12.5_

## Wave 6: Verification (depends on Wave 5)

- [x] 20. Run `npm run check`, `npm test`, `npm run build` in Docker
  - Confirm no data API request and no key in the bundle, and that `three` is in its own chunk
  - Result: check 0 errors (37 files), 121 tests, build ok. `three` is its own 753 kB chunk (193 kB gzip), the loader is a separate 48 kB chunk, and the specimen component is 8 kB. All three `fetch(` calls are inside the three chunk. Data-API strings appear only as display text of the sources board
  - _Requirements: 16.1 to 16.6, 17.2_
- [x] 21. Browser verification of replay
  - Result: 126 browser checks pass. 2012: gauge reads 92 in red, the three needles settle at 75.6, 81 and 68.4 degrees, glitch plays once per change (counted 3 for 3 changes), arcs surge about 1.2 s with 12 polylines per frame, notebook and scopes show 2012 with the first bar amber, header reads "Replaying Jul 15, 2012", banner text is exact, checklist is dimmed with disabled inputs and the two checked tubes kept. Replaying while a swing is still running restarts all needles from zero, and a token bump with an unchanged value does too. "Back to now" gives a DOM snapshot identical to first load, checked tubes included. Keyboard: Right, Down, Left, Up with wrap, Home, End, roving tabindex, focus follows, no page scroll. The browser script lives in `/tmp/verify/r4.mjs`, not in the repo
  - 2012: gauge 92 in red, all needles restart, glitch, arcs surge, notebook and scopes show 2012, header "Replaying Jul 15, 2012", banner text, checklist dimmed with disabled inputs, specimen browner. "Back to now" restores 2026 and the checked tubes. Keyboard behavior
  - _Requirements: 11.9 to 11.13, 13.1 to 13.10, 14.1 to 14.7, 15.1 to 15.5_
- [x] 22. Browser verification of loading and layout
  - Result: at 375 and 768 px nothing for three, the loader, the specimen script or `corn.glb` is requested, the time machine sits in the hero with 20.8 px above and 17.6 px below, the aside is hidden and its island is not hydrated, and there is no horizontal scroll, also while replaying. Crossing 1150 px upward loads the specimen and its model and the aside time machine takes over with the same season. At 1280 by 720 the jar starts at 103 px and the time machine ends at 699 px, so everything is visible at scroll 0. Also fits at 1150 by 800 and 1199 by 800
  - Below 1150 px: no request for three, the loader, the specimen script or `corn.glb`; time machine in the hero; aside not rendered; no horizontal scroll at 375 and 768. At 1280 and 1440: model loads, status text gone, Jar not under the header at 1280 by 720
  - _Requirements: 2.5, 3.4, 4.3, 12.2, 12.3, 17.5_
- [x] 23. WebGL render and lighting check at 1440 px
  - Result: the first render already matches the target (warm yellow ear, green husk, lime glow on the lower edge and left side, not washed out, not dark). No tuning was needed. Lights use intensities times pi, point decay 1, default sRGB output. The model browns as health drops (mean brightness 0.181 for 2012, 0.238 for 2020, 0.358 for 2026, 0.394 for 2016)
  - Software WebGL. Compare the screenshot with the target look (warm yellow ear, front light, lime glow on the lower edge and left side). Tune only if it clearly misses, and record every change and the reason
  - _Requirements: 8.5 to 8.7, 9.3_
- [x] 24. Reduced motion, contrast and accessibility
  - Result: reduced motion passes (no `js` class, needles jump to the 2012 values, no glitch, bars unchanged, jar identical across two frames 0.9 s apart, re-rendered when the health changed, beam and ring still, scan line hidden). Contrast is at least 4.5:1 for every new text at 1440 and 375 px (lowest: bad event word 5.50, specimen status text 4.73). Every stop is 53 px tall, the "Back to now" pill has a 42.6 px target, and a stop reached by keyboard has a 2 px lime ring
  - Reduced motion: no glitch, swing, regrow, rotation, bob, pulse or scan line; one render per health change. Contrast from rendered pixels for the time machine, banner and checklist note. Focus rings, hit areas, aside not `aria-hidden`
  - _Requirements: 6.7, 7.7, 9.6, 13.12, 2.2_
- [x] 25. Screenshots in `docs/screenshots/lab-04-specimen-time-machine/`
  - 375, 768, 1280 and 1440 px for 2026 and for 2012, plus the specimen loaded at 1440 px. Review them
  - Result: 12 images saved: the 2026 and 2012 views at the four widths, `specimen-1440.png`, `specimen-2012-1440.png` (browned), `time-machine-2012-1440.png` and `checklist-2012-1280.png`
  - _Requirements: 17.6_
- [x] 26. Regression: rerun the round 1, 2 and 3 browser scripts
  - Result: round 1 script passes (12 of 12 widths without horizontal scroll, mobile nav screenshot byte-identical to the committed one), round 2 script 69 of 69, round 3 script 139 of 139
  - _Requirements: 17.5_
- [x] 27. Scope audit
  - Result: clean. Changed files are the ones in the file plan, plus `corn.glb`. Protected files and both fixtures are unchanged, `corn.glb` checksum unchanged, no info icons, `package.json` gained only `three` and `@types/three`
  - `git status` shows only the files in this spec's file plan plus `corn.glb`. Protected files and both fixtures unchanged. `corn.glb` checksum unchanged. No info icons, no extra copy
  - _Requirements: 1.8, 17.1, 17.3, 17.4_
- [ ] 28. Propose one commit and wait for the owner's approval
  - Show the file list (`git status --short`) and the exact message. Include `public/assets/corn.glb`. Commit only after approval. No push
  - _Requirements: 17.7_
