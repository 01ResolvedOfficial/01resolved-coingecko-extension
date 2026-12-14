# 01Resolved Token Fundamentals for CoinGecko

A Chrome extension that adds 01Resolved's fundamentals to CoinGecko coin pages: treasury NAV, NAV per token, premium to NAV, runway, holders, daily operating metrics, monthly revenue and expenses, the largest holders and the rights holders have. On a coin 01Resolved does not cover, it adds nothing.

![Umbra on CoinGecko with the extension: fundamentals in the left column, Price vs NAV and Operating Performance on the right](docs/screenshots/umbra-overview.png)

## What it adds

On the CoinGecko page of a coin 01Resolved covers:

- Fundamentals in the left column, under Max Supply: treasury NAV, NAV per token, premium or discount to NAV, runway and holders. Ore, Metaplex and Raydium have no treasury their holders can claim, so they show holders only.
- Price vs NAV, a button beside CoinGecko's chart type menu. It plots the CoinGecko price against 01Resolved's NAV per token over 24H, 7D, 1M or 3M.
- Operating Performance below the chart: each daily metric the project reports, with its 30-day figure, the change on the prior period and a sparkline.
- A Financials tab next to Overview: monthly revenue and expenses for 3, 6 or 12 months or the whole history, and a statement table by category.
- A Treasury tab for ownership coins: treasury NAV, the treasury split by category (main wallets, LP positions, custodial accounts) and by token with each one's value and share, and the inputs behind the runway range (treasury outside the native token, LP value, the monthly allowance and how much of it is drawn).
- A Holders tab: the holder count, Top 10 Wallets and Adjusted Supply, and the ten largest holders with their share, amount, value and the names 01Resolved shows for known wallets.
- A Governance tab: the latest 10 decision-market proposals with their dates, status or result, volume, trades and unique traders, the counts 01Resolved shows above its list, and a link to the rest. Metaplex and Raydium vote with their tokens instead, which 01Resolved shows only on its own site, so they have no Governance tab.
- A Rights tab, for coins with a published 01Resolved rights record: the instrument, revenue policy and last review, what reaches holders, the How Value Flows map, which rights exist and which do not, and who controls what, each row with its full statement and sources.

Each section appears only when 01Resolved publishes that data for the coin. Every chart and tab has a Snapshot button that saves it as a PNG.

![The Financials tab on Umbra's CoinGecko page](docs/screenshots/umbra-financials-tab.png)

![The Treasury tab on Umbra's CoinGecko page](docs/store/screenshot-2-treasury.png)

The figures are the ones www.01resolved.com shows for the same coin, rounded the same way. The extension computes one figure of its own: Net in the statement table (revenue minus expenses), shown only where 01Resolved publishes both. A few more are worked out the way the site works them out in the browser: the Treasury tab's shares, Top 10 Wallets (the ten largest shares of adjusted supply added up), a holder's value when 01Resolved sends a balance and a price but no value, and how long ago a rights record was reviewed.

The sections follow CoinGecko's light or dark theme.

![Umbra's CoinGecko page in dark mode with Price vs NAV open](docs/screenshots/umbra-dark.png)

Coverage follows 01Resolved: every ownership coin it covers that CoinGecko lists on Solana, matched by token mint, plus Ore, Metaplex and Raydium.

## Install

Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/01resolved-token-fundamen/bkjgjibpmnncechgjcaogjlfkefcdffp), then open https://www.coingecko.com/en/coins/umbra to see it.

To try a build before it reaches the store, download `01resolved-coingecko-extension-<version>.zip` from the [latest release](https://github.com/01ResolvedOfficial/01resolved-coingecko-extension/releases/latest), unzip it into a folder, open `chrome://extensions`, turn on Developer mode, choose Load unpacked and select that folder.

### Build from source

You need Node 22.12 or newer and pnpm.

```bash
git clone <this repository>
cd 01resolved-coingecko-extension
corepack enable && pnpm install && pnpm build
```

Then open `chrome://extensions`, turn on Developer mode, choose Load unpacked and select the `dist` folder. Open https://www.coingecko.com/en/coins/umbra to see it.

`pnpm zip` builds a release zip for the Chrome Web Store.

The toolbar button shows whether 01Resolved covers the coin in the current tab, links to its 01Resolved page, and turns the extension on or off.

## Where the data comes from

| Data                                                                                                                | Source                                                                                     |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Price history, coin list and contract addresses                                                                     | CoinGecko API: `/coins/list`, `/coins/{id}/market_chart`                                   |
| NAV, runway, holders, operating metrics, revenue, expenses, proposals, top holders and wallet names, rights records | 01Resolved, through the same public routes its website uses                                |
| Treasury allocation, runway inputs                                                                                  | 01Resolved, through the same public routes its website uses                                |
| Token icons in the Treasury tab                                                                                     | CoinGecko's image CDN (`coin-images.coingecko.com`); icons on other hosts load in the page |

The price always comes from the CoinGecko API, never from the page. Responses are cached in the browser (the coin list for a day, prices for 5 minutes, 01Resolved figures for 10 minutes), which keeps the extension well inside the public API's rate limit.

## Permissions

| Permission                     | Used for                             |
| ------------------------------ | ------------------------------------ |
| `storage`                      | The response cache and your settings |
| `https://www.coingecko.com/*`  | Adding the sections to coin pages    |
| `https://api.coingecko.com/*`  | Prices and the coin list             |
| `https://www.01resolved.com/*` | Fundamentals                         |

The extension cannot see your tabs, history, cookies or any other site. It sends only the coin it is showing, and like any web request its requests come from your IP address. See [PRIVACY.md](PRIVACY.md).

## Development

```bash
pnpm check   # typecheck, lint, tests and build
```

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the pieces fit, and [CONTRIBUTING.md](CONTRIBUTING.md) covers the rules for figures and working offline.

## Limits

- Price vs NAV goes back 3 months. CoinGecko's public API serves one year of prices, and 01Resolved shows NAV history further back only to signed-in visitors.
- The sections attach to CoinGecko's page structure, checked on English pages. If CoinGecko changes it, the affected section stays hidden until the extension is updated; the page itself keeps working.

## License

MIT. See [LICENSE](LICENSE).
