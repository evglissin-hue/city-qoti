// Bandstand on the Green: the bandstand on open lawn (nothing else built, no road and no field
// within `clear` (2) tiles of its footprint), with `seats` (6) or more seats within `seatReach` (5)
// tiles of it and `trees` (2) or more grown trees within `treeReach` (6). A seat is a seat piece, as
// the Corner Cafe counts them. Anchored on the bandstand's north-west tile.
import { MAP_SIZE } from '../../../../constants';
import type { Building, EntityId, WorldState } from '../../../../contracts';
import { buildingRect, decorInRect, expandRect, tileGap2, within } from '../../../../conditions/geo';
import { type Detector, param, type SiteCandidate, tileOf } from '../shared';
import { grownTreeAt, isSeat } from './town';

const S = MAP_SIZE;
/** The building the page is about. */
export const BANDSTAND = 'bandstand';

/** One bandstand and its green, as the page measures it. */
export interface BandstandGreen {
  bandstand: Building;
  /** Tiles near it that are built on, paved or farmed. */
  crowded: number;
  /** Seat pieces near it, by id. */
  seats: EntityId[];
  /** Grown trees near it. */
  trees: number;
}

/** Every built bandstand and its green, whatever the green lacks. */
export function bandstandGreens(
  state: WorldState,
  clear: number,
  seatReach: number,
  treeReach: number,
): BandstandGreen[] {
  const out: BandstandGreen[] = [];
  const m = state.map;
  for (const b of state.buildings) {
    if (b.stage !== 'built' || b.def !== BANDSTAND) continue;
    const r = buildingRect(b);
    let crowded = 0;
    const c = expandRect(r, clear);
    for (let z = c[1]; z <= c[3]; z++) {
      for (let x = c[0]; x <= c[2]; x++) {
        const i = z * S + x;
        const own = x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
        if (own || !within(tileGap2(x, z, r), clear)) continue;
        if ((m.occupant[i] && m.occupant[i] !== b.id) || m.road[i] || m.fieldOwner[i]) crowded++;
      }
    }
    const seats: EntityId[] = [];
    const near = decorInRect(state, expandRect(r, seatReach)).sort((a, z) => a.id - z.id);
    for (const d of near) {
      if (!isSeat(d.def)) continue;
      const t = tileOf(d);
      if (!within(tileGap2(t % S, (t - (t % S)) / S, r), seatReach)) continue;
      seats.push(d.id);
    }
    let trees = 0;
    const tr = expandRect(r, treeReach);
    for (let z = tr[1]; z <= tr[3]; z++)
      for (let x = tr[0]; x <= tr[2]; x++)
        if (grownTreeAt(state, z * S + x) && within(tileGap2(x, z, r), treeReach)) trees++;
    out.push({ bandstand: b, crowded, seats, trees });
  }
  return out;
}

export const bandstandOnGreen: Detector = (state, def) => {
  const needSeats = param(def, 'seats', 6);
  const needTrees = param(def, 'trees', 2);
  const out: SiteCandidate[] = [];
  const greens = bandstandGreens(
    state,
    param(def, 'clear', 2),
    param(def, 'seatReach', 5),
    param(def, 'treeReach', 6),
  );
  for (const g of greens) {
    if (g.crowded > 0 || g.seats.length < needSeats || g.trees < needTrees) continue;
    const b = g.bandstand;
    out.push({ anchor: b.z * S + b.x, members: [b.id, ...g.seats], tiles: [b.z * S + b.x] });
  }
  return out;
};
