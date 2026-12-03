# Requirements: Lab 03, Sections

## Introduction

Round 3 of 5 of the "Frankenstein field lab" UI. It fills the empty Why, Actions, History, Subscribe and Sources sections with their lab instruments: a lab notebook, a test tube rack, three oscilloscopes, a knife switch and a power board. Every component reads from the season store built in round 2 and follows `store.year` reactively, so the time machine in round 4 can change the year without touching them.

Rounds 1 and 2 are reused as they are: layout, tokens, store, parser, `ZonePill.vue`, `NeckBolt.vue`, `count-label.ts` and the fast-check setup. Visuals follow `.kiro/steering/design-system.md`. Content and data rules follow `.kiro/steering/product-principles.md` and keep priority. Scope stays at one crop (Corn) and one county (Story County, IA). Info icons stay out of this round.

## Glossary

- **Store**: The shared Vue `reactive` store in `src/lib/season-store.ts`.
- **Selected_Year**: `store.year`. The season shown everywhere.
- **Notebook**: `LabNotebook.vue`, the list of observations inside `#why`.
- **Checklist**: `TestTubeChecklist.vue`, the actions rack inside `#actions`.
- **Tube**: The test tube checkbox of one action.
- **Progress_Tube**: The horizontal tube in the Checklist header that shows done over total.
- **Scope**: `Oscilloscope.vue`, one of the three history oscilloscopes inside `#history`.
- **Bar**: One year of a Scope.
- **Baseline**: The average line of a Scope.
- **Chip**: The pill under the big value of a Scope that compares the selected value with the average.
- **Average**: The mean of every year of a series that has a value, except the selected year. Null years never count.
- **Subscribe_Panel**: `KnifeSwitchSubscribe.vue`, the subscribe block.
- **Board**: `SourceBoard.vue`, the list of sources inside `#sources`.
- **Sources_Fixture**: `src/fixtures/sources.sample.json`. Owner-supplied. Never edited.
- **Reduced_Motion**: The user preference `prefers-reduced-motion: reduce`.

## Requirements

### Requirement 1: Contract additions

**User Story:** As a developer, I want the source status shape in the shared contract, so that the pipeline can produce it later.

#### Acceptance Criteria

1. THE file `src/data/report-types.ts` SHALL add `SourceStatus` and `SourcesFile` exactly as given in the owner's brief, without changing any existing type.
2. THE round SHALL NOT modify `src/data/types.ts`, `src/lib/baseline.ts`, `src/lib/baseline.test.ts`, `src/components/InfoTip.vue` or `src/components/HistoricalChart.vue`.
3. THE round SHALL NOT modify the Sources_Fixture or `src/fixtures/seasons.sample.json`.

### Requirement 2: Sources parsing and store

**User Story:** As the project owner, I want malformed source data to fail loudly, so that the page never shows an invented status.

#### Acceptance Criteria

1. THE file `src/lib/parse-report.ts` SHALL provide `parseSourcesFile(input: unknown): SourcesFile` that throws a `ReportParseError` naming the field path and the problem, in the same style as `parseReportFile`.
2. IF a source `id` is not `weather`, `market` or `news`, or appears twice, THEN `parseSourcesFile` SHALL throw an error naming the field path.
3. IF a source `status` is not `retrieved` or `unavailable`, or any of `name`, `provides` or `endpoint` is empty, THEN `parseSourcesFile` SHALL throw an error naming the field path.
4. THE Sources_Fixture SHALL parse into `SourcesFile`, with 3 sources in the file order weather, market, news, all `retrieved`.
5. THE Store SHALL expose the parsed sources as `store.sources`, in file order.
6. IF a season `year` is not in `history.years`, THEN `parseReportFile` SHALL throw an error naming the field path, so that a selected year always has a Bar.

### Requirement 3: Page wiring

**User Story:** As a farmer, I want every section to hold its instrument, so that the page has no empty parts.

#### Acceptance Criteria

1. THE `#why` section SHALL contain the Notebook, `#actions` the Checklist, `#history` three Scopes, `#sources` the Board, and the Subscribe section the Subscribe_Panel.
2. THE Subscribe section SHALL keep no id and no Section_Head.
3. THE `placeholder` class SHALL be removed from every section, and the `.placeholder` rule SHALL be deleted from `LabLayout.astro`.
4. EACH new component SHALL be a Vue island hydrated with `client:visible`.
5. WHILE scripts have not run, THE static HTML SHALL show the content of the Notebook, the Checklist (all tubes unchecked), the Scopes (values, chips, bars, baselines, axes), the Subscribe_Panel text and the Board.
6. THE section counts from round 2 SHALL stay as they are.

