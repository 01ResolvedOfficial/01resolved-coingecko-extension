# Privacy

The extension collects nothing about you. It has no analytics, no tracking and no account.

## What it requests

It makes two kinds of requests, both from its background service worker:

- `api.coingecko.com`: the list of coins with their contract addresses (once a day) and the price history of the coin you are viewing.
- `www.01resolved.com`: public fundamentals for the coin you are viewing, from the same routes the 01Resolved website uses.

A request carries the coin's CoinGecko id, 01Resolved slug or Solana token address, and nothing else about you or the page. For Ore, Metaplex and Raydium, the Holders tab also sends 01Resolved the wallet addresses of the ten largest holders it was just given, to look up the names 01Resolved shows for them. One request is the exception: when you open Price vs NAV, the extension asks for the coin's full NAV history, which 01Resolved serves only to signed-in visitors. If you are signed in to www.01resolved.com in this browser, your browser attaches that sign-in to this one request, and the YTD and 1Y ranges appear. The extension never reads, stores or sends your sign-in itself, and every other request goes without it. A coin that is not on Solana never causes a request to 01Resolved. For a Solana coin, the extension reads 01Resolved's public list of covered coins (at most once an hour, without saying which coin you are viewing) and asks for figures only when 01Resolved covers the coin.

## What it stores

`chrome.storage.local` holds cached responses (kept from 5 minutes to a day) and your on/off setting. All of it stays in your browser. Removing the extension deletes it.

## Permissions

`storage` keeps the cache and settings. Host access is limited to `www.coingecko.com` (to add the sections to coin pages), `api.coingecko.com` and `www.01resolved.com`. The extension cannot read other sites, your tabs or your history.
