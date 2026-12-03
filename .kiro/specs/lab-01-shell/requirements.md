# Requirements: Lab 01, Shell

## Introduction

Round 1 of the "Frankenstein field lab" build. It delivers the project scaffold changes, the design tokens, the page shell, the sticky header and the footer. Page sections exist only as empty placeholders with their section heads. Hero, observations, actions, history, subscribe, sources and the specimen aside are built in later rounds.

Visuals follow `.kiro/steering/design-system.md`. Content and data rules follow `.kiro/steering/product-principles.md` and keep priority over visuals. Scope stays at one crop (Corn) and one county (Story County, IA). Every other crop and zone is a disabled "Coming soon" entry with no data behind it.

## Glossary

- **Shell**: The page frame rendered by `LabLayout.astro`: lab fog, vignette, two-column layout, header, section skeleton, footer.
- **Top_Bar**: The sticky header row (`TopBar.vue`).
- **Sub_Bar**: The full-width strip under the Top_Bar shown below 1200 px.
- **Lab_Select**: The reusable dropdown (`LabSelect.vue`) used for the Crop selector and the Zone selector.
- **Section_Nav**: The five-link navigation in the Top_Bar.
- **Lab_Nav**: The full-screen mobile menu (`LabNav.vue`).
- **Section_Head**: The icon, eyebrow, h2 and count block (`SectionHead.astro`).
- **Stitch_Divider**: The dashed divider with two slanted stitches (`StitchDivider.astro`).
- **Ghost_Mark**: The brand tile with the ghost and corn sprout (`GhostMark.astro`).
- **Specimen_Aside**: The empty right-hand column reserved for the 3D specimen (round 4).
- **Placeholder_Section**: A section body left empty in this round.
- **Tokens**: The CSS custom properties defined in `src/styles/tokens.css`.

## Requirements

### Requirement 1: Design system steering file

**User Story:** As the project owner, I want the design system stored as a Kiro steering file, so that every later round follows the same visual rules.

#### Acceptance Criteria

1. THE project SHALL contain `.kiro/steering/design-system.md` whose content, including front matter, is exactly the text supplied by the owner.
2. THE project SHALL leave `.kiro/steering/product-principles.md` unchanged.
3. THE design system file SHALL govern visuals only, and WHERE it and `product-principles.md` conflict on content or data rules, THE product principles SHALL take priority.

### Requirement 2: Scaffold reuse and theme

**User Story:** As the project owner, I want the existing Astro scaffold adapted rather than recreated, so that the stack stays as agreed.

#### Acceptance Criteria

1. THE project SHALL reuse the existing Astro 5, Vue 3 and Tailwind v4 setup, with static output, `@astrojs/vue` and `@tailwindcss/vite`.
2. THE project SHALL NOT run a project generator and SHALL NOT change the framework, styling or hosting choices.
3. THE round SHALL add no dependency that it does not use, and SHALL record each dependency it adds with the reason.
4. THE project SHALL define every token listed in the design system as a CSS custom property in `src/styles/tokens.css` and expose them to Tailwind through `@theme`.
5. THE `src/styles/global.css` file SHALL import `tokens.css`, set the body background to `--bg` and the body text color to `--ink`, and SHALL NOT retain the light stone theme.
6. THE Shell SHALL load Space Grotesk (500, 600, 700) and Inter (400 to 700) from Google Fonts with `display=swap`.
7. THE Shell SHALL use Space Grotesk for h1, h2 and large numbers, Inter for UI text with line height 1.5, and the monospace stack from the design system for instrument labels, eyebrows, nav links and timestamps.
8. THE form controls SHALL set `font-family` explicitly.
9. THE round SHALL NOT modify `src/data/types.ts`, `src/lib/baseline.ts`, `src/lib/baseline.test.ts`, `src/components/InfoTip.vue` or `src/components/HistoricalChart.vue`.
10. THE round SHALL NOT modify anything under `.kiro/specs/ui-prototype/` or `prototype/`.

### Requirement 3: Page shell and atmosphere

**User Story:** As a farmer, I want a consistent dark lab page frame, so that the report feels like one instrument.

#### Acceptance Criteria