### Requirement 4: Notebook container

**User Story:** As a farmer, I want my reasons laid out like a field notebook, so that I can read them one by one.

#### Acceptance Criteria

1. THE Notebook SHALL have margin-top 1.6 rem, padding 2.4 rem 1.1 rem .8 rem 3.6 rem, radius 6 px 6 px 16 px 16 px, border `--line`, the shadow token and background `#14162b`.
2. THE Notebook SHALL draw a 1 px margin line in `rgba(251,113,133,.4)` at 2.7 rem from its left edge, and SHALL NOT draw ruled lines.
3. THE Notebook SHALL show a clipboard clip centered on its top edge, 130 px by 40 px, at top -20 px, with `filter: drop-shadow(0 4px 6px rgba(0,0,0,.6))`.
4. THE clip SHALL be an SVG with `viewBox="0 0 130 40"`, a vertical metal gradient (`#f4f4f5`, `#a1a1aa` at 45%, `#3f3f46`), a ring rect at x 32, y 2, width 66, height 16, rx 8, no fill, gradient stroke width 4, a plate rect at x 8, y 12, width 114, height 24, rx 6, gradient fill with stroke `#18181b`, and two rivets in `#27272a` at (22,24) and (108,24) with r 3.2.
5. EACH clip instance SHALL use a unique gradient id.
6. THE clip SHALL be hidden from assistive technology.
7. WHILE the viewport is narrower than 640 px, THE margin line SHALL sit at 1.7 rem and the Notebook padding-left SHALL be 2.4 rem.

### Requirement 5: Notebook entries

**User Story:** As a farmer, I want to open each observation to see its detail and source, so that I can check where it came from.

#### Acceptance Criteria

1. THE Notebook SHALL render one `details` element per observation of the Selected_Year season, and the first SHALL be open.
2. THE entries SHALL be separated by 1 px lines in `rgba(109,114,160,.2)`, with no line after the last entry.
3. THE open entry SHALL have the background `linear-gradient(90deg, rgba(132,204,22,.06), transparent 70%)`.
4. THE summary SHALL be a flex row, centered, with gap .75 rem, weight 600, padding .85 rem .4 rem and no default marker.
5. THE summary SHALL contain, in order: the label "OBS 01" to "OBS 04", a source badge, the headline, and a chevron.
6. THE label SHALL sit in the red margin, absolutely positioned at left -3.2 rem, vertically centered, rotated -90 deg, 2.6 rem wide, text centered, mono 700 .56 rem with .1 em spacing in `rgba(251,113,133,.7)`, and SHALL be hidden from assistive technology.
7. WHILE the viewport is narrower than 640 px, THE label SHALL sit at left -2.3 rem.
8. THE source badge SHALL be a 1.45 rem circle with the letter W, M or N for weather, market or news, in mono 800 .7 rem, in the source color on its dim token.
9. THE chevron SHALL be a 20 px SVG with the path `M9 6l6 6-6 6`, stroke width 2.5, margin-left auto, color `--ink-faint`, with a .18 s transform transition. WHEN the entry is open, THE chevron SHALL rotate 90 deg and turn lime.
10. THE entry body SHALL have padding 0 .4 rem 1 rem 2.6 rem, show the detail in `--ink-soft` at .92 rem, then the citation in mono .75 rem `--ink-faint` with margin-top .5 rem.
11. THE entries SHALL be keyboard operable through the native `details` behavior.

### Requirement 6: Checklist header and progress

**User Story:** As a farmer, I want to see how much of my week's work is done, so that I stay on track.

#### Acceptance Criteria

