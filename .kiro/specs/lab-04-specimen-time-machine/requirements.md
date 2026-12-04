# Requirements: Lab 04, Specimen and Time Machine

## Introduction

Round 4 of 5 of the "Frankenstein field lab" UI. It adds the 3D specimen chamber in the right column (from 1150 px) and the time machine that replays past seasons through every instrument built in rounds 2 and 3. The specimen is the crop under study: a corn ear in a glass jar on a pedestal, which browns when the replayed season was a bad one. The time machine is the demo proof that the whole page reacts to real events.

Rounds 1 to 3 are reused as they are: layout, tokens, season store, parser and components. Visuals follow `.kiro/steering/design-system.md`. Content and data rules follow `.kiro/steering/product-principles.md` and keep priority. Scope stays at one crop (Corn) and one county (Story County, IA). Info icons stay out of this round.

## Glossary

- **Store**: The shared Vue `reactive` store in `src/lib/season-store.ts`.
- **Current_Year**: The year of the one season whose `tone` is `now` (2026 in the sample fixture).
- **Replaying**: The state in which `store.year` is not the Current_Year.
- **Stop**: One season button of the time machine.
- **Time_Machine**: `TimeMachine.vue`, the radio group of Stops.
- **Specimen_Chamber**: `SpecimenChamber.vue`, the jar, 3D canvas and pedestal in the aside.
- **Jar**: The 250 px by 400 px frame that holds the beam, canvas, scan line, glass and status text.
- **Model**: The corn ear loaded from `/assets/corn.glb`.
- **Health_Factor**: `1 - specimenHealth`, clamped to 0 to 1. How far the Model colors move toward brown.
- **Replay_Banner**: `ReplayBanner.vue`, the notice in the hero while Replaying.
- **Glitch**: The chamber flash from the steering motion catalogue.
- **Replay_Token**: A counter in the Store that increases on every season change.
- **Reduced_Motion**: The user preference `prefers-reduced-motion: reduce`.

## Requirements

### Requirement 1: Store and parser

**User Story:** As a developer, I want one place that knows which season is "now" and drives every replay, so that all instruments change together.

#### Acceptance Criteria

1. THE parser SHALL throw an error naming the field path IF the seasons do not contain exactly one season whose `tone` is `now`.
2. THE Store SHALL expose `currentYear`, the year of that season, and `isReplaying`, true when `store.year` differs from `currentYear`.
3. THE Store SHALL start with `store.year` equal to `currentYear`.
4. THE Store SHALL expose a function `selectYear(year)` that, when the year differs from `store.year`, sets `store.year`, increases the Replay_Token and calls `surge(1200)`.
5. WHEN `selectYear` is called with the year that is already selected, THE Store SHALL change nothing.
6. IF `selectYear` is called with a year that has no season, THEN THE Store SHALL throw an error naming the year.
7. THE selected year SHALL NOT be saved anywhere, so that a reload starts on the Current_Year.
8. THE round SHALL NOT modify `src/data/types.ts`, `src/lib/baseline.ts`, `src/components/InfoTip.vue`, `src/components/HistoricalChart.vue` or either fixture.

### Requirement 2: Aside slot

**User Story:** As the project owner, I want the page to decide what goes in the right column, so that the layout stays reusable.

#### Acceptance Criteria

1. THE `LabLayout.astro` aside SHALL render a named slot `specimen`, and `index.astro` SHALL fill it.
2. THE aside SHALL NOT carry `aria-hidden`.
3. THE Specimen_Chamber SHALL carry `aria-hidden="true"`, as the only decorative part of the aside.
4. THE aside SHALL keep its round 1 behavior: hidden below 1150 px, and from 1150 px a 25 rem column, sticky at top 0, 100vh tall, content centered.
5. FROM 1150 px, THE aside content SHALL start below the sticky header, so that no part of the Jar sits under the header at a 1280 by 720 viewport.
6. FROM 1150 px, AT scroll position 0, THE Jar, the pedestal and the aside time machine SHALL all be fully visible at a 1280 by 720 viewport, without scrolling.

### Requirement 3: Dependency and loading

**User Story:** As a farmer on a phone, I want the page to stay light, so that the 3D model never costs me data.

#### Acceptance Criteria

