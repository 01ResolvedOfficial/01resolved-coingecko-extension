import type { Point } from './types';

const BASE = 'https://api.coingecko.com/api/v3';

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE}${path}`, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`CoinGecko ${response.status}`);
  return (await response.json()) as T;
}

interface ListedCoin {
  id: string;
  platforms?: Record<string, string | null>;
}

/** CoinGecko coin id to Solana mint, for every coin listed on Solana. */
export async function solanaMints(): Promise<Record<string, string>> {
  const coins = await get<ListedCoin[]>('/coins/list?include_platform=true');
  const out: Record<string, string> = {};
  for (const coin of coins) {
    const mint = coin.platforms?.solana;
    if (mint) out[coin.id] = mint;
  }
  return out;
}

/**
 * USD price history. `days` is what the API takes (`1`, `7`, `30`, `90`, `365`, or a count). The public API serves at
 * most the past 365 days.
 */
export async function priceHistory(cgId: string, days: string): Promise<Point[]> {
  const body = await get<{ prices?: [number, number][] }>(
    `/coins/${encodeURIComponent(cgId)}/market_chart?vs_currency=usd&days=${encodeURIComponent(days)}`,
  );
  return (body.prices ?? []).filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v)).map(([t, v]) => ({ t, v }));
}

/** The one host whose token icons the service worker fetches (CoinGecko's image CDN answers CORS, so no host permission is needed). */
export const ICON_HOST = 'coin-images.coingecko.com';

/**
 * The coin's own icon on CoinGecko's image CDN, or null. For the popup, when 01Resolved's icon for the coin is on
 * another host.
 */
export async function coinIcon(cgId: string): Promise<string | null> {
  const body = await get<{ image?: { large?: string; small?: string } }>(
    `/coins/${encodeURIComponent(cgId)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`,
  );
  const url = body.image?.large ?? body.image?.small;
  try {
    return url && new URL(url).protocol === 'https:' && new URL(url).hostname === ICON_HOST ? url : null;
  } catch {
    return null;
  }
}
