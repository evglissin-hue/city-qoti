// P9H: "Dress the whole street". The homes a choice in Customize reaches: those whose doors open
// onto the same straight run of road as this home's (a street is a run, `systems/places/streets.ts`),
// or, for homes off any road, the row of homes beside it facing the same way with no more than a
// short gap between doors. Pure over the Mirror's reads, so it is tested without a scene.
import { content } from '@qoti/content';
import { entranceTiles, MAP_SIZE, type BuildingView, type Rot4, type StreetView } from '@qoti/sim';

/** What the grouping reads (a slice of the Mirror). */
export interface StreetReads {
  readonly buildings: ReadonlyMap<number, BuildingView>;
  readonly streets: ReadonlyMap<number, StreetView>;
  road(x: number, z: number): number;
}

/** The most tiles between two doors in a row of homes off the road. */
const ROW_GAP = 3;
/** A street dresses at most this many homes in one gesture. */
export const STREET_MAX = 40;

/** Whether a building houses people (the sim's `isHomeDef`). */
export function isHome(b: BuildingView): boolean {
  const def = content.buildingById.get(b.def);
  return !!def && (def.category === 'home' || !!def.housing);
}

interface Door {
  /** The tile in front of the door, and the way the door faces (unit, along x or z). */
  fx: number;
  fz: number;
  dx: number;
  dz: number;
}

function doorOf(b: BuildingView): Door | null {
  const def = content.buildingById.get(b.def);
  if (!def) return null;
  const { entrance, front } = entranceTiles(def, b.x, b.z, b.rot as Rot4);
  return { fx: front[0], fz: front[1], dx: front[0] - entrance[0], dz: front[1] - entrance[1] };
}

/** The straight run of road through (x, z) along the facade (across the way the door faces). */
function runThrough(m: StreetReads, d: Door): Set<number> {
  const out = new Set<number>();
  // The facade runs along x when the door faces along z, and the other way round.
  const [sx, sz] = d.dz !== 0 ? [1, 0] : [0, 1];
  for (const dir of [1, -1]) {
    for (let k = dir === 1 ? 0 : 1; ; k++) {
      const x = d.fx + sx * k * dir;
      const z = d.fz + sz * k * dir;
      if (x < 0 || z < 0 || x >= MAP_SIZE || z >= MAP_SIZE || m.road(x, z) <= 0) break;
      out.add(z * MAP_SIZE + x);
    }
  }
  return out;
}

export interface StreetGroup {
  /** The homes, this one included, by id. */
  homes: number[];
  /** The street's name when the run is a named street, else null (a row, or an unnamed lane). */
  name: string | null;
}

/** The homes on this home's street or row (built homes only, this one first, then by id). */
export function streetOf(m: StreetReads, home: BuildingView): StreetGroup {
  const d = doorOf(home);
  if (!d) return { homes: [home.id], name: null };
  const doors = new Map<number, Door>();
  for (const b of m.buildings.values()) {
    if (b.stage !== 'built' || !isHome(b)) continue;
    const bd = doorOf(b);
    if (bd) doors.set(b.id, bd);
  }
  const ids: number[] = [];
  let name: string | null = null;
  const onRoad = m.road(d.fx, d.fz) > 0;
  if (onRoad) {
    const run = runThrough(m, d);
    for (const [id, bd] of doors) if (run.has(bd.fz * MAP_SIZE + bd.fx)) ids.push(id);
    for (const st of m.streets.values())
      if (st.tiles.includes(d.fz * MAP_SIZE + d.fx)) {
        name = st.name;
        break;
      }
  } else {
    // A row off the road: doors facing the same way on one line, each within a short gap of the next.
    const along = (bd: Door): number => (d.dz !== 0 ? bd.fx : bd.fz);
    const line = (bd: Door): boolean =>
      bd.dx === d.dx && bd.dz === d.dz && (d.dz !== 0 ? bd.fz === d.fz : bd.fx === d.fx);
    const row = [...doors].filter(([, bd]) => line(bd)).sort((a, b) => along(a[1]) - along(b[1]));
    const at = row.findIndex(([id]) => id === home.id);
    if (at >= 0) {
      let lo = at;
      let hi = at;
      while (lo > 0 && along(row[lo]![1]) - along(row[lo - 1]![1]) <= ROW_GAP) lo--;
      while (hi + 1 < row.length && along(row[hi + 1]![1]) - along(row[hi]![1]) <= ROW_GAP) hi++;
      for (let i = lo; i <= hi; i++) ids.push(row[i]![0]);
    }
  }
  const rest = ids.filter((id) => id !== home.id).sort((a, b) => a - b);
  return { homes: [home.id, ...rest].slice(0, STREET_MAX), name };
}
