# Architecture overview

Repo documentation, not a Kiro spec. Describes the target design. Only the UI prototype exists so far.

```mermaid
flowchart LR
  subgraph Sources
    OM[Open-Meteo archive API]
    NASS[USDA NASS QuickStats]
    GD[GDELT DOC 2.0]
  end
  MCP[Custom MCP server<br/>3 unified tools]
  OM --> MCP
  NASS --> MCP
  GD --> MCP
  MCP --> FUSE[Risk fusion rules]
  FUSE --> GHA[GitHub Actions cron<br/>writes data/latest.json, data/historical.json]
  GHA --> REPO[(Repo JSON files)]
  REPO --> ASTRO[Astro build<br/>Vue islands + Tailwind]
  ASTRO --> CF[Cloudflare Pages]
  CF --> FN[Pages Function<br/>live refresh, holds NASS key]
  FN --> NASS
```

Constraints: one county (Story, IA), one crop (corn), no database, no auth. The NASS key stays in Pages Functions or GitHub secrets.
