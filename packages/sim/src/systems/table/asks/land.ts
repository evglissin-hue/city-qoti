// Land the town would build on, had anybody zoned it (docs/spec/23-two-at-the-table.md, 1; 13-ledger.md,
// Demand). The Ledger's. The demand bars say what is wanted and why it is not going up; this picks the
// longest bar whose reason is one a brush, a road or a store would mend.
import { content, TABLE } from '@qoti/content';
import { DEMAND_KINDS } from '../../../constants';
import type { AskRef, DemandReason, WorldState } from '../../../contracts';
import { hasTag } from '../../../state/zones';
import { ask } from '../ask';
import { raisedSince } from '../credit';
import { lineOf } from '../lines';
import { canBuild, zonedTiles, zoneOpen } from '../means';
import { type AskSource, subjectOf } from '../source';
import { article, type Fills } from '../words';

type Kind = (typeof DEMAND_KINDS)[number];

/** What a player calls each bar's zone, and the zones that meet it (the brush the ask picks up first). */
const ZONES: Readonly<Record<Kind, readonly [name: string, ...zones: string[]]>> = {
  homes: ['Homes', 'homes-low', 'homes-medium'],
  shops: ['Shops', 'shops'],
  workshops: ['Workshops', 'crafts'],
  farmland: ['Farmland', 'farms'],
};

function tilesFor(state: WorldState, kind: Kind): number {
  return ZONES[kind].slice(1).reduce((n, zone) => n + zonedTiles(state, zone), 0);
}

/** Tiles that make a lot or two: less than this is a slip of the brush. */
const LOT_TILES = 4;

interface Mend {
  words: string;
  /** The row that says what would do it, when it is not the same one. */
  lever?: string;
  ref: AskRef;
  fills?: Fills;
}

/** What would mend the reason a bar gives, or null when it is a matter of waiting. */
function mend(state: WorldState, kind: Kind, r: DemandReason): Mend | null {
  const [name, zone] = ZONES[kind];
  const paint: AskRef = { kind: 'tool', tool: 'zone', variant: zone };
  switch (r.code) {
    case 'needsLand':
      return { words: `land-${kind}`, ref: paint };
    case 'marketStall':
      return canBuild(state, 'market-stall')
        ? { words: 'land-stall', ref: { kind: 'tool', tool: 'building', variant: 'market-stall' } }
        : null;
    case 'noRoad':
      return { words: 'land-road', ref: { kind: 'tool', tool: 'street' }, fills: [['zone', name]] };
    case 'outOfReach':
      return canBuild(state, 'storehouse')
        ? {
            words: 'land-far',
            ref: { kind: 'tool', tool: 'building', variant: 'storehouse' },
            fills: [['zone', name]],
          }
        : null;
    case 'unsuitable':
      return better(state, name, paint, r.want ?? '');
    default:
      return null;
  }
}

/** Lots there are, and none that suits: what the ground wants, by the want they fail. */
function better(state: WorldState, name: string, paint: AskRef, want: string): Mend | null {
  const fills: Fills = [['zone', name]];
  if (want === 'fields') return { words: 'land-unsuited', lever: 'land-want-fields', ref: paint, fills };
  if (want === 'fertility') return { words: 'land-unsuited', lever: 'land-want-soil', ref: paint, fills };
  if (want === 'households') return { words: 'land-unsuited', lever: 'land-want-near', ref: paint, fills };
  if (want.startsWith('reach:')) {
    const id = want.slice(6);
    const def = content.buildingById.get(id);
    if (!def || !canBuild(state, id)) return null;
    return {
      words: 'land-unsuited',
      lever: 'land-want-reach',
      ref: { kind: 'tool', tool: 'building', variant: id },
      fills: [...fills, ['a', article(def.name)], ['building', def.name.toLowerCase()]],
    };
  }
  return null;
}

export const landAsks: AskSource = {
  id: 'land',
  asks(state) {
    const d = state.demand;
    let best = -1;
    let how: Mend | null = null;
    for (let i = 0; i < DEMAND_KINDS.length; i++) {
      if (!d.lit[i] || (best >= 0 && d.bars[i]! <= d.bars[best]!)) continue;
      const kind = DEMAND_KINDS[i]!;
      // The first reason a player can mend; a zone the town has no right to yet is no ask.
      if (
        kind === 'shops' &&
        !zoneOpen(state, 'shops') &&
        !d.reasons[i]?.some((r) => r.code === 'marketStall')
      )
        continue;
      const found = (d.reasons[i] ?? []).map((r) => mend(state, kind, r)).find((m) => m !== null) ?? null;
      if (!found) continue;
      best = i;
      how = found;
    }
    if (best < 0 || !how) return [];
    const kind = DEMAND_KINDS[best]!;
    return [
      ask(state, {
        source: 'land',
        subject: kind,
        lane: 'ledger',
        weight: TABLE.weight.land - 8 + Math.floor(d.bars[best]! / 6),
        words: how.words,
        ...(how.lever !== undefined && { lever: how.lever }),
        fills: how.fills ?? [],
        ref: how.ref,
        about: 'land',
        base: tilesFor(state, kind),
      }),
    ];
  },
  look(state, key) {
    const kind = subjectOf(key) as Kind;
    const i = DEMAND_KINDS.indexOf(kind);
    if (i < 0) return { standing: 'gone' };
    const line = lineOf(state, key);
    const zoned = tilesFor(state, kind);
    if (line?.base !== undefined && zoned >= line.base + LOT_TILES) return { standing: 'done' };
    const raised = raisedSince(state, line?.from ?? state.nextId, (b, def) =>
      line?.ref?.kind === 'tool' && line.ref.tool === 'building'
        ? def.id === line.ref.variant
        : kind === 'shops' && hasTag(b, 'market'),
    );
    if (raised.n > 0) return { standing: 'done', by: raised.by };
    // The bar went quiet: a street found the lots, or somebody built on the one that was free.
    return state.demand.lit[i] ? { standing: 'open' } : { standing: 'done' };
  },
};