1. THE round SHALL add `three` as a dependency and `@types/three` as a dev dependency, both installed in Docker, and SHALL record the reason for each.
2. THE Specimen_Chamber SHALL be mounted with `client:media="(min-width: 1150px)"`.
3. THE Specimen_Chamber SHALL import `three` and its GLTFLoader with dynamic `import()`, only after the component has mounted.
4. WHILE the viewport is narrower than 1150 px, THE page SHALL NOT request `three`, the loader, the Specimen_Chamber script or `/assets/corn.glb`.
5. THE round SHALL install nothing on the host machine.

### Requirement 4: Jar

**User Story:** As a farmer, I want a clear glass jar holding the crop, so that I read it as the thing being studied.

#### Acceptance Criteria

1. THE Specimen_Chamber SHALL be a column 250 px wide, centered.
2. THE Jar SHALL be 250 px by 400 px and relatively positioned.
3. THE Jar SHALL stack, from bottom to top: the beam, the 3D canvas, the scan line, the glass, then the status text.
4. THE Specimen_Chamber SHALL NOT sit inside a card, SHALL NOT have text labels or callouts around it, and SHALL NOT tilt.

### Requirement 5: Glass

#### Acceptance Criteria

1. THE glass SHALL be an SVG over the whole Jar with `viewBox="0 0 250 400"`, `preserveAspectRatio="none"`, `overflow: visible`, no pointer events and `aria-hidden`.
2. THE glass SHALL draw the outline path `M14 398 V58 Q14 8 64 8 H186 Q236 8 236 58 V398` with stroke `rgba(199,210,254,.38)` at 1.6.
3. THE glass SHALL fill that shape with a horizontal gradient of `#c7d2fe`: opacity .13 at 0, .02 at 18%, .02 at 78% and .11 at 100%.
4. THE glass SHALL draw two white reflections: a rect at x 30, y 52, width 7, height 300, rx 3.5 at opacity .09, and a rect at x 43, y 70, width 3, height 200, rx 1.5 at opacity .06.
5. THE glass SHALL draw a rim path `M60 8 H190` with stroke `rgba(199,210,254,.55)`, width 3 and a round cap.
6. THE glass SHALL draw a ruler in mono 7 px with fill `rgba(199,210,254,.45)`: long ticks from x 222 to 232 at y 80, 200 and 320 with stroke `rgba(199,210,254,.4)`; short ticks from x 226 to 232 at y 140 and 260 with stroke `rgba(199,210,254,.3)`; and labels "80" at (204,83), "40" at (204,203) and "0" at (208,323).
7. EVERY gradient id SHALL carry a suffix that is unique per component instance.

### Requirement 6: Beam and scan line

#### Acceptance Criteria

1. THE beam SHALL be absolutely positioned and centered, at bottom -6 px, 210 px wide and 96% high, with no pointer events.
2. THE beam SHALL use `linear-gradient(to top, rgba(132,204,22,.38), rgba(132,204,22,.08) 55%, transparent 85%)`, `clip-path: polygon(36% 100%, 64% 100%, 92% 0, 8% 0)` and a 5 px blur.
3. THE beam opacity SHALL reach .6 at the middle of a 3.2 s ease-in-out loop.
4. THE scan line SHALL be absolutely positioned with left and right 6%, 2 px high, background `#bef264` and `box-shadow: 0 0 10px #84cc16, 0 0 22px rgba(132,204,22,.7)`.
5. THE scan line SHALL move from top 12% to top 86% over 4.5 s, ease-in-out, alternate, infinite.
6. THE scan line SHALL have a trail 34 px high that starts 2 px above the line, with `linear-gradient(to top, rgba(132,204,22,.16), transparent)`.
7. WHERE Reduced_Motion is set, THE beam SHALL not pulse and the scan line SHALL be hidden.

### Requirement 7: Pedestal

#### Acceptance Criteria

