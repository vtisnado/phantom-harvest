# Requirements: UI Prototype

## Introduction

A static Astro + Vue + Tailwind prototype of the final Phantom Harvest report view for Story County, Iowa corn. It uses sample content only. There is no backend, no live data and no API call. Its purpose is to validate look, feel and plain-language presentation before the real data pipeline is built.

This spec is about presentation only. It contains no data fusion logic.

## Glossary

- **Report_Page**: The single static page that renders the crop risk report.
- **Sample_Report**: A typed, in-repo object holding placeholder content for the report, including historical series.
- **Claim**: One plain-language statement in the report that is backed by one or more sources.
- **Citation**: A numbered marker on a Claim that links to a Source_Card.
- **Source_Card**: A block describing one data source (name, what it provided, query or link, retrieval date, status).
- **Historical_Chart**: A Vue component that shows the current-year value against prior years and the historical baseline.
- **Info_Tip**: A single reusable Vue component: an info icon button that opens a plain-language explanation when clicked or tapped.
- **Baseline**: The mean of the prior-year values shown in a Historical_Chart.

## Requirements

### Requirement 1: Risk assessment summary

**User Story:** As a farmer, I want to see at a glance whether my corn is at risk, so that I know if I need to act.

#### Acceptance Criteria

1. THE Report_Page SHALL display the county (Story County, Iowa), the crop (corn) and the report date at the top of the page.
2. THE Report_Page SHALL display an overall risk level using one of the words "Low", "Moderate" or "High".
3. THE Report_Page SHALL pair the risk level with a text label and an icon in addition to color.
4. THE Report_Page SHALL display a one-sentence plain-language headline explaining the risk level.
5. WHILE the page renders Sample_Report content, THE Report_Page SHALL display a visible banner stating that the content is sample data and not a real assessment.

### Requirement 2: Cited claims

**User Story:** As a farmer, I want to see why the crop is rated this way and where each fact came from, so that I can trust or check it.

#### Acceptance Criteria

1. THE Report_Page SHALL list the Claims that support the risk level, each written in plain language.
2. THE Report_Page SHALL attach at least one Citation to every Claim.
3. WHEN a user activates a Citation, THE Report_Page SHALL navigate to the matching Source_Card on the same page.
4. THE Sample_Report data model SHALL make a Claim without a source reference a type error, so that uncited claims cannot be rendered.
5. THE Report_Page SHALL show Claims from each of the three source types: weather, market and news.

### Requirement 3: Three cited sources

**User Story:** As a farmer, I want to see exactly which three data sources were used, so that I can verify the report.

#### Acceptance Criteria

1. THE Report_Page SHALL display exactly three Source_Cards: Open-Meteo (weather), USDA NASS QuickStats (crop prices and yield) and GDELT (news).
2. EACH Source_Card SHALL display the provider name, a one-line description of what it provided, the query or link used, the retrieval date, and a status of "Retrieved" or "Unavailable".
3. IF a Source_Card status is "Unavailable", THEN THE Source_Card SHALL display a plain-language message saying that the source could not be reached and that no value is shown for it.
4. THE Source_Card SHALL NOT display any value for a source whose status is "Unavailable".

### Requirement 4: Historical reference chart

**User Story:** As a farmer, I want to compare this year with past years, so that I can tell whether a reading is normal.

#### Acceptance Criteria

1. THE Report_Page SHALL render a Historical_Chart for weather (rainfall), price and yield.
2. THE Historical_Chart SHALL show the prior-year values, the current-year value and the Baseline, with the current year visually distinct from prior years.
3. THE Historical_Chart SHALL compute the Baseline from the supplied prior-year values and SHALL NOT accept a hard-coded baseline.
4. THE Historical_Chart SHALL display a plain-language comparison such as "27% below the 10-year average" or "about normal", derived from the current value and the Baseline.
5. WHEN the current value is within 5% of the Baseline, THE Historical_Chart SHALL describe it as "about normal".
6. THE Historical_Chart SHALL provide a text alternative (an accessible name and a readable summary) so that the chart is understandable without sight.
7. IF a series contains a missing value, THEN THE Historical_Chart SHALL show that year as "not available" and SHALL exclude it from the Baseline calculation.
8. THE Historical_Chart SHALL render correctly at a 360 px viewport width.

### Requirement 5: Info tooltips

**User Story:** As a farmer with no technical background, I want to tap an info icon next to unfamiliar terms, so that I can read a plain explanation.

#### Acceptance Criteria

1. THE Report_Page SHALL place an Info_Tip next to every term, metric or source name that a non-technical reader might not understand, including at least "evapotranspiration", "10-year average", and each of the three source names.
2. WHEN a user clicks or taps an Info_Tip icon, THE Info_Tip SHALL open a popover containing the plain-language explanation.
3. THE Info_Tip SHALL NOT depend on hover to open.
4. WHEN a user clicks or taps the icon again, presses Escape, or clicks or taps outside the popover, THE Info_Tip SHALL close the popover.
5. THE Info_Tip SHALL be a button element reachable by keyboard, with an accessible name, and SHALL expose its open state through `aria-expanded`.
6. THE Info_Tip popover SHALL remain fully inside the viewport at a 360 px width.
7. THE Report_Page SHALL use a single Info_Tip component for all tooltips, with no per-tooltip duplicate implementations.

### Requirement 6: Recommendation

**User Story:** As a farmer, I want a simple recommendation, so that I know what to do next.

#### Acceptance Criteria

1. THE Report_Page SHALL display a recommendation of at most three short sentences in plain language.
2. THE Report_Page SHALL attach at least one Citation to the recommendation.

### Requirement 7: Presentation quality and deployability

**User Story:** As the project owner, I want a fast, simple, previewable page, so that I can validate the design before building the pipeline.

#### Acceptance Criteria

1. THE Report_Page SHALL be built with Astro, Vue (interactive components only) and Tailwind CSS, with no React and no Next.js.
2. THE Report_Page SHALL build to static output with `npm run build` and preview locally with `npm run dev` or `npm run preview`.
3. THE Report_Page SHALL make no network request to any data API.
4. THE Report_Page SHALL use a base text size of at least 16 px and text/background contrast of at least WCAG AA.
5. THE build output SHALL be deployable to Cloudflare Pages without an adapter.
