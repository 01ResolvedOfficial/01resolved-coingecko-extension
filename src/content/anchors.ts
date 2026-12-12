// Where the extension attaches to a CoinGecko coin page. Every lookup returns null when CoinGecko's markup changes,
// and the caller then skips that section instead of breaking the page.

const COIN_PATH = /^\/(?:[a-z]{2}(?:-[a-z]{2,4})?\/)?coins\/([^/?#]+)\/?$/i;

/** The coin id in a coin page path (`/en/coins/umbra`), or null for any other page. */
export function coinIdFromPath(path: string): string | null {
  const id = COIN_PATH.exec(path)?.[1];
  if (!id) return null;
  try {
    return decodeURIComponent(id);
  } catch {
    return null;
  }
}

/** CoinGecko API id of the coin on this page, or null when this is not a coin's main page. */
export function coinIdFromPage(doc: Document = document, path: string = location.pathname): string | null {
  const fromPath = coinIdFromPath(path);
  if (!fromPath) return null;
  const fromPage = doc
    .querySelector('[data-controller~="coin-show"][data-coin-api-symbol]')
    ?.getAttribute('data-coin-api-symbol');
  return fromPage || fromPath;
}

const container = (doc: Document) => doc.getElementById('gecko-coin-page-container');

/** The block holding the Market Cap / Supply rows in the left column. The fundamentals go right after it. */
export function statsBlock(doc: Document = document): Element | null {
  const root = container(doc);
  if (!root) return null;
  const table = [...root.querySelectorAll('table')].find((t) => /Market Cap/i.test(t.textContent ?? ''));
  if (!table) return null;
  return table.parentElement && table.parentElement !== root ? table.parentElement : table;
}

/** CoinGecko's own price chart block. */
export function chartBlock(doc: Document = document): HTMLElement | null {
  return doc.getElementById('gecko-coin-page-chart');
}

/** The flex row holding CoinGecko's chart type select (Price / Market Cap). The Price vs NAV switch joins it. */
export function chartTypeRow(doc: Document = document): Element | null {
  return chartBlock(doc)?.querySelector('.gecko-select-button')?.parentElement ?? null;
}

/** CoinGecko's chart type options, so the Price and Market Cap buttons can hand control back to CoinGecko. */
export function chartTypeOption(type: 'price' | 'market_cap', doc: Document = document): HTMLElement | null {
  return chartBlock(doc)?.querySelector<HTMLElement>(`[data-value="${type}"]`) ?? null;
}

/** Every tab bar on the page (CoinGecko renders a sticky copy as well as the main one). */
export function tabBars(doc: Document = document): HTMLElement[] {
  return [...doc.querySelectorAll<HTMLElement>('nav')].filter((nav) => nav.querySelector('a#tab-overview'));
}

/** The right column blocks the Financials tab hides while it is open: the chart column and the tab panels. */
export function overviewBlocks(doc: Document = document): HTMLElement[] {
  const root = container(doc);
  const chart = chartBlock(doc);
  if (!root || !chart) return [];
  const chartColumn = [...root.children].find((child) => child.contains(chart)) as HTMLElement | undefined;
  if (!chartColumn) return [];
  const panels = [...root.querySelectorAll<HTMLElement>(':scope > [data-coin-show-target="contentRow"]')];
  return [...chartColumn.children].filter((child): child is HTMLElement => child instanceof HTMLElement).concat(panels);
}

/** CoinGecko scopes its dark theme to a `tw-dark` class on the root. */
export function isDarkMode(doc: Document = document): boolean {
  return [doc.documentElement, doc.body].some((el) => el?.classList.contains('tw-dark'));
}
