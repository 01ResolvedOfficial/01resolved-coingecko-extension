# Contributing

You need Node 22.12 or newer and pnpm (`corepack enable`).

```bash
pnpm install
pnpm check   # typecheck, lint, tests and build
```

Load `dist/` as an unpacked extension (see the README) and open a coin page such as https://www.coingecko.com/en/coins/umbra. After a change, run `pnpm build` and press the reload button on `chrome://extensions`.

## Ground rules

- Every figure must match the one 01Resolved shows on its own site. Format it with the helpers in `src/ui/format.ts`, which copy the site's rounding, and add a test with the site's output when you add a format.
- Price data comes from the CoinGecko API, never from the page.
- Each section mounts in its own shadow root and hides itself when it has nothing to show. A change in CoinGecko's markup should make a section disappear, never break the page.
- No new runtime dependencies. Charts are plain SVG.

## Working offline

`pnpm fixtures umbra` records the 01Resolved responses for a coin into `.fixtures/` (ignored by git), and `pnpm build --fixtures` builds an extension that reads them instead of the network. Never release a fixtures build.
