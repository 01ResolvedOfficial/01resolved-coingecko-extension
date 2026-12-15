# 01Resolved Token Fundamentals for CoinGecko

A Chrome extension (Manifest V3) that adds 01Resolved fundamentals to CoinGecko coin pages. TypeScript, Biome, content scripts plus a background worker. On a coin 01Resolved does not cover it adds nothing.

## Rules

- **The extension is a guest on CoinGecko pages.** It reads public page structure and the 01Resolved API, injects its own UI, and never breaks the host page: every injection point degrades silently when CoinGecko markup changes. Test against live CoinGecko pages for the failure modes in the test harness before shipping.
- A section appears only when 01Resolved publishes that data for the coin. No section renders empty or wrong data: no data, no UI.
- Never rewrite existing user-facing copy unless the task explicitly asks for it. Copy is written by people.
- Never commit keys, env files or real partner data. Commits are one short line with no names and no attribution trailers; PR bodies are a few bullets.

## In-repo agent skills

This repo ships agent skills in `.agents/skills/<name>/SKILL.md`, the cross-agent convention both Claude Code and Devin load:

- `chrome-extensions` — official Chrome MV3 and Chrome Web Store publishing guidance (upstream, Apache-2.0). Read before touching the manifest, service worker or store packaging.
- `01resolved-pr-rules` — copy, authorship and PR process rules. Read before opening any PR.
- `karpathy-guidelines`, `ponytail`, `find-bugs`, `humanizer` — general coding and writing discipline (upstream, see each folder for attribution).
