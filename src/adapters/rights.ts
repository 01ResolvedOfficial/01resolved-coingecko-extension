// The Rights tab: a coin's published rights record, read from the public route the 01Resolved Rights tab uses.
import { getJson } from './resolved';
import type { EffectKind, FlowBasis, FlowNode, RightStatus, Rights, RightsRow, ValuePath } from './types';

/** The record's fixed rows, in the order the site lists them. Rows a record adds are kept after these. */
const HOLDER_KEYS = [
  'Instrument',
  'Company or asset claim',
  'Treasury or redemption rights',
  'Ongoing economic rights',
  'Governance rights',
  'Exit and event rights',
];
const CONTROL_KEYS = [
  'Operating entity',
  'IP and brand ownership',
  'Treasury and reserves',
  'Token / instrument control',
  'Product and economic control',
  'Change control',
];
const STATUSES: RightStatus[] = ['yes', 'conditional', 'none', 'unreviewed'];

const httpUrl = (url: unknown): url is string => {
  try {
    return typeof url === 'string' && ['https:', 'http:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
};

/** One stored row, or null when it is not one the site could read. */
function toRow(raw: unknown): RightsRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const fields = ['key', 'value', 'brief', 'sub', 'source', 'url'] as const;
  if (fields.some((field) => typeof r[field] !== 'string')) return null;
  if (r.status !== undefined && !STATUSES.includes(r.status as RightStatus)) return null;
  const extra = Array.isArray(r.extraUrls) ? r.extraUrls : [];
  return {
    key: r.key as string,
    value: r.value as string,
    brief: r.brief as string,
    sub: r.sub as string,
    source: r.source as string,
    urls: [r.url, ...extra].filter(httpUrl),
    ...(r.status !== undefined && { status: r.status as RightStatus }),
  };
}

/** Rows in the standard order, then any the standard list does not have. */
function aligned(raw: unknown, keys: string[]): RightsRow[] | null {
  if (!Array.isArray(raw)) return null;
  const rows = raw.map(toRow);
  if (rows.some((row) => row === null)) return null;
  const valid = rows as RightsRow[];
  const byKey = new Map(valid.map((row) => [row.key, row]));
  return [...keys.flatMap((key) => byKey.get(key) ?? []), ...valid.filter((row) => !keys.includes(row.key))];
}

const EFFECT_KINDS: EffectKind[] = [
  'Held by treasury',
  'Bought on market',
  'Burned',
  'Distributed to holders',
  'Outside the treasury',
  'Other',
];
const BASES: FlowBasis[] = ['contract', 'governance', 'policy', 'discretion', 'unknown'];

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** One flow-map node, or null when it is not one the site could read. */
function toNode(raw: unknown): FlowNode | null {
  if (!raw || typeof raw !== 'object') return null;
  const n = raw as Record<string, unknown>;
  if (typeof n.title !== 'string' || !n.title.trim()) return null;
  return { title: n.title, subtitle: text(n.subtitle), detail: text(n.detail) };
}

/** One value path, or null when it misses what the map draws. */
function toPath(raw: unknown): ValuePath | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.sourceId !== 'string') return null;
  const destination = toNode(r.destination);
  const effect = toNode(r.effect);
  if (!destination || !effect) return null;
  const via = Array.isArray(r.via) ? r.via : [];
  const vias: ValuePath['via'] = [];
  for (const v of via) {
    const node = toNode(v);
    if (!node) return null;
    const vv = v as Record<string, unknown>;
    vias.push({
      ...node,
      rule: text(vv.rule),
      basis: BASES.includes(vv.basis as FlowBasis) ? (vv.basis as FlowBasis) : 'unknown',
      ruleDetail: text(vv.ruleDetail),
    });
  }
  const rem = (r.remittance ?? null) as Record<string, unknown> | null;
  return {
    id: text(r.id) || `${r.sourceId}:${destination.title}`,
    sourceId: r.sourceId,
    rule: text(r.rule),
    basis: BASES.includes(r.basis as FlowBasis) ? (r.basis as FlowBasis) : 'unknown',
    ruleDetail: text(r.ruleDetail),
    via: vias,
    destination,
    effect,
    effectKind: EFFECT_KINDS.includes(r.effectKind as EffectKind) ? (r.effectKind as EffectKind) : 'Other',
    state: r.state === 'planned' ? 'planned' : 'reported',
    remittance: rem
      ? {
          policy: text(rem.policy),
          cadence: text(rem.cadence),
          cadenceNote: text(rem.cadenceNote),
          amount: text(rem.amount),
          share: text(rem.share),
          arrived: text(rem.arrived),
          seen: rem.seen === true,
        }
      : null,
    evidence: text(r.evidence),
    evidenceUrl: httpUrl(r.evidenceUrl) ? (r.evidenceUrl as string) : '',
  };
}

/** The value flow map's sources and paths. Empty arrays when the record carries none. */
function toFlow(record: Record<string, unknown>): { sources: Rights['sources']; paths: ValuePath[] } {
  const sources: Rights['sources'] = [];
  if (Array.isArray(record.sources)) {
    for (const raw of record.sources) {
      const node = toNode(raw);
      const id = (raw as Record<string, unknown>)?.id;
      if (node && typeof id === 'string') sources.push({ ...node, id });
    }
  }
  const paths = (Array.isArray(record.paths) ? record.paths : []).map(toPath).filter((p): p is ValuePath => p !== null);
  return { sources, paths };
}

interface PublishedRights {
  record?: Record<string, unknown> | null;
  ownershipReviewedOn?: string | null;
  valuePathsReviewedOn?: string | null;
}

/** The published record in the extension's shape. Null when it cannot be read, which the site shows as no record. */
export function toRights(published: PublishedRights | null | undefined): Rights | null {
  const record = published?.record;
  if (!record || typeof record !== 'object') return null;
  const holder = aligned(record.holder, HOLDER_KEYS);
  const control = aligned(record.control, CONTROL_KEYS);
  if (!holder || !control) return null;
  const policy = record.revenuePolicy as { status?: unknown } | undefined;
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  return {
    headline: text(record.headline),
    summary: text(record.summary),
    holder,
    control,
    // Stored with the record so every reader gets the same answer; any status but documented reads as undocumented.
    revenuePolicy: policy?.status === undefined ? null : policy.status === 'documented' ? 'documented' : 'undocumented',
    ownReviewed: published?.ownershipReviewedOn ?? null,
    vpReviewed: published?.valuePathsReviewedOn ?? null,
    ...toFlow(record),
  };
}

/** The coin's published rights record, or null when it has none (the route answers 404). */
export async function rights(slug: string): Promise<Rights | null> {
  try {
    const body = await getJson<{ data: PublishedRights | null }>('/api/ownership-records', { slug });
    return toRights(body.data);
  } catch (error) {
    // No published record is an answer worth caching, not a failure.
    if (error instanceof Error && error.message.startsWith('01Resolved 404 ')) return null;
    throw error;
  }
}
