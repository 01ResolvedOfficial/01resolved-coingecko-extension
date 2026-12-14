# Privacy

The extension collects nothing that identifies you. It has no analytics, no tracking and no account. To show a coin's figures, it sends that coin's identifier to 01Resolved and CoinGecko, as described below.

## What it requests

It makes three kinds of requests, all from its background service worker:

- `api.coingecko.com`: the list of coins with their contract addresses (once a day) and the price history of the coin you are viewing.
- `www.01resolved.com`: public fundamentals for the coin you are viewing, from the same routes the 01Resolved website uses.
- `coin-images.coingecko.com`: token icons from CoinGecko's own image CDN, fetched so they can be embedded in the Treasury tab and its Snapshot image, and shown beside the coin's name in the toolbar popup. When 01Resolved's icon for a coin is on another host, the popup asks CoinGecko's API for the coin's own icon instead. Icons on any other host are loaded by the page directly, as on the 01Resolved website.

A request carries the coin's CoinGecko id, 01Resolved slug or Solana token address, and nothing else about you or the page. To label the Holders tab, the extension also sends 01Resolved the wallet addresses of the ten largest holders it was just given, to look up the names 01Resolved shows for them. Requests go without cookies, so 01Resolved never sees a sign-in you have on its website. As with any web request, CoinGecko and 01Resolved see the IP address a request comes from; 01Resolved applies its per-visitor rate limits by it. A coin that is not on Solana never causes a request to 01Resolved. For a Solana coin, the extension reads 01Resolved's public list of covered coins (at most once an hour, without saying which coin you are viewing) and asks for figures only when 01Resolved covers the coin.

## What it stores

`chrome.storage.local` holds cached responses and your on/off setting. A response is fetched again when a page needs it, 5 minutes to a day after the last fetch. If that fails, the last response is shown for up to a day longer. Any response a day past its refresh time is deleted the next time the extension's background worker runs, which happens when you open a CoinGecko coin page or the toolbar popup. All of it stays in your browser. Removing the extension deletes it.

## Permissions

`storage` keeps the cache and settings. Host access is limited to `www.coingecko.com` (to add the sections to coin pages), `api.coingecko.com` and `www.01resolved.com`. Token icons come from CoinGecko's image CDN without a host permission, because it allows such requests. The extension cannot read other sites, your tabs or your history.
