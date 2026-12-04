# Data source verification notes
Verified on Dec 3, 2026, from inside the `node:22-alpine` Docker container (`docker compose run --rm app ...`). Keys are never shown: every request below is written without the key (`key=REDACTED`).

## How each check was made
| Check | Through |
|---|---|
| Open-Meteo, whole-year request, grid point, units, last day | Direct request from a probe script in Docker, then `get_weather` through the MCP server (JSON-RPC client `pipeline/mcp/client-check.ts`, which starts `pipeline/mcp/server.ts` over stdio) |
| NASS price and yield | `get_market` through the same MCP client, plus `capture-fixtures.ts` |
| NASS 401 without a key | `capture-fixtures.ts` (raw request, recorded in `pipeline/__fixtures__/nass-no-key.json`) |
| GDELT volume, artlist, 250 cap, throttle, pre-2017 refusal | `get_news` through the MCP client for the 2020 derecho window, plus `capture-fixtures.ts` for the recorded replies |

The tools were proved with the JSON-RPC client in Docker. Kiro's own tool calls to the server are noted in "Kiro registration" at the end of this file.

| Source | Endpoint | Key | Verified |
|---|---|---|---|
| Open-Meteo historical weather | https://archive-api.open-meteo.com/v1/archive | none | yes, Dec 3, 2026 |
| USDA NASS QuickStats | https://quickstats.nass.usda.gov/api/api_GET/ | `NASS_API_KEY`, query parameter `key` | yes, Dec 3, 2026 |
| GDELT DOC 2.0 | https://api.gdeltproject.org/api/v2/doc/doc | none | yes, Dec 3, 2026 |

## Open-Meteo
- Request: `GET https://archive-api.open-meteo.com/v1/archive?latitude=42.04&longitude=-93.47&start_date=2012-01-01&end_date=2026-12-03&daily=precipitation_sum,et0_fao_evapotranspiration&precipitation_unit=inch&timezone=America/Chicago`
- Came back: HTTP 200, 5,451 days (2012-01-01 to 2026-12-03), about 137 KB, no key.
- Grid point: it snapped our location to latitude 42.07381, longitude -93.41107 (elevation 303 m).
- Units: `daily_units` says `inch` for both `precipitation_sum` and `et0_fao_evapotranspiration`. The pipeline fails if the rain unit is not `inch`.
- Last day with data: 2026-12-03 (the archive had a value for the run day). No null inside the period. The pipeline still reads the last non-null `precipitation_sum` each run and treats later days as not available.
- Recorded: `pipeline/__fixtures__/open-meteo-2020-summer.json` (Jun 1 to Aug 31, 2020).

## USDA NASS QuickStats
- Without a key: HTTP 401, body `{"error":["unauthorized"]}`. Recorded in `nass-no-key.json`.
- Price request: `...api_GET/?key=REDACTED&source_desc=SURVEY&commodity_desc=CORN&statisticcat_desc=PRICE RECEIVED&short_desc=CORN, GRAIN - PRICE RECEIVED, MEASURED IN $ / BU&agg_level_desc=STATE&state_alpha=IA&freq_desc=MONTHLY&year__GE=2012&format=JSON`
  - Came back: HTTP 200, 178 rows. Monthly Iowa prices from 2012. 2026 has January to October (for example Aug 2026 4.44, Sep 2026 4.72). November and December 2026 have no row yet.
- Yield request: `...api_GET/?key=REDACTED&source_desc=SURVEY&commodity_desc=CORN&statisticcat_desc=YIELD&short_desc=CORN, GRAIN - YIELD, MEASURED IN BU / ACRE&agg_level_desc=COUNTY&state_alpha=IA&county_ansi=169&year__GE=2012&format=JSON`
  - Came back: HTTP 200, 14 rows, 2012 to 2025 (2012 157.6, 2016 211.9, 2019 189.3, 2020 148.4, 2025 204). There is no 2026 row, so 2026 yield is "not yet published".
