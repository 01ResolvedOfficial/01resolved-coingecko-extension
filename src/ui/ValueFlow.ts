import type { EffectKind, FlowBasis, FlowNode, ValuePath } from '../adapters/types';
import { h } from './dom';
import { flowIcon, type IconName } from './icons';

/** The effect tile's icon shows its category, as on the site. */
const EFFECT_ICONS: Record<EffectKind, IconName> = {
  'Held by treasury': 'landmark',
  'Bought on market': 'cart',
  Burned: 'flame',
  'Distributed to holders': 'users',
  'Outside the treasury': 'logout',
  Other: 'arrow',
};

const REACHES_HOLDERS: readonly EffectKind[] = [
  'Held by treasury',
  'Bought on market',
  'Burned',
  'Distributed to holders',
];

/** The map's three tones, as the site colours them. */
export type FlowTone = 'holders' | 'outside' | 'boundary';

/** What reaching the destination means for holders, which drives the effect tile's colour. */
export function flowTone(path: ValuePath): FlowTone {
  if (path.remittance?.policy === 'undocumented') return 'boundary';
  return REACHES_HOLDERS.includes(path.effectKind) ? 'holders' : 'outside';
}

/** The basis pill's group: green when only code or an approved proposal can change the rule. */
export const basisGroup = (basis: FlowBasis): 'enforced' | 'team' | 'unknown' =>
  basis === 'contract' || basis === 'governance' ? 'enforced' : basis === 'unknown' ? 'unknown' : 'team';

const BASIS_LABELS: Record<FlowBasis, string> = {
  contract: 'Smart Contract',
  governance: 'Governance',
  policy: 'Team Policy',
  discretion: 'Team Discretion',
  unknown: 'Not Stated',
};

const CADENCE_LABELS: Record<string, string> = { weekly: 'Weekly', monthly: 'Monthly', quarterly: 'Quarterly' };

/** The remittance marker's label as the site words it, e.g. "Monthly sweep to the DAO" or "Weekly 50% to the DAO". */
export function remittanceLabel(remittance: NonNullable<ValuePath['remittance']>, destination = 'the DAO'): string {
  const cadence =
    remittance.cadence === 'other'
      ? remittance.cadenceNote?.trim() || 'Scheduled'
      : (CADENCE_LABELS[remittance.cadence] ?? 'Scheduled');
  if (remittance.amount === 'share') return `${cadence} ${remittance.share?.trim() || '?'}% to ${destination}`;
  if (remittance.amount === 'each-time') return `${cadence} transfer to ${destination}`;
  return `${cadence} sweep to ${destination}`;
}

function nodeTile(node: FlowNode, icon: IconName, tone?: FlowTone, extraTitle = ''): HTMLElement {
  return h(
    'div',
    {
      class: 'flow-tile',
      'data-tone': tone || undefined,
      title: [node.detail, extraTitle].filter(Boolean).join('\n\n') || node.title,
    },
    h('span', { class: 'flow-tile-icon' }, flowIcon(icon)),
    h('strong', {}, node.title),
    node.subtitle ? h('span', { class: 'muted' }, node.subtitle) : null,
  );
}

/** The rule pill on an arrow: the rule's name and the basis dot, as on the site. */
function rulePill(rule: string, basis: FlowBasis, detail: string): HTMLElement {
  return h(
    'span',
    { class: 'flow-pill', 'data-group': basisGroup(basis), title: detail || rule },
    rule || 'Rule Not Stated',
    h('i', { class: 'flow-dot' }),
    h('span', { class: 'flow-basis' }, BASIS_LABELS[basis]),
  );
}

/** The arrow out of a node: a line with the rule pill centred on it. */
function arrow(rule: string, basis: FlowBasis, detail: string, tone: FlowTone): HTMLElement {
  return h('div', { class: 'flow-arrow', 'data-tone': tone }, rulePill(rule, basis, detail));
}

