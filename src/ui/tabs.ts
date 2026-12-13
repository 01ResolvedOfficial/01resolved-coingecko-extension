import { chartBlock, overviewBlocks, tabBars } from '../content/anchors';
import type { Context, Mounted } from '../content/index';
import { hide, MARK, shadowHost, show } from '../content/mount';
import { h } from './dom';

/** One 01Resolved tab in CoinGecko's tab bar. */
export interface TabDef {
  id: string;
  label: string;
  /** Whether 01Resolved has this tab's data for the coin. Decided before the tab is shown, so no tab opens empty. */
  available(ctx: Context): Promise<boolean>;
  /** The tab's content, built the first time the tab opens. Null when the data cannot be read right now. */
  render(ctx: Context, isDark: () => boolean): Promise<HTMLElement | null>;
}

/**
 * Adds the tabs 01Resolved has data for after CoinGecko's Overview tab. Opening one hides the right column's blocks
 * and shows the tab's panel in their place; any CoinGecko tab puts the page back as it was.
 */
export function mountTabs(ctx: Context, defs: TabDef[]): Mounted | null {
  const column = chartBlock()?.parentElement;
  if (!column) return null;
  const { host, root } = shadowHost('tab-panel', ctx.dark);
  host.hidden = true;
  column.prepend(host);
  const isDark = () => host.dataset.theme === 'dark';

  const navs: HTMLElement[] = [];
  const tabs = new Map<string, HTMLAnchorElement[]>();
  const panels = new Map<string, HTMLElement>();
  const undo: (() => void)[] = [];
  let openId: string | null = null;
  let shownPanel: HTMLElement | null = null;

  const mark = (id: string | null) => {
    for (const [tabId, links] of tabs) {
      for (const link of links) {
        const on = tabId === id;
        link.classList.toggle('selected', on);
        link.setAttribute('aria-selected', String(on));
        // CoinGecko draws its underline with a sliding indicator, hidden while ours are open; the open tab draws its own.
        link.style.boxShadow = on ? 'inset 0 -2px 0 #4bcc00' : '';
      }
    }
  };

  const showPanel = async (def: TabDef) => {
    let panel = panels.get(def.id);
    if (!panel) {
      panel = h('div', {}, h('div', { class: 'empty' }, 'Loading…'));
      panels.set(def.id, panel);
      void def
        .render(ctx, isDark)
        .catch(() => null)
        .then((content) => {
          panel?.replaceChildren(
            content ?? h('div', { class: 'empty' }, '01Resolved could not be reached. Try again shortly.'),
          );
          if (!content) panels.delete(def.id); // ask again next time
        });
    }
    shownPanel?.remove();
    root.append(panel);
    shownPanel = panel;
  };

  const open = (def: TabDef) => (event: Event) => {
    event.preventDefault();
    if (openId === def.id) return;
    if (openId === null) {
      for (const el of overviewBlocks()) {
        // Blocks already hidden by someone else are skipped, so closing never reveals them.
        if (el === host || el.style.display === 'none') continue;
        hide(el);
        undo.push(() => show(el));
      }
      for (const nav of navs) {
        for (const link of nav.querySelectorAll('a[id^="tab-"].selected')) {
          link.classList.remove('selected');
          undo.push(() => link.classList.add('selected'));
        }
        const indicator = nav.querySelector<HTMLElement>('.gecko-tab-panel-indicator');
        if (indicator) {
          const previous = indicator.style.visibility;
          indicator.style.visibility = 'hidden';
          undo.push(() => {
            indicator.style.visibility = previous;
          });
        }
      }
    }
    openId = def.id;
    mark(def.id);
    void showPanel(def);
    host.hidden = false;
    window.scrollTo({ top: host.getBoundingClientRect().top + window.scrollY - 120 });
  };

  const close = () => {
    if (openId === null) return;
    openId = null;
    for (const step of undo.splice(0)) step();
    mark(null);
    host.hidden = true;
  };

  // Capture phase, so the panel closes before CoinGecko's own handler switches tabs. Our tabs have no `tab-` id.
  const onNavClick = (event: Event) => {
    if (event.target instanceof Element && event.target.closest('a[id^="tab-"]')) close();
  };

  void Promise.all(defs.map((def) => def.available(ctx).catch(() => false))).then(async (ok) => {
    const shown = defs.filter((_, i) => ok[i]);
    if (!shown.length || !host.isConnected) return;
    const bars = tabBars();
    if (!bars.length) {
      // No tab bar to join: show the panels under the chart instead, in tab order.
      chartBlock()?.after(host);
      host.hidden = false;
      for (const def of shown) {
        const content = await def.render(ctx, isDark).catch(() => null);
        if (content && host.isConnected) root.append(content);
      }
      return;
    }
    for (const nav of bars) {
      const overview = nav.querySelector('a#tab-overview');
      if (!overview) continue;
      const template = nav.querySelector('a#tab-markets') ?? overview;
      let after: Element = overview;
      for (const def of shown) {
        const link = h(
          'a',
          {
            [MARK]: `${def.id}-tab`,
            href: '#',
            role: 'tab',
            'aria-selected': 'false',
            class: template.className,
            onClick: open(def),
          },
          h('span', { class: template.querySelector('span')?.className }, def.label),
        );
        link.classList.remove('selected');
        after.after(link);
        after = link;
        tabs.set(def.id, [...(tabs.get(def.id) ?? []), link]);
      }
      nav.addEventListener('click', onNavClick, true);
      navs.push(nav);
    }
  });

  const links = () => [...tabs.values()].flat();
  return {
    present: () => host.isConnected && links().every((link) => link.isConnected),
    teardown: () => {
      close();
      for (const link of links()) link.remove();
      for (const nav of navs) nav.removeEventListener('click', onNavClick, true);
      host.remove();
    },
  };
}
