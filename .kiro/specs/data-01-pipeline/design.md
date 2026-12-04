# Design: Data 01, Real Data Pipeline

## Overview
```
npm run pipeline
  run.ts
   ├─ open-meteo.ts  ── archive daily rain + ET (one request)
   ├─ nass.ts        ── Iowa price (monthly), Story yield (yearly)
   ├─ gdelt.ts       ── daily volume (one request), articles (one per season)
   ├─ seasons.ts     ── season list, As_Of, windows
   ├─ fusion.ts      ── gauges, score, text, observations, actions (pure)
   └─ write.ts       ── parse, temp file, rename
  → src/data/live/{report,sources,run-log}.json
```
All HTTP goes through one client (`pipeline/http.ts`) with pacing, retries, redaction and an optional recorder. The UI reads the files through `season-store.ts`.

## Files
| File | Role |
|---|---|
| `pipeline/http.ts` | `fetchText(url, opts)`. Injectable clock and sleep, per-host minimum gap, retry list, `redact()`, request log, optional recorder for fixtures |
| `pipeline/redact.ts` | `redact(text)` removes the Key and `key=` query values |
| `pipeline/open-meteo.ts` | `fetchWeather(start, end)` returns daily arrays, grid point, last archive day |
| `pipeline/nass.ts` | `parseNassValue`, `fetchPrices(years)`, `fetchYields(years)` with reasons |
| `pipeline/gdelt.ts` | `NEWS_QUERY`, `fetchVolume`, `fetchArticles`, scheme fallback, JSON check |
| `pipeline/seasons.ts` | `SEASONS`, `currentSeason(runDate, lastArchiveDay)`, `rainWindow`, `priceMonth` |
| `pipeline/fusion.ts` | Pure rules: `soilGauge`, `newsGauge`, `riskScore`, `riskTitle`, `riskText`, `observations`, `actions` |
| `pipeline/write.ts` | Parse both files, write temp, rename all three |
| `pipeline/run.ts` | Orchestration and exit codes |
| `pipeline/mcp/server.ts` | stdio MCP server using the Source_Modules |
| `pipeline/__fixtures__/` | Recorded responses, Key removed |
| `vitest.config.ts` | `test.env.PUBLIC_DATA_SOURCE = 'fixture'` |

## Runtime: tsx
Node 22.23.5 in `node:22-alpine` runs `.ts` files without a flag, but it fails on extensionless imports (`ERR_MODULE_NOT_FOUND` for `import "./b"`). `src/lib` uses extensionless and JSON imports. Decision: add `tsx` as a dev dependency. Also add `@types/node@22` (tsconfig includes `**/*`, so `astro check` type-checks `pipeline/`) and `@modelcontextprotocol/sdk`.

## Data flow
1. Read the run date and the Key presence (never the value).
2. Weather: one Open-Meteo request, Jan 1 2012 to the run date. Last archive day = last non-null `precipitation_sum`.
3. Current_Season from the run date and last archive day. Build the season list.
4. For each Season and each history year compute rain and water balance over the Window. Windows past the archive end give null.
5. NASS: price for each (year, month) needed, yield for 2012 to Current year.
6. GDELT: daily volume once. Per Season count and median. Then one artlist per Season from 2017 for links.
7. Fusion per Season. History per Season.
8. Write.

## Fusion rules (all pure, each with a comment)
- Rain_Percent = `percentVsAverage(rain, averageExcluding(rains, index))`. Null when either is null. Then the Soil_Gauge has no value and the Season gets a visible "rain not available" text (weather failed is already fatal, so this only happens for incomplete archive windows).
- Soil_Gauge: dry `clamp(round(-p * 3))`, wet `clamp(round(p * 2))`. `deltaPct = round(p)`.
- News_Gauge: `clamp(round(count / median * 25))`. Median 0: count 0 gives 0, count above 0 gives 50.
- Score: `round(0.6 * soil + 0.4 * news)`, soil alone when news is null.
- Driver, in order:
  1. Score zone low: "on track".
  2. Rain_Percent at or below -50: "severe drought".
  3. Leader is soil when `soil >= news` or news is null: "dry weather" if Rain_Percent is below 0, "too wet" if above 0.
  4. News leads (news above soil) and the risk zone is not low: "damage reports", even if the News_Gauge is only moderate.
- News sentence, derived from the News_Gauge zone, with ratio r = count / median:
  - Low zone and r below 0.75: "below its usual level"
  - Low zone otherwise: "about normal"
  - Moderate or high zone: "{r to 1 decimal} times its usual level"
  - Median 0: count 0 "about normal", count above 0 "above its usual level"
  - Season before 2017: "GDELT's news archive starts in 2017, so this season has no news signal"
  - GDELT failed: "news was unavailable for this run"
