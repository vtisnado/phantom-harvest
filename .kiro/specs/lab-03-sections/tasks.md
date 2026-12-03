# Implementation Plan: Lab 03, Sections

Tasks are grouped into waves. Tasks in one wave do not depend on each other and can run in any order, unless a task lists a dependency. A wave starts only after the previous wave is complete. Each task is small enough to review on its own.

All commands run in Docker (`docker compose run --rm app ...`). Nothing is installed on the host. Follow `.kiro/steering/git-workflow.md`: no commit until the owner approves the file list and message (task 25).

## Wave 1: Gate and baseline

- [x] 1. Confirm round 2 is committed, then baseline
  - Gate: `git log` must show a round 2 commit and `git status` must not list round 2 files. Cleared: the owner approved the round 2 commit, made as `0ceb5a5`
  - Record the `sha256` of both fixtures for the audit in task 24
  - Result: baseline green (check 0 errors, 55 tests, build ok). sha256 `sources.sample.json` 4602cc97...ff5d3, `seasons.sample.json` 953b3973...cdda3
  - Run `npm run check`, `npm test`, `npm run build` in Docker and record that they pass before any change
  - _Requirements: 1.3, 20.5_

## Wave 2: Contract, parsing and logic (depends on 1)

- [x] 2. Add `SourceStatus` and `SourcesFile` to `src/data/report-types.ts`
  - Exactly as in the brief, no change to existing types
  - _Requirements: 1.1, 1.2_
- [x] 3. Add `parseSourcesFile` and the season-year check to `parse-report.ts`, with tests (depends on 2)
  - Errors with field paths. Tests: fixture parses (3 sources in order), bad id, duplicate id, bad status, empty fields, a season year missing from the history
  - _Requirements: 2.1 to 2.4, 2.6, 19.5, 19.8_
- [x] 4. Expose `store.sources` in `season-store.ts`, with a test (depends on 3)
  - _Requirements: 2.5, 16.3_
- [x] 5. Create `src/lib/scope.ts` and `scope.test.ts`
  - Average, percent, chip, bar heights, baseline height, axis labels, formats, tooltip and alt text
  - fast-check properties: average ignores the selected year and nulls; axis always shows the selected year; heights within 0 to 100 with nulls; "Right on average" exactly when the rounded percent is 0
  - Examples from the real fixture: "24% below average", "7% below average", "1% below average", "avg 8.9", "avg $4.47", "avg 190"
  - _Requirements: 9.9 to 9.16, 10.6, 10.7, 11.3, 12.3, 12.4, 12.7, 19.1 to 19.4_
- [x] 6. Create `src/lib/checklist.ts` and `checklist.test.ts`
  - Stored ids parsing, toggle, progress, safe storage wrappers
  - Tests: count matches checked ids, unknown ids ignored, malformed data gives `[]`, throwing storage does not throw
  - _Requirements: 6.7, 8.1 to 8.5, 19.7_
- [x] 7. Create `src/lib/source-view.ts` and `source-view.test.ts`
  - Cable style, status label and tone, unavailable copy with its kind, for weather, market and news
  - _Requirements: 15.5, 15.7, 15.10, 19.6_

## Wave 3: Why and Actions (depends on 4, 6)

- [x] 8. Build `LabNotebook.vue`
  - Container, margin line, clip SVG with unique ids, `details` entries (first open), OBS label, source badge, chevron, body, narrow layout
  - _Requirements: 4.1 to 4.7, 5.1 to 5.11, 16.1_
- [x] 9. Build the `TestTubeChecklist.vue` header and Progress_Tube
  - Strip, message, "N of M done", tube, liquid with bubble layer
  - _Requirements: 6.1 to 6.7_
- [x] 10. Add the cards and test tubes to `TestTubeChecklist.vue` (depends on 9)
  - Grid, label cards, real checkbox over the tube, liquid, bubbles, done state, focus ring, reduced motion
  - _Requirements: 7.1 to 7.10_
- [x] 11. Add persistence to `TestTubeChecklist.vue` (depends on 10)
  - Load after mount, save on change, ignore unknown ids, work without storage
  - _Requirements: 8.1 to 8.5_

## Wave 4: History (depends on 5)

- [x] 12. Build the `Oscilloscope.vue` bezel, header and chip
  - Bezel, two screws, title, value or "n/a", unit, chip with tones, three variants, grid of three
  - _Requirements: 9.1 to 9.18_
- [x] 13. Add the screen, bars, baseline and axis to `Oscilloscope.vue` (depends on 12)
  - Screen layers, CH1 tag, bars with selected style and empty bars, baseline and chip, axis with hidden years
  - _Requirements: 10.1 to 10.9, 11.1 to 11.6_
- [x] 14. Add the tooltip, text alternative and grow animation to `Oscilloscope.vue` (depends on 13)
  - Pointer and touch tooltip with reference placement (top at pointer y minus 12 px), flip, .1 s fade and 4 px rise, `aria-label`, `data-armed` and `data-grown`, `html.js` rules, 6 s fallback, reduced motion
  - _Requirements: 10.10 to 10.12, 12.1 to 12.7, 16.2_

