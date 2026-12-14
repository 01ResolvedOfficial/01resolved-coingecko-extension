import { describe, expect, it } from 'vitest';
import { toRights } from '../src/adapters/rights';
import type { ValuePath } from '../src/adapters/types';
import { basisGroup, flowTone, remittanceLabel, valueFlowMap } from '../src/ui/ValueFlow';

// Cut from Umbra's published record (14 Dec 2026).
const PATH = {
  id: 'path-1',
  sourceId: 's1',
  rule: 'Protocol fee',
  basis: 'contract',
  ruleDetail: 'The shielded-pool program pays protocol fees only to the payout account.',
  frequency: 'continuous',
  frequencyNote: '',
  via: [],
  destination: { title: 'Revenue multisig', subtitle: 'Collected weekly', detail: 'The fee payout account.' },
  effect: {
    title: 'Weekly transfers to the DAO',
    subtitle: 'Payout needs a proposal',
    detail: "The team's documented policy with 01Resolved.",
  },
  effectKind: 'Held by treasury',
  state: 'reported',
  evidence: 'Umbra docs: fee collection',
  evidenceUrl: 'https://docs.umbraprivacy.com/operations/fee-collection',
  remittance: { policy: 'documented', cadence: 'monthly', amount: 'all', seen: false },
};

const RECORD = {
  slug: 'umbra',
  ownershipReviewedOn: '2026-11-09',
  valuePathsReviewedOn: '2026-11-09',
  record: {
    summary: 'summary',
    headline: '',
    holder: [],
    control: [],
    sources: [{ id: 's1', title: 'Private TXN Fees', subtitle: 'Shielded transfers', detail: 'Protocol fee detail.' }],
    paths: [PATH],
  },
};

describe('reading the value flow', () => {
  it('parses sources and paths out of the record', () => {
    const rights = toRights(RECORD);
    expect(rights?.sources).toHaveLength(1);
    expect(rights?.sources[0]?.title).toBe('Private TXN Fees');
    expect(rights?.paths).toHaveLength(1);
    const path = rights?.paths[0];
    expect(path?.rule).toBe('Protocol fee');
    expect(path?.basis).toBe('contract');
    expect(path?.effectKind).toBe('Held by treasury');
    expect(path?.remittance?.policy).toBe('documented');
  });

  it('drops a path that misses what the map draws, and keeps the rest', () => {
    const broken = { ...PATH, destination: { title: '' } };
    const rights = toRights({ ...RECORD, record: { ...RECORD.record, paths: [broken, PATH] } });
    expect(rights?.paths).toHaveLength(1);
  });

  it('answers empty arrays when the record carries no flow', () => {
    const rights = toRights({ ...RECORD, record: { ...RECORD.record, paths: undefined, sources: undefined } });
    expect(rights?.paths).toEqual([]);
    expect(rights?.sources).toEqual([]);
  });
});

describe('flow tone', () => {
  const path = (over: Partial<ValuePath>): ValuePath => ({
    id: 'p',
    sourceId: 's1',
    rule: '',
    basis: 'unknown',
    ruleDetail: '',
    via: [],
    destination: { title: 'd', subtitle: '', detail: '' },
    effect: { title: 'e', subtitle: '', detail: '' },
    effectKind: 'Held by treasury',
    state: 'reported',
    remittance: null,
    evidence: '',
    evidenceUrl: '',
    ...over,
  });

  it('is green when value reaches holders through the treasury', () => {
    expect(flowTone(path({}))).toBe('holders');
    expect(flowTone(path({ effectKind: 'Burned' }))).toBe('holders');
    expect(flowTone(path({ effectKind: 'Outside the treasury' }))).toBe('outside');
  });

  it('is amber at an undocumented remittance, even when the kind reaches holders', () => {
    expect(
      flowTone(path({ remittance: { policy: 'undocumented', cadence: 'monthly', amount: 'all', seen: false } })),
    ).toBe('boundary');
  });

  it('groups the basis as the legend does', () => {
    expect(basisGroup('contract')).toBe('enforced');
    expect(basisGroup('governance')).toBe('enforced');
    expect(basisGroup('policy')).toBe('team');
    expect(basisGroup('discretion')).toBe('team');
    expect(basisGroup('unknown')).toBe('unknown');
  });

  it('labels a documented remittance', () => {
    expect(remittanceLabel({ policy: 'documented', cadence: 'monthly', amount: 'all', seen: false })).toBe(
      'Monthly sweep to the DAO',
    );
  });
});

describe('the map', () => {
  it('renders nothing when no path has a known source', () => {
    const rights = toRights(RECORD);
    expect(rights && valueFlowMap({ sources: [], paths: rights.paths })).toBeNull();
  });

  it('renders nothing, without throwing, for a record cached before the map existed', () => {
    expect(valueFlowMap({})).toBeNull();
  });
});

describe('remittance labels, as the site words them', () => {
  it('names a share, an other cadence and the destination', () => {
    expect(
      remittanceLabel(
        { policy: 'documented', cadence: 'weekly', amount: 'share', share: '50', seen: true },
        'the treasury',
      ),
    ).toBe('Weekly 50% to the treasury');
    expect(
      remittanceLabel({
        policy: 'documented',
        cadence: 'other',
        cadenceNote: 'Daily',
        amount: 'each-time',
        seen: true,
      }),
    ).toBe('Daily transfer to the DAO');
  });
});