1. THE pedestal SHALL be an SVG under the Jar with `viewBox="0 0 320 92"`, shown at 320 px by 92 px, margin-top -26 px, `overflow: visible` and `aria-hidden`.
2. THE pedestal SHALL draw, in this order: a shadow ellipse at (160,84) with rx 150, ry 8 and fill `rgba(0,0,0,.55)`; the body path `M38 30 H282 L302 72 Q160 92 18 72 Z` with a vertical gradient `#3a3d66` to `#14152a` and stroke `#2b2e55`; the top ellipse at (160,30) with rx 122, ry 15, fill `#1f213d` and stroke `#4b4f7a`; a glow ellipse at (160,30) with rx 110, ry 12 and a radial gradient of `#84cc16` from opacity .55 to 0.
3. THE pedestal SHALL draw a ring ellipse at (160,30) with rx 96, ry 10, no fill, stroke `#a3e635` at 2.5 and `drop-shadow(0 0 4px #84cc16)`, whose opacity reaches .45 at the middle of a 2.6 s ease-in-out loop.
4. THE pedestal SHALL draw an inner ring ellipse at (160,30) with rx 60, ry 6, no fill and stroke `rgba(163,230,53,.35)` at 1.
5. THE pedestal SHALL draw three `#84cc16` dots of r 2.2 at (70,58), (80,59) and (90,60) with opacity 1, .5 and .25.
6. THE pedestal SHALL draw the tag "PH-01" at (236,62) in mono 8 px, fill `#6d72a0`, letter spacing 1.5.
7. WHERE Reduced_Motion is set, THE ring SHALL not pulse.
8. EVERY gradient id SHALL carry a suffix that is unique per component instance.

### Requirement 8: 3D scene

**User Story:** As a farmer, I want to see a real corn ear, so that the report feels tied to a real crop.

#### Acceptance Criteria

1. THE Specimen_Chamber SHALL load `/assets/corn.glb`, "Ear of corn" by Poly by Google, CC-BY 4.0, whose credit is already in the footer.
2. THE renderer SHALL be WebGL with antialiasing and a transparent background, sized 250 by 400, with the pixel ratio capped at 2.
3. THE camera SHALL be a perspective camera with FOV 30, near .1, far 100, at (0,0,10.5), looking at the origin.
4. THE Model SHALL be centered on its bounding box and scaled so that its height is 4.4, inside a pivot group.
5. THE scene SHALL have these lights, with every intensity multiplied by `Math.PI` for the current three version: an ambient light `0x8890ff` at .7; a directional white light at 1.3 at (3,5,6); a point light `0x84cc16` at 1.1 with distance 22 at (-3,-1,5); and a point light `0xa3e635` at 1.8 with distance 10 at (0,-4.2,1.5). BOTH point lights SHALL have `decay` 1.
6. THE result SHALL look like a warm yellow ear lit from the front, with a lime glow on its lower edge and left side, neither washed out nor dark.
7. IF a screenshot clearly misses that look, THEN the lights or the renderer color settings MAY be tuned, and every change SHALL be recorded with its reason.

### Requirement 9: Motion, health and lifecycle

#### Acceptance Criteria

1. EACH frame SHALL increase `t` by .007, set the pivot Y rotation to `t` and the pivot Y position to `sin(t) * 1.3 * .1`. THE steps SHALL run at a fixed 1/60 s, so that a 120 Hz screen does not run them twice as fast.
2. THE Specimen_Chamber SHALL store each material's original color once.
3. WHENEVER the season changes, THE Specimen_Chamber SHALL set each material color to its original color moved toward `0x7a5a2e` by the Health_Factor of the selected season.
4. WHEN `specimenHealth` is 1, THE Health_Factor SHALL be 0 and the colors SHALL equal their originals.
5. IF the season changes before the Model has loaded, THEN THE Specimen_Chamber SHALL apply the current health as soon as it loads.
6. WHERE Reduced_Motion is set, THE Specimen_Chamber SHALL not rotate or bob, SHALL render one frame, and SHALL render again only when the health changes.
7. THE Specimen_Chamber SHALL stop its render loop WHEN the component unmounts and WHILE the page is hidden, and SHALL release the renderer, geometries and materials on unmount.

### Requirement 10: Status text and failure

#### Acceptance Criteria

1. THE status text SHALL be absolutely positioned at top 45%, in mono .66 rem and `--ink-faint`, above the canvas.
2. THE status text SHALL read "Loading specimen..." until the Model is shown, and SHALL then be removed.
3. IF WebGL, the import or the file fails, THEN THE status text SHALL read "Could not load the 3D specimen.", and the rest of the page SHALL keep working.

### Requirement 11: Time machine

**User Story:** As a viewer of the demo, I want to jump between seasons, so that I can see the same instruments react to real events.

#### Acceptance Criteria

