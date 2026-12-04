# Research log

Decisions and reasons. Newest last.

| Decision | Why |
|---|---|
| Scope fixed to Story County, corn | Deadline (Dec 4, 2026, 2pm PT) and a small, deliberate demo. |
| Kiro specs only, no Kiro Crew | Owner supervises every step; nothing runs in the background. |
| Astro + Vue islands + Tailwind on Cloudflare Pages | Static output, little client JS, free hosting, Functions for the NASS key. |
| GitHub Actions cron writes JSON to the repo | Simple re-run hook, no database. |
| UI prototype before data work | Validate presentation cheaply before committing to the pipeline. |
| Pure HTML/CSS prototype before Astro | Owner can open the file and give feedback with zero tooling. |
| Native HTML `popover` for info tips in the prototype | Click/tap open, Escape and outside-click close, no JavaScript. Vue `InfoTip` replaces it later. |
| No host installs; tooling in Docker | Owner requirement. node_modules lives in a named Docker volume. |
| Charts are zero-based bars | Truncated axes would exaggerate differences for a lay reader. |
| tsx runs the pipeline | Node 22's built-in type stripping fails on the extensionless imports in `src/lib`. |
| NASS: send only `year__GE` | The API ignores `year__LE`; the upper end is cut in code. |
| GDELT: HTTPS first, HTTP fallback | The secure connection fails from some machines. The run log records which one worked. |
| News gauge scale 25 | A normal news level (ratio 1) reads 25, which is the low zone. About 1.3 times normal is moderate, about 2.6 times is high. |
| News query adds `-futures -CBOT` | Futures stories are market news, not crop damage. The filter barely moved the ratios. |
| Days GDELT leaves out of its daily series count as zero | Article searches for two left-out stretches returned nothing. Other-year windows count them as zero. A season's own window checks each left-out day with a one-day search first. Any article or failed check means no news reading for that season. |
| 2016 keeps "Record" | Story County's 2016 yield (211.9 bu/acre) is the highest of 2012 to 2016. The dry early weather with a record yield is a useful lesson. |
| 2019 is "Late start" | Wet weather delayed planting before Jun 1, which the Jun 1 window does not cover. "Too wet" would contradict the readings. |
| Workflow commits only real data changes | Run time and run log change every run. The workflow compares report.json and sources.json without `updatedLabel` and `generatedAt` and keeps the run log as an artifact. |
| Subscribe block removed for this release | No email service exists yet. The knife switch stays in design-system.md as visual vocabulary. |
| Bar heights divide by the maximum before the headroom (bug caught by fast-check) | The property "the tallest bar stays below 100%" in `src/lib/scope.test.ts` failed with the input `[5e-324]`, the smallest positive number. `value / (max * 1.08)` lost the headroom because `5e-324 * 1.08` rounds back to `5e-324`, so the bar reached 100%. The test was first narrowed to skip tiny values; that was reverted. `barHeights` and `baselineHeight` now compute `value / max / 1.08`, and the property runs on the full input range again. |
