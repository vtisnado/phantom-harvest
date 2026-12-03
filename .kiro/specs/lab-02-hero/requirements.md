# Requirements: Lab 02, Hero

## Introduction

Round 2 of 5 of the "Frankenstein field lab" UI. It delivers the `#overview` hero: the fusion chamber with the main analog gauge, the three input electrodes and the electric arcs, plus two secondary instruments (soil moisture and news signal). All values come from the sample fixture `src/fixtures/seasons.sample.json` through a shared season store. Only the 2026 season is shown. The time machine arrives in round 4.

Round 1 is implemented and committed. This round reuses its layout, tokens and components. Visuals follow `.kiro/steering/design-system.md`. Content and data rules follow `.kiro/steering/product-principles.md` and keep priority. Scope stays at one crop (Corn) and one county (Story County, IA).

## Glossary

- **Fixture**: `src/fixtures/seasons.sample.json`. Owner-supplied sample data. Never edited.
- **Report_File**: The data contract (`ReportFile`) defined in `src/data/report-types.ts`. The future pipeline will produce the same shape with real values.
- **Season_Store**: The shared Vue `reactive` store in `src/lib/season-store.ts`.
- **Hero**: The `#overview` section content.
- **Fusion_Chamber**: The container (`FusionChamber.vue`) holding the electrodes, the main gauge, the verdict and the arc canvas.
- **Electrode**: A circular input node for one source (weather, market, news).
- **Analog_Gauge**: The reusable half-dial gauge (`AnalogGauge.vue`).
- **Needle**: The rotating pointer inside an Analog_Gauge.
- **Settled**: A Needle state where `|target - angle| < .05` and `|velocity| < .02`.
- **Arc_Canvas**: The canvas (`ArcCanvas.vue`) drawing electric arcs from the Electrodes to the gauge hub.
- **Hub**: The center of the main gauge Needle, at (100,100) in gauge coordinates.
- **Surge**: A short period of stronger arcs, active while `now < surgeUntil`.
- **Instrument**: A secondary instrument card (`Instrument.vue`): soil moisture or news signal.
- **Sample_Note**: The visible note "Sample data for UI development".
- **Reduced_Motion**: The user preference `prefers-reduced-motion: reduce`.

## Requirements

### Requirement 1: Data contract

**User Story:** As the project owner, I want one typed contract for report data, so that the pipeline can later replace the fixture without changing the UI.

#### Acceptance Criteria

1. THE project SHALL contain `src/data/report-types.ts` declaring `Zone`, `SeasonReport`, `History`, `Action` and `ReportFile` exactly as given in the owner's brief.
2. THE `report-types.ts` file SHALL import `SourceId` from `src/data/types.ts` and SHALL NOT declare it again.
3. THE round SHALL NOT modify `src/data/types.ts`, `src/lib/baseline.ts`, `src/lib/baseline.test.ts`, `src/components/InfoTip.vue` or `src/components/HistoricalChart.vue`.
4. THE round SHALL NOT modify the Fixture.

### Requirement 2: Fixture parsing

**User Story:** As the project owner, I want bad data to fail loudly, so that the page never shows an invented or contradictory reading.

#### Acceptance Criteria

1. THE project SHALL provide a function `parseReportFile(input: unknown): ReportFile` that validates the shape of the Fixture and returns it typed.
2. IF a field is missing, has the wrong type, or is out of range (scores and gauges 0 to 100, `specimenHealth` 0 to 1), THEN `parseReportFile` SHALL throw an error naming the field path and the problem.
3. IF a `zone` value does not equal the zone computed from its score or gauge value, THEN `parseReportFile` SHALL throw an error naming the field path.
4. IF an observation `source` is not `weather`, `market` or `news`, or its `headline`, `detail` or `citation` is empty, THEN `parseReportFile` SHALL throw an error naming the field path.
5. IF `history` arrays differ in length from `history.years`, THEN `parseReportFile` SHALL throw an error.
6. THE `parseReportFile` function SHALL keep `null` history values as `null` and SHALL NOT replace them with a number.
7. THE Fixture SHALL parse into `ReportFile`, with 5 seasons, each with exactly 4 observations that each have a source and a citation.

### Requirement 3: Season store

**User Story:** As a developer, I want one shared store that every island reads, so that the header and the hero always show the same state.

#### Acceptance Criteria

