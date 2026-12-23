// What a door has to tell (docs/spec/23-two-at-the-table.md, 3): a home with no fire in winter, a home with
// nobody in it, a supper with a workshop in it, and somebody who has nobody.
import { content, WALK } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import type { Building, WorldState } from '../../../contracts';
import { buildingRect, tileGap2, within } from '../../../conditions/geo';
import { findById } from '../../../state/entities';
import { shownName } from '../../../state/evenings';
import { outletName } from '../../../view/gaps';
import { calendar } from '../../clock/calendar';
import { dayIndex, hourOf } from '../../economy/time';
import { quietHours } from '../../festivals/levers';
import { BUILDING_SOURCES, CAT } from '../../hearth/charm/sources';
import { doorOf } from '../../residents/places';
import { isCold } from '../../seasons/api';
import { laidSince, pieceNear, pieceToTake, tileRect } from '../../table/credit';
import { grownUp, type Found, type SightRule } from './along';

const S = MAP_SIZE;
const WINTER = 3;

export const cold: SightRule = {
  id: 'cold',
  find(state, a) {
    if (calendar(state.tick).season !== WINTER) return [];
    const out: Found[] = [];
    for (const h of state.households) {
      const door = doorOf(state, h.homeId);
      if (door < 0 || a.step[door]! < 0 || !isCold(state, h.id)) continue;
      out.push({
        kind: 'cold',
        tile: door,
        at: a.step[door]!,
        subject: `building:${h.homeId}`,
        more: Math.min(12, h.members.length * 2),
        fills: [['family', h.family]],
        who: grownUp(state, h.members)?.id ?? 0,
        ref: { kind: 'building', id: h.homeId },
      });
    }
    return out;
  },
  right(state, s) {
    // The hours are counted afresh each midnight: a home is warm again when half a day has gone by without one.
    if (dayIndex(state.tick) <= s.day || hourOf(state.tick) < 12) return null;
    const home = Number(s.subject.slice('building:'.length));
    return state.households.some((h) => h.homeId === home && isCold(state, h.id)) ? null : { by: [] };
  },
  gone: (state, s) => calendar(state.tick).season !== WINTER || !homeOf(state, s.subject),
};

function homeOf(state: WorldState, subject: string): Building | undefined {
  return findById(state.buildings, Number(subject.slice('building:'.length)));
}

export const empty: SightRule = {
  id: 'empty',
  find(state, a) {
    const lived = new Set(state.households.map((h) => h.homeId));
    const out: Found[] = [];
    for (const b of state.buildings) {
      if (b.stage !== 'built' || lived.has(b.id) || !content.buildingById.get(b.def)?.housing) continue;
      const door = doorOf(state, b.id);
      const at = door < 0 ? -1 : a.step[door]!;
      if (at < 0) continue;
      const id = a.streets.get(a.way[at]!);
      const street = id === undefined ? undefined : findById(state.streets, id);
      out.push({
        kind: 'empty',
        tile: door,
        at,
        subject: `building:${b.id}`,
        more: 0,
        fills: street ? [['street', shownName(street)]] : [],
        who: 0,
        ref: { kind: 'building', id: b.id },
      });
    }
    return out;
  },
  right(state, s) {
    const home = Number(s.subject.slice('building:'.length));
    const h = state.households.find((x) => x.homeId === home);
    return h ? { by: [], who: grownUp(state, h.members)?.id ?? 0 } : null;
  },
  gone: (state, s) => !homeOf(state, s.subject),
};

/** How far the din of each kind of building carries: a store's barrows are not what one lies awake to. */
const DIN: ReadonlyMap<string, number> = new Map(
  content.buildings.flatMap((b, i) => {
    let reach = 0;
    for (const s of BUILDING_SOURCES[i]!)
      if (s.cat === CAT.noise && s.value < 0) reach = Math.max(reach, s.radius);
    const store = b.tags?.some((t) => t === 'storehouse' || t === 'granary');
    return reach > 0 && !store && !b.housing ? [[b.id, reach] as const] : [];
  }),
);

