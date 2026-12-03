# Implementation Plan: UI Prototype

Tasks are grouped into waves. Tasks in the same wave are independent and can run in any order. A wave starts only after the previous wave is complete.

## Wave 0: Pure HTML/CSS prototype (review gate, before any Astro work)

- [x] 0.1 Build `prototype/index.html` and `prototype/styles.css` with sample content only
  - No framework, no build step, no JavaScript. Info tips use the native HTML `popover` attribute (click/tap to open, Escape and outside click to close)
  - Covers risk summary, cited claims, three historical charts, recommendation, three source cards, and a failed-source design preview
  - _Requirements: 1 to 6_
- [ ] 0.2 Owner reviews the HTML/CSS prototype and gives feedback; apply changes to `prototype/`
- [ ] 0.3 Owner approves the look. Gate: Waves 1 to 5 do not start until this is checked.

Note: Astro files already present in the repo (`package.json`, `astro.config.mjs`, `src/`, `docker-compose.yml`) were drafted ahead of this gate. They are parked and unverified. Wave 1 onward re-validates them, running all tooling in Docker (no host installs).

## Wave 1: Foundation (depends on 0.3)

- [ ] 1. Scaffold the Astro project
  - Astro 5 static output, `@astrojs/vue`, Tailwind 4 via `@tailwindcss/vite`, TypeScript, `.gitignore`
  - Scripts: `dev`, `build`, `preview`, `check`, `test`
  - All installs and commands run in Docker via `docker-compose.yml` (node_modules in a named volume)
  - _Requirements: 7.1, 7.2, 7.5_

## Wave 2: Types and pure logic (depends on 1)

- [ ] 2.1 Define data types in `src/data/types.ts`
  - Non-empty `sourceIds` tuple so uncited claims fail type-check
  - _Requirements: 2.4_
- [ ] 2.2 Implement `src/lib/baseline.ts` (`computeBaseline`, `compare`)
  - Exclude null values, 5% "about normal" band, plain-language label
  - _Requirements: 4.3, 4.4, 4.5, 4.7_
- [ ] 2.3 Write Vitest unit tests for `baseline.ts` (depends on 2.2)
  - Mean, null exclusion, exactly 5% boundary, above/below wording
  - _Requirements: 4.3, 4.5, 4.7_

## Wave 3: Shared components and content (depends on 2.1, 2.2)

- [ ] 3.1 Build `InfoTip.vue`
  - Click/tap toggle, Escape, outside-click close, `aria-expanded`, viewport clamping
  - _Requirements: 5.2, 5.3, 5.4, 5.5, 5.6, 5.7_
- [ ] 3.2 Build `HistoricalChart.vue`
  - SVG bars, dashed baseline, distinct current year, null handling, text alternative
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.6, 4.7, 4.8_
- [ ] 3.3 Write `src/data/sample-report.ts`
  - Sample content for risk, claims across all three sources, 3 series, 3 sources, recommendation; `isSample: true`
  - _Requirements: 1.5, 2.5, 3.1_

## Wave 4: Page sections (depends on 3.1, 3.2, 3.3)

- [ ] 4.1 `Layout.astro` with global CSS
  - _Requirements: 7.4_
- [ ] 4.2 `RiskSummary.astro`
  - _Requirements: 1.1, 1.2, 1.3, 1.4_
- [ ] 4.3 `ClaimList.astro` with numbered citation links
  - _Requirements: 2.1, 2.2, 2.3_
- [ ] 4.4 `SourceCard.astro` including the "Unavailable" rendering path
  - _Requirements: 3.1, 3.2, 3.3, 3.4_
- [ ] 4.5 `Recommendation.astro`
  - _Requirements: 6.1, 6.2_

## Wave 5: Assemble and verify (depends on Wave 4)

- [ ] 5.1 Compose `src/pages/index.astro` with the sample-data banner; add InfoTips for "evapotranspiration", "10-year average" and the three source names
  - _Requirements: 1.5, 5.1, 5.7_
- [ ] 5.2 Run `npm run check`, `npm run test`, `npm run build`; confirm no network requests to data APIs
  - _Requirements: 7.2, 7.3_
- [ ] 5.3 Manual review at 360 px and desktop: tap tooltips, keyboard, Escape, outside click, chart legibility; flip one source to "unavailable" to check that path
  - _Requirements: 3.3, 4.8, 5.4, 5.6, 7.4_
- [ ] 5.4 Owner review and approval of the prototype (gate before Phase 1 specs)