## Wave 5: Subscribe and Sources (depends on 4, 7)

- [x] 15. Build `KnifeSwitchSubscribe.vue`
  - Panel, text, form, email input, lever with SVG, throw, spark, label change, note in a live region, disabled before hydration, two checkboxes, reduced motion, no network
  - _Requirements: 13.1 to 13.7, 14.1 to 14.11_
- [x] 16. Build `SourceBoard.vue`
  - `details` per source, plug, status tag, chevron, dashed unavailable cable, retrieved body with code block, unavailable copy
  - _Requirements: 15.1 to 15.11, 16.3_

## Wave 6: Page wiring (depends on Waves 3, 4, 5)

- [x] 17. Wire the islands into `index.astro` and apply the small fix
  - Mount the five components with `client:visible` (scopes with a 200 px root margin), remove `placeholder` from all sections, delete the `.placeholder` rule from `LabLayout.astro`, set the `Instrument.vue` pill margin-top to .7 rem
  - _Requirements: 3.1 to 3.4, 3.6, 18.1_
- [x] 18. Confirm the no-JavaScript output
  - Built HTML contains the notebook entries, unchecked tubes, scope values, chips and baselines, the subscribe text with a disabled button, and the board rows
  - _Requirements: 3.5, 14.9_

## Wave 7: Verification (depends on Wave 6)

- [x] 19. Run `npm run check`, `npm test`, `npm run build` in Docker
  - Confirm no network request to a data API and no key in the bundle
  - Result: check 0 errors (35 files), 97 tests pass (55 before, 42 new), build ok. The endpoint strings of the sources fixture are in the bundle as display text only. There is no `fetch(` in the bundle and the browser saw only the site and Google Fonts
  - _Requirements: 19.1 to 19.8, 20.2_
- [x] 20. Browser verification in the Playwright Docker image
  - Persistence across reload, the three 2026 chips and baselines, yield 2021 empty bar and "not published", knife switch throw with no network request, invalid email keeps the switch at rest
  - Reactivity: set `store.year` to 2019 through the built store chunk and check Notebook, Scopes and Chips follow; set a source to unavailable and check the dashed cable and the copy for each kind
  - Result: 139 browser checks pass. Years 2019, 2012, 2020 and 2026 redraw the notebook, the selected bar, values, chips, axis and alt text. Weather, market and news each render the dashed cable and their own copy when set to unavailable. Tubes persist after a reload (2 of 4 done, progress 50%), unknown ids are ignored, malformed or blocked storage still works. The switch throws, sparks and shows the note, with zero network requests and nothing stored. The browser script lives in `/tmp/verify/sections.mjs`, not in the repo
  - _Requirements: 8.1 to 8.5, 9.9 to 9.15, 11.3, 12.4, 14.7, 14.8, 15.7, 15.10, 16.1 to 16.3_
- [x] 21. Reduced motion and contrast
  - Reduced motion: final states, no bubbles, no spark, bars full. Contrast from rendered pixels for notebook, checklist, scopes, chips, subscribe, board
  - Result: reduced motion passes. Contrast is at least 4.5:1 everywhere except two owner-specified cases: done-card detail and due tag (2.8:1, from the brief's opacity .5; the title is 4.5) and the decorative OBS label at 375 px (3.25:1, aria-hidden). The subscribe note measured 4.37:1 with `--ink-faint`, so it uses `--ink-soft` (6.4). See design.md, deviations
  - _Requirements: 17.1, 17.2_
- [x] 22. Layout and accessibility checks
  - No horizontal scroll at 375, 768, 1280, 1440. Focus rings. Hit areas of at least 40 px on touch. Keyboard: details, tubes, input, lever
  - Result: no horizontal scroll at the four widths. Notebook summaries, tube cards and the lever are at least 40 px on touch. Enter opens a notebook entry, Tab reaches a tube with a 2 px lime outline at offset 3 px, Space checks it. The round 1 footer "Methodology" summary is 33 px tall on touch; it is a round 1 component and was not changed
  - _Requirements: 17.3, 17.4, 17.5, 20.6_
- [x] 23. Screenshots of each section at 375, 768, 1280 and 1440 px in `docs/screenshots/lab-03-sections/`, and review them
  - _Requirements: 20.7_
- [x] 24. Regression and scope audit
  - Result: round 2 script 69 of 69 (its placeholder check now expects none). Round 1 script passes, and the mobile nav screenshot is byte-identical to the committed one. Protected files, both fixtures and `package.json` are unchanged. No info icons.
  - Rerun the round 1 and round 2 browser scripts. `git diff` shows only the files in this spec's file plan. Both fixtures and the protected files are unchanged. No info icons, no season selector, no extra copy
  - _Requirements: 1.2, 1.3, 17.6, 19.9, 20.1, 20.3, 20.4_
- [ ] 25. Propose one commit and wait for the owner's approval
  - Show the file list (`git status --short`) and the exact message. Commit only after approval. No push
  - _Requirements: 20.8_
