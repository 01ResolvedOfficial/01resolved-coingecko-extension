import { projectUrl, SITE } from '../adapters/resolved';
import type { Fundamentals, Match, Response } from '../adapters/types';
import { coinIdFromPath } from '../content/anchors';
import { h, s } from '../ui/dom';
import { headlineTiles } from '../ui/SidebarFundamentals';

const status = document.getElementById('status') as HTMLElement;
const enabled = document.getElementById('enabled') as HTMLInputElement;

const FALLBACK_ICON = 'icons/token-fallback.webp';

/** The site's icon for a link that opens elsewhere (16x16, 1.5 stroke), as on its Buy button. */
function externalIcon(): SVGElement {
  return s(
    'svg',
    { viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
    s('path', {
      stroke: 'currentColor',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-width': 1.5,
      d: 'M14 8.667v4A1.334 1.334 0 0 1 12.667 14H3.333A1.334 1.334 0 0 1 2 12.667V3.333A1.333 1.333 0 0 1 3.333 2h4M14 2 8 8m2-6h4v4',
    }),
  );
}

function button(href: string, label: string, primary: boolean): HTMLAnchorElement {
  return h(
    'a',
    { class: primary ? 'button primary' : 'button', href, target: '_blank', rel: 'noopener' },
    label,
    externalIcon(),
  );
}

/** A state with no coin to show: a heading, a sentence and, at most, one link. */
function notice(title: string, text: string, link?: HTMLAnchorElement): void {
  status.replaceChildren(h('h2', {}, title), h('p', {}, text), ...(link ? [link] : []));
}

/** The coin as the site's project page heads it, then its headline figures as the site's stat tiles. */
function coin(match: Match, figures: Fundamentals | null): void {
  const icon = h('img', {
    src: match.icon ?? FALLBACK_ICON,
    alt: '',
    referrerpolicy: 'no-referrer',
    onError: () => {
      if (!icon.src.endsWith(FALLBACK_ICON)) icon.src = FALLBACK_ICON;
    },
  });
  const rows = figures ? headlineTiles(figures) : [];
  const parts: Node[] = [
    h(
      'div',
      { class: 'project' },
      h('span', { class: 'logo' }, icon),
      h(
        'div',
        { class: 'name' },
        h('h1', {}, match.name),
        match.symbol && h('span', { class: 'symbol' }, match.symbol),
      ),
    ),
  ];
  if (rows.length) {
    parts.push(
      h(
        'dl',
        { class: 'stats' },
        ...rows.map(([label, value, tone]) =>
          h('div', {}, h('dt', {}, label), h('dd', { class: tone || false }, value)),
        ),
      ),
    );
  }
  parts.push(button(projectUrl(match.slug), 'View on 01Resolved', true));
  status.replaceChildren(...parts);
}

async function render(): Promise<void> {
  const settings = await chrome.storage.local.get('enabled');
  enabled.checked = settings.enabled !== false;

  // The tab's address is readable only on coingecko.com, the one site this extension has access to.
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url ? new URL(tab.url) : null;
  const onCoinGecko = url?.hostname === 'www.coingecko.com' && tab?.id !== undefined;
  // The page knows its API id better than its address does; the address is the fallback.
  const fromPage = onCoinGecko
    ? ((await chrome.tabs.sendMessage(tab.id as number, { type: 'pageCoinId' }).catch(() => null)) as string | null)
    : null;
  const cgId = fromPage ?? (onCoinGecko && url ? coinIdFromPath(url.pathname) : null);
  if (!cgId)
    return notice('No coin page open', 'Open a coin page on coingecko.com to see its 01Resolved fundamentals.');

  const res = (await chrome.runtime.sendMessage({ type: 'match', cgId })) as Response<Match | null>;
  if (!res?.ok) return notice('Unavailable', 'Could not reach CoinGecko or 01Resolved. Try again shortly.');
  if (!res.data) {
    return notice(
      'Not tracked',
      '01Resolved does not track this token.',
      button(`${SITE}/ownership-coins`, 'Browse ownership coins', false),
    );
  }
  // The same cached answer the page's Fundamentals block uses; the coin still shows when it cannot be read.
  // The icon comes from CoinGecko itself when 01Resolved's is on another host, so every coin shows its own.
  const [figures, icon] = (await Promise.all([
    chrome.runtime.sendMessage({ type: 'fundamentals', match: res.data }).catch(() => null),
    res.data.icon ? null : chrome.runtime.sendMessage({ type: 'coinIcon', cgId }).catch(() => null),
  ])) as [Response<Fundamentals> | null, Response<string | null> | null];
  coin(icon?.ok && icon.data ? { ...res.data, icon: icon.data } : res.data, figures?.ok ? figures.data : null);
}

enabled.addEventListener('change', () => void chrome.storage.local.set({ enabled: enabled.checked }));
void render();
