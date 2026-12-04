# Implementation Plan: Data 01, Real Data Pipeline
Tasks are grouped into waves. A wave starts only after the previous wave is complete. Each task is small enough to review on its own.
All commands run in Docker (`docker compose run --rm app ...`). Nothing is installed on the host. Never read, print, log or write the Key. Follow `.kiro/steering/git-workflow.md`: no commit until the owner approves the file list and message (task 28). Tasks 13 and 28 stop for the owner.
Before task 1 the owner adds `NASS_API_KEY` to `.env`.

## Wave 1: Baseline and setup
- [x] 1. Baseline, compose env and dependencies
  - Record the baseline (`check`, `test`, `build`) and the sha256 of both fixtures
  - Add `- NASS_API_KEY` (no value) to the `app` environment in `docker-compose.yml`
  - Check pass-through with `sh -c 'test -n "$NASS_API_KEY"'` without printing it
  - Install `tsx`, `@types/node@22` (dev) and `@modelcontextprotocol/sdk` in Docker. Add the `pipeline` script. Create `vitest.config.ts` with `PUBLIC_DATA_SOURCE=fixture`
  - Record the tsx reason in the design
  - _Requirements: 1, 11.5_
  - Result: Baseline green: check 0 errors, 121 tests, build ok. Fixture sha256 `953b3973...cdda3` and `4602cc97...ff5d3`. `- NASS_API_KEY` added to the `app` environment, pass-through confirmed without printing it. Installed in Docker: `tsx` ^4.23.15 (Node 22.23.5 type stripping fails on extensionless imports), `@types/node` ^22.20.7 (so `astro check` can type-check `pipeline/`), `@modelcontextprotocol/sdk` ^1.32.2, `zod` ^3.25.76 (peer dependency of the SDK). Added `npm run pipeline` and `vitest.config.ts`
- [x] 2. `redact()` with tests
  - Removes the Key and `key=` query values from any text. fast-check with a fake Key
  - _Requirements: 13.2, 17.1_
  - Result: `pipeline/redact.ts` removes the key (plain and URL-encoded) and any `key=` value, plus `redactDeep`. 4 tests
## Wave 2: Client and sources (depends on 1, 2)
- [x] 3. HTTP client with pacing, retries and recorder
  - Injectable clock and sleep, per-host minimum gap, retry waits, request log, recorder
  - fast-check with a fake clock: GDELT requests are never less than 10 s apart
  - _Requirements: 5.3 to 5.5, 9.4, 17.1_
  - Result: `pipeline/http.ts`: per-host gap (10 s for GDELT), throttle retries, JSON check, redaction, recorder. 7 tests, including the fake-clock property. Note: GDELT throttles with HTTP 429 now, not 200; the client checks the text first, so both work
- [x] 4. Open-Meteo module
  - Parameters, unit check, grid point, last archive day. Test on a recorded response placeholder
  - _Requirements: 3_
  - Result: `pipeline/open-meteo.ts`: unit check, grid point, last archive day, `sumWindow` returns null past the archive. Real grid point 42.07381, -93.41107
- [x] 5. NASS module
  - Value parser (fast-check), price and yield queries, three reasons, empty key rule
  - _Requirements: 4, 1.6_
  - Result: `pipeline/nass.ts`: parser, price and yield, three reasons. Finding: NASS ignores `year__LE`, so only `year__GE` is sent and the upper end is cut in code. A query with no match returns HTTP 400
- [x] 6. GDELT module
  - `NEWS_QUERY`, volume, artlist, HTTPS then HTTP, JSON check, throttle retries, fallback per window
  - _Requirements: 5_
  - Result: `pipeline/gdelt.ts`: session with HTTPS then HTTP fallback, volume, artlist (unique titles, up to 3 links from different sites), windows, median. Counts for the fallback path are built in `run.ts`
- [x] 7. MCP server
  - Three tools, stdio only, no stdout noise. JSON-RPC test client in Docker
  - _Requirements: 16.1, 16.2, 16.4_
  - Result: `pipeline/mcp/{server,tools,client-check}.ts`. Proved with the JSON-RPC client in Docker: tools listed, `get_weather`, `get_market` (price and yield) and `get_news` all returned values and the URL without the key
