import { afterEach, describe, expect, it, vi } from 'vitest';
import { governance, type Proposal } from '../src/adapters/governance';
import { formatCompactCount } from '../src/ui/format';
import { countPills, proposalDates, proposalRow } from '../src/ui/GovernanceTab';

// Rows cut from the API's answers. Expected strings are what each project's Proposals tab shows (rendered in UTC).
const proposal = (p: Partial<Proposal>): Proposal => ({
  title: 'Proposal',
  publicKey: 'Key111',
  creationDate: null,
  endDate: null,
  status: 'resolved',
  result: 'approved',
  totalTradeVolume: '0',
  totalTrade: 0,
  totalUniqueTraders: 0,
  ...p,
});
const NOW = new Date('2026-12-13T09:00:00Z');

describe('proposal rows', () => {
  it.each([
    [
      'umbra, resolved and approved',
      proposal({
        creationDate: '2026-10-20T22:28:52.000Z',
        endDate: '2026-10-23T22:28:52.000Z',
        totalTradeVolume: '342.250000000000000000',
        totalTrade: 4,
        totalUniqueTraders: 3,
      }),
      { dates: 'Oct 20 – Oct 23', status: 'Approved', tone: 'up', volume: '$342.25', trades: '4', traders: '3' },
    ],
    [
      'umbra, a whole volume keeps its cents',
      proposal({
        creationDate: '2026-10-09T09:12:10.000Z',
        endDate: '2026-10-12T09:12:10.000Z',
        totalTradeVolume: '50.000000000000000000',
        totalTrade: 2,
        totalUniqueTraders: 1,
      }),
      { dates: 'Oct 9 – Oct 12', status: 'Approved', tone: 'up', volume: '$50.00', trades: '2', traders: '1' },
    ],
    [
      'umbra, not trading yet',
      proposal({
        creationDate: '2026-09-16T02:57:52.420Z',
        endDate: '2026-09-19T02:57:52.420Z',
        status: 'initiated',
        result: '',
      }),
      { dates: 'Trading not open', status: 'Initiated', tone: 'pending', volume: '$0', trades: '0', traders: '0' },
    ],
    [
      'umbra, rejected',
      proposal({
        creationDate: '2026-07-31T18:32:31.000Z',
        endDate: '2026-08-03T18:32:31.000Z',
        result: 'rejected',
        totalTradeVolume: '358255.002293000029000000',
        totalTrade: 255,
        totalUniqueTraders: 20,
      }),
      { dates: 'Jul 31 – Aug 3', status: 'Rejected', tone: 'down', volume: '$358.25K', trades: '255', traders: '20' },
    ],
    [
      'metadao, thousands of trades',
      proposal({
        creationDate: '2026-01-02T21:25:30.000Z',
        endDate: '2026-01-05T20:48:13.000Z',
        totalTradeVolume: '1075583.239815987580000000',
        totalTrade: 6383,
        totalUniqueTraders: 29,
      }),
      { dates: 'Jan 2 – Jan 5', status: 'Approved', tone: 'up', volume: '$1.07M', trades: '6.38K', traders: '29' },
    ],
    [
      'metadao, padded thousands',
      proposal({
        creationDate: '2026-06-05T18:20:03.000Z',
        endDate: '2026-06-08T18:20:03.000Z',
        totalTradeVolume: '3004.235031000000000000',
        totalTrade: 11,
        totalUniqueTraders: 10,
      }),
      { dates: 'Jun 5 – Jun 8', status: 'Approved', tone: 'up', volume: '$3.00K', trades: '11', traders: '10' },
    ],
    [
      'ore, an earlier year',
      proposal({
        creationDate: '2025-05-05T18:32:43.000Z',
        endDate: '2025-05-07T17:59:10.000Z',
        totalTradeVolume: '4146.610930999999990000',
        totalTrade: 39,
        totalUniqueTraders: 22,
      }),
      {
        dates: 'May 5, 2025 – May 7, 2025',
        status: 'Approved',
        tone: 'up',
        volume: '$4.14K',
        trades: '39',
        traders: '22',
      },
    ],
  ])('%s', (_, p, expected) => expect(proposalRow(p, NOW, 'UTC')).toEqual(expected));

  it('shows a live proposal as Live', () => {
    expect(proposalRow(proposal({ status: 'live', result: null }), NOW, 'UTC')).toMatchObject({
      status: 'Live',
      tone: 'down',
    });
  });

  it('shows Resolved when the result is unknown', () => {
    expect(proposalRow(proposal({ result: null }), NOW, 'UTC').status).toBe('Resolved');
  });
});