- A query that matches nothing (`year=2026` alone for the county yield) returns HTTP 400 `{"error":["bad request - invalid query"]}`, so the pipeline never asks for a single future year.
- `year__LE` is ignored by the API (rows after the limit still come back), so the pipeline sends only `year__GE` and cuts the upper end itself.
- `Value` is text. Suppression codes `(D)`, `(Z)`, `(NA)`, `(X)` become null in the parser. No suppressed row appeared in these replies. Numbers with thousands separators are handled.
- Recorded: `nass-price-2019-2020.json` (rows 2019 to 2026), `nass-yield-2012-2026.json`.

## GDELT DOC 2.0
- Scheme: HTTPS worked from Docker (replies in 5 to 27 s). One request in a long run failed to connect, and the client fell back to plain HTTP, which worked. The client tries HTTPS first and falls back on a TLS or connection error.
- Volume request: `mode=timelinevolraw&format=json&query=(corn OR maize) (drought OR pest OR pests OR rootworm OR derecho OR hail OR flooding OR "crop damage") Iowa sourcelang:english&startdatetime=20200701000000&enddatetime=20200814235959`
  - Came back: HTTP 200, JSON, one `{date, value, norm}` row per day (45 days). `value` is the article count. `norm` is ignored. Aug 10 to 13, 2020: 289, 368, 319 and the 14th 134 (partial day).
- Article request: `mode=artlist&maxrecords=250&sort=hybridrel`, Jul 31 to Aug 14, 2020. Came back 250 records, 89 unique titles (the cap is 250 records). Matches the earlier check.
- Throttling: the text starts "Please limit requests to one every 5 seconds or contact kalev.leetaru5@gmail.com...". Today it came back with **HTTP 429**, not HTTP 200 as seen earlier from macOS. The client checks the text first, so it handles both. The first request of a run was often throttled even after a long pause, and a throttled request took about 10 s to answer. Recorded in `gdelt-throttled.json`.
- Archive start: a start before 2017 returns HTTP 200 with the plain text `Invalid query start date.` (not JSON). Recorded in `gdelt-before-2017.json`.
- Recorded: `gdelt-volume-2020-summer.json`, `gdelt-artlist-2020-derecho.json`.

## Calibration (news query and scale)
Run on Dec 3, 2026 with `pipeline/calibrate.ts`. Gauge scale 25: `round(count / usual * 25)`. A normal level reads 25 (low). Soil gauges come from the real Open-Meteo run (2019: 78, 2020: 72, 2026: 100). Risk is `round(0.6 * soil + 0.4 * news)`.

Window: the 14 days before the reading date. "Usual" is the median of the same days in every other year from 2017 on whose window is fully covered.

**Finding: GDELT leaves some days out of its daily series.** From Jan 1 2017 to Sep 29 2026 the series has 3,527 values for 3,559 days. 32 days are missing (2 in 2017, 1 in 2020, 1 in 2023, 17 in 2025, 11 in 2026). Explicit zeros also exist (Sep 13 and Sep 20 2026 are 0). The current season window (Sep 16 to 29, 2026) has 5 missing days (Sep 14 to 19 and Sep 26). An article search for Sep 14 to 19, 2026 and for Jun 15 to 22, 2025 returned no articles, which fits "no matching articles", but we have not proved it for every missing day. Two rules were compared:
- strict (what the code does now): a window with any missing day has no reading. The current season then has no news signal.
- gaps-as-zero: a missing day counts as 0 articles.

### Base query
`(corn OR maize) (drought OR pest OR pests OR rootworm OR derecho OR hail OR flooding OR "crop damage") Iowa sourcelang:english`

