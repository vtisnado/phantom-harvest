---
inclusion: always
---

# Git workflow

The repository uses `main` as its default branch. The owner added a GitHub remote and pushes. Kiro never pushes and never changes remotes.

## Hard limits

- Never run `git push`.
- Never add or change a remote (`git remote add`, `git remote set-url`, and similar).
- Never force, amend, rebase or rewrite history. No `--force`, `--amend`, `rebase`, `reset --hard`, `filter-branch` or equivalents.
- Never ignore `.kiro/`. It must stay in the repository.
- Never commit secrets: `.env`, `.env.*`, `.dev.vars`, API keys, tokens. If a file might hold one, stop and ask.

## Before every commit

1. Show the owner the list of files that will be committed (`git status --short`) and the exact commit message.
2. Wait. Commit only after the owner approves.
3. If the owner asks for changes, show the updated list and message again and wait again.

Stage files by name, not with `git add -A` or `git add .`, so the approved list is exactly what gets committed.

## Commit messages

- English, short, natural and descriptive, in the past tense: Added, Created, Fixed, Replaced, Updated.
- Subject line under 72 characters, no trailing period.
- If needed, add a blank line and up to 4 short bullet points.
- One commit per logical step, for example one per finished round or one per fix.
