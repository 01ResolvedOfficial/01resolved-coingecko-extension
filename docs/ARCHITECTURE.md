# Architecture

The extension has three parts. A content script runs on www.coingecko.com and draws the sections. A background service worker makes every network request and caches the answers. The toolbar popup shows the coin with its headline figures, a link to its 01Resolved page and the on/off switch.

```text
coingecko.com coin page                 service worker                      network
┌──────────────────────────┐   message   ┌──────────────────────────┐
│ content script           │ ──────────▶ │ router + cache           │ ──▶ api.coingecko.com
│  finds anchors           │ ◀────────── │ (chrome.storage.local)   │ ──▶ www.01resolved.com
│  mounts shadow roots     │   answer    └──────────────────────────┘
└──────────────────────────┘
```

## Files

| Path                                                | Role                                                                                |
| --------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `src/content/index.ts`                              | Detects a coin page, asks for a match, mounts the sections, cleans up on navigation |
| `src/content/anchors.ts`                            | Every lookup into CoinGecko's markup, each returning null when it is not found      |
| `src/content/mount.ts`                              | Shadow root hosts, and hiding and restoring CoinGecko's own blocks                  |
| `src/background/index.ts`                           | Message router and coin matching                                                    |
| `src/background/cache.ts`                           | Storage-backed cache with time limits, shared in-flight requests and stale fallback |
| `src/adapters/coingecko.ts`                         | CoinGecko API: coin list with platforms, price history                              |
| `src/adapters/resolved.ts`                          | 01Resolved routes and response shapes                                               |
| `src/adapters/holders.ts`, `src/adapters/rights.ts` | The Holders and Rights tabs' routes and response shapes                             |
| `src/ui/*`                                          | The sections and tabs, the SVG charts, number formats and the PNG snapshot          |
| `src/popup/*`                                       | Toolbar popup                                                                       |

## Matching a coin

The content script reads the coin's CoinGecko id from the page (the `data-coin-api-symbol` attribute, or the URL). The service worker looks the id up in CoinGecko's coin list, fetched once a day, to get the coin's Solana mint. A coin with no Solana mint stops there, so Bitcoin and other coins never cause a request to 01Resolved. A Solana mint is then looked up in the 01Resolved directory (cached for an hour): its ownership coins and its list of buyback tokens. Only an exact mint match counts.

## Requests and caching

| Request                                                                        | Cached for |
| ------------------------------------------------------------------------------ | ---------- |
| CoinGecko coin list                                                            | 24 hours   |
| CoinGecko price history (per coin and range)                                   | 5 minutes  |
| 01Resolved directory                                                           | 1 hour     |
| 01Resolved fundamentals, NAV history, operating metrics, financials, proposals | 10 minutes |
| 01Resolved treasury allocation and runway inputs                               | 10 minutes |
| 01Resolved holders (with wallet names), rights record                          | 10 minutes |
| Token icons from CoinGecko's image CDN (as data URLs, for Snapshot images)     | 1 day      |
| A coin's own icon address from the CoinGecko API (popup only, when needed)     | 1 day      |

A coin without a published rights record gets a 404, which is cached as an answer. Two callers asking for the same thing share one request. When a refresh fails (a rate limit or an outage), the last good answer is served instead for up to a day past its refresh time, and a section with nothing to show stays hidden. Each time the service worker starts, it deletes answers older than that.

## Attaching to the page

Each section lives in its own shadow root with its own stylesheet, so CoinGecko's CSS cannot change it and its CSS cannot leak out. The one exception is the tab links, which copy the classes of CoinGecko's own tabs so they look like them.

| Section                               | Placed                                                                                                                            |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Fundamentals                          | After the table holding Market Cap in the left column                                                                             |
| Price vs NAV                          | A button in the chart type row of `#gecko-coin-page-chart`; the chart card goes right after the chart                             |
| Operating Performance                 | After the chart, or after Price vs NAV                                                                                            |
| Financials                            | A tab after `#tab-overview` in each tab bar; opening it hides the right column's blocks and shows the panel at its top            |
| Treasury, Holders, Governance, Rights | Tabs after Financials, in that order, placed and opened the same way; each appears only when 01Resolved has its data for the coin |

Every lookup can fail without harm: the section simply does not appear. CoinGecko loads each coin page as a full page, but the content script also watches the URL and the DOM. When the coin changes, it removes its sections and restores anything it hid before mounting again, and a section CoinGecko re-renders away is mounted again from the cache. Light or dark follows the `tw-dark` class CoinGecko puts on the page.

## Figures

01Resolved sends amounts as decimal strings. `src/ui/decimal.ts` keeps them exact, using BigInt with halves rounded away from zero, so totals and percentages come out exactly as on www.01resolved.com, which uses decimal.js the same way. `src/ui/format.ts` copies each of the site's formats: compact dollars that cut to two decimals, token prices to four significant digits, the premium with trailing zeros dropped, the runway range, and the operating metric values. `tests/format.test.ts` checks them against strings the site shows. The Treasury tab's shares divide in floating point, as the site's Asset Breakdown does, so they round the same way.

Operating metrics follow the site's tiles. A flow sums the last 30 days and compares them with the 30 days before. A balance or a daily user count takes the latest day and compares it with the day 30 days earlier, and only when the methodology version is the same.

## Snapshots

The Snapshot button clones the section, inlines the stylesheet into an SVG `foreignObject`, draws it on a canvas at twice the size and saves a PNG with a source line. It also copies the image to the clipboard when the browser allows.
