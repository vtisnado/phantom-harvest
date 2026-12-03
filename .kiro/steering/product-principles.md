---
inclusion: always
---

# Product Principles: Phantom Harvest

Phantom Harvest produces a plain-language corn crop risk assessment for Story County, Iowa, by fusing weather (Open-Meteo), crop market data (USDA NASS QuickStats) and news signals (GDELT). Scope for this hackathon is ONE county and ONE crop. Do not propose expanding scope.

These principles are non-negotiable. Every spec, design and implementation must satisfy them.

## 1. Every claim cites its exact source
- Each statement in the final report is tied to a specific source: provider name, dataset or endpoint, the query parameters or article URL, and the retrieval date.
- A claim with no citable source must not appear in the report.
- Derived numbers (for example "27% below the 10-year average") cite the underlying series and name the calculation.

## 2. Fail explicitly, never invent
- If a data source errors, times out, or returns nothing, the report says so in plain words and names the source.
- Never fill a gap with a guess, default, interpolation, or model-generated value.
- Suppressed or missing values (for example NASS `(D)`, `(Z)`) are shown as "not available", never as zero or an estimate.
- Placeholder/sample content is allowed only in the UI prototype and must be visibly labeled as sample data.

## 3. A farmer can understand it
- Plain language, short sentences, no jargon in the main text.
- Any term, metric or source name a farmer might not know gets an info icon. Clicking or tapping it (not hover only) opens a plain-language explanation.
- Risk is never conveyed by color alone. Always pair it with a word.
- Must be readable on a phone.

## Working agreements
- Stack: Astro + Vue (interactive parts only) + Tailwind CSS, deployed on Cloudflare Pages. No Next.js, no React, no database, no auth.
- API keys (USDA NASS) stay server-side in Cloudflare Pages Functions or GitHub Actions secrets. They never reach the client bundle.
- Work is tracked through Kiro specs in `.kiro/specs/<feature>/` (requirements.md, design.md, tasks.md). No Kiro Crew; the user runs and supervises each step.
