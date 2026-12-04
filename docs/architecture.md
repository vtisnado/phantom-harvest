# Architecture overview
Repo documentation, not a Kiro spec. The UI and the data pipeline (`data-01-pipeline`) exist. The Cloudflare deployment and the live-refresh Pages Function are not built yet.

```mermaid
flowchart LR
  subgraph Sources
    OM[Open-Meteo archive API]
    NASS[USDA NASS QuickStats]
    GD[GDELT DOC 2.0]
  end
  HTTP[pipeline/http.ts<br/>pacing, retries, redact]
  OM --> HTTP
  NASS --> HTTP
  GD --> HTTP
  HTTP --> FUSE[pipeline/fusion.ts<br/>fixed fusion rules]
  FUSE --> WRITE[pipeline/write.ts<br/>parse, temp file, rename]
  WRITE --> LIVE[(src/data/live<br/>report.json, sources.json, run-log.json)]
  GHA[GitHub Actions cron, every 6 hours] --> HTTP
  CACHE[(pipeline/cache<br/>gdelt-history.json)] <--> FUSE
  LIVE --> ASTRO[Astro build<br/>Vue islands + Tailwind]
  FIX[(src/fixtures<br/>sample data)] -.-> ASTRO
  ASTRO --> CF[Cloudflare Pages]
  MCP[pipeline/mcp/server.ts<br/>get_weather, get_market, get_news] --> HTTP
  KIRO[Kiro] --> MCP
```

## How the data flows
- `npm run pipeline` (in Docker) fetches the three sources through one HTTP client, applies the fusion rules in `pipeline/fusion.ts` and writes `src/data/live/report.json`, `sources.json` and `run-log.json`. The page reads the same shapes it read from the sample fixtures.
- Nothing is written unless both data files pass `parseReportFile` and `parseSourcesFile` and no file holds the API key. Files go to temp names first, then are renamed.
- Weather failure stops the run. A NASS or GDELT failure leaves that signal empty and says so in the report.
- GDELT news for past periods never changes, so it is kept in `pipeline/cache/gdelt-history.json` (committed). A run asks GDELT for the current season's window and its one-day checks first, then only for past entries the cache lacks. Only complete, successful responses enter the cache, and a throttled run never removes a saved value. Each entry keeps its query (a new `NEWS_QUERY` rebuilds the cache) and its retrieval date, which the report cites. The current season is never cached. The code is in `pipeline/news.ts` and `pipeline/gdelt-cache.ts`.
- The store (`src/lib/season-store.ts`) loads the live files when they exist, and the sample fixtures otherwise. `PUBLIC_DATA_SOURCE=fixture` forces the fixtures (tests and the round 1 to 4 browser checks use it). Only fixtures are labelled sample data.
- `.github/workflows/refresh-data.yml` runs the pipeline every 6 hours, tests and builds, and commits `report.json`, `sources.json` and the GDELT cache only when the data changed beyond the run time. `run-log.json` is uploaded as an artifact.
- The MCP server lets Kiro query the same three sources. It starts through `docker compose run -T`.

Constraints: one county (Story, IA), one crop (corn), no database, no auth. The NASS key stays in the container environment, GitHub secrets or Pages Functions. It has no `PUBLIC_` prefix, so it cannot reach the client bundle.
