// Whether a building may stand somewhere, asked as the building tool asks it: by the rules of the ground and, where
// there are folk, by whether everybody can still walk to every door. And which way round it stands: until somebody
// turns it, it turns itself, its door to a road where one runs past, or whatever way round it fits at all. The first
// days' chalk asks the same, so that it never marks a site the tool would refuse (ui/firstDays/chalk.ts).
import type { BuildingDef } from '@qoti/content';
import {
  canPlaceBuilding,
  entranceTiles,
  footprintSize,
  footprintTiles,
  wouldEnclose,
  type Rot4,
} from '@qoti/sim';
import type { Mirror } from '../state/mirror';

export interface Stand {
  /** The footprint's corner, for a pointer that holds it by the middle. */
  x: number;
  z: number;
  rot: Rot4;
  place: ReturnType<typeof canPlaceBuilding>;
  /** It would stand, and somebody would be left with no way to a door. */
  cutOff: boolean;
}

/**
 * Whether one can walk all round a footprint, a tile out from it. Then nobody loses anything by it: whoever used to
 * cross it goes round, and no neighbor stands near enough to have had a door on it. Most of open ground is like that,
 * and it spares walking the whole valley over again for every tile the pointer crosses.
 */
export function roomAllRound(m: Mirror, x: number, z: number, w: number, d: number): boolean {
  if (x < 1 || z < 1 || x + w >= m.size || z + d >= m.size) return false;
  const shut = m.decorClosedTiles();
  let last = m.height(x - 1, z - 1);
  const steps = 2 * (w + d + 2);
  for (let k = 0; k <= steps; k++) {
    // Along the top, down the right, back along the foot and up the left, to where it began.
    const a = k % steps;
    const [tx, tz] =
      a <= w + 1
        ? [x - 1 + a, z - 1]
        : a <= w + d + 2
          ? [x + w, z - 1 + (a - w - 1)]
          : a <= 2 * w + d + 3
            ? [x + w - (a - w - d - 2), z + d]
            : [x - 1, z + d - (a - 2 * w - d - 3)];
    if (m.occupant(tx, tz) || shut.has(tz * m.size + tx)) return false;
    if (m.water(tx, tz) > 0 && !m.road(tx, tz)) return false;
    const h = m.height(tx, tz);
    if (Math.abs(h - last) >= 2) return false;
    last = h;
  }
  return true;
}

/**
 * Whether somebody would be left with no way to a door: nobody could walk to this one (playtest round three: it would
 * never be built), or it would shut a neighbor's only way to theirs. The sim says CUT_OFF to both.
 */
export function cutsOff(m: Mirror, def: BuildingDef, x: number, z: number, rot: Rot4): boolean {
  if (m.settings.value.mode !== 'standard') return false;
  if (!m.townReaches({ def: def.id, x, z, rot })) return true;
  const [w, d] = footprintSize(def, rot);
  const { front } = entranceTiles(def, x, z, rot);
  if (roomAllRound(m, x, z, w, d) && m.currentReach()[front[1] * m.size + front[0]]) return false;
  return (
    wouldEnclose(
      m,
      footprintTiles(def, x, z, rot).map(([tx, tz]): [number, number, string] => [tx, tz, def.id]),
      [...m.buildings.values()],
      m.meta.valleyGate,
      m.decorClosedTiles(),
    ).length > 0 ||
    // Blocking decor round the door, with the building's own footprint no way in.
    !m.placedReaches({ def: def.id, x, z, rot })
  );
}

/** A building held over a tile, standing this way round. */
export function standAt(m: Mirror, def: BuildingDef, tile: { x: number; z: number }, rot: Rot4): Stand {
  const [w, d] = footprintSize(def, rot);
  const x = tile.x - Math.floor((w - 1) / 2);
  const z = tile.z - Math.floor((d - 1) / 2);
  const place = canPlaceBuilding(m, def, x, z, rot);
  return { x, z, rot, place, cutOff: place.ok && cutsOff(m, def, x, z, rot) };
}

/**
 * The way round a building stands over a tile that nobody has turned: with its door on a road, if a road runs past;
 * else as it was held; else the first way it fits. As it was held where it does not fit at all.
 */
export function wayRound(m: Mirror, def: BuildingDef, tile: { x: number; z: number }, held: Rot4): Stand {
  const onRoad = (rot: Rot4) => {
    const [w, d] = footprintSize(def, rot);
    const at = [tile.x - Math.floor((w - 1) / 2), tile.z - Math.floor((d - 1) / 2)] as const;
    const { front } = entranceTiles(def, at[0], at[1], rot);
    return m.road(front[0], front[1]) > 0;
  };
  const ways = [0, 1, 2, 3].map((turn) => ((held + turn) % 4) as Rot4);
  // In the order they are wanted, and no further than the first that will do.
  for (const rot of [...ways.filter(onRoad), ...ways.filter((r) => !onRoad(r))]) {
    const s = standAt(m, def, tile, rot);
    if (s.place.ok && !s.cutOff) return s;
  }
  return standAt(m, def, tile, held);
}
