# Chrome Web Store listing

Text to paste into the Chrome Web Store developer dashboard. Upload `01resolved-coingecko-extension-<version>.zip` from `pnpm zip`.

## Store listing

**Name:** 01Resolved Token Fundamentals

**Summary:** the dashboard takes it from the manifest's `description` (132 characters at most):

> Treasury NAV, premium to NAV, runway, financials, holders, proposals and rights from 01Resolved on CoinGecko coin pages.

**Category:** Tools

**Language:** English

**Description:**

> See what a token's project owns and earns, right on its CoinGecko page.
>
> For the coins 01Resolved covers, the extension adds:
>
> - Fundamentals in the left column: Treasury Value, NAV/AS (NAV per adjusted share), Prem/Disc (premium or discount to NAV), runway and holders.
> - A toolbar popup with the coin's headline figures. For an ownership coin: treasury value, NAV/AS, premium or discount, runway, monthly allowance and return since its ICO. For a buyback token such as Jupiter, ORE, Metaplex or Raydium: buyback yield, supply growth, net to holders and annualized buybacks, from the same three-month figures as the 01Resolved homepage table. Its switch turns the extension on or off.
> - Price vs NAV: the CoinGecko price plotted against 01Resolved's NAV per token.
> - Operating Performance: the project's daily metrics with their 30-day change and a sparkline, such as Jupiter's swap volume, perps volume, net deposits and staked JUP.
> - A Financials tab: monthly revenue and expenses, with a statement table by category.
> - A Treasury tab: what the treasury holds, by category and token with each token's icon, and the inputs behind the runway.
> - A Holders tab: the ten largest holders with their share, amount and value, and the names 01Resolved shows for known wallets.
> - A Governance tab: the latest proposals with their status, volume and traders.
> - A Rights tab: what token holders are entitled to and how value flows to them, from the project's published 01Resolved rights record.
>
> Each section appears only when 01Resolved publishes that data for the coin. Every chart and tab has a Snapshot button that saves it as a PNG. The sections follow CoinGecko's light or dark theme.
>
> The figures are the ones www.01resolved.com publishes for the same coin, rounded the same way. Prices come from the CoinGecko API.
>
> On a coin 01Resolved does not cover, the extension adds nothing. For a Solana coin it reads 01Resolved's public lists of covered coins, at most once an hour and without saying which coin you are viewing.
>
> No account, no analytics, no tracking. The source code is public.

**Icon:** `public/icons/128.png`

**Screenshots** (1280x800): `docs/store/screenshot-*.png`

**Small promo tile** (440x280): `docs/store/promo-440x280.png`

**Official URL:** None. This pull-down lists only sites verified in Google Search Console under the publishing account; choose `www.01resolved.com` here once it is verified, to show the verified publisher badge.

**Homepage URL:** the public GitHub repository. The dashboard notes that it is not verified in Search Console; that is expected for a GitHub URL and does not block submission.

**Support URL:** the repository's Issues page.

## Privacy practices

**Single purpose:**

> Shows 01Resolved's published fundamentals (treasury NAV, premium to NAV, runway, holders, operating metrics, monthly financials, proposals and rights records) on the CoinGecko pages of the coins 01Resolved covers.

**Permission justifications:**

| Permission                          | Justification                                                                                                                                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                           | Caches API responses so the extension stays within the public APIs' rate limits (kept 5 minutes to a day, then deleted once a day past that, the next time the extension runs), and keeps the on/off setting. |
| Host `https://www.coingecko.com/*`  | Adds the fundamentals sections to CoinGecko coin pages.                                                                                                                                                       |
| Host `https://api.coingecko.com/*`  | Reads the coin list (to find a coin's Solana token address) and the coin's price history from the CoinGecko API.                                                                                              |
| Host `https://www.01resolved.com/*` | Reads the coin's published fundamentals from 01Resolved, without cookies.                                                                                                                                     |

**Remote code:** No, I am not using remote code. All scripts are in the package.

**Data usage:** tick **Website content** only: the extension reads the identifier of the coin on the open CoinGecko page (and, on the Holders tab, the wallet addresses 01Resolved itself returned) and sends them to 01Resolved and CoinGecko to fetch that coin's figures. Nothing else is collected: no personal data, no browsing history outside the coin page, no analytics. The servers see a request's IP address as with any web request; the extension does not collect it, so Location is not ticked. Tick the three certifications (no selling, no use unrelated to the single purpose, no use for creditworthiness or lending).

**Privacy policy URL:** the `PRIVACY.md` file in the public repository.

## Distribution

**Visibility:** Public. **Regions:** all.

**Trader status:** the publisher's call. The extension is free, but a company publishing it to promote its own service may count as a trader under EU rules; check before declaring non-trader.