## Wave 3: Verify facts and record fixtures (depends on 4 to 7)
- [x] 8. Fact re-check and fixture capture
  - Run each source once through the MCP tools or the JSON-RPC client. Fill `docs/data-source-verification.md` (date, request without Key, result, which checks went through MCP)
  - Save recorded responses to `pipeline/__fixtures__/` after `redact()`. Scan them for the Key
  - Re-check the brief's facts: grid point, 401 without key, GDELT HTTPS/HTTP from Docker, throttle text, 2017 start, 250 cap
  - _Requirements: 15.1, 15.3, 16.5_
  - Result: `docs/data-source-verification.md` filled in. Fixtures in `pipeline/__fixtures__/` (8 files, no key). Facts re-checked; differences: GDELT throttle returns HTTP 429 (was 200), HTTPS worked from Docker (with one connection failure that fell back to HTTP), `year__LE` is ignored. 2026 price exists through October, 2026 yield not published
## Wave 4: Logic and output (depends on 8)
- [x] 9. `seasons.ts` with tests
  - Windows, months, As_Of for every season. Current season before Jun 15, in July, in December. Collision guard
  - _Requirements: 2, 17.2_
  - Result: `pipeline/seasons.ts` with 13 tests (current season before Jun 15, in July, in December)
- [x] 10. `fusion.ts` with tests
  - Gauges, score, title, text, pills, health, observations (all branches), actions (dry, wet, quiet, high news)
  - fast-check: score range and zone, news null equals soil, soil gauge monotonic away from 0
  - _Requirements: 6, 7, 8, 17.1, 17.2_
  - Result: `pipeline/fusion.ts` with 37 tests. The exact texts were not in the approved summary, so observation, action and driver wording is mine, built from the rules and the sample fixture. Review it in the output
- [x] 11. `write.ts` and `run.ts` with tests
  - Parse, temp files, rename, exit codes, Run_Log. fast-check: any mix of source failures gives parseable output or no write; no file contains a fake Key
  - _Requirements: 9, 13, 17.1_
  - Result: `pipeline/write.ts` and `pipeline/run.ts` with 15 tests, including the property over every mix of source failures (writes parseable files or nothing, never the key)
- [x] 12. Contract and parser changes with tests (can run before 9)
  - Nullable news, per-season history, links, `generatedAt`. Old rules stay. Fixtures still parse
  - _Requirements: 10_
  - Result: `ReportFile.generatedAt`, `SeasonReport.history`, `Observation.links`, `SeasonReport.news` nullable; parser keeps every old rule. 14 new tests. Fixtures still parse
## Wave 5: STOP 1, calibration (depends on 11)
- [x] 13. Calibration (STOP)
  - Record news counts and medians for 2019, 2020 and the current season with the base query and with `-futures -CBOT`
  - Show the numbers and the resulting gauges and zones at scale 25. Stop. The owner picks the query and may change the scale
  - Set `NEWS_QUERY`. Run `npm run pipeline` for real
  - _Requirements: 15.2, 5.9_
  - Result: Owner chose base plus `-futures -CBOT`, scale 25, verified gaps-as-zero, 2016 kept (yield 211.9 is the highest of 2012 to 2016), 2019 renamed "Late start". Gap rule built in `gdelt.ts` and `run.ts` with 4 new tests. Three real runs written. In all three, GDELT throttled the one-day checks for 2026 and the 2020 article links, so 2026 has no news reading and 2020 has no links. Both are stated in the report
## Wave 6: UI (depends on 12, 13)
- [x] 14. Season store: live or fixture
  - `import.meta.glob`, `PUBLIC_DATA_SOURCE`, `isSample`, history getter, tests
  - _Requirements: 11_
  - Result: Live files through `import.meta.glob`, `PUBLIC_DATA_SOURCE=fixture` forces fixtures, `isSample` only for fixtures, `history` getter, `currentAsOf`. 3 tests
- [x] 15. Null news in `use-needle.ts` and `AnalogGauge.vue`
  - _Requirements: 12.1, 12.4_
  - Result: `use-needle.ts` and `AnalogGauge.vue` take null: no needle, no swing, faint arcs, readout "n/a", text alternative "no data"