1. THE Checklist SHALL show a header strip with `--card` background, a border, radius 12 px, padding .8 rem 1 rem and margin-bottom .8 rem, as a flex row with space-between, gap 1 rem and wrapping.
2. THE strip SHALL show the message "Tap a test tube when you finish that step. It fills up so you can see your week's progress." in `--ink-soft` at .85 rem.
3. THE strip SHALL show, on the right, the Progress_Tube and the text "N of M done" in mono 500 .75 rem, `--ink-faint`, without wrapping, with a .6 rem gap between them.
4. THE Progress_Tube SHALL be 9.5 rem by 16 px with a 2 px border `rgba(186,198,255,.45)`, a pill radius, background `rgba(255,255,255,.04)` and hidden overflow.
5. THE Progress_Tube liquid SHALL be as wide as done over total, with a width transition of .6 s `cubic-bezier(.3,1.5,.5,1)` and `box-shadow: 0 0 12px rgba(132,204,22,.6)`.
6. THE liquid background SHALL be a bubble layer `radial-gradient(circle at 50% 50%, rgba(255,255,255,.6) 0 1.4px, transparent 2px) 0 0/13px 100%` over `linear-gradient(180deg, #d9f99d, var(--lab) 45%, #3f6212)`, and the bubble layer SHALL move 13 px every 1.1 s, linear, infinite.
7. WHERE the list has no actions, THE liquid width SHALL be 0 and the text SHALL read "0 of 0 done".

### Requirement 7: Checklist cards and tubes

**User Story:** As a farmer, I want each action to be a tube that fills when I finish it, so that progress is visible.

#### Acceptance Criteria

1. THE Checklist SHALL show one card per action in `store.actions`, in a two-column grid with gap .65 rem, and one column below 700 px.
2. EACH card SHALL be a `label` element with `--card` background, a border, radius 12 px, padding 1 rem, flex, gap .85 rem, a pointer cursor and an opacity transition of .2 s.
3. THE Tube SHALL be 20 px by 54 px, flex none, with a 2 px border `rgba(186,198,255,.45)` whose top border is `rgba(186,198,255,.8)`, radius 3 px 3 px 11 px 11 px, background `linear-gradient(90deg, rgba(255,255,255,.09), rgba(255,255,255,.02) 45%, rgba(255,255,255,.07))` and hidden overflow.
4. THE real checkbox input SHALL cover the Tube with opacity 0, and WHEN it has `focus-visible`, THE Tube SHALL show a 2 px lime outline with offset 3 px.
5. THE Tube liquid SHALL use `linear-gradient(180deg, #d9f99d, var(--lab) 35%, #3f6212)`, `box-shadow: 0 0 12px rgba(132,204,22,.7)` and height 7%, and WHEN checked SHALL be 80% high, with a height transition of .8 s `cubic-bezier(.3,1.5,.5,1)`.
6. WHEN checked, THE Tube SHALL show two white bubbles of 4 px in `rgba(255,255,255,.8)` at left 3 px and 10 px, each rising 36 px in a 1.6 s ease-in loop, the second delayed .8 s. THE keyframes SHALL be: 0% no offset and opacity 0, 25% opacity .9, 100% 36 px up and opacity 0.
7. THE card text SHALL show the title at weight 600 and .95 rem, the detail in `--ink-soft` at .85 rem with margin-top .2 rem, and the due tag in mono 700 .72 rem amber, inline-block, margin-top .5 rem.
8. WHEN an action is done, THE card SHALL drop to opacity .5 and the title SHALL be struck through.
9. THE done state SHALL NOT depend on color alone: the title strike-through and the "N of M done" text SHALL also show it.
10. WHERE Reduced_Motion is set, THE Checklist SHALL show no bubbles, no bubble layer movement and no fill transitions.

### Requirement 8: Checklist persistence

**User Story:** As a farmer, I want my checked steps to survive a reload, so that I do not lose my progress.

#### Acceptance Criteria

1. WHEN a Tube changes, THE Checklist SHALL save the checked action ids as a JSON array in `localStorage` under the key `ph-actions`.
2. THE Checklist SHALL read the saved ids after mount, so that the server HTML and the first client render match.
3. THE Checklist SHALL ignore saved ids that are not in the current actions list, and SHALL ignore saved data that is not a JSON array of strings.
4. IF `localStorage` throws on read or write, THEN THE Checklist SHALL keep working for the session without storage.
5. THE "N of M done" count and the Progress_Tube width SHALL always match the checked ids that exist in the list.

### Requirement 9: Scope bezel, header and chip

**User Story:** As a farmer, I want each past measurement on its own instrument, so that I can compare this year with the others.

#### Acceptance Criteria

