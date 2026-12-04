# Requirements: Data 01, Real Data Pipeline

## Introduction
This spec replaces the sample fixtures with real data. A TypeScript pipeline fetches Open-Meteo (weather), USDA NASS QuickStats (price and yield) and GDELT (news), applies fixed fusion rules, and writes the same `ReportFile` and `SourcesFile` shapes the UI already reads. A GitHub Actions cron refreshes the files every 6 hours. A small MCP server lets Kiro query the same three sources.

Scope stays at one crop (corn) and one county (Story County, IA). `.kiro/steering/product-principles.md` has priority: every claim cites its source, failures are stated and never filled with a guess. Visuals follow `.kiro/steering/design-system.md`. Info icons stay out of this spec. Everything runs in Docker. Nothing is pushed.

## Glossary
- **Pipeline**: The code in `pipeline/`, started by `npm run pipeline`.
- **Source_Module**: One of `open-meteo.ts`, `nass.ts`, `gdelt.ts`.
- **Season**: One entry of `ReportFile.seasons`. Defined in `pipeline/seasons.ts`.
- **Current_Season**: The Season with tone `now`.
- **As_Of**: The reading date of a Season.
- **Window**: The date range a reading sums or counts over.
- **Rain_Percent**: `percentVsAverage` of a Season's rain against the average of the other seasons' rain.
- **Soil_Gauge / News_Gauge**: The 0 to 100 gauge values from the fusion rules.
- **Run_Log**: `src/data/live/run-log.json`.
- **Live_Files**: `report.json`, `sources.json`, `run-log.json` in `src/data/live/`.
- **Fixture_Mode**: The store loads `src/fixtures/*` because `PUBLIC_DATA_SOURCE=fixture` or no Live_Files exist.
- **Key**: The value of `NASS_API_KEY`.
- **Redact**: Remove the Key from any text leaving the process.

## Requirements

### Requirement 1: Commands, environment and runtime
**User Story:** As the owner, I want one command that produces real data inside Docker, so that nothing is installed on my computer.

1. WHEN `docker compose run --rm app npm run pipeline` runs, THE Pipeline SHALL fetch the sources and write the Live_Files.
2. THE `app` service SHALL pass `NASS_API_KEY` from `.env` into the container, with no value written in `docker-compose.yml`.
3. THE Pipeline SHALL run TypeScript through `tsx`, unless Node's built-in type stripping resolves the extensionless imports of `src/lib`. The chosen runtime and the reason SHALL be recorded in the design.
4. THE Pipeline SHALL import only pure modules (`scope.ts`, `gauge.ts`, `parse-report.ts`, types) and SHALL NOT import `season-store.ts`.
5. THE project SHALL type-check with `npm run check`, including `pipeline/`.
6. IF `NASS_API_KEY` is empty, THEN THE Pipeline SHALL treat NASS as failed with the reason "no NASS key set" and SHALL NOT call NASS.

### Requirement 2: Seasons and windows
**User Story:** As a farmer, I want each season read on the same calendar dates, so that seasons compare fairly.

1. THE Pipeline SHALL define the seasons 2012, 2016, 2019, 2020 and the current one in `pipeline/seasons.ts` with the labels, events, tones and As_Of dates from the brief.
2. THE Current_Season year SHALL be the run year from Jun 15 on, otherwise the year before.
3. THE Current_Season As_Of SHALL be the earlier of Sep 30 and the last archive day with data.
4. THE history years SHALL run from 2012 to the Current_Season year.
5. THE rain and water-balance Window SHALL run from Jun 1 to the day before As_Of, in every year.
6. THE price month SHALL be the month before As_Of.
7. IF a Window extends past the last archive day, THEN THE Pipeline SHALL set that value to null. It SHALL NOT use a partial sum.
8. THE last archive day SHALL be the last day with a non-null `precipitation_sum`.

### Requirement 3: Open-Meteo module
1. THE module SHALL request `archive-api.open-meteo.com/v1/archive` for latitude 42.04, longitude -93.47, daily `precipitation_sum` and `et0_fao_evapotranspiration`, `precipitation_unit=inch`, timezone America/Chicago, with one request covering Jan 1 2012 to today.
2. THE module SHALL read `daily_units` and fail if precipitation is not in inch.
3. THE module SHALL record the grid point Open-Meteo returns.
4. IF the request fails or returns invalid data, THEN THE Pipeline SHALL exit non-zero and write no file.

