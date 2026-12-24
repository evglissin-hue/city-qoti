// Where the weather touches things, near the view: the stones a drop splashes on, the eaves that run, the
// trees that are letting go of their leaves or their blossom today. Pure functions of the map, the day's
// look and a hash of the tile, so both seats see the same drift leave the same birch; the weather layer
// (`layers/weather.ts`) animates them on the GPU, all in its one draw.
import { MAP_SIZE, treeSpecies } from '@qoti/sim';
import { hash2 } from './coords';

/** What an instance of the weather's draw is. The first two fall in a box round the view, the rest have a place. */
export const FALLING = { rain: 0, snow: 1, splash: 2, eave: 3, leaf: 4, petal: 5 } as const;

/** One instance with a place: where it starts (world), what it is, its color (linear) and one number of its own. */
export interface Place {
  x: number;
  y: number;
  z: number;
  kind: number;
  r: number;
  g: number;
  b: number;
  /** An eave's or a crown's height over `y`. */
  high: number;
}

/** What placing reads of the map (the Mirror has all of it). */
export interface PlaceReader {
  layers: {
    readonly tree?: ArrayLike<number>;
    readonly road?: ArrayLike<number>;
    readonly water?: ArrayLike<number>;
    readonly occupant?: ArrayLike<number>;
  };
  buildings: { values(): Iterable<{ x: number; z: number; stage: string; def: string; rot: number }> };
}

/** The ground's height at a point, and a building's footprint in tiles (its corner, width and depth). */
export interface PlaceHelp {
  groundY(x: number, z: number): number;
  footprint(b: { x: number; z: number; def: string; rot: number }): {
    x: number;
    z: number;
    w: number;
    d: number;
  };
}

const at = (x: number, z: number): number => {
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  return tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE ? -1 : tz * MAP_SIZE + tx;
};

/** A splash is on stone if there is stone to be had near by, on the bare ground if not, never on a roof or the river. */
export function splashPlaces(
  map: PlaceReader,
  help: PlaceHelp,
  fx: number,
  fz: number,
  reach: number,
  most: number,
): Place[] {
  const out: Place[] = [];
  const { road, water, occupant } = map.layers;
  // A lattice of the world's own, so a splash keeps its stone while the view moves over it.
  const step = Math.max(0.5, (reach * 1.9) / Math.sqrt(most * 1.5));
  const x0 = Math.floor((fx - reach) / step);
  const z0 = Math.floor((fz - reach) / step);
  const n = Math.ceil((reach * 2) / step);
  const loose: Place[] = [];
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const cx = x0 + i;
      const cz = z0 + j;
      let best: { x: number; z: number; stone: boolean } | null = null;
      for (let k = 0; k < 3; k++) {
        const x = (cx + hash2(cx, cz, 11 + k)) * step;
        const z = (cz + hash2(cx, cz, 31 + k)) * step;
        const t = at(x, z);
        if (t < 0 || occupant?.[t] || water?.[t]) continue;
        const stone = !!road?.[t];
        if (!best || (stone && !best.stone)) best = { x, z, stone };
        if (stone) break;
      }
      if (!best || Math.hypot(best.x - fx, best.z - fz) > reach) continue;
      const y = help.groundY(best.x, best.z) + 0.015;
      const p = { x: best.x, y, z: best.z, kind: FALLING.splash, r: 0.86, g: 0.92, b: 1, high: 0 };
      if (best.stone) out.push(p);
      else loose.push(p);
    }
  return out.concat(loose).slice(0, most);
}

/** Drops off the eaves of the houses near the view, along both long sides of each. */
export function eavePlaces(
  map: PlaceReader,
  help: PlaceHelp,
  fx: number,
  fz: number,
  reach: number,
  most: number,
): Place[] {
  const near: { d: number; f: { x: number; z: number; w: number; d: number }; id: number }[] = [];
  for (const b of map.buildings.values()) {
    if (b.stage !== 'built') continue;
    const f = help.footprint(b);
    const d = Math.hypot(f.x + f.w / 2 - fx, f.z + f.d / 2 - fz);
    if (d < reach) near.push({ d, f, id: Math.round(f.x * 31 + f.z * 57) });
  }
  near.sort((a, b) => a.d - b.d || a.id - b.id);
  const out: Place[] = [];
  for (const { f, id } of near) {
    const long = Math.max(f.w, f.d);
    const count = Math.round(long * 3.5);
    for (let i = 0; i < count && out.length < most; i++) {
      const side = i % 2 ? 1 : 0;
      const along = (i + 0.2 + 0.6 * hash2(id, i, 3)) / count;
      // Just outside the wall, under the drip of the eave.
      const x = f.w >= f.d ? f.x + along * f.w : f.x + side * f.w + (side ? 0.07 : -0.07);
      const z = f.w >= f.d ? f.z + side * f.d + (side ? 0.07 : -0.07) : f.z + along * f.d;
      out.push({ x, y: help.groundY(x, z), z, kind: FALLING.eave, r: 0.86, g: 0.92, b: 1, high: 0.92 });
    }
    if (out.length >= most) break;
  }
  return out;
}