1. THE history grid SHALL show three Scopes in three columns with gap 1 rem, and one column below 860 px.
2. THE Scopes SHALL be: Rainfall from `history.rain`, unit "in", one decimal (for example 6.7); Corn price from `history.price`, unit "/bu", format $0.00 (for example $4.15); Yield from `history.yield`, unit "bu/ac", whole number (for example 188).
3. THE bezel SHALL have padding 1 rem, background `linear-gradient(180deg, #1c1e38, #111226)`, border `#34375f`, radius 14 px and `box-shadow: inset 0 1px 0 rgba(255,255,255,.06)` plus the shadow token.
4. THE bezel SHALL show two 10 px metal screws at top 11 px, one at right 12 px rotated 38 deg and one at right 27 px rotated -24 deg.
5. EACH screw SHALL use a dark slot `linear-gradient(0deg, transparent 40%, #1c1917 40% 60%, transparent 60%)` over `radial-gradient(circle at 32% 28%, #e4e4e7, #71717a 60%, #27272a)` with `box-shadow: 0 1px 2px rgba(0,0,0,.6)`, and SHALL be hidden from assistive technology.
6. THE Scope title SHALL be mono 700 .68 rem with .14 em spacing, uppercase, `--ink-soft`, with padding-right 2.8 rem.
7. THE Scope SHALL show the value for the Selected_Year in Space Grotesk 700 at 1.75 rem with letter spacing -.01 em and margin-top .35 rem, with the unit at .85 rem, weight 500, `--ink-soft`.
8. IF the selected value is null, THEN THE Scope SHALL show "n/a" instead of the value.
9. THE Average SHALL be the mean of every year of the series that has a value, except the Selected_Year.
10. THE percent SHALL be the rounded value of (value minus Average) over Average, times 100, using JavaScript `Math.round`.
11. THE Chip text SHALL be "N% below average" for a negative percent, "N% above average" for a positive percent, and "Right on average" exactly when the rounded percent is 0.
12. FOR Corn price and Yield, THE Chip SHALL be red on `--red-dim` when the percent is below 0, and teal on `--teal-dim` otherwise.
13. FOR Rainfall, THE Chip SHALL be red when the absolute percent is above 15, and teal otherwise.
14. IF the selected value is null, THEN THE Chip SHALL read "Not published" in `--ink-faint` on `--bg-soft`.
15. IF no other year has a value, THEN THE Chip SHALL read "No average yet" in the same faint style, and THE Scope SHALL draw no Baseline.
16. IF the Average is 0, THEN THE Scope SHALL treat the average as not available, because a percent cannot be computed.
17. THE Chip style SHALL be margin-top .3 rem, padding .15 rem .55 rem, pill radius, .78 rem and weight 700.
18. THE Chip SHALL always carry words, so that the comparison is never shown by color alone.

### Requirement 10: Scope screen and bars

**User Story:** As a farmer, I want to see every year as a bar, so that I can spot the unusual ones.

#### Acceptance Criteria

1. THE screen SHALL be relative, margin-top 1 rem, 8 rem high, radius 8 px, border `#23401a`, hidden overflow.
2. THE screen SHALL use these background layers, top to bottom: `repeating-linear-gradient(0deg, rgba(0,0,0,.28) 0 1px, transparent 1px 3px)`, `linear-gradient(rgba(132,204,22,.11) 1px, transparent 1px) 0 0/100% 25%`, `linear-gradient(90deg, rgba(132,204,22,.11) 1px, transparent 1px) 0 0/10% 100%`, `radial-gradient(ellipse at 50% 40%, #0f2611, #040a05 85%)`.
3. THE screen SHALL have `box-shadow: inset 0 0 24px rgba(0,0,0,.85), inset 0 0 2px rgba(132,204,22,.45)`.
4. THE screen SHALL show a "CH1" tag at top 5 px, left 6 px, above the Bars, in mono 700 .56 rem, `#bef264`, background `rgba(4,10,5,.85)`, padding 1 px 4 px and radius 3 px.
5. THE Scope SHALL draw one Bar per entry of `history.years`, in a flex row with gap 2.4%, aligned to the bottom.
6. THE Bar height SHALL be the value divided by (the series maximum times 1.08), as a percent, using non-null values only for the maximum, so that the tallest Bar stays below 100%.
7. FOR a null year, THE Scope SHALL draw an empty Bar with no height.
8. THE Bar SHALL use fill `rgba(132,204,22,.22)`, a 2 px top border `rgba(190,242,100,.85)`, `box-shadow: 0 -2px 10px rgba(132,204,22,.25)` and radius 1 px, and on hover SHALL show `brightness(1.35)`.
9. THE Bar of the Selected_Year SHALL use fill `rgba(245,158,11,.3)`, top border `#fcd34d` and `box-shadow: 0 -2px 16px rgba(245,158,11,.65)`.
10. WHEN 30% of a screen is first visible, THE Bars SHALL grow from the bottom (scaleY 0 to 1) over .6 s `cubic-bezier(.2,.8,.2,1)`.
11. WHILE a Scope has not yet been hydrated or has not yet become visible, AND scripts are enabled without Reduced_Motion, THE Bars SHALL be drawn at zero height, and IF the Scope is not hydrated 6 seconds after load, THEN the Bars SHALL show at full height.
12. WHERE Reduced_Motion is set OR scripts are off, THE Bars SHALL show at full height with no animation.