1. THE `src/pages/index.astro` page SHALL render through `LabLayout.astro`.
2. THE Shell SHALL render three fixed, blurred (50 px) radial fog blobs: lime top left, magenta right and sky bottom, with the colors and drift durations (40 s, 48 s, 56 s, alternate) from the design system, and with pointer events disabled.
3. THE Shell SHALL render a fixed full-screen vignette using `box-shadow: inset 0 0 160px 20px rgba(0,0,0,.5)` with pointer events disabled.
4. THE Shell SHALL limit content width to 80 rem with 1.25 rem side padding.
5. WHEN the viewport is 1150 px wide or more, THE Shell SHALL lay out two columns of `1fr` and `25rem`, and THE right column SHALL be an empty Specimen_Aside that is sticky, full viewport height and vertically centered.
6. WHILE the viewport is narrower than 1150 px, THE Shell SHALL NOT display the Specimen_Aside and SHALL NOT load any 3D library.
7. THE Shell SHALL give every section `scroll-margin-top: 8.5rem`.
8. THE Shell SHALL NOT use film grain, a glowing rail under the Top_Bar, or any other direction listed under "Rejected directions".

### Requirement 4: Section skeleton

**User Story:** As the project owner, I want every section present in order with its head, so that later rounds only fill in bodies.

#### Acceptance Criteria

1. THE Shell SHALL render these sections in this order: `#overview` (no Section_Head), `#why`, `#actions`, `#history`, the subscribe block (no Section_Head), `#sources`.
2. THE `#why` Section_Head SHALL show the flask icon, eyebrow "EXP. 02 / OBSERVATIONS", h2 "Why we say this" and count "4 observations".
3. THE `#actions` Section_Head SHALL show the pipette icon, eyebrow "EXP. 03 / PROCEDURE", h2 "What to do this week" and count "4 actions".
4. THE `#history` Section_Head SHALL show the pulse icon, eyebrow "EXP. 04 / READINGS", h2 "This year vs. past years" and count "2012 to 2026 · hover a bar".
5. THE `#sources` Section_Head SHALL show the plug icon, eyebrow "EXP. 05 / POWER SUPPLY", h2 "Where the facts came from" and count "3 sources".
6. THE Section_Head SHALL render a 28 px line icon with stroke `--lab`, width 1.8 and the lime drop shadow, a mono eyebrow at .6 rem with `--lab` and .16 em spacing above an h2 at 1.2 rem, and a mono count at .75 rem with `--ink-faint` on the right.
7. THE Shell SHALL render a Stitch_Divider between each pair of consecutive sections, with margin `2.5rem 0`.
8. THE Stitch_Divider SHALL draw a 1 px dashed `--line` rule with a 10 px dash and 8 px gap, and two 9 px stitches rotated 20 deg and -20 deg placed 46 px either side of center.
9. THE Placeholder_Section bodies SHALL contain no copy, no visual element and no decoration beyond what this spec describes.
10. THE Section_Head icons SHALL be decorative and hidden from assistive technology, and the h2 SHALL carry the section name.

### Requirement 5: Top bar and brand

**User Story:** As a farmer, I want a recognizable, always-visible header, so that I can orient myself on the page.

#### Acceptance Criteria

1. THE Top_Bar SHALL be sticky at the top of the page, with a flex row, gap .75 rem, padding `.75rem 1.25rem` and a 1 px bottom border `#2f3260`.
2. THE Top_Bar SHALL draw its background on a `::before` pseudo element using the scanline and gradient layers and `backdrop-filter: blur(12px)` from the owner's brief, so that fixed-position children are not trapped.
3. THE Top_Bar SHALL order its content left to right as: Ghost_Mark and brand name, Crop selector, Zone selector, Section_Nav (pushed right), timestamp, install button.
4. THE Ghost_Mark SHALL be a 56 px tile (40 px below 700 px) with radius 12 px, the border, background and shadow from the design system, containing the SVG with the exact sprout, body, eyes and mouth geometry given.
5. THE Ghost_Mark SHALL float over 3.2 s and blink over 5 s as specified.
6. THE brand name "Phantom Harvest" SHALL use Space Grotesk 700 at 1.1 rem, SHALL have no subtitle, and SHALL be hidden below 1050 px.
7. THE Top_Bar SHALL NOT contain screws, rivets, status LEDs, or the text "Live" or "Replay".
8. THE Ghost_Mark SVG SHALL be decorative, and the brand link SHALL have an accessible name "Phantom Harvest".

### Requirement 6: Crop and zone selectors

**User Story:** As a farmer, I want to see which crop and zone the report covers, and see that others are not available yet, so that I am not misled.

#### Acceptance Criteria