1. THE Season_Store SHALL be a Vue `reactive` object with no additional library.
2. THE Season_Store SHALL expose `year` (default 2026), the matching `SeasonReport`, the `History`, the `actions`, `updatedLabel`, `isSample` and `surgeUntil`.
3. THE Season_Store SHALL load its data by passing the Fixture through `parseReportFile` when the module loads.
4. WHILE the data comes from the Fixture, THE Season_Store SHALL set `isSample` to true.
5. IF no season matches `year`, THEN the Season_Store SHALL throw an error naming the year instead of falling back to another season.
6. THE Season_Store SHALL provide a function that sets `surgeUntil` to the current time plus a given duration in milliseconds.
7. THE Season_Store SHALL be a single instance shared by every Astro island on the page.
8. THE Season_Store SHALL hold the fixture data when rendered on the server, so that server-rendered HTML and hydrated HTML match.

### Requirement 4: Round 1 placeholders replaced

**User Story:** As the project owner, I want the header and section counts to come from data, so that no placeholder text remains.

#### Acceptance Criteria

1. THE Top_Bar and Sub_Bar SHALL show the timestamp as "Updated " followed by `updatedLabel` from the Season_Store.
2. THE `#why` count SHALL read "N observations", where N is the number of observations of the selected season.
3. THE `#actions` count SHALL read "N actions", where N is the length of the actions list.
4. THE `#history` count SHALL read "FIRST to LAST · hover a bar", using the first and last values of `history.years`.
5. THE `#sources` count SHALL read "3 sources".
6. WHERE a count equals 1, THE count text SHALL use the singular noun.
7. THE `shell-content.ts` file SHALL no longer contain the PLACEHOLDER `updatedLabel` or the PLACEHOLDER counts.

### Requirement 5: Hero copy

**User Story:** As a farmer, I want a short, clear introduction, so that I know what I am looking at.

#### Acceptance Criteria

1. THE Hero SHALL show the eyebrow "Field report · Story County, Iowa" in mono 700 at .72 rem with .18 em letter spacing, in lime, uppercase like every mono label in the design system, with a bottom margin of .6 rem.
2. THE Hero SHALL show an h1 at 2.3 rem with line height 1.1 reading "Corn risk report".
3. THE word "risk" in the h1 SHALL be set in mono italic, in lime, rotated -2.5 deg plus a 1 px downward shift (`translateY(1px)`) and a horizontal margin of .06 em, as a word stitched into the title.
4. THE Hero SHALL show a lead paragraph in `--ink-soft` at .95 rem with a maximum width of 36 rem and margin .6 rem 0 0, with the text "Three data sources that never talk to each other, wired into one reading. One glance tells you where things stand; scroll for the reasoning and what to do next."
5. WHILE `isSample` is true, THE Hero SHALL show the Sample_Note under the lead paragraph, in mono at .7 rem, in amber, with margin .5 rem 0 0.
6. WHILE `isSample` is false, THE Hero SHALL NOT show the Sample_Note.
7. THE `#overview` section SHALL no longer carry the `placeholder` class, and the other sections SHALL keep it.

### Requirement 6: Fusion chamber container

**User Story:** As a farmer, I want the three sources and the verdict shown as one connected instrument, so that I can see they were combined.

#### Acceptance Criteria

1. THE Fusion_Chamber SHALL be a grid with columns 11.5 rem, 1fr and 1.15fr, gap 1.5 rem, padding 1.75 rem 1.5 rem 1.5 rem and `align-items: center`, and SHALL sit 1.6 rem below the Hero text.
2. THE Fusion_Chamber SHALL use radius 16 px, border `#30316a`, background `linear-gradient(135deg, rgba(99,102,241,.13), rgba(23,25,48,.94) 55%)` and the shadow token.
3. THE Fusion_Chamber SHALL show two neck bolts on its top edge: the first at top -9 px, left 26 px, rotated 28 deg, and the second at left 62 px, rotated -17 deg.
4. THE neck bolt SHALL be a shared `NeckBolt` component, and `LabNav.vue` SHALL use it in place of its own copy, with no visible change to the mobile nav.
5. THE Fusion_Chamber content SHALL sit above the Arc_Canvas with a higher z-index.

### Requirement 7: Input electrodes

**User Story:** As a farmer, I want to see which three sources feed the reading, so that I understand where it comes from.

#### Acceptance Criteria