| Season | Rule | Count | Usual (years) | Ratio | News gauge | Soil | Risk |
|---|---|---|---|---|---|---|---|
| 2019 (Jul 1 to 14) | strict | 158 | 118 (7) | 1.34 | 33 moderate | 78 | 60 moderate |
| 2019 | gaps-as-zero | 158 | 108 (9) | 1.46 | 37 moderate | 78 | 62 moderate |
| 2020 (Jul 31 to Aug 13) | both | 1,090 | 124 (9) | 8.79 | 100 high | 72 | 83 high |
| 2026 (Sep 16 to 29) | strict | no reading | 127 (9) | | none | 100 | 100 high (soil only) |
| 2026 | gaps-as-zero | 17 | 127 (9) | 0.13 | 3 low | 100 | 61 moderate |

### Base query plus `-futures -CBOT`
| Season | Rule | Count | Usual (years) | Ratio | News gauge | Soil | Risk |
|---|---|---|---|---|---|---|---|
| 2019 | strict | 135 | 87 (7) | 1.55 | 39 moderate | 78 | 62 moderate |
| 2019 | gaps-as-zero | 135 | 86 (9) | 1.57 | 39 moderate | 78 | 62 moderate |
| 2020 | both | 1,014 | 105 (9) | 9.66 | 100 high | 72 | 83 high |
| 2026 | strict | no reading | 114 (9) | | none | 100 | 100 high (soil only) |
| 2026 | gaps-as-zero | 17 | 114 (9) | 0.15 | 4 low | 100 | 62 moderate |

Article links: the base query's 2019 links included a CBOT futures story ("Hot weather forecasts push up CBOT corn, soybean futures - Xinhua"). The 2020 links were the same three derecho stories under both queries ("Windstorm takes toll on Iowa crops", "Iowa farmers still reeling after Monday historic derecho", "Belski Blog - Extreme crop damage in Iowa"). The 2019 links for the second query were refused by GDELT's throttle, so the effect of `-futures -CBOT` on 2019 links was not seen.

### What the weather says about the labelled seasons
Rain from Jun 1 to the day before the reading date, inches, against the average of the other 14 seasons. These are Open-Meteo's gridded values, not station records.

| Season | Rain | Average | Rain vs average | Soil gauge |
|---|---|---|---|---|
| 2012 (Jul 15) | 2.37 | about 7.3 | -68% | 100 |
| 2016 (Jul 15) | 5.16 | 7.31 | -29% | 87 |
| 2019 (Jul 15) | 5.38 | 7.30 | -26% | 78 |
| 2020 (Aug 14) | 7.94 | about 10.9 | about -27% | 72 |
| 2026 (Sep 30) | 27.82 | about 16.3 | about +70% | 100 |

The 2016 "record-yield" and 2019 "soaked spring" labels do not match what Open-Meteo reports for the Jun 1 to Jul 14 window (both read drier than average). 2026 reads very wet.

### Decisions (owner, Dec 3, 2026)
- Query: base plus `-futures -CBOT`. Futures stories are market news, not crop damage, and the filter barely moved the ratios.
- Scale: 25.
- Days GDELT leaves out of its daily series ("verified gaps-as-zero"):
  - Other-year windows used for the usual level: a left-out day counts as zero without a per-day check. The run log says how many days this was for each season.
  - The season's own window: each left-out day gets one artlist search for that day, paced like every other GDELT request. If none returns an article, those days count as zero and the news observation names how many days had no matching articles. If any returns an article, or a check fails or is throttled, the season gets no news reading.
- 2016 keeps "Record": Story County yield 2012 to 2016 was 157.6, 137.2, 169.9, 188.0 and 211.9 bu/acre (NASS), so 2016 is the highest.
- 2019 is now "Late start", "2019, a late-planted season".

### Real runs on Dec 3, 2026
Three full runs of `npm run pipeline` (9:21 PM, 9:46 PM and 9:58 PM Chicago time). All wrote the three files. In every run:
- 2019: 135 articles against a usual 87 (median of 9 years; 5 left-out days in those windows counted as zero), news gauge 39, moderate.
- 2020: 1,014 against 105, gauge 100, high.
- 2026: GDELT throttled the one-day checks for the 5 left-out days (Sep 16 to 19 and Sep 26) after all retries, so the current season has no news reading and the score uses weather only. The report says so.
- 2020 article links: the artlist request was throttled after all retries, so the 2020 observation has no links in the committed run. The observation says "Article links were not available for this run."
- A run took 9 to 14 minutes, almost all of it GDELT waits. The workflow timeout was raised from 20 to 30 minutes.

