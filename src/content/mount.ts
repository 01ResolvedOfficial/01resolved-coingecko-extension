import css from '../ui/styles.css';

/** Attribute on every element the extension adds to the page, so cleanup finds them all. */
export const MARK = 'data-o1r';

/**
 * A host element with its own shadow root and the extension's stylesheet, so CoinGecko's CSS and ours never touch.
 * The host carries the theme; `name` labels it for cleanup and tests.
 */
export function shadowHost(name: string, dark: boolean): { host: HTMLElement; root: ShadowRoot } {
  const host = document.createElement('div');
  host.setAttribute(MARK, name);
  host.dataset.theme = dark ? 'dark' : 'light';
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = css;
  root.append(style);
  return { host, root };
}

const hiddenDisplay = new WeakMap<HTMLElement, string>();

/** Hides one of CoinGecko's own elements, remembering its inline display so `show` restores it exactly. */
export function hide(el: HTMLElement): void {
  if (hiddenDisplay.has(el)) return;
  hiddenDisplay.set(el, el.style.display);
  el.style.display = 'none';
}

export function show(el: HTMLElement): void {
  const previous = hiddenDisplay.get(el);
  if (previous === undefined) return;
  el.style.display = previous;
  hiddenDisplay.delete(el);
}

/** Removes everything the extension added. CoinGecko elements hidden by it must be shown by their owner first. */
export function removeAll(doc: Document = document): void {
  for (const el of doc.querySelectorAll(`[${MARK}]`)) el.remove();
}