1. THE Time_Machine wrapper SHALL be a flex row, centered, with gap 1.1 rem, wrapping.
2. THE Time_Machine SHALL show the eyebrow "TIME MACHINE" in mono 700 .6 rem, .16 em spacing, lime, margin-bottom .15 rem, and under it the hint "Replay a past season through the same instruments" at .78 rem in `--ink-soft`.
3. THE track SHALL be a flex row with gap .35 rem, padding .35 rem, background `--bg-soft`, border `--line`, radius 12 px, horizontal scroll and maximum width 100%, with `role="radiogroup"` and the accessible name "Season".
4. THE Time_Machine SHALL show one Stop per season in the fixture, in year order, each a `button` with `role="radio"` and `aria-checked`.
5. EACH Stop SHALL be flex none, a centered column with gap .05 rem, minimum width 4.7 rem, padding .45 rem .7 rem .4 rem, radius 9 px, a 1 px transparent border and no background, with a .2 s transition on background, box-shadow and border-color, and a hover background of `rgba(255,255,255,.05)`.
6. EACH Stop SHALL show the year in Space Grotesk 700 .98 rem `--ink`, and under it the season `event` word in mono 700 .56 rem, .1 em spacing, uppercase, in the tone color.
7. THE tone colors SHALL be: `bad` red, `good` teal, `warn` amber, `now` lime.
8. THE active Stop SHALL have a background of its tone color mixed at 15% with transparent, a border of the same mix at 55%, and `box-shadow: 0 0 18px` of the same mix at 30%, plus a 6 px dot in the tone color at top 4 px and right 5 px with `box-shadow: 0 0 8px`.
9. THE Time_Machine SHALL use a roving tabindex, so that only the active Stop is in the tab order.
10. WHEN the user presses ArrowRight or ArrowDown, THE Time_Machine SHALL move to the next Stop and select it. WHEN the user presses ArrowLeft or ArrowUp, IT SHALL move to the previous Stop and select it. BOTH SHALL wrap from the last Stop to the first and from the first to the last, as in the ARIA radio group pattern.
11. WHEN the user presses Home or End, THE Time_Machine SHALL select the first or last Stop.
12. WHEN a Stop is selected by keyboard, THE focus SHALL move to it.
13. WHEN the active Stop changes, THE track SHALL scroll horizontally so that the active Stop is centered, without scrolling the page.
14. THE Stop state SHALL never be shown by color alone: the active Stop SHALL also carry `aria-checked="true"`, and the event word SHALL be visible text.

### Requirement 12: Time machine placement

#### Acceptance Criteria

1. THE page SHALL render two Time_Machine instances, both bound to `store.year`, and show one with CSS, so that the hidden one is out of the accessibility tree.
2. WHILE the viewport is narrower than 1150 px, THE hero instance SHALL show between the lead paragraph or Sample_Note and the Replay_Banner or chamber, with 1.3 rem above it and 1.1 rem below it.
3. FROM 1150 px, THE aside instance SHALL show under the pedestal as a centered column with gap .55 rem, margin-top 1.2 rem and centered text, and its Stops SHALL have minimum width 0 and padding .45 rem .55 rem .4 rem.
4. WHILE the hero instance is hidden, THE hero SHALL keep the round 2 spacing of 1.6 rem before the Replay_Banner or chamber.
5. THE hero instance SHALL be mounted with `client:media="(max-width: 1149.98px)"` and the aside instance with `client:media="(min-width: 1150px)"`, so that each hydrates only where it is visible, and the other one hydrates if the window crosses the breakpoint.

### Requirement 13: Replay behavior

**User Story:** As a viewer, I want one click to replay a season everywhere, so that I can show how the page reacts.

#### Acceptance Criteria

1. WHEN a Stop is selected, THE Store SHALL change the year as in Requirement 1.
2. WHEN the Replay_Token changes, EACH of the three gauge needles SHALL swing again from zero to its new value, even if it was still moving and even if its value did not change.
3. WHEN the Replay_Token changes, THE main readout color SHALL follow the zone of the new value.
4. WHEN the year changes, THE arcs SHALL surge for 1.2 s.
5. WHEN the Replay_Token changes, THE Fusion_Chamber SHALL play the Glitch once, restarting it on every change, for .55 s with `steps(2)` and these keyframes: 0% no filter; 20% `brightness(1.9) hue-rotate(40deg)` and `translateX(3px)`; 45% `brightness(.55)` and `translateX(-3px)`; 70% `brightness(1.35)`; 100% no filter and no transform.
6. WHEN the year changes, THE verdict, instruments, notebook and scopes SHALL show the selected season.
7. WHEN the Replay_Token changes, THE scope bars SHALL grow again from zero, and the bar of the selected year SHALL be amber.
8. WHEN the year changes, THE Specimen_Chamber SHALL brown or recover according to `specimenHealth`.
9. WHILE Replaying, THE timestamp in the Top_Bar and the Sub_Bar SHALL read "Replaying " followed by the season's `asOf`, for example "Replaying Jul 15, 2012".
10. WHILE not Replaying, THE timestamp SHALL read "Updated " followed by `updatedLabel`.
11. THE section counts SHALL stay as they are.
12. WHERE Reduced_Motion is set, THE Glitch, the needle swing and the bar regrow SHALL NOT run, and values and colors SHALL change at once.

