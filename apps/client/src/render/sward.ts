// What the open ground is covered with, tile by tile: how tall the grass stands, where it turns to heath
// and the heath to bare rock, where it is rushy, where sheep keep it short. The painted ground (ground.ts),
// the grass that stands on it (layers/meadow.ts), the flowers (flora.ts) and the rocks (layers/nature.ts)
// all read this one account, so a rush stands where the ground is painted wet.
//
// Nothing in it stops at a tile's edge: every field is laid soft over several tiles, and whoever reads it
// breaks its edge up with a clump of its own. A pure function of the map, never sim state.
import { MAP_SIZE, Terrain } from '@qoti/sim';
import { hash2 } from './coords';
import { ledgesOf, type Ledge } from './ledges';
import { hayAmount } from './patchwork';
import { RIM_TILES } from './surface';

const N = MAP_SIZE;
const TILES = N * N;

/** The way the valley's rock lies: its beds run along this (unit, x and z), wherever they come up. */
export const STRIKE = [0.84, -0.54] as const;

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Smooth value noise over the tile grid, for patches several tiles wide. */
export function patch(x: number, z: number, scale: number, salt: number): number {
  const fx = x / scale;
  const fz = z / scale;
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const ux = fx - ix;
  const uz = fz - iz;
  const sx = ux * ux * (3 - 2 * ux);
  const sz = uz * uz * (3 - 2 * uz);
  const a = hash2(ix, iz, salt);
  const b = hash2(ix + 1, iz, salt);
  const c = hash2(ix, iz + 1, salt);
  const d = hash2(ix + 1, iz + 1, salt);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

/** Tiles from a building within which lawns are mown. */
export const MOWN = 4;

/** Tiles from (x, z) to the nearest building within MOWN tiles (99 when there is none). */
export function homeDistance(occupant: ArrayLike<number>, x: number, z: number): number {
  let home = 99;
  for (let dz = -MOWN; dz <= MOWN; dz++) {
    const nz = z + dz;
    if (nz < 0 || nz >= N) continue;
    for (let dx = -MOWN; dx <= MOWN; dx++) {
      const nx = x + dx;
      if (nx < 0 || nx >= N || !occupant[nz * N + nx]) continue;
      home = Math.min(home, dx * dx + dz * dz);
    }
  }
  return Math.sqrt(home);
}

/** How mown a tile's lawn is (1 beside a building, 0 beyond MOWN tiles), from its distance to one. */
export function mownAmount(homeDist: number): number {
  return homeDist > MOWN ? 0 : 1 - smoothstep(1.5, MOWN, homeDist);
}

const line = new Float32Array(N);
const sums = new Float64Array(N + 1);

/** The mean of a line over `w` tiles, from `from` tiles off each. The line's ends repeat. */
function box(w: number, from: number): void {
  for (let i = 0; i < N; i++) sums[i + 1] = sums[i]! + line[i]!;
  /** The sum of the line before `i`, as if its ends went on for ever. */
  const before = (i: number): number =>
    i <= 0 ? i * line[0]! : i >= N ? sums[N]! + (i - N) * line[N - 1]! : sums[i]!;
  const out = held;
  for (let i = 0; i < N; i++) {
    const a = i + from;
    const b = a + w;
    out[i] = a >= 0 && b <= N ? (sums[b]! - sums[a]!) / w : (before(b) - before(a)) / w;
  }
  line.set(out);
}
const held = new Float32Array(N);

/** Softens a field in place: a triangle of weights `reach` tiles to either side, each way. The map's edge repeats. */
export function soften(f: Float32Array, reach: number): void {
  for (const [step, row] of [
    [1, N],
    [N, 1],
  ] as const)
    for (let k = 0; k < N; k++) {
      for (let i = 0; i < N; i++) line[i] = f[k * row + i * step]!;
      box(reach + 1, -reach);
      box(reach + 1, 0);
      for (let i = 0; i < N; i++) f[k * row + i * step] = line[i]!;
    }
}

/** The layers of the map the sward is read from. */
export interface SwardLayers {
  terrain: ArrayLike<number>;
  water: ArrayLike<number>;
  height: ArrayLike<number>;
}

/** How far a tile's own ground is felt in the sward, in tiles. */
export const SWARD_REACH = 6;

/** The hill's rock comes up through the turf in places: at most one outcrop in each square this wide. */
const OUTCROP_CELL = 19;
/** The levels at which outcrops begin, and are as many as they get. */
const OUTCROP_FROM = 4.5;
const OUTCROP_FULL = 9;

/** How far over the ground round it the top of a hill stands to be all crown (levels). */
const CROWN = 0.4;

/** An outcrop: where its middle is, how far it reaches (tiles) and how bare it is (0 to 1). */
export interface Outcrop {
  x: number;
  z: number;
  r: number;
  bare: number;
}

/** The outcrop of a square of the hill, if it has one, from the height of the ground there. */
export function outcropIn(cx: number, cz: number, levelAt: (x: number, z: number) => number): Outcrop | null {
  const h = (salt: number): number => hash2(cx, cz, salt);
  const x = (cx + 0.18 + 0.64 * h(841)) * OUTCROP_CELL;
  const z = (cz + 0.18 + 0.64 * h(842)) * OUTCROP_CELL;
  const edge = RIM_TILES + 3;
  if (x < edge || z < edge || x > N - edge || z > N - edge) return null;
  const level = levelAt(Math.floor(x), Math.floor(z));
  if (h(843) > 0.2 + 0.62 * smoothstep(OUTCROP_FROM, OUTCROP_FULL, level) || level < OUTCROP_FROM)
    return null;
  return { x, z, r: 3.2 + 3.4 * h(844), bare: 0.5 + 0.5 * h(845) };
}

/** The sward of a whole map. Each field is 0 to 1, a tile a value, row by row. */
export class Sward {
  /** Long grass: hay meadows, the old field system's and the wild ones. */
  readonly hay = new Float32Array(TILES);
  /** Hill ground: heather, bilberry and wiry grass in place of the meadow. */
  readonly heath = new Float32Array(TILES);
  /** How much of the hill's rock comes up through the turf. */
  readonly stone = new Float32Array(TILES);
  /** Wet ground, where rushes and meadowsweet grow: by the water, and in the hollows of the hill. */
  readonly wet = new Float32Array(TILES);
  /** How it lies: 1 on a crown, -1 in a hollow, 0 on the level and on an even slope. */
  readonly lies = new Float32Array(TILES);
  /** The height the hill's steps are lines of (ledges.ts), where the ground is stony at all. */
  private readonly rise = new Float32Array(TILES);
  private steps: Map<number, Ledge[]> | null = null;

  constructor(private readonly layers: SwardLayers) {
    this.refresh();
  }

  /** The hill's rock where it breaks the turf in long steps, by tile. */
  get ledges(): ReadonlyMap<number, readonly Ledge[]> {
    return (this.steps ??= ledgesOf(this.rise, this.stone));
  }

  /** Works it all out again: the land itself has changed (a field laid out, a pond dug, a bank raised). */
  refresh(): void {
    const { terrain, water, height } = this.layers;
    const { hay, heath, stone, wet, lies, rise } = this;
    this.steps = null;
    // (`stone` holds how near the rock is, and `heath` the height of the ground round, until the last pass.)
    for (let z = 0; z < N; z++)
      for (let x = 0; x < N; x++) {
        const i = z * N + x;
        const t = terrain[i]!;
        // Long grass on wild meadow, and in the hay meadows of the old field system.
        hay[i] =
          t === Terrain.meadow
            ? 1
            : t === Terrain.grass
              ? hayAmount(x, z) * (0.74 + 0.2 * patch(x, z, 13, 71))
              : 0;
        // The rim is mountain all round in the sim; it is drawn as the foot of the green hills beyond
        // (ground.ts, qRim), and is rocky only where the ground inside it is.
        const inside = RIM_TILES + 2;
        const ix = Math.min(N - 1 - inside, Math.max(inside, x));
        const iz = Math.min(N - 1 - inside, Math.max(inside, z));
        const own = terrain[iz * N + ix]!;
        stone[i] = own === Terrain.rock || own === Terrain.mountain ? 1 : 0;
        wet[i] = water[i] ? 1 : 0;
        heath[i] = height[iz * N + ix]!;
      }
    // Each outcrop is a low swell of rock, longer one way than the other, as its beds lie.
    const cells = Math.ceil(N / OUTCROP_CELL);
    const levelAt = (x: number, z: number): number => (water[z * N + x] ? 0 : height[z * N + x]!);
    for (let cz = 0; cz < cells; cz++)
      for (let cx = 0; cx < cells; cx++) {
        const o = outcropIn(cx, cz, levelAt);
        if (!o) continue;
        const reach = Math.ceil(o.r * 1.5);
        for (let z = Math.floor(o.z) - reach; z <= Math.floor(o.z) + reach; z++)
          for (let x = Math.floor(o.x) - reach; x <= Math.floor(o.x) + reach; x++) {
            if (x < 0 || z < 0 || x >= N || z >= N) continue;
            const along = (x + 0.5 - o.x) * STRIKE[0] + (z + 0.5 - o.z) * STRIKE[1];
            const across = (z + 0.5 - o.z) * STRIKE[0] - (x + 0.5 - o.x) * STRIKE[1];
            const d = Math.hypot(along / 1.45, across) / o.r;
            const i = z * N + x;
            stone[i] = Math.max(stone[i]!, (1 - smoothstep(0.25, 1, d)) * (0.55 + 0.45 * o.bare));
          }
      }
    // How the ground lies: the height of what is right round a tile, and of what is farther off.
    broad.set(heath);
    soften(heath, 3);
    soften(broad, 9);
    soften(hay, 2);
    soften(stone, SWARD_REACH - 1);
    soften(wet, 7);
    for (let z = 0; z < N; z++)
      for (let x = 0; x < N; x++) {
        const i = z * N + x;
        const near = stone[i]!;
        const round = heath[i]!;
        // The hill as it lies with a slow swell over it, so its flat top has its steps too.
        if (near > 0.1) rise[i] = round + 2.1 * patch(x, z, 12, 1141) + 0.9 * patch(x, z, 5.6, 1142);
        else rise[i] = round;
        lies[i] = water[i] ? 0 : Math.max(-1, Math.min(1, (round - broad[i]!) / CROWN));
        const hollow = water[i]
          ? 0
          : smoothstep(0.2, 0.55, broad[i]! - round + 0.3 * (patch(x, z, 9, 87) - 0.6)) *
            (1 - smoothstep(0.1, 0.4, near));
        const high = smoothstep(7.4, 11, round) * (0.3 + 0.5 * patch(x, z, 17, 83));
        const low = 1 - smoothstep(1.6, 3.4, round);
        heath[i] = Math.min(1, smoothstep(0.02, 0.62, near) + high);
        stone[i] = smoothstep(0.26, 0.95, near);
        wet[i] = Math.min(1, smoothstep(0.06, 0.26, wet[i]!) * low + hollow * 0.8);
        hay[i] = hay[i]! * (1 - 0.85 * smoothstep(0.1, 0.5, near));
      }
  }
}

const broad = new Float32Array(TILES);

const kept = new WeakMap<object, Sward>();

/** The sward of a map, worked out once and shared by everything that reads it (`Sward.refresh` keeps it true). */
export function swardOf(layers: SwardLayers): Sward {
  let s = kept.get(layers.terrain as object);
  if (!s) {
    s = new Sward(layers);
    kept.set(layers.terrain as object, s);
  }
  return s;
}