/** The built building that makes the noise heard at a tile: the nearest whose din reaches it. */
function dinAt(state: WorldState, tile: number): Building | null {
  const x = tile % S;
  const z = (tile - x) / S;
  let best: Building | null = null;
  let far = Infinity;
  for (const b of state.buildings) {
    const reach = DIN.get(b.def);
    if (reach === undefined || b.stage !== 'built' || b.rt?.paused) continue;
    const gap = tileGap2(x, z, buildingRect(b));
    if (!within(gap, reach) || gap >= far) continue;
    far = gap;
    best = b;
  }
  return best;
}

export const loud: SightRule = {
  id: 'loud',
  find(state, a) {
    const noise = state.map.charmNoise;
    const out: Found[] = [];
    for (const h of state.households) {
      const door = doorOf(state, h.homeId);
      if (door < 0 || a.step[door]! < 0 || noise[door]! < content.places.noisyNoise) continue;
      const din = dinAt(state, door);
      if (!din) continue;
      out.push({
        kind: 'loud',
        tile: door,
        at: a.step[door]!,
        subject: `building:${h.homeId}`,
        more: Math.min(20, noise[door]! * 3),
        fills: [
          ['shop', outletName(state, din)],
          ['family', h.family],
        ],
        who: grownUp(state, h.members)?.id ?? 0,
        n: noise[door]!,
        ref: { kind: 'tile', tile: door, radius: 3 },
        take: () => pieceToTake(state, 'hedge'),
      });
    }
    return out;
  },
  right(state, s) {
    if (state.map.charmNoise[s.tile]! >= content.places.noisyNoise) return null;
    const at = tileRect(s.tile);
    const hedge = laidSince(
      state,
      s.from,
      (d, def) => (def.tags.includes('hedge') || def.tags.includes('wall')) && pieceNear(d, at, WALK.by),
    );
    if (hedge.n > 0) return { by: hedge.by };
    if (!quietHours(state)) return { by: [] };
    return { by: state.seats.filter((x) => x.lens === 'ledger').map((x) => x.seat) };
  },
  gone: (state, s) => !homeOf(state, s.subject),
};

export const alone: SightRule = {
  id: 'alone',
  find(state, a) {
    const today = dayIndex(state.tick);
    const out: Found[] = [];
    for (const r of state.residents) {
      if (r.stage === 'child' || r.friends.length > 0 || r.partner) continue;
      const h = findById(state.households, r.householdId);
      if (!h || h.members.length > 1 || today - h.arrivedDay < WALK.aloneDays) continue;
      const door = doorOf(state, h.homeId);
      if (door < 0) continue;
      // Out of doors and near the way, it is there that one sees them.
      const tile = !r.inside && !r.move && a.step[r.tile]! >= 0 ? r.tile : door;
      if (a.step[tile]! < 0) continue;
      out.push({
        kind: 'alone',
        tile,
        at: a.step[tile]!,
        subject: `resident:${r.id}`,
        more: Math.min(12, today - h.arrivedDay),
        fills: [
          ['name', r.given],
          ['n', today - h.arrivedDay],
        ],
        who: r.id,
        ref: { kind: 'tile', tile: door, radius: 3 },
        take: () => pieceToTake(state, 'seat'),
      });
    }
    return out;
  },
  right(state, s) {
    const r = findById(state.residents, s.who);
    if (!r) return null;
    const door = doorOf(state, r.householdId ? (findById(state.households, r.householdId)?.homeId ?? 0) : 0);
    const laid =
      door < 0
        ? { n: 0, by: [] }
        : laidSince(
            state,
            s.from,
            (d, def) => (def.seats ?? 0) > 1 && pieceNear(d, tileRect(door), WALK.by + 1),
          );
    return r.friends.length > 0 || laid.n > 0 ? { by: laid.by } : null;
  },
  gone: (state, s) => !findById(state.residents, s.who),
};