### Requirement 4: NASS module
1. THE module SHALL read Iowa state-level PRICE RECEIVED in $/BU, monthly, and Story County (county ANSI 169) corn grain yield in BU / ACRE, SURVEY, per year.
2. THE value parser SHALL map "(D)", "(Z)", "(NA)", "(X)" and empty to null, strip thousands separators, and never return NaN or 0 for a missing value.
3. WHEN NASS has no row for the requested period, THE Pipeline SHALL record the reason "not yet published", distinct from "suppressed by NASS" and from "could not reach NASS".
4. IF NASS fails, THEN price and yield SHALL be null in every Season, the NASS source SHALL be "unavailable", and the score SHALL still be computed.
5. THE Key SHALL be sent only as a query parameter to NASS and SHALL NOT appear in any output, log or error (Requirement 13).

### Requirement 5: GDELT module
1. THE module SHALL use `timelinevolraw` daily counts: one request for the Current_Season Window and, only when the cache lacks a past period, one request from Jan 1 2017. There is no per-window artlist fallback (removed with the cache, see 5.10).
2. THE module SHALL try HTTPS first and fall back to HTTP on a TLS error, and SHALL record which one worked.
3. THE client SHALL never send two requests less than 10 seconds apart.
4. WHEN GDELT throttles (HTTP 200 with text starting "Please limit requests"), THE client SHALL retry up to 3 times, waiting 20, 40 and 80 seconds.
5. THE client SHALL check that a body is JSON before using it.
6. THE news count of a Season SHALL be the sum over the 14 days before As_Of. THE normal coverage SHALL be the median of the same Window in every other year from 2017 on, using only Windows inside the requested range.
   - GDELT leaves days with no matching articles out of its daily series. In the other-year Windows, a left-out day SHALL count as zero without a per-day check, and the Run_Log SHALL say so.
   - For every left-out day inside a Season's own Window, THE Pipeline SHALL run one artlist query for that day. IF none returns an article, THEN those days count as zero. IF any returns an article, or a check fails or is throttled, THEN that Season gets no news reading and the observation says so.
   - THE news observation SHALL name how many days in the Window had no matching articles.
7. Seasons before 2017 SHALL have `news` null.
8. IF GDELT fails, THEN `news` SHALL be null in every Season, the GDELT source SHALL be "unavailable", and the score SHALL use weather only.
10. Past periods SHALL come from `pipeline/cache/gdelt-history.json`. Only complete, successful GDELT responses SHALL enter it; a throttled or failed request SHALL NOT overwrite or remove a cached value. Each entry SHALL keep its query and retrieval date; an entry with another query SHALL be ignored. Cached readings SHALL be cited with their own retrieval date. The Current_Season SHALL NOT be cached. When GDELT fails, Seasons read from the cache keep their news.
9. THE query SHALL be one constant, `NEWS_QUERY`: the base query plus `-futures -CBOT`, chosen at the calibration stop (Requirement 15).

### Requirement 6: Fusion rules
1. THE Soil_Gauge SHALL be `round(-percent * 3)` for dry (percent below 0) and `round(percent * 2)` for wet, clamped to 0 to 100. `soil.deltaPct` SHALL be the rounded percent and the zone SHALL come from `valueToZone`. The pills SHALL be those in the brief.
2. THE News_Gauge SHALL be `round(count / median * 25)` clamped to 0 to 100. Normal coverage (ratio 1) reads 25 and is low, about 1.3 times normal is moderate, about 2.6 times is high. Median 0 with count 0 gives 0. Median 0 with count above 0 gives 50. The calibration stop MAY change the scale. The title SHALL be "News alert level" and the pills those in the brief.
3. THE risk score SHALL be `round(0.6 * soil + 0.4 * news)`. WHEN `news` is null, it SHALL be the Soil_Gauge. Market SHALL NOT change the score.
4. THE risk title SHALL be an emoji, a zone word, ": " and a driver, using the drivers and precedence in the design.
5. THE news sentence SHALL be derived from the News_Gauge zone, so the sentence and the pill never disagree (thresholds in the design).
6. THE risk text SHALL contain, in order: the rain sentence, the optional water-loss clause when evapotranspiration exceeds rain, the news sentence, and the closing sentence for the zone.
7. THE risk pill SHALL be "Low · business as usual", "Moderate · watch this week" or "High · act now".
8. `specimenHealth` SHALL be `1.1 - score / 100` clamped to 0.1 to 1, with two decimals.
9. EACH rule SHALL be one small pure function with a short comment stating the rule.
10. THE average used in text SHALL come from `averageExcluding` and `percentVsAverage` in `src/lib/scope.ts`, and the text SHALL name the calculation ("versus the 2012 to 2026 average").

