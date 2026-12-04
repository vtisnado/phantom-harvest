---
inclusion: always
---

# Data sources: verified facts and failure rules

Checked on Dec 3, 2026 from the `node:22-alpine` container. Details and replies are in `docs/data-source-verification.md`. Recorded replies are in `pipeline/__fixtures__/`. The product rules in `product-principles.md` come first: every claim cites its source, and a failed source is stated, never filled in.

## Open-Meteo (weather)
- `https://archive-api.open-meteo.com/v1/archive`, no key.
- Story County query: latitude 42.04, longitude -93.47. Open-Meteo snaps to grid point 42.07381, -93.41107.
- Daily `precipitation_sum` and `et0_fao_evapotranspiration`, `precipitation_unit=inch`, `timezone=America/Chicago`. Read `daily_units` and fail if rain is not `inch`.
- One request covers 2012-01-01 to today. The last day with a non-null `precipitation_sum` is the last archive day. A window that reaches past it has no value (never a partial sum).
- Values are gridded model data, not station records.

## USDA NASS QuickStats (price and yield)
- `https://quickstats.nass.usda.gov/api/api_GET/`, key in the query parameter `key` (`NASS_API_KEY`). Without a key: HTTP 401.
- Price: `source_desc=SURVEY`, `commodity_desc=CORN`, `statisticcat_desc=PRICE RECEIVED`, `short_desc=CORN, GRAIN - PRICE RECEIVED, MEASURED IN $ / BU`, `agg_level_desc=STATE`, `state_alpha=IA`, `freq_desc=MONTHLY`. Iowa level, one row per month.
- Yield: `statisticcat_desc=YIELD`, `short_desc=CORN, GRAIN - YIELD, MEASURED IN BU / ACRE`, `agg_level_desc=COUNTY`, `state_alpha=IA`, `county_ansi=169` (Story). One row per year.
- Send only `year__GE`. The API ignores `year__LE`. A query that matches nothing returns HTTP 400 "bad request - invalid query".
- `Value` is text. `(D)`, `(Z)`, `(NA)`, `(X)` and empty mean missing and become null. Commas are thousands separators. Never NaN, never 0.
- Three reasons for a missing value, each with its own text: suppressed by NASS, not yet published (no row), could not reach NASS. The current year's yield is usually published in February or later.
- The key is read only from the environment in `pipeline/nass.ts`. It never reaches the client bundle (no `PUBLIC_` prefix) and `redact()` removes it from every log, error, fixture and output file.

## GDELT DOC 2.0 (news)
- `https://api.gdeltproject.org/api/v2/doc/doc`, no key. HTTPS first, plain HTTP if the secure connection fails. The run log says which one worked.
- The archive starts on 2017-01-01. An earlier start returns HTTP 200 with the text `Invalid query start date.`.
- Throttle: text starting `Please limit requests to one every 5 seconds`, with HTTP 429 (earlier seen as 200). Never send two requests less than 10 s apart. Retry up to 3 times, waiting 20, 40 and 80 s. Check that a body is JSON.
- `timelinevolraw` gives one `{date, value}` per day. GDELT leaves out days with no matching articles. In the other-year windows, a left-out day counts as zero. In a season's own window, each left-out day gets a one-day article search first. Zero articles means zero. Any article, or a failed or throttled check, means that season has no news reading.
- Request order: the current season's window, its one-day checks and its links come first, while the rate limit is fresh. `run-log.json` records the check result in `newsChecks`.
- History cache, `pipeline/cache/gdelt-history.json` (committed): past seasons' readings (count, usual level, links) and the earlier-year counts behind the current usual level. Each entry keeps its query and retrieval date, and cached readings are cited with that date. A run asks GDELT only for the current season and for entries the cache lacks. Only complete, successful responses enter the cache; a throttled or failed request never overwrites or removes a value. An entry with another query is ignored and rebuilt. The current season is never cached. There is no per-window artlist fallback any more.
- `artlist` returns at most 250 records. Count unique titles. A capped count is a lower bound.
- The query is `NEWS_QUERY` in `pipeline/gdelt.ts`: the base crop-damage query plus `-futures -CBOT`.
- The news gauge is `round(count / usual * 25)`. A normal level reads 25 and is low.

## Failure rules
- Weather fails: the run exits non-zero and writes nothing.
- NASS fails: price and yield are null in every season, the source is "unavailable", and the score still runs.
- GDELT fails: every season that needed a request on this run has `news` null and uses weather only; seasons read from the cache keep their saved news. The source is "unavailable" and its `detail` says which seasons show saved news.
- Any output that fails `parseReportFile` or `parseSourcesFile`, or that contains the key: non-zero exit, nothing written.
- The report says in plain words which source failed. No default, interpolation or model-made value.
