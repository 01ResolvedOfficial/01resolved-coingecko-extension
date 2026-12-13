// Records the 01Resolved responses the extension asks for into .fixtures/ for a local `--fixtures` build.
// Runs the extension's own adapter code; each request goes through a www.01resolved.com page in a real browser,
// so file names always match what the extension will look up. Usage: `pnpm fixtures [slug ...]`.
// CDP_URL attaches to a browser you already run (http://127.0.0.1:<port>); otherwise Playwright's Chromium is used.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { fixtureKey } from '../src/adapters/fixture-key';
import { governance } from '../src/adapters/governance';
import { holders } from '../src/adapters/holders';
import { directory, financials, fundamentals, growth, navHistory, SITE } from '../src/adapters/resolved';
import { rights } from '../src/adapters/rights';
import { treasury } from '../src/adapters/treasury';
import type { NavRange } from '../src/adapters/types';

const browser = process.env.CDP_URL
  ? await chromium.connectOverCDP(process.env.CDP_URL)
  : await chromium.launch({ headless: true });
const context = browser.contexts()[0] ?? (await browser.newContext());
const page = await context.newPage();
await page.goto(`${SITE}/ownership-coins`, { waitUntil: 'domcontentloaded' });

mkdirSync('.fixtures', { recursive: true });
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: string | URL | Request) => {
  const url = new URL(String(input instanceof Request ? input.url : input));
  if (url.origin !== SITE) return realFetch(input);
  const { status, body } = await page.evaluate(async (href) => {
    const response = await fetch(href, { headers: { accept: 'application/json' } });
    return { status: response.status, body: await response.text() };
  }, url.pathname + url.search);
  if (status === 200) writeFileSync(`.fixtures/${fixtureKey(url)}.json`, body);
  console.log(status, url.pathname + url.search);
  return new Response(body, { status, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

try {
  const coins = await directory();
  const wanted = process.argv.slice(2).length ? process.argv.slice(2) : ['umbra', 'metadao', 'solomon', 'ore'];
  for (const entry of Object.values(coins).filter((c) => wanted.includes(c.slug))) {
    const match = { ...entry, cgId: entry.slug };
    await fundamentals(match, entry.holders).catch((e) => console.warn(String(e)));
    if (match.kind === 'ownership') {
      for (const range of ['1D', '1W', '1M', '3M'] as NavRange[]) await navHistory(match.slug, range).catch(() => null);
      await treasury(match.slug).catch((e) => console.warn(String(e)));
    }
    await growth(match.slug).catch(() => null);
    await financials(match).catch((e) => console.warn(String(e)));
    await governance(match.slug).catch((e) => console.warn(String(e)));
    await holders(match).catch((e) => console.warn(String(e)));
    await rights(match.slug).catch((e) => console.warn(String(e)));
  }
} finally {
  await page.close();
  // An attached browser stays open; only a browser this script launched is closed.
  if (!process.env.CDP_URL) await browser.close();
  process.exit(0);
}