1. THE Lab_Select SHALL render a button showing a two-line key and value: key in mono 700 .5 rem, .18 em, uppercase, `--lab` ("CROP" or "ZONE"), value in Inter 600 .82 rem.
2. THE Lab_Select button SHALL use radius 9 px, padding `.32rem .55rem .32rem .6rem`, gap .5 rem, the gradient background, border and inset shadow from the brief, and a hover border of `rgba(132,204,22,.5)`.
3. THE Lab_Select SHALL show a 15 px chevron (`M6 9l6 6 6-6`, stroke width 2.6, round caps) in `--ink-faint`, in `--lab` on hover and while open, rotated 180 deg while open.
4. THE Crop selector SHALL show "🌽 Corn" and THE Zone selector SHALL show "📍 Story County, IA", and below 700 px THE Zone selector SHALL show "📍 Story Co.".
5. THE Crop menu SHALL list Corn as Live and Soybeans, Wheat, Cotton, Rice, Sorghum, Barley and Oats as Coming soon, with their emoji.
6. THE Zone menu SHALL list Story County, IA as Live, and Boone, Polk, Linn, Black Hawk and Dallas counties of Iowa, and Illinois, Nebraska, Kansas and Minnesota as Coming soon.
7. THE Lab_Select menu SHALL use `--card-hi`, a `--line` border, radius 12 px, the shadow token, padding .4 rem, minimum width 16 rem and maximum height 20 rem with scrolling.
8. THE Lab_Select menu SHALL start with a sticky search input ("Search crops..." or "Search counties or states...") that filters items by keyword, case-insensitive.
9. IF the search matches no item, THEN THE Lab_Select SHALL show "No crops match your search." for the Crop menu or "No matches. More regions are coming soon." for the Zone menu.
10. THE Lab_Select item SHALL show the emoji, the name and a status pill on the right: "Live" teal on `--teal-dim`, or "Coming soon" in `--ink-faint` on `--bg-soft`.
11. THE Coming soon item SHALL be disabled, with opacity .6, a not-allowed cursor, and SHALL NOT be selectable by pointer or keyboard.
12. WHEN a Live item is activated, THE Lab_Select SHALL keep the same value, close the menu and return focus to the button.
13. WHILE one Lab_Select menu is open, WHEN the other Lab_Select is opened, THE first menu SHALL close, so that only one menu is open at a time.
14. WHEN the user clicks outside an open menu or presses Escape, THE Lab_Select SHALL close the menu, and on Escape SHALL return focus to the button.
15. WHILE the viewport is narrower than 700 px, THE open menu SHALL be `position: fixed` with left and right .75 rem, top equal to the button bottom plus 8 px, and maximum height 60 vh.
16. THE Lab_Select SHALL be fully operable by keyboard with listbox semantics: `aria-haspopup="listbox"` and `aria-expanded` on the button, `role="listbox"` and `role="option"` with `aria-selected` and `aria-disabled` on items, arrow keys to move, Enter to choose, and an accessible name on the search input.
17. THE Lab_Select SHALL NOT show a status LED.
18. THE Lab_Select data SHALL contain no values, series or scores for any Coming soon item.

### Requirement 7: Section navigation

**User Story:** As a farmer, I want links to jump to each part of the report and to see where I am, so that I can navigate quickly.

#### Acceptance Criteria

1. THE Section_Nav SHALL contain links Overview, Why, Actions, History and Sources, pointing to `#overview`, `#why`, `#actions`, `#history` and `#sources`.
2. THE Section_Nav links SHALL use mono 600 .68 rem, .13 em spacing, uppercase, `--ink-soft` and a 2 px transparent bottom border.
3. WHEN a section crosses the observer band (`rootMargin: -35% 0px -55% 0px`), THE Section_Nav SHALL mark its link active with color `#d9f99d`, border `--lab` and a lime text shadow.
4. WHEN a link is active, THE Section_Nav SHALL set `aria-current="true"` on it.
5. WHILE the viewport is narrower than 700 px, THE Section_Nav SHALL be hidden.

### Requirement 8: Timestamp, install button and sub bar

**User Story:** As a farmer, I want to see when the report was last updated, and install the app when possible.

#### Acceptance Criteria

1. THE Top_Bar SHALL show a 14 px calendar line icon and the text "Updated Jul 15, 2026 · 6:00 AM" in mono .7 rem and `--ink-faint`, with no "Live" text.
2. THE timestamp text SHALL come from one constant in `src/data/shell-content.ts`, marked as a placeholder to be replaced by the real report time in a later round.
3. THE install button SHALL use radius 8 px, mono 700 .66 rem, .1 em, uppercase, a download icon, a `--card` background and a `--lab` hover border.
4. WHEN the browser fires `beforeinstallprompt`, THE install button SHALL become visible, and WHEN the user activates it, THE page SHALL call the saved prompt.
5. IF `beforeinstallprompt` never fires, THEN THE install button SHALL stay hidden.
6. WHILE the viewport is narrower than 1200 px, THE timestamp and install button SHALL appear in the Sub_Bar instead of the Top_Bar.
7. THE Sub_Bar SHALL be full width, with background `linear-gradient(90deg, #142008, #0f1a0b)`, bottom border `rgba(132,204,22,.25)`, text `#b5d98a`, padding `.35rem 1.25rem` and space-between layout, and THE install button inside it SHALL be a small transparent outlined button.
8. THE Top_Bar and Sub_Bar SHALL stay together as one sticky header.

