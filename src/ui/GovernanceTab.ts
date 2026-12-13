import type { Governance, Proposal, ProposalCounts } from '../adapters/governance';
import { SITE } from '../adapters/resolved';
import type { Match } from '../adapters/types';
import { h, snapshotButton } from './dom';
import { formatCompactCount, formatUsd } from './format';
import { brandLink } from './SidebarFundamentals';
import { snapshot } from './snapshot';
import type { TabDef } from './tabs';

const proposalsUrl = (slug: string) => `${SITE}/${encodeURIComponent(slug)}/proposals`;

/** Class names from styles.css that colour a label the way the site's badges do. */
type Tone = 'up' | 'down' | 'pending' | 'muted';

const STATES: Record<string, [string, Tone]> = {
  initiated: ['Initiated', 'pending'],
  live: ['Live', 'down'],
  resolved: ['Resolved', 'muted'],
};
const RESULTS: Record<string, [string, Tone]> = { approved: ['Approved', 'up'], rejected: ['Rejected', 'down'] };

/**
 * The Dates cell as the site's Proposals table shows it, in the visitor's time zone: `Oct 20 – Oct 23`, with years
 * when the two dates fall in different years or outside the current one, and `Trading not open` before trading.
 */
export function proposalDates(
  p: Pick<Proposal, 'creationDate' | 'endDate' | 'status'>,
  now: Date = new Date(),
  timeZone?: string,
): string {
  if (p.status === 'initiated') return 'Trading not open';
  const parse = (value: string | null) => {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime()) ? date : null;
  };
  const start = parse(p.creationDate);
  const end = parse(p.endDate);
  if (!start && !end) return '-';
  const year = (date: Date) => date.toLocaleDateString('en-US', { year: 'numeric', timeZone });
  const crossesYears = start && end && year(start) !== year(end);
  const label = (date: Date | null) =>
    date
      ? date.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: crossesYears || year(date) !== year(now) ? 'numeric' : undefined,
          timeZone,
        })
      : '-';
  return `${label(start)} – ${label(end)}`;
}

/** One table row's text. Status shows the result once a proposal is resolved, its state before that. */
export function proposalRow(p: Proposal, now: Date = new Date(), timeZone?: string) {
  const [status, tone] = (p.status === 'resolved' && p.result ? RESULTS[p.result] : undefined) ??
    STATES[p.status] ?? ['-', 'muted'];
  return {
    dates: proposalDates(p, now, timeZone),
    status,
    tone,
    volume: formatUsd(p.totalTradeVolume || '0', 'floor', true),
    trades: formatCompactCount(p.totalTrade ?? 0),
    traders: formatCompactCount(p.totalUniqueTraders ?? 0),
  };
}

/** The counts above the site's table. Live shows only while a proposal trades; Approved adds executed ones, as the site does. */
export function countPills(c: ProposalCounts): [string, string, Tone][] {
  const pills: [string, number, Tone][] = [
    ['Total', c.total ?? 0, 'muted'],
    ['Initiated', c.active ?? 0, 'pending'],
    ...(c.pending ? [['Live', c.pending, 'down'] as [string, number, Tone]] : []),
    ['Approved', (c.succeeded ?? 0) + (c.executed ?? 0), 'up'],
    ['Rejected', c.defeated ?? 0, 'down'],
  ];
  return pills.map(([label, value, tone]) => [label, formatCompactCount(value), tone]);
}

function panel(match: Match, data: Governance, isDark: () => boolean): HTMLElement {
  const section = h('section', { class: 'section', 'aria-label': `${match.name} proposals from 01Resolved` });
  const link = (p: Proposal) =>
    h(
      'a',
      {
        href: `${proposalsUrl(match.slug)}/${encodeURIComponent(p.publicKey)}`,
        target: '_blank',
        rel: 'noopener',
        title: p.title,
      },
      p.title,
    );
  const table = h(
    'table',
    { class: 'statement proposals' },
    h(
      'thead',
      {},
      h(
        'tr',
        {},
        ...['Proposal', 'Dates', 'Status', 'Volume', 'Trades', 'Unique Traders'].map((name) => h('th', {}, name)),
      ),
    ),
    h(
      'tbody',
      {},
      ...data.proposals.map((p) => {
        const row = proposalRow(p);
        return h(
          'tr',
          {},
          h('td', {}, link(p)),
          h('td', {}, row.dates),
          h('td', {}, row.status === '-' ? '-' : h('span', { class: `badge ${row.tone}` }, row.status)),
          h('td', {}, row.volume),
          h('td', {}, row.trades),
          h('td', {}, row.traders),
        );
      }),
    ),
  );
  const more =
    data.totalItems > data.proposals.length
      ? h(
          'a',
          { class: 'more', href: proposalsUrl(match.slug), target: '_blank', rel: 'noopener' },
          `View all ${formatCompactCount(data.totalItems)} proposals on 01Resolved`,
        )
      : null;
  section.append(
    h(
      'div',
      { class: 'section-head' },
      h('div', { class: 'title' }, `${match.name} Proposals`),
      h(
        'div',
        { class: 'controls' },
        snapshotButton(() =>
          snapshot(section, {
            dark: isDark(),
            filename: `${match.slug}-proposals.png`,
            source: `01Resolved proposals, ${new Date().toISOString().slice(0, 10)}`,
          }),
        ),
      ),
    ),
    h(
      'div',
      { class: 'pills' },
      ...countPills(data.counts).map(([label, value, tone]) =>
        h('span', { class: 'badge' }, h('span', { class: tone }, `${label}:`), ` ${value}`),
      ),
    ),
    h('div', { class: 'statement-wrap' }, table),
    more ?? '',
    h(
      'div',
      { class: 'note' },
      'Decision-market proposals as listed by 01Resolved, newest first. Dates are in your time zone.',
    ),
    brandLink(match.slug),
  );
  return section;
}

/** The Governance tab: the latest decision-market proposals, offered when 01Resolved lists any for the coin. */
export const governanceTab: TabDef = {
  id: 'governance',
  label: 'Governance',
  available: async ({ match, ask }) => {
    const res = await ask<Governance | null>({ type: 'governance', slug: match.slug });
    return res.ok && res.data != null; // also no tab when the answer carries no data at all
  },
  render: async ({ match, ask }, isDark) => {
    const res = await ask<Governance | null>({ type: 'governance', slug: match.slug });
    return res.ok && res.data ? panel(match, res.data, isDark) : null;
  },
};
