# Implementation Plan: Lab 01, Shell

Tasks are grouped into waves. Tasks in one wave do not depend on each other and can run in any order, unless a task lists a dependency. A wave starts only after the previous wave is complete. Each task is small enough to review on its own.

All commands run in Docker (`docker compose run --rm app ...`). Nothing is installed on the host.

## Wave 1: Foundation

- [x] 1. Create `.kiro/steering/design-system.md` as an exact copy of the owner's text
  - Created before planning. Owner to confirm it matches the brief byte for byte
  - _Requirements: 1.1, 1.2, 1.3_
- [x] 2. Baseline the existing scaffold in Docker
  - `docker compose run --rm app npm install`, then `npm run check`, `npm test`, `npm run build`
  - Record the result and any failure that already exists in the untouched files
  - Record `sha256` of the protected files (`types.ts`, `baseline.ts`, `baseline.test.ts`, `InfoTip.vue`, `HistoricalChart.vue`, `product-principles.md`, `.kiro/specs/ui-prototype/*`, `prototype/*`) in the task notes, for the audit in task 26
  - Add no dependency unless a later task proves it is needed, and record the reason if so
  - Result: install ok, check 0 errors, 6 tests pass, build ok. `npm audit` reports 11 vulnerabilities in the dev toolchain; not addressed (out of scope). No dependency added this round. Checksums were recorded for the task 26 audit; the baseline file was deleted afterwards because it goes stale in round 2
  - _Requirements: 2.1, 2.2, 2.3, 12.6_

## Wave 2: Theme and logic (depends on 1, 2)

- [x] 3. Create `src/styles/tokens.css`
  - `:root` with every token in the steering table, then `@theme inline` mapping them to Tailwind names and the three font stacks
  - _Requirements: 2.4, 2.7_
- [x] 4. Replace `src/styles/global.css` (depends on 3)
  - `@import "tailwindcss"; @import "./tokens.css";`, body uses `--bg` and `--ink`, Inter body, Space Grotesk headings, explicit `font-family` on form controls, remove the stone theme
  - _Requirements: 2.5, 2.7, 2.8_
- [x] 5. Create `src/data/shell-content.ts`
  - Crops, zones (with keywords and status), nav links, section head metadata, placeholder timestamp constant under a `PLACEHOLDER` comment
  - _Requirements: 4.2 to 4.5, 6.4 to 6.6, 6.18, 8.2_
- [x] 6. Create `src/lib/filter-options.ts` and its Vitest test
  - Cases: empty query, case-insensitive, multi-term, keyword match, no match
  - _Requirements: 6.8, 6.9_
- [x] 7. Create `src/lib/active-section.ts` and its Vitest test
  - Cases: no entries, one entry, several entries, fallback to current
  - _Requirements: 7.3_

## Wave 3: Static building blocks (depends on 3, 4)

- [x] 8. Create `GhostMark.astro`
  - Tile, exact SVG paths, 56 px and 40 px sizes, float and blink keyframes, reduced-motion final state
  - _Requirements: 5.4, 5.5, 5.8, 11.1_
- [x] 9. Create `StitchDivider.astro`
  - Dashed rule, two slanted stitches, `2.5rem 0` margin, `aria-hidden`
  - _Requirements: 4.7, 4.8_
- [x] 10. Create `SectionHead.astro`
  - Four inline icon paths, eyebrow, h2, count, drop shadow on the icon, decorative parts hidden from assistive tech
  - _Requirements: 4.6, 4.10_
- [x] 11. Create `Footer.astro`
  - Disclaimer, three links, methodology `<details>`, mono credit line. Exact text from the brief
  - _Requirements: 10.1 to 10.6_

## Wave 4: Page shell (depends on 4, 9, 10)

- [x] 12. Create `LabLayout.astro`
  - Font links, fog layer, vignette layer, header slot, `.page` grid with the 1150 px aside, `scroll-margin-top: 8.5rem`, `placeholder` min-height rule, footer slot
  - _Requirements: 2.6, 3.2 to 3.8_
- [x] 13. Create `src/pages/index.astro` (depends on 12)
  - Six sections in order with heads and dividers, empty bodies, `#overview` and subscribe without heads, `.placeholder` class
  - _Requirements: 3.1, 4.1 to 4.5, 4.9_

## Wave 5: Header (depends on 5, 6, 7, 8, 12)

