// Where people go in and come out: the doorway of every house, shop and workshop in the town, found from the tile
// before it, which is as near to it as the sim ever has anybody (pace.ts walks them the rest of the way). The valley's
// gate counts for one: whoever leaves for good goes on up the road and over the brow.
import { content } from '@qoti/content';
import { entranceTiles, facing, MAP_SIZE, type Rot4 } from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { AT_A_DOOR, type Doorway } from './pace';

interface Door extends Doorway {
  building: number;
}

const found = new WeakMap<Mirror, { revision: number; doors: Map<number, Door[]> }>();

/** Every doorway of a town, by the tile before it. */
function doorsOf(m: Mirror): Map<number, Door[]> {
  const hit = found.get(m);
  if (hit && hit.revision === m.revision.value) return hit.doors;
  const doors = new Map<number, Door[]>();
  const add = (x: number, z: number, d: Door): void => {
    const tile = z * MAP_SIZE + x;
    const list = doors.get(tile);
    if (list) list.push(d);
    else doors.set(tile, [d]);
  };
  for (const b of m.buildings.values()) {
    const def = content.buildingById.get(b.def);
    if (!def) continue;
    const [x, z] = entranceTiles(def, b.x, b.z, b.rot as Rot4).entrance;
    const [fx, fz] = facing(b.rot as Rot4);
    add(x + fx, z + fz, { building: b.id, x: x + 0.5 + fx * 0.5, z: z + 0.5 + fz * 0.5, fx, fz });
  }
  const [x, z] = m.meta.valleyGate;
  const edge = MAP_SIZE - 1;
  const [ox, oz] = x === 0 ? [-1, 0] : x === edge ? [1, 0] : z === 0 ? [0, -1] : z === edge ? [0, 1] : [0, 0];
  if (ox || oz) add(x, z, { building: 0, x: x + 0.5 + ox * 0.5, z: z + 0.5 + oz * 0.5, fx: -ox, fz: -oz });
  found.set(m, { revision: m.revision.value, doors });
  return doors;
}

/** The doorway somebody at (x, z) has just gone in by, or is about to come out of; null where there is none near. */
export function doorwayAt(m: Mirror, id: number, x: number, z: number): Doorway | null {
  const doors = doorsOf(m);
  const r = m.residents.get(id);
  let best: Door | null = null;
  let cost = AT_A_DOOR;
  const [tx, tz] = [Math.floor(x), Math.floor(z)];
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++)
      for (const d of doors.get((tz + dz) * MAP_SIZE + tx + dx) ?? []) {
        // Two doors on one step: their own, of home or of work, before a neighbor's.
        const own = r && (d.building === r.homeId || d.building === r.jobId) ? 0 : 0.05;
        const c = Math.hypot(tx + dx + 0.5 - x, tz + dz + 0.5 - z) + own;
        if (c < cost) {
          cost = c;
          best = d;
        }
      }
  return best;
}