- [x] 16. Null news in `Instrument.vue`
  - "n/a", faint pill "No news data"
  - _Requirements: 12.1_
  - Result: "n/a" and a faint dashed pill "No news data" (`ZonePill` takes a null zone)
- [x] 17. `FusionChamber.vue` and `ArcCanvas.vue`
  - Dim electrode, no pulse or glow, no arc
  - _Requirements: 12.2_
  - Result: Electrode `data-dim`: opacity .35, no pulse, no glow, label adds " · no data". `ArcCanvas` skips dim electrodes
- [x] 18. Replay skips empty gauges
  - _Requirements: 12.3_
  - Result: Hover replay and the time-machine swing do nothing for a null gauge (`use-needle.ts` guards)
- [x] 19. Notebook links
  - _Requirements: 12.5_
  - Result: Links as "domain: title", mono .75rem `--ink-soft`, underline on hover, new tab, `rel="noopener noreferrer"`
- [x] 20. Hero note and replay banner
  - _Requirements: 12.6_
  - Result: Live note "Current season reading as of {asOf}" (mono .7rem `--ink-soft`). Banner already drops the sample sentence
- [x] 21. Yield "Not published" check in scopes
  - _Requirements: 7.7_
  - Result: Missing yield reads "Not published". Other missing scope values now read "Not available" (a missing price is not "not published"). Fixed a fast-check flake in `scope.test.ts` (subnormal numbers)
## Wave 7: Workflow, MCP, docs
- [x] 22. `.github/workflows/refresh-data.yml`
  - Commit only when `report.json` or `sources.json` changed beyond `updatedLabel` and `generatedAt`. Upload `run-log.json` as an artifact. Not pushed
  - _Requirements: 14_
  - Result: Written, not pushed. `pipeline/data-changed.ts` (4 tests) compares without `updatedLabel` and `generatedAt`. Run log uploaded as an artifact. `git pull --rebase --autostash` before the bot's push, so a concurrent push does not fail the job
- [x] 23. Register MCP in `.kiro/settings/mcp.json`
  - Absolute paths, `autoApprove: []`. Prove with the JSON-RPC client
  - _Requirements: 16.3_
  - Result: The owner added `.kiro/settings/mcp.json` by hand (a Kiro permission rule blocks agent writes under `.kiro/settings/`) with the content below, and Kiro shows the server as connected with the workspace-relative command, no absolute path. One `get_weather` call through Kiro's own tool, Jun 1 to Sep 29, 2026, returned 27.82 inches, equal to `history.rain` for 2026 in `report.json`. Workspace-relative command, `autoApprove: []`. Tools proved with the JSON-RPC client in Docker
    ```json
    {
      "mcpServers": {
        "phantom-harvest-data": {
          "command": "docker",
          "args": ["compose", "--progress", "quiet", "run", "--rm", "-T", "app", "./node_modules/.bin/tsx", "pipeline/mcp/server.ts"],
          "autoApprove": [],
          "disabled": false
        }
      }
    }
    ```
- [x] 24. Live browser check
  - One structure-only check. Rounds 1 to 4 scripts run on a fixture-forced build
  - _Requirements: 17.3_
  - Result: `/tmp/verify/live.mjs`, 45 checks, structure only (sample note gone, real run time, live note, 4 cited observations, n/a and dark electrode for seasons without news, links safe, Not published yield, no horizontal scroll at 375). Rounds 1 to 4 on a fixture-forced build with live files present: round 1 0 FAIL, round 2 69/69, round 3 139/139, round 4 126/126 (one check needed a 500 ms wait for a 0.2 s border transition; the script was fixed, not the page)
- [x] 25. Steering `data-sources.md`
  - _Requirements: 18.1_
  - Result: `.kiro/steering/data-sources.md` (inclusion always)
- [x] 26. Docs update
  - `architecture.md`, `research-log.md`, `data-source-verification.md`
  - _Requirements: 18.2_
  - Result: `architecture.md` rewritten for the real flow, `research-log.md` 9 new rows, `data-source-verification.md` with calibration, decisions, real runs and the MCP note