Fourth run (10:52 PM), with the current season's requests moved first. The current window's daily volume worked after 3 throttled tries. The first one-day check (Sep 16) was throttled through all retries, so `newsChecks.result` is `rate-limited`. The long series was then throttled too. In the per-window fallback, 2 of 18 searches worked before the third was refused. GDELT is therefore "unavailable" for the whole run, and every season scores on weather only. Moving the current season first did not get its checks through on this run.

### GDELT history cache
After the fourth run the owner added a cache, because every throttled run would otherwise wipe the 2019 and 2020 news the time machine depends on.
- File: `pipeline/cache/gdelt-history.json`, committed, and committed by the refresh workflow together with the data files when it changes.
- Seed: from the `a11374b` report. 2019: 135 articles, usual level 86 (9 years), 3 links. 2020: 1,014 articles, usual level 105 (9 years), no links. Both retrieved Dec 3, 2026, with the current `NEWS_QUERY`.
- Rules: past periods are read from the cache, and GDELT is asked only for the current season (window, one-day checks, links) and for missing entries. Only complete, successful responses enter it. A throttled or failed request never overwrites or removes a value. Each entry stores its query; an entry made with another query is ignored and rebuilt. Cached readings are cited with their own retrieval date. The current season is never cached.
- Earlier-year windows for the current usual level are cached by date range. During the season (Jun 15 to Sep 30) the reading date moves every day, so each run needs nine new windows and the long series again. Once the season has closed the windows stay the same and come from the cache.
- First run with the cache (11:34 PM Chicago, Dec 3, 2026, just over 30 minutes after the previous run's last GDELT request): the current window's daily volume failed (one connection failure over HTTPS, then 4 throttle replies over HTTP), so `newsChecks.result` is `volume-failed` and 2026 has no news signal. 2019 and 2020 came from the cache, unchanged. The 2020 links request was throttled, so 2020 still has no links, and the cache file did not change. Run time 5 minutes 19 seconds.
- The per-window artlist fallback was removed: it counted unique titles, a different measure from the daily volume counts in the cache, and mixing the two in one median would not be honest. When the long series is refused, a period missing from the cache has no news reading on that run.

GDELT throttling is the main open risk. It answered HTTP 429 to most requests after the first few in a run, even with 10 s between requests and the 20, 40 and 80 s retries. One trial with 30 s between requests did not help, so it was reverted.

## Kiro registration
- `.kiro/settings/mcp.json` could not be written by the agent: a permission rule in this Kiro session blocks agent writes under `.kiro/settings/`.
- The config uses a workspace-relative command (`docker compose ... run --rm -T app ./node_modules/.bin/tsx pipeline/mcp/server.ts`) and `autoApprove: []`.
- The owner added `.kiro/settings/mcp.json` by hand. Kiro starts the server with the workspace-relative command; no absolute path was needed.
- Checks through Kiro's own tool calls (Dec 3, 2026): `get_weather` with start 2026-06-01 and end 2026-09-29, the current season's rain window. It returned `requestUrl` `https://archive-api.open-meteo.com/v1/archive?latitude=42.04&longitude=-93.47&start_date=2026-06-01&end_date=2026-09-29&daily=precipitation_sum%2Cet0_fao_evapotranspiration&precipitation_unit=inch&timezone=America%2FChicago`, grid point 42.07381, -93.41107, unit inch, `totalRainInch` 27.82 and `totalEt0Inch` 18.98. `report.json` has 27.82 inches for 2026 in `history.rain`, and the observation says 27.8 inches. They match.
- All other MCP checks in this file went through the JSON-RPC client `pipeline/mcp/client-check.ts` in Docker, which starts the server over stdio the same way Kiro does.

## Kiro registration
To be filled in task 23.