### Requirement 11: Baseline and year axis

**User Story:** As a farmer, I want a line showing the usual level and a readable year scale, so that I can read each Bar.

#### Acceptance Criteria

1. THE Baseline SHALL be a dashed 2 px line in `rgba(232,121,249,.75)` at the Average height, above the Bars, using the same height scale as the Bars.
2. THE Baseline SHALL end, 5 px from the right edge of the screen, in a chip centered vertically on the line, reading "avg " followed by the Average in the series format, in mono .6 rem with line height 1.1 rem, `#f5d0fe`, background `rgba(4,10,5,.88)`, border `rgba(232,121,249,.5)`, padding 0 5 px and radius 3 px.
3. FOR the 2026 data, THE three Baseline chips SHALL read "avg 8.9", "avg $4.47" and "avg 190".
4. THE year axis SHALL sit under the screen with margin-top .4 rem and gap 2.4% aligned with the Bars, in mono .6 rem `--ink-soft`.
5. THE axis SHALL show two-digit years, with every other year hidden, and THE Selected_Year SHALL always be visible, in amber and bold.
6. THE axis SHALL keep the hidden years in layout so the visible labels line up with their Bars.

### Requirement 12: Scope tooltip and text alternative

**User Story:** As a farmer, I want to read the exact value of any year, so that I do not have to guess from the bar.

#### Acceptance Criteria

1. THE Scope SHALL show one tooltip, shared by its Bars, that follows the pointer: its left edge sits 14 px to the right of the pointer and its top edge sits at the pointer y minus 12 px, with no upward shift by its own height.
2. THE tooltip SHALL be `position: fixed`, background `--card-hi`, border `--line`, radius 8 px, padding .4 rem .6 rem, mono 500 .74 rem, the shadow token, without wrapping.
   WHEN it shows, IT SHALL fade in and move up from 4 px lower, with opacity and transform transitions of .1 s. WHERE Reduced_Motion is set, THE transitions SHALL be removed.
3. THE tooltip SHALL show the year in bold lime followed by " · " and the value with its unit, for example "2026 (selected) · 6.7 in" and "2026 (selected) · $4.15 /bu". The text "(selected)" SHALL appear only for the Selected_Year.
4. FOR a null year, THE tooltip SHALL read "{year} · not published".
5. WHEN the tooltip would run past the right edge of the viewport, THE tooltip SHALL flip to the left of the pointer.
6. ON touch, WHEN a Bar is tapped, THE tooltip SHALL show for that Bar, and WHEN anything else is tapped, THE tooltip SHALL hide.
7. EACH screen SHALL have a text alternative with the selected value and the Average, for example "Rainfall 2026: 6.7 in, average 8.9 in". IF the selected value is null, THEN it SHALL say "not published" instead of the value. IF there is no Average, THEN it SHALL leave the average out.

### Requirement 13: Subscribe panel

**User Story:** As a farmer, I want to ask for an email alert, so that I hear about changes without checking back.

#### Acceptance Criteria