1. THE first column SHALL show the caption "INPUTS" in mono 600 at .66 rem with .12 em letter spacing, uppercase, in `--ink-faint`, right-aligned.
2. THE first column SHALL show three rows in this order: "Weather" over "Open-Meteo", "Market" over "USDA NASS", "News" over "GDELT".
3. THE row name SHALL be bold at .88 rem, and the source name SHALL be mono at .68 rem in `--ink-faint`.
4. THE row text SHALL be right-aligned, with the Electrode to the right of the label and a .75 rem gap between the label block and the Electrode.
5. THE Electrode SHALL be a 16 px circle in the source color with `box-shadow: 0 0 0 4px color-mix(in srgb, var(--c) 18%, transparent), 0 0 16px var(--c)`, where `--c` is the source color token (weather `--src-weather`, market `--src-market`, news `--src-news`).
6. THE Electrode SHALL pulse over 2.4 s, with delays of 0, .6 s and 1.2 s for the three rows, and at 50% of the keyframe its box-shadow SHALL be `0 0 0 7px` of the source color mixed at 8% with transparent, plus `0 0 28px` of the source color.
7. THE first column SHALL be a flex column with gap 1.2 rem, SHALL NOT be resized or spread to match the gauge height, and the chamber grid SHALL center it vertically. Where an Electrode center falls below the Hub (about 32 px for News at 1280 px), the arc rule in Requirement 12.6 applies.

### Requirement 8: Analog gauge geometry

**User Story:** As a farmer, I want a gauge that reads like a real dial, so that I understand it at a glance.

#### Acceptance Criteria

1. THE Analog_Gauge SHALL be an SVG with `viewBox="0 0 200 110"`, maximum width 270 px, center (100,100) and radius 78.
2. THE Analog_Gauge SHALL map a value v from 0 to 100 to the angle `PI - v/100 * PI`.
3. THE Analog_Gauge SHALL draw three zone arcs with stroke 13 and opacity .9, each shortened by .8 value units at both ends: 0 to 33 in `#34d399`, 33 to 66 in `#f59e0b`, 66 to 100 in `#fb7185`.
4. THE Analog_Gauge SHALL draw a tick every 5 units from r-11 inward to r-16 in `#4b4f7a` at width 1, and a major tick every 25 units from r-11 inward to r-22 in `#a9adce` at width 1.8.
5. WHERE labels are enabled (main gauge only), THE Analog_Gauge SHALL draw "LOW" at value 16, "MOD" at 50 and "HIGH" at 84, at radius r-34, in mono 8 px bold with letter spacing 1, each in its zone color.
6. THE Analog_Gauge SHALL draw the Needle as the triangle `M97.6 100 L100 28 L102.4 100 Z` filled `#eef0fb`, a hub circle of radius 8 filled `#20223f` with a 2 px `#eef0fb` stroke, and a center dot of radius 2.6 in `#84cc16`.
7. THE Needle rotation SHALL be `-90 + v * 1.8` degrees around (100,100).
8. THE Analog_Gauge SHALL expose a text alternative stating the value out of 100 and its zone in words.

### Requirement 9: Needle motion

**User Story:** As a farmer, I want the needle to swing and settle like a real instrument, so that the reading feels physical.

#### Acceptance Criteria

1. THE Needle SHALL be driven by the underdamped spring from the steering motion catalogue: each step `vel += (target - a) * .045 - vel * .14; a += vel`.
2. THE spring SHALL advance in fixed 1/60 s steps, so that the motion does not depend on the display refresh rate.
3. WHEN at least 40% of an Analog_Gauge is visible for the first time, THE Needle SHALL swing from the zero position (-90 deg) to its target.
4. WHEN the Needle is Settled, THE Analog_Gauge SHALL add a tremble of `sin(t/90)*.3 + sin(t/37)*.15` degrees to the angle.
5. WHEN the pointer enters an Instrument or the main gauge wrapper (the gauge SVG together with its readout) AND its Needle is Settled, THE Analog_Gauge SHALL swing again from the zero position.
6. WHEN the pointer enters an Instrument or the main gauge AND its Needle is not Settled, THE Analog_Gauge SHALL ignore the event.
7. WHEN a settled gauge swing is triggered by the pointer, THE Season_Store `surgeUntil` SHALL be set to now plus 900 ms.
8. WHILE a gauge is not visible, THE Analog_Gauge SHALL pause its animation loop.
9. THE static HTML SHALL show each Needle and readout at its true target value, so that a visitor without scripts sees the real reading and never a false zero.
10. WHERE Reduced_Motion is set, THE Analog_Gauge SHALL show the Needle at its target with no swing, no tremble and no hover replay.
11. WHEN scripts are enabled AND Reduced_Motion is not set, THE document head SHALL contain a tiny inline script that adds the class `js` to the `html` element before first paint. WHERE Reduced_Motion is set, THE script SHALL NOT add the class, so the true static values show from the first paint.
12. WHILE the `html` element has the class `js` AND a gauge has not marked itself live (`data-live` attribute), THE gauge Needle SHALL be drawn at the zero position and its readout number SHALL be hidden.
13. WHEN a gauge component mounts, IT SHALL mark itself live in the same render update that sets its Needle to zero, so that nothing jumps. WHERE Reduced_Motion is set, IT SHALL mark itself live with the Needle at its target.
14. IF a gauge has not marked itself live 5 seconds after load, THEN the inline script SHALL remove the class `js`, so that the true static values show instead of a false zero.