- Actions: ordered rules from the brief, first four that fire, `routine` only if none fire.

## Seasons
| Year | As_Of | Event | Tone | Label |
|---|---|---|---|---|
| 2012 | Jul 15 | Drought | bad | the 2012 drought |
| 2016 | Jul 15 | Record | good | 2016, a record-yield season |
| 2019 | Jul 15 | Late start | warn | 2019, a late-planted season |
| 2020 | Aug 14 | Derecho | bad | the August 2020 derecho |
| current | min(Sep 30, last archive day) | Now | now | now |

If the current year equals a fixed year (not possible before 2027), the fixed entry would collide. Handled by a guard that throws a clear error.

## Contract changes
- `SeasonReport.news: NewsGauge | null`, `history?: History`, `Observation.links?: {title,url}[]`, `ReportFile.generatedAt?: string`.
- Parser: new rules for the above, all old rules kept.

## UI changes
- `season-store.ts`: `import.meta.glob('../data/live/*.json', {eager:true})`, `isSample` from the loaded source, `history` getter.
- `Instrument.vue`, `AnalogGauge.vue`, `use-needle.ts`: null value support.
- `FusionChamber.vue`, `ArcCanvas.vue`: dim electrode, skip arc.
- `LabNotebook.vue`: links list. `Hero.astro` / hero note: live note.
- Replay (hover and time machine) skips gauges with no value.

## Secrets
The Key is only read in `nass.ts` from `process.env`. `http.ts` applies `redact()` to URLs before logging, errors and the Run_Log. Fixture capture strips the Key before writing. A leak scan prints only file names.

## Decisions and open questions
| # | Topic | Default in this spec | Needs owner? |
|---|---|---|---|
| 1 | News gauge scale | Decided: scale 25. Ratio 1 reads 25 (low), about 1.3 is moderate, about 2.6 is high. Median 0 with count above 0 reads 50. Calibration may still change it | Decided |
| 2 | News sentence | Decided: derived from the news zone (see Fusion rules) | Decided |
| 3 | Risk driver precedence | Decided: as in Fusion rules. News leading and risk not low gives "damage reports" | Decided |
| 4 | Archive coverage | Partial windows become null, for rain and for news medians. Unit must be inch | Default |
| 5 | NASS reasons | Three: suppressed, not yet published, unreachable | Default |
| 6 | Runtime | tsx, plus `@types/node@22` | Default |
| 7 | Workflow noise | Decided: the bot compares `report.json` and `sources.json` ignoring `updatedLabel` and `generatedAt`, commits only if something else changed. `run-log.json` is uploaded as an artifact, never committed by the workflow | Decided |
| 8 | MCP verification | An agent can call MCP tools only if registered in the live Kiro session, which may need an IDE reload. Plan: prove the tools with a JSON-RPC stdio client in Docker, use Kiro calls if connected. Config tries a workspace-relative path first, absolute only if Kiro cannot start it. `autoApprove: []`. GDELT calls may wait up to 140 s | Decided |
| 9 | Live files | The first real `src/data/live/*.json` go in the commit. They are not ignored. A normal build is therefore non-sample. Vitest and round 1 to 4 browser checks keep `PUBLIC_DATA_SOURCE=fixture` | Decided |
| 10 | Per-season history years | Same 2012 to current year for all seasons. Top-level equals the now Season | Default |
| 12 | Calibration answers | Query: base plus `-futures -CBOT`. Scale 25. Gaps in the daily series: verified gaps-as-zero (rules in Requirement 5.6). 2016 keeps "Record" because Story County 2016 yield (211.9) is the highest of 2012 to 2016. 2019 changed to "Late start": planting was delayed before the Jun 1 window | Decided |
| 11 | Source names | Unchanged ("Open-Meteo Historical Weather", "USDA NASS QuickStats", "GDELT news index") | Default |

## Traceability
| Requirement | Tasks |
|---|---|
| 1 | 1, 2, 11 |
| 2 | 9 |
| 3 | 4, 8 |
| 4 | 5, 8 |
| 5 | 3, 6, 8 |
| 6 | 10 |
| 7 | 10 |
| 8 | 10 |
| 9 | 11, 12 |
| 10 | 15 |
| 11 | 16 |
| 12 | 17 to 21 |
| 13 | 2, 3, 11, 25 |
| 14 | 22 |
| 15 | 7, 8, 13 |
| 16 | 7, 23 |
| 17 | 3 to 6, 9 to 11, 15, 24 |
| 18 | 14, 25, 26 |
| 19 | 28 |