1. THE Subscribe_Panel SHALL use `linear-gradient(135deg, rgba(132,204,22,.10), var(--card) 55%)`, border `#33451b`, radius 16 px, padding 1.4 rem and the shadow token.
2. THE panel SHALL show an h2 at 1.15 rem with margin-bottom .3 rem reading "🔔 Stay on top of this field".
3. THE panel SHALL show a paragraph in `--ink-soft` at .9 rem, maximum width 34 rem, margin-bottom 1 rem, reading "Get an email the moment risk changes for your crop, plus an optional weekly summary so you never have to remember to check back."
4. THE form SHALL be a flex row that wraps, with gap .6 rem.
5. THE email input SHALL be required, with the placeholder "you@example.com", flex 1, minimum width 13 rem, background `--bg-soft`, border `--line`, radius 8 px, padding .6 rem .8 rem and .9 rem text, with an accessible name.
6. WHEN the input has focus, ITS border SHALL turn lime and it SHALL show no outline.
7. THE panel SHALL show two checkboxes, both checked, with the lime accent color, labeled "Alert me when risk level changes" and "Weekly summary every Monday", in a wrapping row with gap 1.25 rem and margin-top .8 rem, .85 rem, `--ink-soft`. EACH label SHALL be a flex row with gap .5 rem.

### Requirement 14: Knife switch

**User Story:** As a farmer, I want a clear action to subscribe, so that I know it worked.

#### Acceptance Criteria

1. THE submit SHALL be a lever button with a lime background, the text "Notify me" in `#0b0c18`, Inter 800 .92 rem, radius 8 px, padding .3 rem 1.15 rem .3 rem .55 rem, flex, gap .55 rem.
2. ON hover, THE button SHALL show `box-shadow: 0 0 20px rgba(132,204,22,.6)` and `brightness(1.06)`. ON active, it SHALL move down 1 px.
3. THE button SHALL contain a knife switch SVG, `viewBox="0 0 90 56"`, shown at 46 px by 29 px and hidden from assistive technology, with: a base rect (x 6, y 42, width 78, height 10, rx 3, `#365314`), two contact rects (x 57 and x 67, y 32, width 6, height 12, rx 1, `#1a2e05`), a pivot circle (cx 20, cy 40, r 5.5, `#1a2e05`), and a handle group made of a blade rect (x 20, y 37.5, width 52, height 5, rx 2.5, `#0b0c18`) and a red grip rect (x 68, y 31, width 18, height 17, rx 4, `#e11d48`).
4. THE handle SHALL rotate around (20,40) with `transform-box: view-box`: -58 deg at rest, -40 deg on hover, 0 deg when thrown, with a transition of .45 s `cubic-bezier(.5,1.9,.5,1)`.
5. THE SVG SHALL contain a spark path `M64 28l4-9 2 7 7-5-3 8 8 0-7 4` with fill `#fde047`, stroke `#0b0c18` at 1.5 and round joins, hidden until thrown, then flashing 3 times with `.5s steps(2)`.
6. WHILE thrown, THE button SHALL keep `box-shadow: 0 0 24px rgba(132,204,22,.75)`.
7. WHEN the form is submitted with a valid email, THE switch SHALL be thrown, the button label SHALL become "It's alive ✓", and the note "You're set. Design preview only: no email is sent yet." SHALL appear below the form, in .78 rem `--ink-faint` with margin-top .8 rem, inside a polite live region.
8. THE Subscribe_Panel SHALL NOT make any network request, SHALL NOT store the email anywhere, and SHALL NOT call a Pages Function.
9. WHILE the island is not hydrated, THE submit button SHALL be disabled, so that a form submission without scripts cannot send the email in a URL.
10. WHERE Reduced_Motion is set, THE handle SHALL have no transition and the spark SHALL not flash. THE thrown state SHALL still show through the handle position, the glow, the label and the note.
11. IF the email is empty or invalid, THEN THE browser validation SHALL stop the submission, and the switch SHALL stay at rest.

### Requirement 15: Source board

**User Story:** As a farmer, I want to see which sources fed the report and whether each one worked, so that I can trust or question it.

#### Acceptance Criteria

