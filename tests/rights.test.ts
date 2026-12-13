import { afterEach, describe, expect, it, vi } from 'vitest';
import { rights, toRights } from '../src/adapters/rights';
import type { RightsRow } from '../src/adapters/types';
import {
  freshnessLabel,
  hasRights,
  holderGroups,
  oldestReview,
  reviewAgeDays,
  reviewDate,
  titleCase,
} from '../src/ui/RightsTab';

const row = (key: string, value: string, status?: string, extra: Record<string, unknown> = {}) => ({
  key,
  sub: `${key} in full.`,
  url: '',
  brief: `${key} brief`,
  value,
  source: '',
  extraUrls: [],
  ...(status && { status }),
  ...extra,
});

// Cut from Umbra's published record (13 Dec 2026), rows deliberately out of order.
const UMBRA = {
  slug: 'umbra',
  ownershipReviewedOn: '2026-11-09',
  valuePathsReviewedOn: '2026-11-09',
  record: {
    summary: "UMBRA's claim on Umbra's economics runs through the DAO treasury.",
    headline: '',
    revenuePolicy: { status: 'documented', detail: 'Protocol fee (Smart Contract)' },
    holder: [
      row('Governance rights', 'Decision markets', 'yes', {
        url: 'https://metadao.fi/companies/umbra',
        source: 'DAO account on MetaDAO; operating agreement',
        extraUrls: ['https://example.com/agreement.pdf', 'javascript:alert(1)'],
      }),
      row('Instrument', 'UMBRA token'),
      row('Company or asset claim', 'None', 'none'),
      row('Treasury or redemption rights', 'Through governance only', 'conditional'),
      row('Ongoing economic rights', 'Through governance only', 'conditional'),
      row('Exit and event rights', 'Wind-down through governance', 'conditional'),
    ],
    control: [
      row('Operating entity', 'Phoenix DAO LLC'),
      row('IP and brand ownership', 'Phoenix DAO LLC'),
      row('Treasury and reserves', 'DAO treasury, MetaDAO vault'),
      row('Token / instrument control', 'DAO treasury holds the mint'),
      row('Product and economic control', 'Protocol governance keys'),
      row('Change control', 'Decision markets; program upgrade keys'),
    ],
    paths: [],
    sources: [],
  },
};

describe('reading a rights record', () => {
  const parsed = toRights(UMBRA);

  it('lists rows in the standard order, rows a record adds after them', () => {
    expect(parsed?.holder.map((r) => r.key)).toEqual([
      'Instrument',
      'Company or asset claim',
      'Treasury or redemption rights',
      'Ongoing economic rights',
      'Governance rights',
      'Exit and event rights',
    ]);
    const extra = toRights({
      ...UMBRA,
      record: {
        ...UMBRA.record,
        holder: [row('Staking rights', '10% to stakers', 'conditional'), row('Instrument', 'X')],
      },
    });
    expect(extra?.holder.map((r) => r.key)).toEqual(['Instrument', 'Staking rights']);
  });

  it('keeps only http links as sources', () => {
    expect(parsed?.holder[4]?.urls).toEqual([
      'https://metadao.fi/companies/umbra',
      'https://example.com/agreement.pdf',
    ]);
  });

  it('carries the summary, the stored revenue policy and the review days', () => {
    expect(parsed).toMatchObject({
      summary: UMBRA.record.summary,
      revenuePolicy: 'documented',
      ownReviewed: '2026-11-09',
      vpReviewed: '2026-11-09',
    });
    const other = { ...UMBRA, record: { ...UMBRA.record, revenuePolicy: { status: 'partial' } } };
    expect(toRights(other)?.revenuePolicy).toBe('undocumented');
    const none = { ...UMBRA, record: { ...UMBRA.record, revenuePolicy: undefined } };
    expect(toRights(none)?.revenuePolicy).toBeNull();
  });

  it('treats a record it cannot read as missing, as the site does', () => {
    expect(toRights({ ...UMBRA, record: { ...UMBRA.record, holder: [{ key: 'Instrument' }] } })).toBeNull();
    expect(toRights({ ...UMBRA, record: { ...UMBRA.record, holder: [row('A', 'B', 'maybe')] } })).toBeNull();
    expect(toRights({ ...UMBRA, record: { ...UMBRA.record, control: undefined } })).toBeNull();
    expect(toRights(null)).toBeNull();
  });
});

describe('fetching a rights record', () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (status: number, body: unknown) =>
    vi.stubGlobal('fetch', async () => (status === 200 ? Response.json(body) : new Response('{}', { status })));

  it('reads a published record', async () => {
    answer(200, { meta: { code: 200 }, data: UMBRA });
    expect((await rights('umbra'))?.control).toHaveLength(6);
  });

  it('gives null for a coin with no published record (404), so it is cached', async () => {
    answer(404, {});
    expect(await rights('cope')).toBeNull();
  });

  it('fails on an outage, so the last good answer is kept', async () => {
    answer(503, {});
    await expect(rights('umbra')).rejects.toThrow('01Resolved 503');
  });
});

describe('Rights tab', () => {
  const holder = toRights(UMBRA)?.holder ?? [];

  it('names rows in Title Case as the site does', () => {
    expect(titleCase('Treasury or redemption rights')).toBe('Treasury or Redemption Rights');
    expect(titleCase('IP and brand ownership')).toBe('IP and Brand Ownership');
    expect(titleCase('Token / instrument control')).toBe('Token / Instrument Control');
    expect(titleCase('Exit and event rights')).toBe('Exit and Event Rights');
  });

  it('groups holder rights as the site does (Umbra: 4 that exist, 1 that does not)', () => {
    const groups = holderGroups(holder);
    expect(groups.map((g) => [g.label, g.rows.map((r) => r.key)])).toEqual([
      [
        'Rights That Exist',
        ['Treasury or redemption rights', 'Ongoing economic rights', 'Governance rights', 'Exit and event rights'],
      ],
      ['Rights That Do Not Exist', ['Company or asset claim']],
    ]);
  });

  it('leaves out rows not yet reviewed', () => {
    const blank: RightsRow = { key: 'Governance rights', value: '', brief: '', sub: '', source: '', urls: [] };
    const unreviewed: RightsRow = { ...blank, value: 'Something', status: 'unreviewed' };
    expect(holderGroups([blank, unreviewed])).toEqual([]);
    expect(hasRights({ ...(toRights(UMBRA) ?? ({} as never)), holder: [blank], control: [unreviewed] })).toBe(false);
  });

  it('dates reviews as the site does (Umbra on 13 Dec: 9 Nov 2026, 34 days ago)', () => {
    const now = new Date('2026-12-13T09:00:00Z');
    expect(reviewDate('2026-11-09')).toBe('9 Nov 2026');
    expect(reviewAgeDays('2026-11-09', now)).toBe(34);
    expect(freshnessLabel(34)).toBe('34 days ago');
    expect(oldestReview('2026-11-09', '2026-11-10', now)).toBe('2026-11-09');
    expect(oldestReview(null, '2026-11-10', now)).toBeNull();
    expect(oldestReview('2026-11-09', null, now)).toBeNull();
  });

  it.each([
    [0, 'Today'],
    [1, '1 day ago'],
    [59, '59 days ago'],
    [60, 'Due in 30 days'],
    [90, 'Due in 0 days'],
    [91, 'Review due'],
  ])('freshness after %i days: %s', (days, label) => expect(freshnessLabel(days)).toBe(label));
});
