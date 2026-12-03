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