## Wave 8: Final checks (depends on all)
- [x] 27. Final verification
  - `check`, `test`, normal build and fixture build, browser checks before and after a pipeline run, screenshots at 1280 and 375 for the current season and 2012, key-leak scan, scope audit (fixtures unchanged, steering untouched, no `.kiro` ignoring)
  - Record results in this file
  - _Requirements: 13.4, 17.3, 18.3_
  - Result: check 0 errors; 256 tests in 22 files; normal and fixture builds pass. Key-leak scan over `dist`, `src`, `docs`, `.kiro`, `public`, `pipeline`, `.github`: no file. Fixture hashes unchanged. `product-principles.md`, `design-system.md`, `git-workflow.md` untouched. `.kiro/` and `src/data/live/` not ignored. Screenshots at 1280 and 375 for 2026 and 2012 in `docs/screenshots/data-01-pipeline/`
## Wave 9: Follow-up fixes after the first real run
- [x] 29. Closed season
  - When the run date is after the current season's last day (Sep 30): the risk text ends with "The growing season closed on {last day}, so this is its final reading.", the pill is "{Zone} · final reading", drainage and the season review are due "Before spring planting", and "Walk your fields for damage" becomes "Review this season's problem areas" with the real zone word
  - Runs from Jun 15 to Sep 30 keep the weekly wording. Dated actions are due 3 days after the reading date, or after the run date when that is later
  - Example tests for both cases, and a fast-check property: no action due date is earlier than the run date
  - Result: `seasonEnd`, `isClosed`, `dueIso` in `seasons.ts`; `closedOn` in the season inputs; `buildActions` takes `runDate` and `closed`. A closed dry season also changes "Check soil moisture at 6 inch depth" to "Check soil moisture before planting", due "Before spring planting" (my wording, not in the brief). Note: from Jun 1 to Jun 14 the current season is still last year's (the Jun 15 rule), so those runs show the closed wording
- [x] 30. Wording
  - Counts with thousands separators (pipeline text and the news instrument). Rate-limited checks have their own risk text and observation detail with the real day count. "Hold selling decisions for now" has the new detail and is due "Before your next sale"
- [x] 31. GDELT order
  - The current season's window goes first, then a one-day search for each left-out day, then its article links, then the long series for the usual levels, then the past seasons' links. `run-log.json` gets a `newsChecks` block with the result (`passed`, `none-needed`, `article-found`, `rate-limited` or `volume-failed`). A test asserts the request order
- [x] 32. Workflow timeout raised from 20 to 30 minutes
- [x] 33. Kiro MCP check recorded in `docs/data-source-verification.md` (task 23)
- [x] 34. GDELT history cache
  - `pipeline/cache/gdelt-history.json` (committed), `pipeline/gdelt-cache.ts` (load, validate, stable text) and `pipeline/news.ts` (the GDELT step). Seeded from the `a11374b` report: 2019 (135, usual 86, 3 links) and 2020 (1,014, usual 105, no links), retrieved Dec 3, 2026
  - Past periods come from the cache. GDELT is asked only for the current season and missing entries. Only complete, successful responses enter it; a throttled or failed request never changes it. Entries keep their query and retrieval date. Another query is ignored and rebuilt. The current season is never cached
  - The cache is written with the live files (temp file, rename, key check). The workflow commits it with the data files, still only when something changed
  - Sources may carry a `detail` (parser and source board) so the board can say which seasons show saved news when GDELT failed
  - The per-window artlist fallback is removed (different measure from the cached volume counts)
  - Tests: fast-check property (any GDELT failure leaves every past season's news identical to the cache), changed query ignores the cache, throttled responses never enter it, current season never cached, saved readings cite their own date, cache file validation
  - Result: 282 tests in 23 files, check 0 errors. Real run at 11:34 PM Chicago: current window `volume-failed` (throttled), 2019 and 2020 from the cache, cache unchanged. Rounds 1 to 4 on a fixture build: round 1 0 FAIL, 69/69, 139/139, 126/126. Live check 46/46. Screenshots retaken (the first 2012 desktop capture was half-painted and was taken again). Key-leak scan clean, fixtures unchanged
- [ ] 28. Commit proposal (STOP)
  - Show `git status --short` and the exact message. Wait for approval. Stage by name. No push
  - _Requirements: 19_