1. THE Board SHALL show a grid with gap .7 rem and one `details` element per entry of `store.sources`, in file order, each with `--card` background, a border and radius 12 px.
2. THE summary SHALL be a flex row, centered, with gap .7 rem, weight 600, padding .85 rem 1 rem .85 rem .6 rem and no default marker, holding in order: the plug, the source name, the status tag, the chevron.
3. THE plug SHALL be a cable 26 px by 3 px with radius 2 px in the source color with `box-shadow: 0 0 8px` of the same color, followed by an 18 px plug icon with margin-left -2 px.
4. THE plug icon SHALL be an SVG with `viewBox="0 0 24 24"` and the paths `M5 8h10a4 4 0 010 8H5z` and `M15 10h5M15 14h5`, fill `--card-hi` and stroke in the source color at 1.6.
5. THE status tag SHALL have margin-left .4 rem and mono 700 .72 rem, reading "✓ Retrieved" in teal or "✕ Unavailable" in red.
6. THE chevron SHALL be the same as the Notebook chevron.
7. IF a source is unavailable, THEN ITS cable SHALL be dashed (5 px on, 4 px off), at opacity .6, without glow.
8. THE body SHALL have padding 0 1 rem 1 rem 2.4 rem and `--ink-soft` text at .88 rem.
9. FOR a retrieved source, THE body SHALL show the `provides` text and the `endpoint` in a code block with margin-top .5 rem, `--bg-soft`, padding .5 rem .6 rem, radius 8 px, break-all wrapping and mono 500 .74 rem `--ink-faint`.
10. FOR an unavailable source, THE body SHALL read "We could not reach {name}, so no {kind} signal appears anywhere in this report. We never guess a value when a source fails.", where kind is weather, market or news.
11. THE status SHALL always be shown in words as well as color.

### Requirement 16: Reactivity

**User Story:** As the project owner, I want the sections to follow the selected season, so that the time machine in round 4 needs no changes here.

#### Acceptance Criteria

1. WHEN `store.year` changes, THE Notebook SHALL show the observations of the new season, with the first entry open.
2. WHEN `store.year` changes, EACH Scope SHALL show the new value, Chip, Average, Baseline, selected Bar, axis highlight and text alternative, without a reload.
3. WHEN `store.sources` changes, THE Board SHALL update its rows.
4. THE Checklist SHALL not depend on `store.year`, because the actions list does not.
5. THE components SHALL read the season and history through computed values, and SHALL NOT copy them into local state.

### Requirement 17: Motion, accessibility and contrast

**User Story:** As any visitor, I want motion that is optional and text I can read.

#### Acceptance Criteria

1. WHERE Reduced_Motion is set, THE sections SHALL show final states for the Bars, the Tubes, the Progress_Tube, the spark and the knife switch.
2. THE section text SHALL meet WCAG AA contrast (4.5:1) against its actual background.
3. THE round SHALL show a visible focus ring on every interactive element, including the details summaries, the Tubes, the email input, the checkboxes and the lever button.
4. THE interactive hit areas SHALL be at least 40 px on touch viewports.
5. THE round SHALL show no color-only risk signal: every chip, status tag and pill SHALL carry words.
6. THE round SHALL add no info icons.

### Requirement 18: Small fix from round 2

#### Acceptance Criteria

1. THE `Instrument.vue` pill SHALL use margin-top .7 rem, matching the verdict pill.

### Requirement 19: Tests

**User Story:** As the project owner, I want the data logic proven for every input, so that the charts never show a wrong number.

#### Acceptance Criteria

1. THE percent against the Average SHALL be tested with fast-check to never use the selected year or a null year, for any series and selected index.
2. THE year axis SHALL be tested with fast-check to always show the selected year, for any length and index.
3. THE Bar heights SHALL be tested with fast-check to stay between 0% and 100% for any series, including nulls.
4. THE Chip text SHALL be tested with fast-check to be "Right on average" exactly when the rounded percent is 0.
5. THE Sources_Fixture parse test SHALL pass, and a bad id and a duplicate id SHALL each throw with the field path.
6. A source marked unavailable SHALL be tested to produce the dashed cable and the unavailable copy with its kind, for each of weather, market and news.
7. THE checklist count SHALL be tested to match the checked ids and to ignore unknown ids and malformed saved data.
8. THE season-year check in the parser SHALL be tested.
9. Rounds 1 and 2 checks SHALL still pass.

### Requirement 20: Scope guards and delivery

#### Acceptance Criteria

1. THE round SHALL add no visual element, copy or decoration beyond what this spec and the design system describe.
2. THE round SHALL make no network request to Open-Meteo, USDA NASS or GDELT, no request on subscribe, and SHALL expose no API key.
3. THE round SHALL NOT add a season selector or time machine.
4. THE round SHALL NOT enable any crop or zone other than Corn and Story County, IA.
5. THE round SHALL install nothing on the host machine.
6. THE round SHALL show no horizontal scroll at 375, 768, 1280 and 1440 px.
7. THE round SHALL save screenshots of each section at 375, 768, 1280 and 1440 px in `docs/screenshots/lab-03-sections/`.
8. AT the end of the round, THE project SHALL propose one commit with the file list and message, and SHALL wait for the owner's approval before committing.
