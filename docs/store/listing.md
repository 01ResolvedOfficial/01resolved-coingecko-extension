# Chrome Web Store listing

Text to paste into the Chrome Web Store developer dashboard. Upload `01resolved-coingecko-extension-<version>.zip` from `pnpm zip`.

## Store listing

**Name:** 01Resolved Token Fundamentals

**Summary** (132 characters at most):

> Treasury NAV, premium to NAV, runway, financials, holders, proposals and rights from 01Resolved on CoinGecko coin pages.

**Category:** Tools

**Language:** English

**Description:**

> See what a token's project owns and earns, right on its CoinGecko page.
>
> For the coins 01Resolved covers, the extension adds:
>
> - Fundamentals in the left column: treasury NAV, NAV per token, premium or discount to NAV, runway and holders.
> - Price vs NAV: the CoinGecko price plotted against 01Resolved's NAV per token.
> - Operating Performance: the project's daily metrics with their 30-day change and a sparkline.
> - A Financials tab: monthly revenue and expenses, with a statement table by category.
> - A Treasury tab: what the treasury holds, by category and token, and the inputs behind the runway.
> - A Holders tab: the ten largest holders with their share, amount and value, and the names 01Resolved shows for known wallets.
> - A Governance tab: the latest proposals with their status, volume and traders.
> - A Rights tab: what token holders are entitled to, from the project's published 01Resolved rights record.
>
> Each section has a Snapshot button that saves it as a PNG. The sections follow CoinGecko's light or dark theme.
>
> The figures are the ones www.01resolved.com publishes for the same coin, rounded the same way. Prices come from the CoinGecko API.
>
> On a coin 01Resolved does not cover, the extension adds nothing and sends no request to 01Resolved.
>
> No account, no analytics, no tracking. The source code is public.

**Icon:** `public/icons/128.png`

**Screenshots** (1280x800): `docs/store/screenshot-*.png`

**Small promo tile** (440x280): `docs/store/promo-440x280.png`

**Official URL / homepage:** the public GitHub repository.

**Support URL:** the repository's Issues page.

## Privacy practices

**Single purpose:**

> Shows 01Resolved's published fundamentals (treasury NAV, premium to NAV, runway, holders, operating metrics and monthly financials) on the CoinGecko pages of the coins 01Resolved covers.

**Permission justifications:**

| Permission                          | Justification                                                                                                                                                                                                                      |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                           | Caches API responses for a few minutes to a day, so the extension stays within the public APIs' rate limits, and keeps the on/off setting.                                                                                         |
| Host `https://www.coingecko.com/*`  | Adds the fundamentals sections to CoinGecko coin pages.                                                                                                                                                                            |
| Host `https://api.coingecko.com/*`  | Reads the coin list (to find a coin's Solana token address) and the coin's price history from the CoinGecko API.                                                                                                                   |
| Host `https://www.01resolved.com/*` | Reads the coin's published fundamentals from 01Resolved. When the visitor is signed in to 01Resolved in the same browser, the browser attaches that sign-in to the one request for full NAV history; the extension never reads it. |

**Remote code:** No, I am not using remote code. All scripts are in the package.

**Data usage:** the extension collects none of the listed data types. Tick the three certifications (no selling, no use unrelated to the single purpose, no use for creditworthiness or lending).

**Privacy policy URL:** the `PRIVACY.md` file in the public repository.

## Distribution

**Visibility:** Public. **Regions:** all.

**Trader status:** the publisher's call. The extension is free, but a company publishing it to promote its own service may count as a trader under EU rules; check before declaring non-trader.