describe('proposal dates', () => {
  it('adds years when the dates cross a year', () =>
    expect(
      proposalDates(
        { creationDate: '2026-12-30T12:00:00Z', endDate: '2027-01-02T12:00:00Z', status: 'resolved' },
        NOW,
        'UTC',
      ),
    ).toBe('Dec 30, 2026 – Jan 2, 2027'));

  it('follows the visitor time zone, as the site does once loaded', () =>
    expect(
      proposalDates(
        { creationDate: '2026-10-20T22:28:52.000Z', endDate: '2026-10-23T22:28:52.000Z', status: 'resolved' },
        NOW,
        'Asia/Tokyo',
      ),
    ).toBe('Oct 21 – Oct 24'));

  it('reads a dash without dates', () =>
    expect(proposalDates({ creationDate: null, endDate: 'not a date', status: 'resolved' }, NOW, 'UTC')).toBe('-'));
});

describe('counts', () => {
  it('match the pills above the table', () =>
    expect(countPills({ active: 2, defeated: 1, succeeded: 8, total: 11 })).toEqual([
      ['Total', '11', 'muted'],
      ['Initiated', '2', 'pending'],
      ['Approved', '8', 'up'],
      ['Rejected', '1', 'down'],
    ]));

  it('show Live only while a proposal trades, and count executed proposals as approved', () =>
    expect(countPills({ total: 9, pending: 1, succeeded: 5, executed: 2, defeated: 1 })).toEqual([
      ['Total', '9', 'muted'],
      ['Initiated', '0', 'pending'],
      ['Live', '1', 'down'],
      ['Approved', '7', 'up'],
      ['Rejected', '1', 'down'],
    ]));

  it.each([
    [0, '0'],
    [890, '890'],
    [1000, '1K'],
    [1609, '1.60K'],
    [4771, '4.77K'],
  ])('formats %d as %s', (value, expected) => expect(formatCompactCount(value)).toBe(expected));
});

describe('governance adapter', () => {
  const calls: string[] = [];
  const answer = (list: unknown) =>
    vi.stubGlobal('fetch', async (input: string | URL) => {
      const url = String(input);
      calls.push(url);
      return Response.json(url.includes('/analytics') ? { data: { total: 11, succeeded: 8 } } : list);
    });
  afterEach(() => {
    calls.length = 0;
    vi.unstubAllGlobals();
  });

  it('reads the first page the Proposals tab shows, with its counts', async () => {
    answer({ meta: { totalItems: 11 }, data: [proposal({ title: 'A' })] });
    const data = await governance('umbra');
    expect(data).toEqual({
      counts: { total: 11, succeeded: 8 },
      proposals: [proposal({ title: 'A' })],
      totalItems: 11,
    });
    expect(calls.map((u) => new URL(u).pathname + new URL(u).search).sort()).toEqual([
      '/api/proposal/analytics?slug=umbra',
      '/api/proposal?slug=umbra&page=1&limit=10',
    ]);
  });

  it('is null when there are no proposals', async () => {
    answer({ meta: { totalItems: 0 }, data: [] });
    expect(await governance('solomon')).toBeNull();
  });

  it('skips coins whose proposals are token votes, without a request', async () => {
    answer({ data: [proposal({})] });
    expect(await governance('raydium')).toBeNull();
    expect(await governance('metaplex')).toBeNull();
    expect(calls).toEqual([]);
  });
});