/** A species' leaf on the way down (linear), by its number in the tree layer: birch, oak, maple, rowan, willow, poplar. */
const LEAF: Readonly<Record<number, readonly [number, number, number]>> = {
  2: [0.86, 0.55, 0.08],
  3: [0.42, 0.2, 0.06],
  4: [0.7, 0.14, 0.04],
  5: [0.68, 0.22, 0.05],
  6: [0.66, 0.58, 0.16],
  7: [0.84, 0.62, 0.12],
};
/** When a species lets go, in the woods' own autumn (`env.leaf` y; treeMaterial.ts `qLeafOn` has the same days). */
const LETS_GO: Readonly<Record<number, number>> = { 2: 0.12, 3: 0.6, 4: 0.2, 5: 0.34, 6: 0.26, 7: 0.16 };

/**
 * How hard a tree is shedding, 0 to 1: at its height on its own day of autumn, and a leaf now and then
 * from the early kinds for the days before it.
 */
export function shedding(species: number, own: number, leafDown: number, autumn: number): number {
  const day = LETS_GO[species];
  if (day === undefined || autumn < 0.2) return 0;
  const starts = day + 0.26 * own;
  const t = (leafDown - starts + 0.1) / 0.32;
  if (t > 0 && t < 1) return Math.sin(Math.PI * t);
  return t <= 0 && own < 0.22 && species !== 3 ? 0.25 * autumn : 0;
}

/** The leaves in the air: each tree that is letting go sends a drift of them, the nearest trees first. */
export function leafPlaces(
  map: PlaceReader,
  help: PlaceHelp,
  fx: number,
  fz: number,
  reach: number,
  most: number,
  year: { leafDown: number; autumn: number; blossom: number },
): Place[] {
  const tree = map.layers.tree;
  if (!tree) return [];
  const from: { d: number; x: number; z: number; k: number; stage: number; n: number }[] = [];
  const r = Math.ceil(reach);
  for (let z = Math.floor(fz) - r; z <= Math.floor(fz) + r; z++)
    for (let x = Math.floor(fx) - r; x <= Math.floor(fx) + r; x++) {
      const t = at(x, z);
      if (t < 0 || !tree[t]) continue;
      const d = Math.hypot(x + 0.5 - fx, z + 0.5 - fz);
      if (d > reach) continue;
      const k = treeSpecies(tree[t]!);
      const own = hash2(x, z, 91);
      // One birch in seven is a wild cherry (treeMaterial.ts), and sheds petals in spring.
      const petals = k === 2 && own < 0.3 ? year.blossom : 0;
      const n = Math.round(9 * Math.max(shedding(k, own, year.leafDown, year.autumn), petals));
      if (n > 0) from.push({ d, x, z, k: petals > 0 ? 0 : k, stage: tree[t]! & 7, n });
    }
  from.sort((a, b) => a.d - b.d || a.z - b.z || a.x - b.x);
  const out: Place[] = [];
  for (const f of from) {
    for (let i = 0; i < f.n && out.length < most; i++) {
      const x = f.x + 0.5 + (hash2(f.x, f.z, 101 + i) - 0.5) * 0.8;
      const z = f.z + 0.5 + (hash2(f.x, f.z, 131 + i) - 0.5) * 0.8;
      const c = LEAF[f.k] ?? ([0.9, 0.62, 0.68] as const);
      const tone = 0.8 + 0.4 * hash2(f.x, f.z, 161 + i);
      out.push({
        x,
        y: help.groundY(x, z),
        z,
        kind: f.k ? FALLING.leaf : FALLING.petal,
        r: Math.min(1, c[0] * tone),
        g: Math.min(1, c[1] * tone),
        b: Math.min(1, c[2] * tone),
        high: [0.4, 0.75, 1.1, 1.5][Math.min(3, f.stage)]! * (0.6 + 0.4 * hash2(f.x, f.z, 191 + i)),
      });
    }
    if (out.length >= most) break;
  }
  return out;
}
