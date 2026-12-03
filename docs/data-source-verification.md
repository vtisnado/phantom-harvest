# Data source verification notes

Status: NOT YET VERIFIED. No API has been called. Each entry is filled in during its Phase 1 spec, with the date, the exact request, and what came back.

| Source | Endpoint | Key | Verified |
|---|---|---|---|
| Open-Meteo historical weather | https://archive-api.open-meteo.com/v1/archive | none | no |
| USDA NASS QuickStats | https://quickstats.nass.usda.gov/api | owner has a key | no |
| GDELT DOC 2.0 | https://api.gdeltproject.org/api/v2/doc/doc | none | no |

Things to confirm per source: response shape, rate limits, Story County coordinates or FIPS code, how suppressed NASS values `(D)` and `(Z)` appear, GDELT time window limits.
