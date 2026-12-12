import { projectUrl, SITE } from '../adapters/resolved';
import type { Match, Response } from '../adapters/types';
import { coinIdFromPath } from '../content/anchors';

const status = document.getElementById('status') as HTMLElement;
const enabled = document.getElementById('enabled') as HTMLInputElement;

function show(text: string, link?: { href: string; label: string }): void {
  const p = document.createElement('p');
  p.textContent = text;
  const parts: Node[] = [p];
  if (link) {
    const a = document.createElement('a');
    a.href = link.href;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = link.label;
    parts.push(a);
  }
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
  if (!cgId) return show('Open a coin page on coingecko.com to see its 01Resolved fundamentals.');

  const res = (await chrome.runtime.sendMessage({ type: 'match', cgId })) as Response<Match | null>;
  if (!res?.ok) return show('Could not reach CoinGecko or 01Resolved. Try again shortly.');
  if (!res.data) {
    return show('01Resolved does not track this coin.', {
      href: `${SITE}/ownership-coins`,
      label: 'See the coins 01Resolved covers',
    });
  }
  show(`01Resolved tracks ${res.data.name}${res.data.symbol ? ` (${res.data.symbol})` : ''}.`, {
    href: projectUrl(res.data.slug),
    label: `Open ${res.data.name} on 01Resolved`,
  });
}

enabled.addEventListener('change', () => void chrome.storage.local.set({ enabled: enabled.checked }));
void render();