### Requirement 7: Observations
1. EVERY Season SHALL have exactly four observations: weather rain, weather water balance, market, news.
2. EVERY observation SHALL carry a citation with provider, dataset or endpoint, and retrieval date.
3. WHEN price is null, THE market headline SHALL be "Corn price is not available" with the reason (suppressed, not yet published, or unreachable).
4. FOR Seasons from 2017 on with GDELT working, THE news observation SHALL list up to 3 real article links from one artlist request per Season.
5. FOR Seasons before 2017, THE news headline SHALL be "No news archive for {year}" with the explanation from the brief.
6. WHEN GDELT failed, THE news headline SHALL be "News was unavailable for this run" with the explanation from the brief.
7. WHEN yield is not yet published, THE UI SHALL show "Not published", not zero.

### Requirement 8: Actions
1. THE Pipeline SHALL write actions for the Current_Season only, in the rule order of the design, at most 4.
2. THE ids SHALL be `soil-check`, `drainage`, `walk-fields`, `hold-sales`, `extension`, `routine`. `routine` SHALL appear only when no other rule fires.
3. Due tags SHALL be As_Of plus 3 days ("By Oct 3"), or the run date plus 3 days when that is later, "Only if damage is found" for `extension`, "Before your next sale" for `hold-sales`.
4. WHEN the run date is after the Current_Season's last day (Sep 30), THE risk text SHALL end with "The growing season closed on {last day}, so this is its final reading.", THE risk pill SHALL be "{Zone} · final reading", field actions SHALL be due "Before spring planting", and `walk-fields` SHALL become "Review this season's problem areas". No action SHALL be due before the run date.
5. GDELT requests for the Current_Season (its window, its one-day checks, its links) SHALL come before the long series, and the Run_Log SHALL say whether the checks passed.

### Requirement 9: Output and failure handling
1. THE Pipeline SHALL write `report.json`, `sources.json` and `run-log.json` only after the output passes `parseReportFile` and `parseSourcesFile`.
2. THE Pipeline SHALL write temp files and rename them, so a run never leaves a half-written file.
3. IF weather fails or any output fails a parser, THEN THE Pipeline SHALL exit non-zero and write nothing.
4. THE Run_Log SHALL list each request: URL without the Key, status, duration and failure reason.
5. `updatedLabel` SHALL be the run time in America/Chicago, for example "Dec 3, 2026 · 6:00 AM". `generatedAt` SHALL be an ISO time.
6. `sources.json` endpoints SHALL be the real queries without the Key.

### Requirement 10: Contract and parser
1. THE types and `parseReportFile` SHALL accept `SeasonReport.news` as the current shape or null.
2. THE types SHALL accept optional per-season `history`, checked with the rules of the top-level history. Top-level `history` SHALL equal the Current_Season history.
3. THE types SHALL accept optional observation `links` (at most 3, each with title and url, url http or https), and optional `ReportFile.generatedAt` (ISO).
4. EVERY existing parser rule SHALL remain: exactly one "now" season, season years in `history.years`, zones match values.
5. THE sample fixtures SHALL stay unchanged and parse.

### Requirement 11: Store and data loading
1. THE store SHALL load `src/data/live/report.json` and `sources.json` through `import.meta.glob` (eager) when present, otherwise the fixtures.
2. `PUBLIC_DATA_SOURCE=fixture` SHALL force the fixtures. `isSample` SHALL be true only when fixtures were loaded.
3. THE store SHALL keep the round 4 API: `currentYear`, `seasonStops`, `isReplaying`, `replayToken`, `selectYear`, `surge`.
4. `history` SHALL return the selected Season's history, falling back to the top level.
5. Vitest SHALL always run with `PUBLIC_DATA_SOURCE=fixture`.

### Requirement 12: UI with missing news
1. WHEN `news` is null, THE news instrument SHALL show a gauge with no needle and no swing, the value "n/a" and a faint pill "No news data".
2. THE news electrode SHALL be at opacity 0.35 with no pulse and no glow, and the arc canvas SHALL skip it.
3. Hover replay and time-machine replay SHALL ignore a gauge with no value.
4. THE gauge text alternative SHALL say "no data".
5. THE notebook SHALL list observation links under the citation as "domain: title", mono 0.75rem `--ink-soft`, underline on hover, opening in a new tab with `rel="noopener noreferrer"`.
6. WHEN `isSample` is false, THE hero static note SHALL read "Current season reading as of {As_Of of the now season}" (mono 0.7rem `--ink-soft`). The replay banner SHALL drop its sample sentence.
7. Saved checklist ticks for ids that no longer exist SHALL be ignored.
8. Risk SHALL stay conveyed by words as well as color.

