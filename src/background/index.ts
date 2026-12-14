// Every network call the extension makes runs here, behind a cache, so CoinGecko pages never wait on or break
// because of 01Resolved or the CoinGecko API.
import { priceHistory, solanaMints } from '../adapters/coingecko';
import { governance } from '../adapters/governance';
import { holders } from '../adapters/holders';
import { directory, financials, fundamentals, growth, navHistory } from '../adapters/resolved';
import { rights } from '../adapters/rights';
import { allocation, treasury } from '../adapters/treasury';
import type { Match, Request, Response } from '../adapters/types';
import { cached, HOUR, MINUTE, prune } from './cache';

// Each time the service worker starts, drop cached answers too old to show.
void prune().catch(() => undefined);

/** The 01Resolved coin behind a CoinGecko id, or null. Coins not listed on Solana never reach 01Resolved. */
export async function match(cgId: string): Promise<Match | null> {
  const mints = await cached('cg:solana-mints', 24 * HOUR, solanaMints);
  const mint = mints[cgId];
  if (!mint) return null;
  const coins = await cached('o1r:directory', HOUR, directory);
  const coin = coins[mint];
  if (!coin) return null;
  const { holders: _holders, ...rest } = coin;
  return { ...rest, cgId };
}

async function handle(request: Request): Promise<unknown> {
  switch (request.type) {
    case 'match':
      return match(request.cgId);
    case 'fundamentals': {
      const { match: coin } = request;
      const coins = await cached('o1r:directory', HOUR, directory);
      const holders = coins[coin.mint]?.holders ?? null;
      return cached(`o1r:fundamentals:${coin.slug}`, 10 * MINUTE, () => fundamentals(coin, holders));
    }
    case 'nav':
      return cached(`o1r:nav:${request.slug}:${request.range}`, 10 * MINUTE, () =>
        navHistory(request.slug, request.range),
      );
    case 'price':
      return cached(`cg:price:${request.cgId}:${request.days}`, 5 * MINUTE, () =>
        priceHistory(request.cgId, request.days),
      );
    case 'growth':
      return cached(`o1r:growth:${request.slug}`, 10 * MINUTE, () => growth(request.slug));
    case 'financials':
      return cached(`o1r:financials:${request.match.slug}`, 10 * MINUTE, () => financials(request.match));
    case 'governance':
      return cached(`o1r:governance:${request.slug}`, 10 * MINUTE, () => governance(request.slug));
    case 'treasury':
      return cached(`o1r:treasury:${request.slug}`, 10 * MINUTE, () =>
        treasury(request.slug, (slug) => cached(`o1r:allocation:${slug}`, 10 * MINUTE, () => allocation(slug))),
      );
    case 'holders':
      return cached(`o1r:holders:${request.match.slug}`, 10 * MINUTE, () => holders(request.match));
    case 'rights':
      return cached(`o1r:rights:${request.slug}`, 10 * MINUTE, () => rights(request.slug));
    case 'icon':
      return cached(`o1r:icon:${request.url}`, 7 * 24 * HOUR, () => icon(request.url));
  }
}

/**
 * A token icon as a data URL, so it renders inside Snapshot PNGs and touches no host the page does not already
 * use. Hosts outside the extension's permissions answer null; the page then loads the image directly, as the
 * 01Resolved site does.
 */
export async function icon(url: string): Promise<string | null> {
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return null;
  }
  if (target.protocol !== 'https:') return null;
  const response = await fetch(target, { credentials: 'omit' }).catch(() => null);
  const type = response?.headers.get('content-type')?.split(';').shift()?.trim().toLowerCase() ?? '';
  if (!response?.ok || !type.startsWith('image/')) return null;
  const bytes = await response.arrayBuffer().catch(() => null);
  if (!bytes || bytes.byteLength > 256 * 1024) return null;
  let binary = '';
  const view = new Uint8Array(bytes);
  for (let i = 0; i < view.length; i += 8192) binary += String.fromCharCode(...view.subarray(i, i + 8192));
  return `data:${type};base64,${btoa(binary)}`;
}

chrome.runtime.onMessage.addListener((request: Request, _sender, sendResponse: (r: Response<unknown>) => void) => {
  handle(request)
    .then((data) => sendResponse({ ok: true, data }))
    .catch((error: unknown) =>
      sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }),
    );
  return true; // answer asynchronously
});
