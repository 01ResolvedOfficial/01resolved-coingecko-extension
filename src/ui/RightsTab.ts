import { SITE } from '../adapters/resolved';
import type { Match, RightStatus, Rights, RightsRow } from '../adapters/types';
import { h, snapshotButton } from './dom';
import { brandLink } from './SidebarFundamentals';
import { snapshot } from './snapshot';
import type { TabDef } from './tabs';
import { valueFlowMap } from './ValueFlow';

const STATUS_LABELS: Record<RightStatus, string> = {
  yes: 'Unconditional',
  conditional: 'Conditional',
  none: 'None',
  unreviewed: 'Not Yet Reviewed',
};
const POLICY_LABELS = { documented: 'Documented', undocumented: 'Undocumented' };
const MINOR_WORDS = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'by',
  'for',
  'in',
  'of',
  'on',
  'or',
  'the',
  'to',
  'via',
  'vs',
]);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = 86_400_000;
/** Reviews older than this are due again, as on the site. */
const STALE_REVIEW_DAYS = 90;

/** Row names in the site's Title Case: `Treasury or Redemption Rights`, `IP and Brand Ownership`. */
export const titleCase = (text: string): string =>
  text
    .split(' ')
    .map((word, i) =>
      i > 0 && MINOR_WORDS.has(word.toLowerCase())
        ? word.toLowerCase()
        : word.replace(/^\p{Ll}/u, (c) => c.toUpperCase()),
    )
    .join(' ');

/** Readers never see a row that has not been reviewed. */
export const pending = (row: RightsRow): boolean => !row.value.trim() || row.status === 'unreviewed';

/** Whether the record has a reviewed row to show. */
export const hasRights = (rights: Rights): boolean =>
  [...rights.holder, ...rights.control].some((row) => !pending(row));

const isoDay = (iso: string | null) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return match ? { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) } : null;
};

/** `2026-11-09` as the site writes a review day: `9 Nov 2026`. */
export function reviewDate(iso: string | null): string {
  const d = isoDay(iso);
  return d ? `${d.day} ${MONTHS[d.month - 1]} ${d.year}` : '';
}

/** Whole days since the review day (UTC), never negative. */
export function reviewAgeDays(iso: string | null, now: Date = new Date()): number | null {
  const d = isoDay(iso);
  if (!d) return null;
  return Math.max(0, Math.floor((now.getTime() - Date.UTC(d.year, d.month - 1, d.day)) / DAY));
}

/** The older of the two reviews, which the Last Reviewed tile shows. */
export function oldestReview(own: string | null, vp: string | null, now: Date = new Date()): string | null {
  const age = (iso: string | null) => reviewAgeDays(iso, now) ?? Number.POSITIVE_INFINITY;
  return (age(own) >= age(vp) ? own : vp) || null;
}

/** The label beside Last Reviewed: `Today`, `34 days ago`, `Due in 12 days`, `Review due`. Counted from today. */
export function freshnessLabel(days: number): string {
  if (days > STALE_REVIEW_DAYS) return 'Review due';
  if (days >= STALE_REVIEW_DAYS - 30) return `Due in ${STALE_REVIEW_DAYS - days} days`;
  if (days === 0) return 'Today';
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

const link = (url: string, label: string) =>
  h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, label || 'View source');

/** A row's sources: one link, or one per `;`-separated part, else the reference and numbered links. */
function sources(row: RightsRow): HTMLElement | null {
  const [first] = row.urls;
  if (!first && !row.source) return null;
  let body: (HTMLElement | string)[];
  if (row.urls.length <= 1) body = [first ? link(first, row.source) : row.source];
  else {
    const parts = row.source
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean);
    const paired = parts.length === row.urls.length;
    body = [
      ...(!paired && row.source ? [h('span', {}, row.source)] : []),
      ...row.urls.map((url, i) => link(url, paired ? (parts[i] ?? '') : `Source ${i + 1}`)),
    ];
  }
  return h('div', { class: 'right-sources' }, h('div', { class: 'right-detail-title' }, 'Source'), ...body);
}

/** One row; opening it shows the full statement and its sources, as the site's detail panel does. */
function rowEl(row: RightsRow, withStatus: boolean): HTMLElement {
  return h(
    'details',
    { class: 'right', 'data-status': withStatus ? row.status : undefined },
    h(
      'summary',
      {},
      h('span', { class: 'right-key' }, titleCase(row.key)),
      h('span', { class: 'right-value' }, row.value, row.brief ? h('small', {}, row.brief) : null),
    ),
    h(
      'div',
      { class: 'right-detail' },
      row.status ? h('span', { class: 'rights-badge', 'data-status': row.status }, STATUS_LABELS[row.status]) : null,
      row.sub ? h('div', {}, h('div', { class: 'right-detail-title' }, 'Full statement'), h('p', {}, row.sub)) : null,
      sources(row),
    ),
  );
}

const band = (label: string, count: number, ...extra: (HTMLElement | null)[]) =>
  h('div', { class: 'band' }, label, h('span', { class: 'count' }, String(count)), ...extra);

