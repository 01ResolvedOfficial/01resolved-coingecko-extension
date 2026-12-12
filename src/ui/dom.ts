type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | number | boolean | null | undefined | ((event: Event) => void)>;

function apply(el: Element, attrs: Attrs | undefined, children: Child[]): void {
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (typeof value === 'function') el.addEventListener(key.replace(/^on/, '').toLowerCase(), value);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children) if (child !== null && child !== undefined && child !== false) el.append(child);
}

/** Creates an HTML element. Attributes named `on<Event>` become listeners; text children are escaped by the DOM. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Attrs,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  apply(el, attrs, children);
  return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Creates an SVG element. */
export function s(tag: string, attrs?: Attrs, ...children: Child[]): SVGElement {
  const el = document.createElementNS(SVG_NS, tag) as SVGElement;
  apply(el, attrs, children);
  return el;
}

/** A segmented control. Calls `onPick` with the chosen value and marks it pressed. */
export function segmented<T extends string>(
  options: readonly T[],
  selected: T,
  onPick: (value: T) => void,
  label: string,
): HTMLElement {
  const group = h('div', { class: 'seg', role: 'group', 'aria-label': label });
  for (const option of options) {
    const button = h('button', { type: 'button', 'aria-pressed': String(option === selected) }, option);
    button.addEventListener('click', () => {
      for (const other of group.querySelectorAll('button')) other.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-pressed', 'true');
      onPick(option);
    });
    group.append(button);
  }
  return group;
}

const CAMERA =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>';

export function snapshotButton(take: () => Promise<void>): HTMLButtonElement {
  const title = 'Download a PNG of this section';
  const button = h('button', { type: 'button', class: 'btn', title });
  button.innerHTML = CAMERA; // constant markup, no data
  button.append('Snapshot');
  button.addEventListener('click', () => {
    button.disabled = true; // one image per click
    take()
      .then(() => {
        button.title = title;
      })
      .catch(() => {
        button.title = 'Snapshot failed. Try again.';
      })
      .finally(() => {
        button.disabled = false;
      });
  });
  return button;
}
