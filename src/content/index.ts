import type { Match, Request, Response } from '../adapters/types';
import { financialsTab } from '../ui/FinancialsTab';
import { governanceTab } from '../ui/GovernanceTab';
import { holdersTab } from '../ui/HoldersTab';
import { mountOperating } from '../ui/OperatingPerformance';
import { mountPriceVsNav } from '../ui/PriceVsNavChart';
import { rightsTab } from '../ui/RightsTab';
import { mountSidebar } from '../ui/SidebarFundamentals';
import { treasuryTab } from '../ui/TreasuryTab';
import { mountTabs } from '../ui/tabs';
import { coinIdFromPage, isDarkMode } from './anchors';
import { MARK, removeAll } from './mount';

/** Sends a request to the service worker. A reloaded or removed extension answers with an error, never a throw. */
export async function ask<T>(request: Request): Promise<Response<T>> {
  try {
    return (
      ((await chrome.runtime.sendMessage(request)) as Response<T> | undefined) ?? { ok: false, error: 'no answer' }
    );
  } catch (error) {
    return { ok: false, error: String(error) };
  }
}

/** What a mounted section hands back: whether it is still on the page, and how to take it off again. */
export interface Mounted {
  present(): boolean;
  teardown(): void;
}

export interface Context {
  match: Match;
  dark: boolean;
  ask: typeof ask;
}

let current: { cgId: string; sections: Mounted[] } | null = null;
let running = false;

let rerun = false;
// Bumped by every teardown, so a run still waiting on an answer never mounts onto a page that has moved on.
let generation = 0;

function teardown(): void {
  generation++;
  for (const section of current?.sections ?? []) section.teardown();
  removeAll();
  current = null;
}

async function enabled(): Promise<boolean> {
  try {
    return (await chrome.storage.local.get('enabled')).enabled !== false;
  } catch {
    return false;
  }
}

async function run(): Promise<void> {
  if (running) {
    rerun = true;
    return;
  }
  running = true;
  try {
    const cgId = coinIdFromPage();
    // Same coin and every section still in place: nothing to do. CoinGecko re-rendering a block removes our host
    // with it, so a missing section means mount again (the data is cached, so this costs no requests).
    if (current && current.cgId === cgId && current.sections.every((s) => s.present())) return;
    teardown();
    const gen = generation;
    if (!cgId) return;
    // A coin with nothing to show is remembered too, so CoinGecko's constant page updates do not ask again.
    const settle = (sections: Mounted[]) => {
      if (gen === generation) current = { cgId, sections };
    };
    if (!(await enabled())) return settle([]);
    const found = await ask<Match | null>({ type: 'match', cgId });
    if (gen !== generation || coinIdFromPage() !== cgId) return;
    if (!found.ok) {
      settle([]);
      // A failed lookup (a rate limit, an outage) is tried again in a minute, not on every page update.
      setTimeout(() => {
        if (gen !== generation) return;
        teardown();
        schedule();
      }, 60_000);
      return;
    }
    if (!found.data) return settle([]);
    const context: Context = { match: found.data, dark: isDarkMode(), ask };
    const mountTabBar = (ctx: Context) =>
      mountTabs(ctx, [financialsTab, treasuryTab, holdersTab, governanceTab, rightsTab]);
    const sections = [mountSidebar, mountPriceVsNav, mountOperating, mountTabBar]
      .map((mount) => {
        try {
          return mount(context);
        } catch {
          return null; // one section failing to find its place must not stop the others
        }
      })
      .filter((section): section is Mounted => section !== null);
    settle(sections);
  } finally {
    running = false;
    if (rerun) {
      rerun = false;
      schedule();
    }
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
const schedule = () => {
  clearTimeout(timer);
  timer = setTimeout(() => void run(), 250);
};

// CoinGecko can change the URL or re-render blocks without a page load: watch both, debounced.
let lastUrl = location.href;
new MutationObserver((records) => {
  if (location.href !== lastUrl) {
    lastUrl = location.href;
    teardown();
    schedule();
    return;
  }
  // Ignore our own changes, or mounting would schedule itself forever.
  const ours = (node: Node) => node instanceof Element && (node.hasAttribute(MARK) || !!node.closest(`[${MARK}]`));
  if (records.some((r) => !ours(r.target) && [...r.addedNodes, ...r.removedNodes].some((n) => !ours(n)))) schedule();
}).observe(document.documentElement, { childList: true, subtree: true });

const themes = new MutationObserver(() => {
  const theme = isDarkMode() ? 'dark' : 'light';
  for (const host of document.querySelectorAll<HTMLElement>(`[${MARK}]`)) host.dataset.theme = theme;
});
for (const root of [document.documentElement, document.body]) {
  if (root) themes.observe(root, { attributes: true, attributeFilter: ['class'] });
}

addEventListener('popstate', schedule);
addEventListener('pageshow', schedule);
// The popup asks which coin this page is about; the page knows its API id better than the URL does.
chrome.runtime.onMessage.addListener((message: { type?: string } | undefined, _sender, reply) => {
  if (message?.type === 'pageCoinId') reply(coinIdFromPage());
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !('enabled' in changes)) return;
  teardown();
  schedule();
});

void run();
