import type { Financials, Flow, Match } from '../adapters/types';
import { barChart } from './chart';
import { compare, type Dec, dec, isZero, sub, sum, toNumber } from './decimal';
import { h, segmented, snapshotButton } from './dom';
import { formatUsd } from './format';
import { brandLink } from './SidebarFundamentals';
import { snapshot } from './snapshot';
import type { TabDef } from './tabs';

const PERIODS = ['3M', '6M', '12M', 'All'] as const;
export type Period = (typeof PERIODS)[number];
const TOTAL_HEADER: Record<Period, string> = { '3M': '3 Months', '6M': '6 Months', '12M': '12 Months', All: 'Total' };

const monthStart = (month: string) => new Date(`${month}-01T00:00:00Z`);

function addMonths(month: string, count: number): string {
  const date = monthStart(month);
  date.setUTCMonth(date.getUTCMonth() + count);
  return date.toISOString().slice(0, 7);
}

/** `Jul`, or `Jul '25` when the window spans more than one year. */
export function monthLabel(month: string, withYear: boolean): string {
  const name = monthStart(month).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return withYear ? `${name} '${month.slice(2, 4)}` : name;
}

/** UTC months (`YYYY-MM`, oldest first) ending with `current`. All starts at the first non-zero month. */
export function windowMonths(period: Period, data: Financials, current: string): string[] {
  const first =
    period === 'All'
      ? ([data.revenue, data.expenses]
          .flatMap((flow) => flow?.months ?? [])
          .filter((row) => !isZero(dec(row.total)))
          .map((row) => row.month)
          .sort()[0] ?? current)
      : addMonths(current, 1 - Number.parseInt(period, 10));
  const months: string[] = [];
  for (let month = first < current ? first : current; month <= current; month = addMonths(month, 1)) months.push(month);
  return months;
}

const monthRow = (flow: Flow, month: string) => flow.months.find((row) => row.month === month);
const monthTotal = (flow: Flow, month: string): Dec => dec(monthRow(flow, month)?.total ?? '0');

export interface StatementRow {
  kind: 'parent' | 'child' | 'net';
  name: string;
  months: Dec[];
  total: Dec;
}

const statementRow = (kind: StatementRow['kind'], name: string, months: Dec[]): StatementRow => ({
  kind,
  name,
  months,
  total: sum(months),
});

/** Revenue and its categories, Expenses and theirs (largest first), then Net when both flows are published. */
export function statementRows(data: Financials, months: string[]): StatementRow[] {
  const rows: StatementRow[] = [];
  for (const [name, flow] of [
    ['Revenue', data.revenue],
    ['Expenses', data.expenses],
  ] as const) {
    if (!flow) continue;
    rows.push(
      statementRow(
        'parent',
        name,
        months.map((m) => monthTotal(flow, m)),
      ),
    );
    const categories = new Set(months.flatMap((m) => Object.keys(monthRow(flow, m)?.details ?? {})));
    const children = [...categories].map((category) =>
      statementRow(
        'child',
        category,
        months.map((m) => dec(monthRow(flow, m)?.details[category] ?? '0')),
      ),
    );
    rows.push(...children.sort((a, b) => compare(b.total, a.total)));
  }
  const { revenue, expenses } = data;
  if (revenue && expenses) {
    rows.push(
      statementRow(
        'net',
        'Net',
        months.map((m) => sub(monthTotal(revenue, m), monthTotal(expenses, m))),
      ),
    );
  }
  return rows;
}

const utcDay = (date: string) =>
  new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

function flowColumn(
  name: string,
  flow: Flow,
  color: string,
  months: string[],
  label: (m: string) => string,
): HTMLElement {
  const windowTotal = sum(months.map((m) => monthTotal(flow, m)));
  const prefix = flow.since ? `Since ${utcDay(flow.since)}` : 'All-time';
  const allTime = flow.allTime ? h('span', { class: 'muted' }, `${prefix} ${formatUsd(flow.allTime)}`) : null;
  return h(
    'div',
    {},
    h('div', { class: 'card-label' }, name),
    h('div', { class: 'card-value' }, h('strong', {}, formatUsd(windowTotal)), allTime),
    barChart({
      bars: months.map((m) => ({ label: label(m), value: toNumber(monthTotal(flow, m)) })),
      color,
      height: 160,
      width: 400,
      yFormat: (v) => formatUsd(String(v)),
      ariaLabel: `Monthly ${name.toLowerCase()}`,
    }),
  );
}

function panel(match: Match, data: Financials, isDark: () => boolean): HTMLElement {
  const section = h('section', { class: 'section', 'aria-label': `${match.name} financials from 01Resolved` });
  const bars = h('div', { class: 'bars' });
  const table = h('table', { class: 'statement' });
  let period: Period = '6M';

  const render = (next: Period) => {
    period = next;
    const months = windowMonths(period, data, new Date().toISOString().slice(0, 7));
    const withYear = months.some((m) => m.slice(0, 4) !== months[0]?.slice(0, 4));
    const label = (m: string) => monthLabel(m, withYear);
    bars.replaceChildren(
      ...(data.revenue ? [flowColumn('Revenue', data.revenue, 'var(--bar-revenue)', months, label)] : []),
      ...(data.expenses ? [flowColumn('Expenses', data.expenses, 'var(--bar-expense)', months, label)] : []),
    );
    table.replaceChildren(
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          h('th', {}, 'Monthly statement'),
          ...months.map((m) => h('th', {}, label(m))),
          h('th', {}, TOTAL_HEADER[period]),
        ),
      ),
      h(
        'tbody',
        {},
        ...statementRows(data, months).map((row) =>
          h(
            'tr',
            { class: row.kind },
            h('td', {}, row.name),
            ...[...row.months, row.total].map((value) => h('td', {}, formatUsd(value))),
          ),
        ),
      ),
    );
  };

  const note =
    data.revenue && data.expenses
      ? 'Monthly revenue and expenses as published by 01Resolved (UTC months). Net is revenue minus expenses, computed here.'
      : data.revenue
        ? '01Resolved publishes revenue for this project; expenses are not covered yet.'
        : null;
  section.append(
    h(
      'div',
      { class: 'section-head' },
      h('div', { class: 'title' }, `${match.name} Financials`),
      h(
        'div',
        { class: 'controls' },
        segmented(PERIODS, period, render, 'Financials range'),
        snapshotButton(() =>
          snapshot(section, {
            dark: isDark(),
            filename: `${match.slug}-financials-${period}.png`,
            source: `01Resolved monthly financials, ${new Date().toISOString().slice(0, 10)}`,
          }),
        ),
      ),
    ),
    bars,
    h('div', { class: 'statement-wrap' }, table),
    note ? h('div', { class: 'note' }, note) : '',
    brandLink(match.slug),
  );
  render(period);
  return section;
}

/** The Financials tab: monthly revenue and expenses, offered when 01Resolved publishes either. */
export const financialsTab: TabDef = {
  id: 'financials',
  label: 'Financials',
  available: async ({ match, ask }) => {
    const res = await ask<Financials>({ type: 'financials', match });
    return res.ok && Boolean(res.data.revenue || res.data.expenses);
  },
  render: async ({ match, ask }, isDark) => {
    const res = await ask<Financials>({ type: 'financials', match });
    return res.ok && (res.data.revenue || res.data.expenses) ? panel(match, res.data, isDark) : null;
  },
};
