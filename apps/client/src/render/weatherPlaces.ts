// Where the weather touches things, near the view: the stones a drop splashes on, the eaves that run, the
// trees that are letting go of their leaves or their blossom today. Pure functions of the map, the day's
// look and a hash of the tile, so both seats see the same drift leave the same birch; the weather layer
// (`layers/weather.ts`) animates them on the GPU, all in its one draw.
import { MAP_SIZE, treeSpecies } from '@qoti/sim';
import { hash2 } from './coords';

/** What an instance of the weather's draw is. The first two fall in a box round the view, the rest have a place. */
export const FALLING = {
  rain: 0,
  snow: 1,
  splash: 2,
  eave: 3,
  leaf: 4,
  petal: 5,
  bolt: 6,
  /** A gust's pale side over long grass, and through a crown. */
  sheen: 7,
  shimmer: 8,
  /** Frost or dew catching the first sun. */
  glint: 9,
} as const;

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
    readonly fieldOwner?: ArrayLike<number>;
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

/** The side of a sheet a gust shows on (tiles). They lie edge to edge, one deep, on a lattice of the world's own. */
export const SHEEN_STEP = 3;

/**
 * Where a gust shows as it goes over open grass: sheets lying along their ground, wherever nothing but grass
 * grows under the whole of one (no path, no tree, no farm's plowed field). `r` and `g` are the ground's slope toward x and z, `b` the sides with no
 * sheet beyond them (1 +x, 2 -x, 4 +z, 8 -z), where the strokes thin out instead of being cut off.
 */
export function sheenPlaces(
  map: PlaceReader,
  help: PlaceHelp,
  fx: number,
  fz: number,
  reach: number,
  most: number,
): Place[] {
  const { road, water, occupant, tree, fieldOwner } = map.layers;
  const S = SHEEN_STEP;
  const known = new Map<number, boolean>();
  const open = (cx: number, cz: number): boolean => {
    const key = (cz + 512) * 2048 + cx + 512;
    let v = known.get(key);
    if (v === undefined) {
      v = true;
      for (let j = 0; v && j < S; j++)
        for (let i = 0; v && i < S; i++) {
          const t = at(cx * S + i, cz * S + j);
          if (t < 0 || road?.[t] || water?.[t] || occupant?.[t] || tree?.[t] || fieldOwner?.[t]) v = false;
        }
      known.set(key, v);
    }
    return v;
  };
  const out: (Place & { d: number })[] = [];
  const n = Math.ceil(reach / S);
  const x0 = Math.floor(fx / S);
  const z0 = Math.floor(fz / S);
  for (let j = -n; j <= n; j++)
    for (let i = -n; i <= n; i++) {
      const cx = x0 + i;
      const cz = z0 + j;
      const x = (cx + 0.5) * S;
      const z = (cz + 0.5) * S;
      const d = Math.hypot(x - fx, z - fz);
      if (d > reach || !open(cx, cz)) continue;
      const y = help.groundY(x, z);
      const sx = (help.groundY(x + 1.2, z) - help.groundY(x - 1.2, z)) / 2.4;
      const sz = (help.groundY(x, z + 1.2) - help.groundY(x, z - 1.2)) / 2.4;
      if (Math.abs(sx) + Math.abs(sz) > 0.5) continue;
      const ends =
        (open(cx + 1, cz) ? 0 : 1) +
        (open(cx - 1, cz) ? 0 : 2) +
        (open(cx, cz + 1) ? 0 : 4) +
        (open(cx, cz - 1) ? 0 : 8);
      out.push({ x, y: y + 0.1, z, kind: FALLING.sheen, r: sx, g: sz, b: ends, high: 0, d });
    }
  out.sort((a, b) => a.d - b.d || a.z - b.z || a.x - b.x);
  return out.slice(0, most);
}

/** The crowns a gust turns over, nearest first: one tree, one patch of pale leaves. Pines keep their color. */
export function shimmerPlaces(
  map: PlaceReader,
  help: PlaceHelp,
  fx: number,
  fz: number,
  reach: number,
  most: number,
): Place[] {
  const tree = map.layers.tree;
  if (!tree) return [];
  const out: (Place & { d: number })[] = [];
  const r = Math.ceil(reach);
  for (let z = Math.floor(fz) - r; z <= Math.floor(fz) + r; z++)
    for (let x = Math.floor(fx) - r; x <= Math.floor(fx) + r; x++) {
      const t = at(x, z);
      if (t < 0 || !tree[t]) continue;
      const k = treeSpecies(tree[t]!);
      const stage = tree[t]! & 7;
      if (k === 1 || stage < 2) continue;
      const d = Math.hypot(x + 0.5 - fx, z + 0.5 - fz);
      // A wood is a roof of crowns: from farther off every other one is enough to carry the gust.
      if (d > reach || (d > reach * 0.5 && hash2(x, z, 57) < 0.4)) continue;
      // Willows and poplars show silver, the others only a paler green.
      const silver = k === 6 || k === 7 ? 1 : 0.55;
      out.push({
        x: x + 0.5,
        y: help.groundY(x + 0.5, z + 0.5),
        z: z + 0.5,
        kind: FALLING.shimmer,
        r: silver,
        g: 0,
        b: 0,
        high: stage > 2 ? 1.25 : 0.95,
        d,
      });
    }
  out.sort((a, b) => a.d - b.d || a.z - b.z || a.x - b.x);
  return out.slice(0, most);
}

/** Points of frost or dew on open ground near the view, a few to a tile where it lies thick. */
export function glintPlaces(
  map: PlaceReader,
  help: PlaceHelp,
  fx: number,
  fz: number,
  reach: number,
  most: number,
): Place[] {
  const { road, water, occupant } = map.layers;
  const out: Place[] = [];
  const step = (reach * 1.8) / Math.sqrt(most);
  const n = Math.ceil(reach / step);
  const cx = Math.round(fx / step);
  const cz = Math.round(fz / step);
  for (let j = -n; j <= n && out.length < most; j++)
    for (let i = -n; i <= n && out.length < most; i++) {
      const gx = cx + i;
      const gz = cz + j;
      const x = (gx + hash2(gx, gz, 211)) * step;
      const z = (gz + hash2(gx, gz, 223)) * step;
      const t = at(x, z);
      if (t < 0 || road?.[t] || water?.[t] || occupant?.[t] || Math.hypot(x - fx, z - fz) > reach) continue;
      out.push({ x, y: help.groundY(x, z) + 0.05, z, kind: FALLING.glint, r: 1, g: 1, b: 1, high: 0 });
    }
  return out;
}
