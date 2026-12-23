// What a shop window and a workshop door have to tell (docs/spec/23-two-at-the-table.md, 3): a shelf with
// nothing on it for the evening to stop for, and a building standing idle.
import { content } from '@qoti/content';
import { BuildingStatus } from '../../../constants';
import type { Building, EntityId, Noticed, WorldState } from '../../../contracts';
import { findById } from '../../../state/entities';
import { outletName } from '../../../view/gaps';
import { dayIndex } from '../../economy/time';
import { storehouseReach, type Reach } from '../../logistics/range';
import { sellsTreats, treatsOnShelf } from '../../market/round';
import { doorTile } from '../../movement/api';
import { trouble } from '../../table/asks/idle';
import { buildingAt, neighborOf, type Found, type SightRule } from './along';

function buildingOf(state: WorldState, s: Pick<Noticed, 'subject'>): Building | undefined {
  return findById(state.buildings, Number(s.subject.slice('building:'.length)));
}

/** Whoever works there, or lives nearest. */
function hand(state: WorldState, b: Building): EntityId {
  return b.keeperId ?? b.rt?.workers[0] ?? neighborOf(state, doorTile(b));
}

export const shut: SightRule = {
  id: 'shut',
  find(state, a) {
    const eve = state.map.footfallEve;
    const out: Found[] = [];
    for (const b of state.buildings) {
      if (!sellsTreats(state, b) || !b.rt || b.rt.paused || treatsOnShelf(state, b)) continue;
      const where = buildingAt(a, b);
      if (!where) continue;
      const n = Math.round(eve[doorTile(b)]! / 2);
      out.push({
        kind: 'shut',
        tile: where.tile,
        at: where.at,
        subject: `building:${b.id}`,
        more: Math.min(18, n * 2),
        fills: [
          ['shop', outletName(state, b)],
          ['n', n],
        ],
        who: hand(state, b),
        n,
        ref: { kind: 'building', id: b.id },
      });
    }
    return out;
  },
  right(state, s) {
    const b = buildingOf(state, s);
    // The porters may fill it by themselves in the night: that counts, and it is nobody's doing.
    return b && dayIndex(state.tick) > s.day && treatsOnShelf(state, b) ? { by: [] } : null;
  },
  gone: (state, s) => !buildingOf(state, s),
};

/** What a building stands idle for: what the card's own source finds, or simply nobody to work it. */
function cause(state: WorldState, b: Building, reaches: () => Reach[]): string | null {
  const t = trouble(state, b, reaches);
  if (t) return t.kind;
  const def = content.buildingById.get(b.def);
  const rt = b.rt;
  if (!rt || !def || b.stage !== 'built' || rt.paused || def.housing) return null;
  return rt.status & BuildingStatus.noWorkers && !(rt.status & BuildingStatus.resting) ? 'hands' : null;
}

function reachesOf(state: WorldState): () => Reach[] {
  let known: Reach[] | null = null;
  return () => (known ??= storehouseReach(state));
}

export const idle: SightRule = {
  id: 'idle',
  find(state, a) {
    const reaches = reachesOf(state);
    const out: Found[] = [];
    for (const b of state.buildings) {
      const where = b.rt ? buildingAt(a, b) : null;
      if (!where) continue;
      const t = trouble(state, b, reaches);
      const why = t?.kind ?? cause(state, b, reaches);
      if (!why) continue;
      out.push({
        kind: 'idle',
        tile: where.tile,
        at: where.at,
        subject: `building:${b.id}.${why}`,
        more: Math.min(16, b.rt!.workers.length * 3),
        fills: t?.fills ?? [['shop', outletName(state, b)]],
        ...(t && { words: t.kind }),
        who: hand(state, b),
        ref: t?.ref ?? { kind: 'building', id: b.id },
        ...(t?.take && { take: () => t.take }),
      });
    }
    return out;
  },
  right(state, s) {
    const b = findIdle(state, s);
    if (!b) return null;
    const why = s.subject.slice(s.subject.indexOf('.') + 1);
    return cause(state, b, reachesOf(state)) === why ? null : {};
  },
  gone(state, s) {
    const b = findIdle(state, s);
    return !b || b.rt?.paused === true;
  },
};

function findIdle(state: WorldState, s: Pick<Noticed, 'subject'>): Building | undefined {
  return findById(state.buildings, Number(s.subject.slice('building:'.length, s.subject.indexOf('.'))));
}
