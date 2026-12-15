---
name: 01resolved-pr-rules
description: Pull request, commit authorship and copy rules for all 01Resolved repositories. Use when opening or editing any PR, writing commits or changelog entries, or touching user-facing copy in a 01Resolved repo.
---

# 01Resolved PR rules

## Copy

- Never rewrite existing human-written UI copy unless explicitly asked. This applies doubly to copy written by James or the owner: if the words are in the product, they are intentional.
- Write plain human copy: short sentences, no filler, no em dashes, no "delve", "seamless", "elevate" or similar AI vocabulary. Copy reads like a person wrote it because a person is the audience.
- Never mention grants, credits or funding running out in anything official: no docs, no copy, no PR bodies, no changelog.

## Authorship

- Features a human requested ship under that human's PR authorship.
- Bugs Devin detected, follow-up fixes and maintenance PRs ship under `devin-ai-integration[bot]` (`158243242+devin-ai-integration[bot]@users.noreply.github.com`), both as PR author and git commit author.
- Commits are one short line in conventional format (`feat:` / `fix:` / `chore:`), no names, no attribution trailers.
- PR bodies are a few bullets. State what changed and why, not how the work went.

## Process

- In `01resolved-api` and `01resolved-web`, PRs target `dev` (staging) unless they are release PRs, which target `main` and only ever contain cherry-picked commits. Single-branch repos (`01resolved-thesis-ledger`, `01resolved-coingecko-extension`, `01resolved-dealroom`, `01r-watcher`) have no `dev`: PRs target their default branch (`main`, or `master` in 01r-watcher).
- CI green and Devin Review clean before handing a PR back. The owner merges; never merge yourself.
- Every reported bug has a Linear issue in team 01R. Keep it updated: root cause, PR link, which environment the fix reaches and when. Update the existing issue; never open a near-duplicate.
- Done means the reporter's problem is gone where they saw it, with evidence. Merged is not done; deployed and verified is.