### Requirement 9: Mobile lab nav

**User Story:** As a farmer on a phone, I want a full-screen menu, so that I can reach every section with one thumb.

#### Acceptance Criteria

1. WHILE the viewport is narrower than 700 px, THE Top_Bar SHALL show a hamburger button at the far right, SHALL NOT wrap, and SHALL use gap .45 rem and padding `.55rem .75rem`.
2. WHEN the hamburger is activated, THE Lab_Nav SHALL open as a full-screen overlay with the specified radial and dark background, and SHALL play an "ignite" flicker of .75 s (opacity 0, 1, .15, .9, .3, 1).
3. THE Lab_Nav SHALL show the lightning bolt SVG at the top right (lime stroke 3, opacity .13), two neck bolts at the top left, a round close button at the top right and the eyebrow "SPECIMEN INDEX".
4. THE Lab_Nav SHALL list the five section links in Space Grotesk 700 at 2 rem, each with a lime mono number "01" to "05" and a dashed lime stitch underline.
5. THE Lab_Nav links SHALL jolt in from `translateX(-22px) rotate(-2deg)` over .5 s with `cubic-bezier(.2,1.7,.4,1)`, staggered 70 ms, starting after 350 ms.
6. WHILE the Lab_Nav is open, THE page SHALL lock body scroll.
7. WHEN the user taps a link, presses Escape or activates the close button, THE Lab_Nav SHALL close, and on link tap SHALL scroll to the section.
8. WHILE the Lab_Nav is open, THE Lab_Nav SHALL expose `role="dialog"` with `aria-modal="true"`, move focus into the overlay, keep Tab focus inside it, and, WHEN closed by Escape or the close button, return focus to the hamburger. WHEN closed by a link tap, focus SHALL follow the anchor.
9. THE neck bolt SHALL follow the design system geometry: 18 px, metallic radial gradient, dark cross slot, lime glow, custom rotation.

### Requirement 10: Footer

**User Story:** As a farmer, I want a clear note on what this report is and is not, so that I use it properly.

#### Acceptance Criteria

1. THE Footer SHALL have a top border, background `rgba(18,19,38,.85)` and a maximum width of 80 rem.
2. THE Footer SHALL show the disclaimer text exactly as supplied in the owner's brief.
3. THE Footer SHALL show three links: "How we get and process this data", "View raw sources" and "Contact".
4. THE Footer SHALL contain a `<details>` element for the methodology, with the exact supplied text.
5. THE Footer SHALL show the credit line in mono: 3D model: "Ear of corn" by Poly by Google, CC-BY 4.0.
6. THE Footer text SHALL meet WCAG AA contrast against its background, using `--ink-soft` for secondary text and the credit line.

### Requirement 11: Motion, accessibility and responsiveness

**User Story:** As any visitor, I want motion that is meaningful and optional, and a page that works with a keyboard and on a phone.

#### Acceptance Criteria

1. WHERE the user has `prefers-reduced-motion: reduce`, THE Shell SHALL disable fog drift, ghost float and blink, ignite flicker and link jolt, and SHALL show their final states.
2. THE Shell SHALL show a visible focus ring on every interactive element.
3. THE Shell text SHALL meet WCAG AA contrast (4.5:1 for text, 3:1 for graphics) against its actual background, with the design tokens as given.
4. THE Shell SHALL cause no horizontal scroll at 375, 768, 1280 and 1440 px widths.
5. THE interactive hit areas SHALL be at least 40 px on touch viewports.

### Requirement 12: Scope guards

**User Story:** As the project owner, I want this round to build only what I described, so that I can review it quickly.

#### Acceptance Criteria

1. THE round SHALL add no visual element, copy or decoration beyond what this spec and the design system describe.
2. THE round SHALL add no data, score, chart or series, and SHALL make no network request to Open-Meteo, USDA NASS or GDELT.
3. THE round SHALL expose no API key to the client.
4. THE round SHALL NOT enable any crop or zone other than Corn and Story County, IA.
5. THE round SHALL build to static output with `npm run build` inside Docker, and `npm run check` and `npm test` SHALL pass.
6. THE round SHALL install nothing on the host machine.