### Requirement 10: Gauge readout

**User Story:** As a farmer, I want a plain number next to the dial, so that I do not have to read the needle.

#### Acceptance Criteria

1. THE main gauge SHALL show a readout under the dial in Space Grotesk 700 at 2.2 rem, with margin-top .2 rem and line height 1, followed by "/ 100" in mono at .75 rem, weight 500, with margin-left .2 rem, in `--ink-faint`.
2. THE readout number SHALL count along with the Needle and SHALL stay within 0 to 100 during overshoot.
3. WHEN the Needle is Settled, THE readout SHALL show the exact target value.
4. THE readout color SHALL follow the risk zone of the target value (teal low, amber moderate, red high) with a .4 s color transition.
5. THE animating number SHALL be hidden from assistive technology, and the final value SHALL be available as text.

### Requirement 11: Verdict column

**User Story:** As a farmer, I want a plain sentence saying how things stand, so that I know whether to act.

#### Acceptance Criteria

1. THE third column SHALL show an h2 at 1.35 rem with `risk.title` and margin-bottom .4 rem.
2. THE third column SHALL show a paragraph in `--ink-soft` with `risk.text` and margin 0.
3. THE third column SHALL show a pill with `risk.pill`, at .78 rem, weight 700, padding .22 rem .65 rem, margin-top .7 rem, radius 999 px, teal for low, amber for moderate and red for high, each on its dim background.
4. THE risk level SHALL always be conveyed by words (title and pill) in addition to color.

### Requirement 12: Electric arcs

**User Story:** As a farmer, I want to see the three sources wired into the reading, so that the fusion is visible.

#### Acceptance Criteria

1. THE Arc_Canvas SHALL be absolutely positioned behind the Fusion_Chamber content, with the device pixel ratio capped at 2, and SHALL resize together with the chamber.
2. WHILE the chamber is visible, THE Arc_Canvas SHALL redraw every 85 ms, and WHILE it is off screen, THE Arc_Canvas SHALL pause.
3. THE Arc_Canvas SHALL draw each arc from the center of an Electrode to the Hub of the main gauge, which is the horizontal center of the gauge SVG at 100/110 of its height.
4. WHILE no Surge is active, THE Arc_Canvas SHALL skip each Electrode in a given frame with probability .2.
5. THE Arc_Canvas SHALL build each bolt by midpoint displacement with 6 subdivision passes, an initial displacement of the distance times .2 (.3 while surging), halved on every pass, with a random offset on both axes of `(rng - .5) * d`, so each axis moves by at most d/2.
6. WHEN an Electrode center is at or above the Hub's vertical position, THE Arc_Canvas SHALL clamp every displaced point so it never goes below the Hub's vertical position. WHEN an Electrode center is below the Hub, THE Arc_Canvas SHALL NOT clamp that arc. In both cases the two endpoints SHALL stay unchanged.
7. THE Arc_Canvas SHALL draw each bolt twice: first a glow stroke in the source color at alpha .85, width 2.4 and shadowBlur 16, then a white core `rgba(255,255,255,.9)` at width .8.
8. WHILE a Surge is active (`now < surgeUntil`), THE Arc_Canvas SHALL draw two bolts per Electrode with glow width 3.6, shadowBlur 28 and core width 1.2, and SHALL NOT skip any Electrode.
9. THE arcs SHALL NOT cross the Electrode labels, because every arc starts at the Electrode and runs away from the label.
10. WHERE Reduced_Motion is set, THE Arc_Canvas SHALL draw straight static lines from each Electrode to the Hub, redrawn only on resize.
11. THE Arc_Canvas SHALL be hidden from assistive technology.

### Requirement 13: Secondary instruments

**User Story:** As a farmer, I want soil moisture and news alerts shown beside the main reading, so that I see what drives it.

#### Acceptance Criteria