### Requirement 13: Secrets
1. THE Key SHALL never be read, printed, logged or written by the agent or the Pipeline outputs.
2. ONE `redact()` function SHALL be applied to everything that leaves the process: logs, errors, Run_Log, fixtures.
3. THE Key SHALL NOT reach the client bundle. `NASS_API_KEY` has no `PUBLIC_` prefix.
4. A leak scan SHALL check `dist`, `src`, `public`, `docs` and `.kiro` and print file names only.
5. `.env` SHALL stay ignored. `src/data/live/` SHALL NOT be ignored.

### Requirement 14: GitHub Actions
1. `.github/workflows/refresh-data.yml` SHALL run on cron `"17 */6 * * *"` and `workflow_dispatch`, with `contents: write`, one concurrent run, and a job timeout of 30 minutes.
2. THE steps SHALL be: `actions/checkout@v4`, `actions/setup-node@v4` (Node 22, npm cache), `npm ci`, `npm run pipeline` (Key from secrets), `npm test`, `npm run build`, then compare `report.json` and `sources.json` with the committed versions, ignoring `updatedLabel` and `generatedAt`. Only if something else changed, commit those two files as "phantom-harvest-bot" with message "Refreshed data" and push. Otherwise skip the commit.
3. THE workflow SHALL NOT commit `run-log.json`. It SHALL upload it as a workflow artifact. Locally the Run_Log is still written, and the first real one is part of this spec's commit.
4. A failed step SHALL stop the job.
5. THE agent SHALL write the file and SHALL NOT push. The owner adds the secret and connects Pages later.

### Requirement 15: Verification and calibration
1. THE agent SHALL run each source once and fill `docs/data-source-verification.md` with date, request without Key, and what came back.
2. THE agent SHALL record news counts and medians for 2019, 2020 and the Current_Season with the base query and with a second query adding `-futures -CBOT`, show the resulting gauges, then STOP. The owner picks the query.
3. Fixtures in `pipeline/__fixtures__/` SHALL be recorded responses with the Key removed. No test SHALL touch the network.

### Requirement 16: MCP server
1. `pipeline/mcp/server.ts` SHALL be a stdio server using `@modelcontextprotocol/sdk`, with tools `get_weather` (start, end), `get_market` (kind price or yield, year range) and `get_news` (query, date range).
2. EACH tool SHALL return parsed values and the request URL without the Key.
3. THE server SHALL be registered in `.kiro/settings/mcp.json`, run through `docker compose run -T` on the `app` service, with nothing auto-approved. THE config SHALL try a path relative to the workspace first, and use an absolute path only if Kiro cannot start the server without it. The final summary SHALL say which was used.
4. STDOUT SHALL carry only JSON-RPC.
5. `docs/data-source-verification.md` SHALL say which checks went through MCP.

### Requirement 17: Tests
1. fast-check: score is 0 to 100 and its zone equals `valueToZone`; with news null the score equals the Soil_Gauge; the Soil_Gauge never decreases as Rain_Percent moves away from 0 in either direction; the NASS parser never returns NaN, maps every suppression code to null and keeps numbers with separators; for any mix of source successes and failures the output passes both parsers or nothing is written; no output file or Run_Log contains a fake Key; the GDELT client never sends two requests less than 10 s apart (fake clock).
2. Unit: windows, months and As_Of for every Season, including the Current_Season before Jun 15, in July and in December; observation text for each branch (below, above, on average, null, before 2017, failure); actions for dry, wet, quiet and high-news cases.
3. `npm test` and the round 1 to 4 browser checks SHALL pass with fixtures forced, before and after a Pipeline run. One live browser check SHALL assert structure only.

### Requirement 18: Docs and steering
1. `.kiro/steering/data-sources.md` SHALL state per source the verified facts, rate limits, archive starts, suppressed values, the HTTPS note and the failure rules.
2. `docs/architecture.md`, `docs/research-log.md` and `docs/data-source-verification.md` SHALL be updated.
3. Screenshots at 1280 and 375 px of the Current_Season and 2012 with real data SHALL be in `docs/screenshots/data-01-pipeline/`.

### Requirement 19: Git
1. THE agent SHALL make one commit for this spec, after the owner approves the file list and exact message. No push, no remote, no amend.
