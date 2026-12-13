// The Rights tab: a coin's published rights record, read from the public route the 01Resolved Rights tab uses.
import { getJson } from './resolved';
import type { RightStatus, Rights, RightsRow } from './types';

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
