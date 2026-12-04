# Phantom Harvest

An explainable crop risk report that stitches weather, market and news data into one plain-language reading. This proof of concept covers corn in Story County, Iowa; the crop and zone selectors already list more crops and regions as coming soon.

Live app: https://phantom-harvest.pages.dev/

Demo video: https://youtu.be/bhVdhjQF8Yo

![The current season's report: risk gauge, soil and news instruments, observations, actions, history charts and sources](docs/screenshots/data-01-pipeline/current-1280.png)

## The problem

A corn grower in Story County, Iowa, has to watch three things that never talk to each other: the weather, the corn market and the news about crop damage. Phantom Harvest reads all three and gives one answer, in plain words, with the source of every claim. The same approach applies to other crops and regions, which is why the crop and zone selectors exist.

This first release covers one county and one crop on purpose.

## How the reading works

- **Soil moisture** compares rain since Jun 1 with the same dates in every other season from 2012. Drier or wetter than usual both raise the soil gauge.
- **News alerts** compare GDELT's count of crop-damage articles in the last 14 days with the usual count for the same dates in other years.
- **The risk score** is `0.6 × soil + 0.4 × news`. With no news signal, the score is the soil gauge alone.
- **The market only shapes the advice.** The Iowa corn price and the Story County yield appear in the observations and can add a "hold selling" action, but they never move the score.
- **Every claim cites its source**: provider, dataset, query and retrieval date.
- **A failed source is reported, never guessed.** Suppressed or unpublished NASS values show as "not available", and a season without news says why.
- **The time machine** replays four past seasons (2012 drought, 2016 record yield, 2019 late start, 2020 derecho) through the same rules.

The rules are in `pipeline/fusion.ts`, one small function per rule.

## The data

| Source | What it gives | Limits |
|---|---|---|
| [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api) | Daily rain and reference evapotranspiration for Story County, in inches, from 2012 | Gridded model data, not station records. Free for non-commercial use. No key |
| [USDA NASS QuickStats API](https://quickstats.nass.usda.gov/api) | Monthly corn price received in Iowa, and yearly corn yield for Story County | Needs a free key. The price is state level. A season's county yield is published the next year (usually February or later). Suppressed values are shown as "not available" |
| [GDELT DOC 2.0 API](https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/) | Daily counts and links of English news articles about corn damage in Iowa | Archive starts on Jan 1, 2017, so 2012 and 2016 have no news signal. Strict rate limits. At most 250 articles per search |

Attribution, as each provider asks:

- [Weather data by Open-Meteo.com](https://open-meteo.com/), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Phantom Harvest sums the daily values into seasonal totals and compares them with an average.
- This product uses the NASS API but is not endorsed or certified by NASS.
- News data from [the GDELT Project](https://www.gdeltproject.org/).

## How the data stays fresh

- `.github/workflows/refresh-data.yml` runs every six hours. It runs the pipeline, the tests and the build.
- It commits `src/data/live/report.json`, `src/data/live/sources.json` and the GDELT cache only when the data changed beyond the run time. The run log is kept as a workflow artifact.
- GDELT often rate-limits shared runners. News for past seasons never changes, so `pipeline/cache/gdelt-history.json` keeps every complete GDELT result for past periods, with its query and retrieval date. A throttled run never overwrites or removes a cached value. The current season is never cached.

## Run it locally

Everything runs in Docker. Nothing is installed on the host.

```bash
# Install dependencies (into a Docker volume)
docker compose run --rm app npm ci

# Dev server at http://localhost:4321
docker compose up dev

# Tests and type check
docker compose run --rm app npm test
docker compose run --rm app npm run check

# Real data: put your NASS key in .env, then run the pipeline (a few minutes, up to about 15 when GDELT rate-limits)
cp .env.example .env
docker compose run --rm app npm run pipeline

# MCP server: list its tools, then call one
docker compose run --rm -T app npx tsx pipeline/mcp/client-check.ts
docker compose run --rm -T app npx tsx pipeline/mcp/client-check.ts get_weather '{"start":"2026-06-01","end":"2026-06-30"}'
```

The pipeline writes `src/data/live/`. Without those files, or with `PUBLIC_DATA_SOURCE=fixture`, the page shows the sample fixtures and labels them as sample data. Tests always use the fixtures.

## Built with Kiro

The owner designed the interface and wrote the briefs. Kiro implemented it through specs.

- `.kiro/specs/`: six specs, each with requirements, design and tasks. They are `ui-prototype`, `lab-01-shell`, `lab-02-hero`, `lab-03-sections`, `lab-04-specimen-time-machine` and `data-01-pipeline`. Each round was committed only after the owner approved the file list and message.
- `.kiro/steering/`: the rules Kiro followed in every step. `product-principles.md` covers sources, failures and plain language. `design-system.md` is the visual system, `data-sources.md` holds the verified API facts and failure rules, and `git-workflow.md` holds the commit rules.
- `.kiro/hooks/`: two agent hooks. "Run related tests" runs the tests related to a saved file in `src/lib/` or `pipeline/`. "Key guard" scans tracked and staged files for the NASS key and anything that looks like a key, and reports only file and line.
- `.kiro/settings/mcp.json`: registers the project's MCP server (`pipeline/mcp/server.ts`, tools `get_weather`, `get_market`, `get_news`). The source checks in `docs/data-source-verification.md` went through it.
- Property-based tests with [fast-check](https://fast-check.dev/) cover the rules that matter most. They check that the risk score stays between 0 and 100 and matches its zone, and that without news the score equals the soil gauge. They check that the NASS parser never returns NaN, that any mix of source failures writes valid files or nothing, and that no output contains the key. They also check GDELT request spacing, that a failed GDELT run leaves cached news untouched, and that no action is ever due before the run date.

## Project structure

| Folder | What is in it |
|---|---|
| `src/` | The Astro site. `pages/` and `layouts/`, Vue islands in `components/`, pure logic and its tests in `lib/`, the data contract in `data/`, sample data in `fixtures/`, design tokens in `styles/` |
| `src/data/live/` | The latest real report, source statuses and run log, written by the pipeline |
| `pipeline/` | The data pipeline: one module per source, the fusion rules, the GDELT step and cache, safe file writes, recorded API replies for tests (`__fixtures__/`) and the MCP server (`mcp/`) |
| `prototype/` | The first static HTML and CSS prototype from the `ui-prototype` spec, with sample content only. Kept for reference. The site does not use it |
| `public/assets/` | The 3D corn model |
| `docs/` | Architecture, research log, data-source verification and screenshots from each round |
| `scripts/hooks/` | The scripts the two agent hooks run |
| `.github/workflows/` | The six-hourly data refresh |
| `.kiro/` | Specs, steering, hooks and MCP settings |

## Credits

- 3D model: ["Ear of corn"](https://poly.pizza/m/3zsUEPnTdFt) by Poly by Google, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), via Poly Pizza.
- Weather data by [Open-Meteo.com](https://open-meteo.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).
- This product uses the NASS API but is not endorsed or certified by NASS.
- News data from [the GDELT Project](https://www.gdeltproject.org/).

## License

[MIT](LICENSE)