1. THE Hero SHALL show two Instruments in a two-column grid under the chamber with gap 1 rem and margin-top 1 rem, and one column below 640 px.
2. EACH Instrument SHALL be a flex row with gap 1 rem and centered items, using `--card` background, a border, radius 16 px and padding 1.1 rem 1.2 rem.
3. EACH Instrument SHALL show a 130 px Analog_Gauge without zone labels on the left, and on the right a mono tag at .66 rem, weight 700, with .12 em spacing in `--ink-faint`, an h3 in Inter 700 at 1 rem with margin .2 rem 0 .3 rem laid out as a flex row with gap .4 rem, a value in Space Grotesk 700 at 1.6 rem with a small unit (weight 500, .8 rem, `--ink-soft`), and a pill.
4. THE soil Instrument SHALL use `soil.gauge` for the gauge, the tag "WEATHER VS. NORMAL", the title "Soil moisture" followed by an animated rain icon, `soil.deltaPct` with its sign and "%" as the value, and `soil.pill` as the pill.
5. THE rain icon SHALL be a container 1.1 rem wide and 1 rem tall, sitting next to the title, with three drops of 2 px by 7 px and radius 2 px in the weather source token, at left 0, 7 px and 14 px and top -2 px, falling in a 1.1 s linear loop staggered by .35 s. The keyframe SHALL be: 0% translateY(-4px) with opacity 0, 25% opacity 1, 100% translateY(10px) with opacity 0.
6. THE news Instrument SHALL use `news.gauge` for the gauge, the tag "PEST & DAMAGE SIGNAL", `news.title` as the title, "{count} / {windowDays} days" as the value, and `news.pill` as the pill.
7. EACH Instrument pill SHALL use the color of its own `zone` (teal low, amber moderate, red high) on the dim background, and SHALL carry words.
8. WHEN the pointer enters an Instrument, THE Instrument SHALL replay its Needle swing only if settled, and SHALL surge the arcs as in Requirement 9.
9. WHERE Reduced_Motion is set, THE rain drops SHALL be static.

### Requirement 14: Responsive layout

**User Story:** As a farmer on a phone, I want the hero to fit my screen, so that I can read it without zooming.

#### Acceptance Criteria

1. WHILE the viewport is narrower than 860 px, THE Fusion_Chamber SHALL become a single column with gap 1.25 rem and padding-top 2 rem.
2. WHILE the Fusion_Chamber is a single column, THE Electrodes SHALL form a row of three, laid out with `space-between` and gap .5 rem, each cell a column with gap .45 rem, its label above the Electrode, centered, and the "INPUTS" caption SHALL be hidden.
3. THE Hero SHALL cause no horizontal scroll at 375, 768, 1280 and 1440 px widths.
4. AT 1280 px width and 720 px height, THE main gauge, its readout number and the verdict SHALL be visible without scrolling.

### Requirement 15: Motion, accessibility and contrast

**User Story:** As any visitor, I want motion that is optional and text that I can read.

#### Acceptance Criteria

1. WHERE Reduced_Motion is set, THE Hero SHALL show final states for the Electrode pulse, the rain drops, the Needles and the readout.
2. THE Hero text SHALL meet WCAG AA contrast (4.5:1) against its actual background, including text over the chamber gradient.
3. THE Hero SHALL keep a logical heading order: h1, then the verdict h2, then the Instrument h3 headings.
4. THE interactive effects SHALL work on touch, where a tap counts as the pointer entering.

### Requirement 16: Tests and dependency

**User Story:** As the project owner, I want properties tested, not only examples, so that the gauge logic holds for every value.

#### Acceptance Criteria

1. THE project SHALL add `fast-check` as a dev dependency installed in Docker, and the reason SHALL be recorded in the tasks.
2. THE value-to-angle function SHALL be tested to be monotonic, to map 0 to -90 deg and 100 to 90 deg.
3. THE value-to-zone function SHALL be tested to return low below 33, mod from 33 up to below 66, and high from 66.
4. THE spring SHALL be tested to settle within a bounded number of steps for any target from 0 to 100.
5. THE bolt builder SHALL be tested so that, when `from.y` is at or above `floorY`, no inner point goes below `floorY`; the endpoints are unchanged; the number of points is constant; and, when `from.y` is below `floorY`, the clamp is not applied.
6. THE Fixture parse test and the parser error cases SHALL pass.

### Requirement 17: Scope guards

**User Story:** As the project owner, I want this round to build only what I described.

#### Acceptance Criteria

1. THE round SHALL add no visual element, copy or decoration beyond what this spec and the design system describe.
2. THE round SHALL make no network request to Open-Meteo, USDA NASS or GDELT and SHALL expose no API key.
3. THE round SHALL show only the 2026 season and SHALL NOT add a season selector or time machine.
4. THE round SHALL NOT enable any crop or zone other than Corn and Story County, IA.
5. THE round SHALL install nothing on the host machine.
6. THE round SHALL save screenshots at 375, 768, 1280 and 1440 px in `docs/screenshots/lab-02-hero/`.
7. AT the end of the round, THE project SHALL propose one commit with the file list and message, and SHALL wait for the owner's approval before committing.