- [x] 14. Build `LabSelect.vue`, static look
  - Button (two-line key and value, chevron SVG, hover border), menu surface, search input, item rows with status pills, empty state. No behavior yet
  - _Requirements: 6.1, 6.2, 6.3, 6.7, 6.10, 6.17_
- [x] 15. Add `LabSelect.vue` behavior (depends on 14)
  - Open and close, search filter via `filterOptions`, arrow-key navigation skipping disabled items, Enter, Escape with focus return, outside click, disabled items unselectable, listbox ARIA, fixed mobile menu placement
  - _Requirements: 6.8, 6.9, 6.11 to 6.16_
- [x] 16. Build `TopBar.vue` structure (depends on 14, 15)
  - Sticky bar, `::before` background, brand slot and name (hidden below 1050 px), both selectors, `openMenu` state for one-at-a-time, zone short label below 700 px
  - _Requirements: 5.1, 5.2, 5.3, 5.6, 5.7, 6.4, 6.13_
- [x] 17. Add section nav and active-link tracking to `TopBar.vue` (depends on 16)
  - Five anchors, mono styling, `IntersectionObserver` with the given `rootMargin`, `pickActive`, `aria-current`, hidden below 700 px
  - _Requirements: 7.1 to 7.5_
- [x] 18. Add timestamp, install button and Sub_Bar (depends on 16)
  - Calendar icon, timestamp from `shell-content.ts`, `beforeinstallprompt` handling, rendering in the Top_Bar at 1200 px and up and in the Sub_Bar below, one sticky header
  - _Requirements: 8.1 to 8.8_
- [x] 19. Build `LabNav.vue` visuals and motion
  - Overlay background, bolt SVG, two neck bolts, close button, eyebrow, five numbered links, ignite flicker, jolt-in with stagger, dashed stitch underline
  - _Requirements: 9.2 to 9.5, 9.9_
- [x] 20. Add `LabNav.vue` behavior and the hamburger in `TopBar.vue` (depends on 16, 19)
  - Hamburger below 700 px with the mobile gap and padding, body scroll lock, focus move, Tab trap, Escape and close button, focus return, link tap closes
  - _Requirements: 9.1, 9.6, 9.7, 9.8_
- [x] 21. Mount `TopBar` in `LabLayout.astro` with `<GhostMark slot="brand" />` (depends on 17, 18, 20)
  - Pass `crops`, `zones`, `nav`, `updated` props from `shell-content.ts`
  - _Requirements: 5.3, 5.4_

## Wave 6: Verification (depends on Wave 5)

- [x] 22. Reduced motion pass
  - Emulate `prefers-reduced-motion: reduce`. Confirm fog, ghost, flicker and jolt show final states
  - _Requirements: 11.1_
- [x] 23. Run `npm run check`, `npm test`, `npm run build` in Docker
  - Confirm no network request to Open-Meteo, USDA NASS or GDELT in the built output, and no key in the bundle
  - _Requirements: 12.2, 12.3, 12.5_
- [x] 24. Measure in a browser at 375, 768, 1280 and 1440 px
  - Playwright Docker image against `astro preview`, no package added. Assert no horizontal scroll, header paddings, tile size, fonts, breakpoint swaps. Save screenshots for the owner
  - Result: no horizontal scroll at 375, 699, 700, 768, 1049, 1050, 1149, 1150, 1199, 1200, 1280, 1440. Breakpoints swap as specified. Screenshots in `docs/screenshots/lab-01-shell/`. The test script lives in `/tmp/verify/verify.mjs`, not in the repo
  - _Requirements: 11.4, 11.5, plus the measured values in 3 to 9_
- [x] 25. Keyboard and contrast pass
  - Tab order, listbox arrows, Escape, one menu at a time, Lab_Nav focus trap, focus rings, contrast of footer and header text against the actual backgrounds
  - Result: keyboard checks pass. Contrast finding: `--ink-faint` (#6d72a0) is 4.23:1 on the page and 3.48:1 on the header, below AA. The brief uses it for section counts and the header timestamp. See open question 9
  - _Requirements: 6.16, 9.8, 10.6, 11.2, 11.3_
- [x] 26. Scope audit
  - Compare `sha256` of the protected files with the task 2 record. Confirm only Corn and Story County are selectable, no rejected direction appears, no copy or element beyond this spec
  - _Requirements: 2.9, 2.10, 3.8, 12.1, 12.4_
- [x] 27. Owner review and approval of round 1 (gate before round 2)
  - Approved by the owner. Change made before closing: `--ink-faint` set to `#868bb8` in `tokens.css` and in the steering token table, which resolves open question 9