/** The site's two holder groups: rights that exist (unconditional or conditional) and rights that do not. */
export function holderGroups(holder: RightsRow[]): { label: string; rows: RightsRow[] }[] {
  const listed = holder.filter((row) => row.key !== 'Instrument' && row.value.trim());
  return [
    { label: 'Rights That Exist', rows: listed.filter((row) => row.status === 'yes' || row.status === 'conditional') },
    { label: 'Rights That Do Not Exist', rows: listed.filter((row) => row.status === 'none') },
  ].filter((group) => group.rows.length);
}

function holderCard(holder: RightsRow[]): HTMLElement {
  return h(
    'div',
    { class: 'rights-card' },
    h('div', { class: 'rights-head' }, h('h3', {}, 'Holder Rights')),
    ...holderGroups(holder).flatMap(({ label, rows }) => {
      const present = (['yes', 'conditional', 'none'] as const).filter((st) => rows.some((row) => row.status === st));
      const key = h(
        'span',
        { class: 'status-key' },
        ...present.map((st) => h('span', { 'data-status': st }, STATUS_LABELS[st])),
      );
      return [band(label, rows.length, key), ...rows.map((row) => rowEl(row, true))];
    }),
  );
}

function controlCard(control: RightsRow[]): HTMLElement {
  const unreviewed = control.filter((row) => !row.value.trim()).length;
  return h(
    'div',
    { class: 'rights-card' },
    h(
      'div',
      { class: 'rights-head' },
      h('h3', {}, 'Who Controls What'),
      unreviewed ? null : h('span', { class: 'muted' }, 'All rows reviewed'),
    ),
    band('Areas of Control', control.length - unreviewed),
    ...control.filter((row) => !pending(row)).map((row) => rowEl(row, false)),
  );
}

const tile = (label: string, value: string, sub?: string) =>
  h(
    'div',
    { class: 'tile' },
    h('div', { class: 'card-label' }, label),
    h('strong', {}, value),
    sub ? h('div', { class: 'muted tile-sub' }, sub) : null,
  );

function panel(match: Match, rights: Rights, isDark: () => boolean): HTMLElement {
  const section = h('section', { class: 'section', 'aria-label': `${match.name} rights record from 01Resolved` });
  const ticker = match.symbol || match.name;
  const instrument = rights.holder.find((row) => row.key === 'Instrument');
  const reviewed = oldestReview(rights.ownReviewed, rights.vpReviewed);
  const age = reviewAgeDays(reviewed);
  const flow = valueFlowMap(rights);
  const rightsUrl = `${SITE}/${encodeURIComponent(match.slug)}/rights`;
  section.append(
    h(
      'div',
      { class: 'section-head' },
      h('div', { class: 'title' }, `${match.name} Rights`),
      h(
        'div',
        { class: 'controls' },
        snapshotButton(() =>
          snapshot(section, {
            dark: isDark(),
            filename: `${match.slug}-rights.png`,
            source: `01Resolved rights record, ${new Date().toISOString().slice(0, 10)}`,
          }),
        ),
      ),
    ),
    h(
      'div',
      { class: 'tiles' },
      instrument ? tile('Instrument', instrument.value || 'Not Yet Reviewed') : null,
      rights.revenuePolicy ? tile('Revenue Policy', POLICY_LABELS[rights.revenuePolicy]) : null,
      tile('Last Reviewed', reviewDate(reviewed) || '—', age === null ? 'Not Yet Reviewed' : freshnessLabel(age)),
    ),
    rights.summary.trim()
      ? h(
          'div',
          { class: 'rights-summary' },
          h('h3', {}, `What Reaches ${ticker} Holders`),
          rights.headline ? h('p', { class: 'rights-headline' }, rights.headline) : null,
          h('p', {}, rights.summary),
        )
      : '',
    flow ? h('div', { class: 'rights-flow' }, h('h3', { class: 'rights-title' }, 'How Value Flows'), flow) : '',
    h('h3', { class: 'rights-title' }, 'Rights and Control'),
    h('div', { class: 'rights-cards' }, holderCard(rights.holder), controlCard(rights.control)),
    h(
      'div',
      { class: 'note' },
      "The coin's published rights record on 01Resolved, as its ",
      h('a', { href: rightsUrl, target: '_blank', rel: 'noopener' }, 'Rights tab'),
      ' shows it.',
    ),
    brandLink(match.slug),
  );
  return section;
}

/** The Rights tab: what holders get and who controls what, offered when 01Resolved has published a rights record. */
export const rightsTab: TabDef = {
  id: 'rights',
  label: 'Rights',
  available: async ({ match, ask }) => {
    const res = await ask<Rights | null>({ type: 'rights', slug: match.slug });
    return res.ok && res.data !== null && hasRights(res.data);
  },
  render: async ({ match, ask }, isDark) => {
    const res = await ask<Rights | null>({ type: 'rights', slug: match.slug });
    return res.ok && res.data && hasRights(res.data) ? panel(match, res.data, isDark) : null;
  },
};