/** The small circular marker on the last stretch when a documented remittance moves value on to the DAO. */
function remittanceMarker(path: ValuePath): HTMLElement | null {
  const rem = path.remittance;
  if (!rem || rem.policy === 'treasury') return null;
  const documented = rem.policy !== 'undocumented';
  return h(
    'span',
    {
      class: 'flow-remit',
      'data-documented': String(documented),
      // As on the site: a documented remittance names its rule; an undocumented one says what has arrived.
      title: documented
        ? `${remittanceLabel(rem, path.destination.title || undefined)}. ${rem.seen ? 'Last transfer seen onchain.' : 'Not verified: no transfer seen onchain yet.'}`
        : rem.arrived?.trim() || 'Undocumented Remittance',
    },
    flowIcon('repeat', 10),
  );
}

/** One path across the four columns, with the source cell left empty for repeats of a source already drawn. */
function pathRow(path: ValuePath, source: (FlowNode & { id: string }) | undefined, repeatSource: boolean): HTMLElement {
  const tone = flowTone(path);
  const moves: (HTMLElement | null)[] = [arrow(path.rule, path.basis, path.ruleDetail, tone)];
  for (const via of path.via) {
    moves.push(nodeTile(via, 'wallet'), arrow(via.rule, via.basis, via.ruleDetail, tone));
  }
  return h(
    'div',
    { class: 'flow-row', 'data-planned': path.state === 'planned' || undefined },
    h('div', { class: 'flow-cell' }, repeatSource || !source ? null : nodeTile(source, 'layers')),
    h('div', { class: 'flow-cell flow-moves' }, ...moves),
    h(
      'div',
      { class: 'flow-cell flow-lands' },
      nodeTile(path.destination, 'wallet'),
      h('div', { class: 'flow-arrow flow-arrow-short', 'data-tone': tone }, remittanceMarker(path)),
    ),
    h('div', { class: 'flow-cell' }, nodeTile(path.effect, EFFECT_ICONS[path.effectKind], tone, path.effectKind)),
  );
}

const COLUMNS = ['Source', 'How It Moves', 'Lands In', 'Effect on the Token'];

/** The How Value Flows map, drawn as on the coin's 01Resolved Rights tab. Null when the record has no paths. */
export function valueFlowMap(record: {
  sources?: (FlowNode & { id: string })[];
  paths?: ValuePath[];
}): HTMLElement | null {
  // A record cached by an older version has neither field: draw no map until it is refreshed.
  const sources = record.sources ?? [];
  const paths = (record.paths ?? []).filter((path) => sources.some((source) => source.id === path.sourceId));
  if (!paths.length) return null;
  const seen = new Set<string>();
  const rows = paths.map((path) => {
    const repeat = seen.has(path.sourceId);
    seen.add(path.sourceId);
    return pathRow(
      path,
      sources.find((source) => source.id === path.sourceId),
      repeat,
    );
  });
  return h(
    'div',
    { class: 'flow' },
    h('div', { class: 'flow-head' }, ...COLUMNS.map((label) => h('div', { class: 'flow-col-label muted' }, label))),
    ...rows,
    h(
      'div',
      { class: 'flow-legend muted' },
      h('span', {}, h('i', { class: 'flow-key flow-key-line' }), 'Value Path'),
      h('span', {}, h('i', { class: 'flow-key flow-key-line', 'data-tone': 'holders' }), 'Reaches the Treasury'),
      h('span', {}, h('i', { class: 'flow-dot', 'data-group': 'enforced' }), 'Smart Contract or Governance'),
      h('span', {}, h('i', { class: 'flow-dot', 'data-group': 'team' }), 'Team Policy or Discretion'),
      h('span', {}, h('i', { class: 'flow-dot', 'data-group': 'unknown' }), 'Not Stated'),
      h('span', { class: 'flow-remit-key' }, flowIcon('repeat', 10), 'Remittance Documented'),
    ),
  );
}