### Requirement 14: Replay banner

#### Acceptance Criteria

1. THE Replay_Banner SHALL sit in the hero above the chamber, inside a polite live region that is always present.
2. WHILE Replaying, THE banner SHALL be a flex row, centered, with gap .7 rem, margin-bottom 1 rem, padding .55 rem .8 rem, radius 10 px, .82 rem text in `#fde68a`, background `rgba(245,158,11,.08)` and a 1 px dashed border `rgba(245,158,11,.5)`.
3. THE banner text SHALL be "⏪ Replaying {label} as of {asOf}." with the season's `label` and `asOf`.
4. WHILE `isSample` is true, THE banner text SHALL add " Sample values for design review; the real build pulls them from Open-Meteo, USDA and GDELT."
5. THE banner SHALL contain a button "Back to now" that selects the Current_Year, with margin-left auto, flex none, no background, a 1 px border `rgba(245,158,11,.55)`, color `#fde68a`, a pill radius, padding .22 rem .75 rem and Inter 600 .75 rem.
6. WHILE not Replaying, THE banner SHALL NOT be rendered.
7. THE "Back to now" action SHALL restore the Current_Year exactly, including the checked tubes of the checklist.

### Requirement 15: Checklist while replaying

#### Acceptance Criteria

1. WHILE Replaying, THE Checklist SHALL show above its strip the note "You're replaying a past season. This checklist is for the current season; jump back to 2026 to use it.", in mono 500 .75 rem, `#fde68a`, margin-bottom .8 rem. THE year in the note SHALL be the Current_Year.
2. WHILE Replaying, THE strip and the cards SHALL have opacity .38, `grayscale(.6)` and no pointer events.
3. WHILE Replaying, THE checkboxes SHALL be disabled, so that the keyboard cannot change them.
4. THE checked state SHALL be kept while Replaying and after returning.
5. WHILE not Replaying, THE note SHALL NOT be rendered and the Checklist SHALL look and work as in round 3.

### Requirement 16: Tests

#### Acceptance Criteria

1. FOR any sequence of seasons ending in the Current_Year, THE values derived from the Store SHALL equal their values on first load. This SHALL be tested with fast-check.
2. THE timestamp text SHALL be tested to start with "Updated " exactly when the year is the Current_Year.
3. THE Health_Factor SHALL be tested with fast-check to always lie between 0 and 1, and to be 0 when health is 1.
4. THE keyboard moves SHALL be tested: ArrowRight, ArrowDown, ArrowLeft, ArrowUp, Home and End, with wrapping from the last Stop to the first and back for every arrow.
5. THE parser SHALL be tested to reject zero and two `now` seasons, with the field path.
6. THE Store SHALL be tested: `selectYear` changes the year, increases the Replay_Token once, ignores the active year and throws for an unknown year.

### Requirement 17: Scope guards and delivery

#### Acceptance Criteria

1. THE round SHALL add no visual element, copy or decoration beyond what this spec and the design system describe.
2. THE round SHALL make no network request to Open-Meteo, USDA NASS or GDELT and SHALL expose no API key.
3. THE round SHALL add no info icons.
4. THE round SHALL include `public/assets/corn.glb` in its commit, unedited.
5. THE round SHALL show no horizontal scroll at 375, 768, 1280 and 1440 px.
6. THE round SHALL save screenshots at 375, 768, 1280 and 1440 px for 2026 and for 2012, plus one of the specimen loaded at 1440 px, in `docs/screenshots/lab-04-specimen-time-machine/`.
7. AT the end of the round, THE project SHALL propose one commit with the file list and message, and SHALL wait for the owner's approval before committing.
