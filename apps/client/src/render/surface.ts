import { content } from '@qoti/content';
import { MAP_SIZE, TILE_FP, Water } from '@qoti/sim';
import { deckAt, type BridgeReader } from './bridges';
import { levelY } from './coords';
import { LIE_REACH, lieAt, lieBlock } from './lie';
import { DRY, onCourse, riverOf, riverY, softNoise, WATER_Y, type River } from './river';

/**
 * The ground surface, shared by terrain, water, roads, trees, props and picking.
 *
 * Every tile center sits within half a level of its level, where the lie of the land puts it
 * (`lie.ts`): exactly at it on level ground, under what is built and by the river, eased toward the
 * ground round it on a hill, so one-level steps read as the rolling country they stand for. (What is
 * set on the ground asks `surfaceY` for it.) Between four tile centers the ground is two triangles split
 * along the diagonal whose ends agree best. Neighbors two or more levels apart do not blend: each keeps
 * its own height up to the shared edge and the terrain draws a rocky face between them. Tiles under
 * buildings are pinned flat at their building's pad (its door's level, so
 * a footprint across two levels is cut into the hill or banked up as one terrace), with a little
 * flat apron round them and the slopes easing away beyond it. The river's bed and banks are its own
 * (`river.ts`): the banks' ground is carried across its tiles and the river is cut into it, so no bank
 * is ever a cliff. A pond's shore follows a softened mask of its tiles.
 */

export { WATER_Y } from './river';
/** The bed under a water tile's middle, as a level surface takes it (world units), and a pond's depth. */
const BED_Y = -0.42;
const POND_DEPTH = 0.4;
/** Flat ground right round a pinned (built-on) tile, for doorsteps, benches and barrels, in tiles. */
const PIN_APRON = 0.2;
/**
 * Beyond the apron, how far the ground takes to ease back to the hillside, in tiles, on average.
 * The reach wobbles from place to place (`pinReach`, between PIN_REACH_MIN and PIN_REACH_MAX), so
 * the foot of a terrace meanders instead of running along a tile line. Apron plus the longest reach
 * stays under PIN_SPAN tiles, the distance `pinsNear` looks.
 */
const PIN_REACH_MIN = 0.7;
const PIN_REACH_MAX = 1.3;
/** How many tiles round a pinned tile the surface may be eased (a pin within this many tiles). */
export const PIN_SPAN = 2;
/**
 * Grid cells per tile side by a pad or a face. The grid's vertices are the tile centers, edge middles
 * and corners, and its diagonals run from the tile center to the corners, so it holds the cell
 * triangles exactly. Open country rolls so gently that a tile's corners say all of it (`cells`).
 */
export const SURFACE_GRID = 2;
/** And where a tile is water or has water beside it: banks, shoals and beds need the finer grain. */
export const BANK_GRID = 6;
/**
 * How far round a change of height or water the drawn ground moves, in tiles: a layer that stands things on
 * the ground sets them again that far.
 */
export const GROUND_FELT = LIE_REACH + 1;
/** How far (world units) the ground may lie off the plain through a tile's corners and still be drawn by them. */
const GENTLE_BOW = 0.012;
const GENTLE_TWIST = 0.05;
/** How far past a built-on tile's edge a river bank stays at the pad's level, and eases over (tiles). */
const QUAY = 0.05;
const QUAY_EASE = 0.3;

export interface SurfaceReader {
  height(x: number, z: number): number;
  water(x: number, z: number): number;
  occupant(x: number, z: number): number;
  /** The road on a tile (a bank carries its road level to the water); none if absent. */
  road?(x: number, z: number): number;
  /** Decor within `r` of a point (fixed point): what is set on a bank keeps the water off. */
  decorNear?(fx: number, fz: number, r: number): Iterable<{ def: string; fx: number; fz: number }>;
  /** The level a built-on tile's ground is drawn at (its building's pad); the tile's level if absent. */
  padLevel?(x: number, z: number): number;
}

/** The shoreline mask's weights, one axis (their product sums to 256). */
const WET_W = [1, 4, 6, 4, 1] as const;
/**
 * The least water share a water tile's own mask holds. A pond one tile wide (or a ring round
 * an island) has under half water round it, so the shoreline pulled its middle up to the waterline
 * and it drew pale and shallow; held here, its middle stays well under the water.
 */
export const WATER_MASK_MIN = 0.7;
/** How far a pond's shore wanders off the mask's line (a share of the mask), so no pond is a tile's square. */
const SHORE_WANDER = 0.13;
/** What a tile is to the shore: land, the river on its course, or other water (a pond, a canal). */
const LAND = 0;
const RIVER = 1;
const STILL = 2;
/**
 * The level a pond is drawn at, for blending with its banks. A pond is dug to level 0 and may
 * lie beside level 2 ground, which drew as a rocky face (a dark wall up-slope of a new pond); drawn
 * at level 1 it meets that ground in a soft bank. Its bed stays where it is.
 */
const POND_LEVEL = 1;

function clampTile(v: number): number {
  return v < 0 ? 0 : v >= MAP_SIZE ? MAP_SIZE - 1 : v;
}

/**
 * The width of the sim's mountain rim (worldgen's `BORDER`: the outer tiles of the map stand at
 * levels 13 to 15, above a cliff from the valley; `surface.test.ts` checks it against a generated
 * valley). Nothing is ever built there.
 */
export const RIM_TILES = 6;

/**
 * The level the ground is drawn at on the rim. Drawn as the sim has it, the rim is a straight
 * wall round the valley and a box from far away, with a notch where the river leaves. Instead it is
 * drawn rising one level a tile from the valley's own ground (the tile straight inward from it), never
 * above the sim's level, and its foot wanders (`rimFoot`): here the hillside starts six tiles in,
 * there only two, so no embankment runs along the edge with a ruler. One-level steps blend into slopes
 * (as everywhere on the surface), so the valley runs up into the horizon's hills, and the river leaves
 * through a gorge. Drawing only: the sim's heights, and everything it does with them, are
 * untouched.
 */
export function rimLevel(r: Pick<SurfaceReader, 'height' | 'water'>, tx: number, tz: number): number {
  const h = r.height(tx, tz);
  const edge = Math.min(tx, tz, MAP_SIZE - 1 - tx, MAP_SIZE - 1 - tz);
  if (edge >= RIM_TILES || r.water(tx, tz)) return h;
  const lo = RIM_TILES;
  const hi = MAP_SIZE - 1 - RIM_TILES;
  const ix = tx < lo ? lo : tx > hi ? hi : tx;
  const iz = tz < lo ? lo : tz > hi ? hi : tz;
  // A river tile inward stands for its bank: the bed is drawn below level 0 anyway.
  const inner = r.water(ix, iz) ? 0 : r.height(ix, iz);
  let level = Math.min(h, inner + Math.max(0, Math.round(rimFoot(tx, tz) - edge)));
  // Where the river crosses the rim its banks rise a level a tile too, so it leaves through a
  // gorge with sloping sides rather than a slot. The river crosses the rim across it, so look along
  // the rim for the nearest water.
  const alongX = tz < lo || tz > hi;
  const alongZ = tx < lo || tx > hi;
  for (let k = 1; k <= RIM_GORGE && k < level; k++) {
    const wet =
      (alongX && (wetAt(r, tx - k, tz) || wetAt(r, tx + k, tz))) ||
      (alongZ && (wetAt(r, tx, tz - k) || wetAt(r, tx, tz + k)));
    if (wet) level = k;
  }
  return level;
}

/** How far in from the edge the rim's hillside starts at a tile (2 to `RIM_TILES`), a slow wander. */
export function rimFoot(tx: number, tz: number): number {
  const u = tx / 9;
  const v = tz / 9;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const a = ease(u - i);
  const b = ease(v - j);
  const top = lattice(i + 401, j + 233) + (lattice(i + 402, j + 233) - lattice(i + 401, j + 233)) * a;
  const bot = lattice(i + 401, j + 234) + (lattice(i + 402, j + 234) - lattice(i + 401, j + 234)) * a;
  return 2 + (RIM_TILES - 2) * (top + (bot - top) * b);
}

/** How far along the rim a river's banks slope up from it, in tiles. */
const RIM_GORGE = 10;

function wetAt(r: Pick<SurfaceReader, 'water'>, x: number, z: number): boolean {
  return x >= 0 && z >= 0 && x < MAP_SIZE && z < MAP_SIZE && r.water(x, z) !== 0;
}

function ease(u: number): number {
  return u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
}

/** A hash of two integers in [0, 1) (deterministic, no state). */
function lattice(ix: number, iz: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ 0x2545f491;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * How far the ground eases from a pad's apron back to the hillside at a world point: smooth value
 * noise on a 1.5 tile lattice, so it drifts slowly along an edge (the terrace's foot wanders by
 * about half a tile) and every sample of the surface, mesh and standing things alike, agrees.
 */
export function pinReach(px: number, pz: number): number {
  const u = px / 1.5;
  const v = pz / 1.5;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const a = ease(u - i);
  const b = ease(v - j);
  const top = lattice(i, j) + (lattice(i + 1, j) - lattice(i, j)) * a;
  const bot = lattice(i, j + 1) + (lattice(i + 1, j + 1) - lattice(i, j + 1)) * a;
  return PIN_REACH_MIN + (PIN_REACH_MAX - PIN_REACH_MIN) * (top + (bot - top) * b);
}

/** A disc of ground something stands on (world units). */
type Disc = readonly [x: number, z: number, r: number];
const NO_DISCS: readonly Disc[] = [];

/**
 * Tile facts for the surface (level, base height, pinned), read from the map on demand or cached
 * for a region during a chunk build. Tiles outside the map repeat the edge tiles.
 */
export class SurfaceTiles {
  private cx0 = 0;
  private cz0 = 0;
  private cw = 0;
  private ch = 0;
  private lv = new Int8Array(0);
  private ys = new Float32Array(0);
  private pins = new Uint8Array(0);
  /** What each tile is to the shore (LAND, RIVER, STILL), whether water is near, whether it is a road. */
  private kinds = new Uint8Array(0);
  private fines = new Uint8Array(0);
  private roads = new Uint8Array(0);
  /** Grid cells a side of each cached tile (0 not asked yet), and what the lie of the land adds to it. */
  private sides = new Uint8Array(0);
  private lies = new Float32Array(0);
  /** 1 when a pinned tile lies within PIN_SPAN tiles of the tile (cached regions only). */
  private nearPins = new Uint8Array(0);
  /** The pins of the cached block and a PIN_SPAN ring round it (scratch for `nearPins`). */
  private ringPins = new Uint8Array(0);
  /** Share of water round each tile (5 x 5, binomial weights: a pond's smooth mask), and of still water. */
  private wets = new Float32Array(0);
  private stills = new Float32Array(0);
  /** What stands on the cached block's bank tiles, filled as asked. */
  private readonly discs = new Map<number, readonly Disc[]>();
  /** The grid heights of the cached block's tiles, vertex by vertex as asked (many things stand on a bank). */
  private readonly grids = new Map<number, Float32Array>();
  /** The map's river (as of the cached block, or the last uncached look). */
  private course: River | null = null;

  constructor(readonly reader: SurfaceReader) {}

  /** The river these tiles are cut by, or null. */
  river(): River | null {
    if (this.cw === 0) this.course = riverOf(this.reader);
    return this.course;
  }

  /** Caches the tiles of [x0, x1] x [z0, z1] (inclusive) until `uncache`. */
  cache(x0: number, z0: number, x1: number, z1: number): void {
    this.uncache();
    this.course = riverOf(this.reader);
    this.cx0 = x0;
    this.cz0 = z0;
    this.cw = x1 - x0 + 1;
    this.ch = z1 - z0 + 1;
    const n = this.cw * this.ch;
    if (this.lv.length < n) {
      this.lv = new Int8Array(n);
      this.ys = new Float32Array(n);
      this.pins = new Uint8Array(n);
      this.kinds = new Uint8Array(n);
      this.fines = new Uint8Array(n);
      this.roads = new Uint8Array(n);
      this.sides = new Uint8Array(n);
      this.lies = new Float32Array(n);
      this.nearPins = new Uint8Array(n);
      this.wets = new Float32Array(n);
      this.stills = new Float32Array(n);
    }
    let wet = false;
    let still = false;
    this.sides.fill(0, 0, n);
    lieBlock(this.reader, x0, z0, this.cw, this.ch, rimLevel, this.lies);
    for (let z = 0; z < this.ch; z++) {
      for (let x = 0; x < this.cw; x++) {
        const i = z * this.cw + x;
        const tx = clampTile(x0 + x);
        const tz = clampTile(z0 + z);
        this.lv[i] = this.readLevel(tx, tz);
        this.ys[i] = this.readY(tx, tz, this.lies[i]!);
        this.pins[i] = this.reader.occupant(tx, tz) ? 1 : 0;
        const kind = this.readKind(tx, tz);
        this.kinds[i] = kind;
        if (kind !== LAND) wet = true;
        if (kind === STILL) still = true;
        this.roads[i] = this.reader.road?.(tx, tz) ? 1 : 0;
      }
    }
    // A pond's mask reaches two tiles past the pond: with no still water in the block or a two tile
    // ring round it, none of its tiles has any.
    for (let z = -2; z < this.ch + 2 && !still; z++)
      for (let x = -2; x < this.cw + 2 && !still; x++) {
        if (x >= 0 && z >= 0 && x < this.cw && z < this.ch) continue;
        if (this.readKind(clampTile(x0 + x), clampTile(z0 + z)) === STILL) still = true;
      }
    for (let z = 0; z < this.ch; z++) {
      for (let x = 0; x < this.cw; x++) {
        const i = z * this.cw + x;
        this.wets[i] = still ? this.readWet(x0 + x, z0 + z) : 0;
        this.stills[i] = still ? this.readStill(x0 + x, z0 + z) : 0;
      }
    }
    for (let z = 0; z < this.ch; z++)
      for (let x = 0; x < this.cw; x++) {
        const edge = x === 0 || z === 0 || x === this.cw - 1 || z === this.ch - 1;
        let near = 0;
        if (edge) near = this.readFine(clampTile(x0 + x), clampTile(z0 + z)) ? 1 : 0;
        else if (wet)
          for (let k = 0; k < 9 && !near; k++)
            if (this.kinds[(z - 1 + ((k / 3) | 0)) * this.cw + x - 1 + (k % 3)] !== LAND) near = 1;
        this.fines[z * this.cw + x] = near;
      }
    // Whether a pin lies within PIN_SPAN tiles, exact for every cached tile: the pins of a
    // PIN_SPAN ring round the block are read too, so the block's own margin (where slope normals
    // sample) keeps the fast path in open ground instead of assuming a pin past the block's edge.
    const s = PIN_SPAN;
    const ew = this.cw + 2 * s;
    const eh = this.ch + 2 * s;
    if (this.ringPins.length < ew * eh) this.ringPins = new Uint8Array(ew * eh);
    const ring = this.ringPins;
    for (let z = 0; z < eh; z++) {
      for (let x = 0; x < ew; x++) {
        const bx = x - s;
        const bz = z - s;
        ring[z * ew + x] =
          bx >= 0 && bz >= 0 && bx < this.cw && bz < this.ch
            ? this.pins[bz * this.cw + bx]!
            : this.reader.occupant(clampTile(x0 + bx), clampTile(z0 + bz))
              ? 1
              : 0;
      }
    }
    for (let z = 0; z < this.ch; z++) {
      for (let x = 0; x < this.cw; x++) {
        let near = 0;
        for (let dz = 0; dz <= 2 * s && !near; dz++) {
          const row = (z + dz) * ew + x;
          for (let dx = 0; dx <= 2 * s && !near; dx++) near = ring[row + dx]!;
        }
        this.nearPins[z * this.cw + x] = near;
      }
    }
  }

  uncache(): void {
    this.cw = 0;
    this.ch = 0;
    this.discs.clear();
    this.grids.clear();
  }

  /** `gridSurfaceY`, kept while a block is cached. */
  vertexY(tx: number, tz: number, i: number, j: number, g: number): number {
    if (this.cw === 0) return gridSurfaceY(this, tx, tz, i, j, g);
    const key = tz * MAP_SIZE + tx;
    let grid = this.grids.get(key);
    if (!grid) {
      grid = new Float32Array((g + 1) * (g + 1)).fill(NaN);
      this.grids.set(key, grid);
    }
    const k = j * (g + 1) + i;
    const y = grid[k]!;
    if (!Number.isNaN(y)) return y;
    return (grid[k] = gridSurfaceY(this, tx, tz, i, j, g));
  }

  private readKind(tx: number, tz: number): number {
    const w = this.reader.water(tx, tz);
    if (!w) return LAND;
    const onRiver = w === Water.river || w === Water.riverDeep;
    return onRiver && this.course && onCourse(this.course, tx, tz) ? RIVER : STILL;
  }

  private readLevel(tx: number, tz: number): number {
    const r = this.reader;
    const w = r.water(tx, tz);
    if (r.padLevel && r.occupant(tx, tz) && !w) return r.padLevel(tx, tz);
    if (w && this.readKind(tx, tz) === RIVER) return this.bankLevel(tx, tz);
    if (w === Water.pond) return Math.max(POND_LEVEL, rimLevel(r, tx, tz));
    return rimLevel(r, tx, tz);
  }

  /**
   * The level a river tile's banks stand at: the ground of the nearer bank carried out over the
   * water (halfway between the two from the middle), which the river is then cut into. So a bank two or
   * more levels over the water is a steep slope of earth, never a cliff face.
   */
  private bankLevel(tx: number, tz: number): number {
    const R = this.course!;
    const a = R.ns ? tz : tx;
    const c = R.ns ? tx : tz;
    const lo = R.lo[a]!;
    const hi = R.hi[a]!;
    const at = (across: number): number => {
      const v = clampTile(across);
      const x = R.ns ? v : a;
      const z = R.ns ? a : v;
      return this.readKind(x, z) === RIVER ? 0 : this.readLevel(x, z);
    };
    // Beside an island the river left, the ground carried over the water is the island's.
    for (const [ia, ic] of R.isles) if (Math.abs(ia - a) <= 1 && Math.abs(ic - c) <= 1) return at(ic);
    const near = c - lo - (hi - c);
    if (near < 0) return at(lo - 1);
    if (near > 0) return at(hi + 1);
    return Math.round((at(lo - 1) + at(hi + 1)) / 2);
  }

  private readY(tx: number, tz: number, lie?: number): number {
    const r = this.reader;
    if (r.water(tx, tz)) return BED_Y;
    if (r.occupant(tx, tz)) return levelY(this.readLevel(tx, tz));
    return levelY(rimLevel(r, tx, tz) + (lie ?? lieAt(r, tx, tz, rimLevel)));
  }

  private readCells(x: number, z: number): number {
    if (this.fine(x, z)) return BANK_GRID;
    const i = this.slot(x, z);
    if (i >= 0) {
      if (this.nearPins[i]) return SURFACE_GRID;
    } else
      for (let dz = -PIN_SPAN; dz <= PIN_SPAN; dz++)
        for (let dx = -PIN_SPAN; dx <= PIN_SPAN; dx++) if (this.pinned(x + dx, z + dz)) return SURFACE_GRID;
    const own = this.level(x, z);
    for (let k = 0; k < 9; k++) {
      const [nx, nz] = [x - 1 + (k % 3), z - 1 + ((k / 3) | 0)];
      if (Math.abs(this.level(nx, nz) - own) > 1) return SURFACE_GRID;
      NEAR[k] = this.y(nx, nz);
    }
    const [a, b, c, d, y, e, f, g, h] = NEAR as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const bow = Math.abs((a + c + f + h + 2 * (b + d + e + g) - 12 * y) / 16);
    const twist = Math.max(
      Math.abs(a + y - b - d),
      Math.abs(c + y - b - e),
      Math.abs(f + y - d - g),
      Math.abs(h + y - e - g),
    );
    return bow < GENTLE_BOW && twist < GENTLE_TWIST ? 1 : SURFACE_GRID;
  }

  private readWet(x: number, z: number): number {
    // A 5 x 5 binomial weighting (1 4 6 4 1 each way), so the shore of a pond that steps across the
    // tile grid runs smoothly round it and does not jog per tile.
    let n = 0;
    for (let dz = -2; dz <= 2; dz++)
      for (let dx = -2; dx <= 2; dx++)
        if (this.reader.water(clampTile(x + dx), clampTile(z + dz))) n += WET_W[dx + 2]! * WET_W[dz + 2]!;
    // A water tile whose own middle the mask would leave dry (a thin pond) is held under.
    return n < 256 * WATER_MASK_MIN && this.reader.water(clampTile(x), clampTile(z))
      ? WATER_MASK_MIN
      : n / 256;
  }

  private readStill(x: number, z: number): number {
    let n = 0;
    for (let dz = -2; dz <= 2; dz++)
      for (let dx = -2; dx <= 2; dx++)
        if (this.readKind(clampTile(x + dx), clampTile(z + dz)) === STILL)
          n += WET_W[dx + 2]! * WET_W[dz + 2]!;
    return n / 256;
  }

  private readFine(tx: number, tz: number): boolean {
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++)
        if (this.reader.water(clampTile(tx + dx), clampTile(tz + dz))) return true;
    return false;
  }

  /** What stands on a land tile that must keep dry feet: its decor (not a piece that belongs in water). */
  standing(x: number, z: number): readonly Disc[] {
    const near = this.reader.decorNear;
    if (!near) return NO_DISCS;
    const key = z * MAP_SIZE + x;
    if (this.cw > 0) {
      const hit = this.discs.get(key);
      if (hit) return hit;
    }
    let out: Disc[] | null = null;
    for (const d of near.call(this.reader, (x + 0.5) * TILE_FP, (z + 0.5) * TILE_FP, TILE_FP)) {
      const def = content.decorById.get(d.def);
      if (!def || def.onWater) continue;
      (out ??= []).push([d.fx / TILE_FP, d.fz / TILE_FP, def.radius / TILE_FP]);
    }
    const list = out ?? NO_DISCS;
    if (this.cw > 0) this.discs.set(key, list);
    return list;
  }

  /** Share of water around a tile (the 5 x 5 binomial weighting of `readWet`). */
  wet(x: number, z: number): number {
    const i = this.slot(x, z);
    return i >= 0 ? this.wets[i]! : this.readWet(x, z);
  }

  /** Share of still water around a tile (0 two tiles or more from any). */
  still(x: number, z: number): number {
    const i = this.slot(x, z);
    return i >= 0 ? this.stills[i]! : this.readStill(x, z);
  }

  private slot(x: number, z: number): number {
    const lx = x - this.cx0;
    const lz = z - this.cz0;
    return lx >= 0 && lz >= 0 && lx < this.cw && lz < this.ch ? lz * this.cw + lx : -1;
  }

  level(x: number, z: number): number {
    const i = this.slot(x, z);
    if (i >= 0) return this.lv[i]!;
    this.river();
    return this.readLevel(clampTile(x), clampTile(z));
  }

  /** Height of the tile's center: its level on land, the river bed under water. */
  y(x: number, z: number): number {
    const i = this.slot(x, z);
    if (i >= 0) return this.ys[i]!;
    this.river();
    return this.readY(clampTile(x), clampTile(z));
  }

  /** What a tile is to the shore: 0 land, 1 the river on its course, 2 other water. */
  kind(x: number, z: number): number {
    const i = this.slot(x, z);
    if (i >= 0) return this.kinds[i]!;
    this.river();
    return this.readKind(clampTile(x), clampTile(z));
  }

  /** Whether a tile is water or has water beside it: it is drawn on the finer grid (`BANK_GRID`). */
  fine(x: number, z: number): boolean {
    const i = this.slot(x, z);
    return i >= 0 ? this.fines[i] === 1 : this.readFine(clampTile(x), clampTile(z));
  }

  /**
   * Grid cells a side the tile's ground is drawn on: `BANK_GRID` at the water, `SURFACE_GRID` where a pad
   * or a face is near or the ground turns sharply, 1 where its four corners say it all.
   */
  cells(x: number, z: number): number {
    const i = this.slot(x, z);
    if (i < 0) return this.readCells(clampTile(x), clampTile(z));
    return this.sides[i] || (this.sides[i] = this.readCells(x, z));
  }

  road(x: number, z: number): boolean {
    const i = this.slot(x, z);
    return i >= 0 ? this.roads[i] === 1 : !!this.reader.road?.(clampTile(x), clampTile(z));
  }

  /** False only when no tile within PIN_SPAN tiles of (x, z) is pinned. */
  pinsNear(x: number, z: number): boolean {
    const i = this.slot(x, z);
    return i >= 0 ? this.nearPins[i] === 1 : true;
  }

  pinned(x: number, z: number): boolean {
    const i = this.slot(x, z);
    return i >= 0 ? this.pins[i] === 1 : this.reader.occupant(clampTile(x), clampTile(z)) !== 0;
  }
}

const NEAR = new Array<number>(9).fill(0);
const L = [0, 0, 0, 0];
const Y = [0, 0, 0, 0];
const S = [0, 0, 0, 0];
const K = [0, 0, 0, 0];
const IN = [false, false, false, false];
// Edge neighbors of each corner of a dual cell (0 top left, 1 top right, 2 bottom left, 3 bottom right).
const NB: readonly (readonly [number, number])[] = [
  [1, 2],
  [0, 3],
  [0, 3],
  [1, 2],
];

/**
 * Surface height at (px, pz) as seen from tile (tx, tz). The point should lie on that tile
 * (boundaries included). Two tiles agree along their shared edge unless they are a cliff apart, a
 * pinned tile meets a different level, or similar; the terrain closes such seams with a face.
 */
export function tileSurfaceY(t: SurfaceTiles, tx: number, tz: number, px: number, pz: number): number {
  // (A building over the river, a mill or a dock, stands on piles: the bank runs on under it.)
  if (t.pinned(tx, tz) && t.kind(tx, tz) !== RIVER) return t.y(tx, tz);
  const river = t.river();
  // The dual cell between the four tile centers around the point.
  const i0 = px >= tx + 0.5 ? tx : tx - 1;
  const j0 = pz >= tz + 0.5 ? tz : tz - 1;
  const u = px - 0.5 - i0;
  const v = pz - 0.5 - j0;
  const own = (tz - j0) * 2 + (tx - i0);
  for (let k = 0; k < 4; k++) {
    const x = i0 + (k & 1);
    const z = j0 + (k >> 1);
    const kind = t.kind(x, z);
    K[k] = kind;
    L[k] = t.level(x, z);
    // Water tiles take their banks' level here; the bed is cut into that below.
    Y[k] = kind === LAND ? t.y(x, z) : levelY(L[k]!);
    IN[k] = k === own;
  }
  // Cells corners blend when edge neighbors differ by less than two levels.
  const e01 = Math.abs(L[0]! - L[1]!) < 2;
  const e23 = Math.abs(L[2]! - L[3]!) < 2;
  const e02 = Math.abs(L[0]! - L[2]!) < 2;
  const e13 = Math.abs(L[1]! - L[3]!) < 2;
  for (let pass = 0; pass < 2; pass++) {
    if (e01 && (IN[0] || IN[1])) IN[0] = IN[1] = true;
    if (e23 && (IN[2] || IN[3])) IN[2] = IN[3] = true;
    if (e02 && (IN[0] || IN[2])) IN[0] = IN[2] = true;
    if (e13 && (IN[1] || IN[3])) IN[1] = IN[3] = true;
  }
  const landY = Y[own]!;
  for (let k = 0; k < 4; k++) {
    if (IN[k]) {
      S[k] = Y[k]!;
      continue;
    }
    // Across a cliff: continue the owner's side of the cell instead.
    const [a, b] = NB[k]!;
    if (IN[a] && IN[b]) S[k] = (Y[a]! + Y[b]!) / 2;
    else if (IN[a]) S[k] = Y[a]!;
    else if (IN[b]) S[k] = Y[b]!;
    else S[k] = landY;
  }
  // Two triangles, split along the diagonal whose ends differ least (ties: the higher one, so
  // saddles keep a ridge). Cell edges stay linear between their tile centers either way, so
  // neighboring cells always meet.
  const s0 = S[0]!;
  const s1 = S[1]!;
  const s2 = S[2]!;
  const s3 = S[3]!;
  const dMain = Math.abs(s0 - s3);
  const dAnti = Math.abs(s1 - s2);
  let y: number;
  if (dAnti < dMain || (dAnti === dMain && s1 + s2 >= s0 + s3)) {
    y = u + v <= 1 ? s0 + (s1 - s0) * u + (s2 - s0) * v : s3 + (s2 - s3) * (1 - u) + (s1 - s3) * (1 - v);
  } else {
    y = u >= v ? s0 + (s1 - s0) * u + (s3 - s1) * v : s0 + (s2 - s0) * v + (s3 - s2) * u;
  }

  const wetCell = K[0]! + K[1]! + K[2]! + K[3]! > 0;
  // Built-on neighbors pull the ground level with themselves near their edges.
  if (t.pinsNear(tx, tz)) y = nearPads(t, tx, tz, px, pz, y);
  if (!wetCell) return y;
  const land = y;
  y = pondY(t, i0, j0, u, v, px, pz, y);
  if (river && (K[0] === RIVER || K[1] === RIVER || K[2] === RIVER || K[3] === RIVER))
    y = riverY(river, px, pz, y);
  if (y >= land) return y;

  // What the water may not have: a pad's edge and a road stay at the bank's height, a tile's own middle
  // and the ground under anything set on the bank stay dry.
  for (let k = 0; k < 4; k++) {
    if (K[k] !== LAND) continue;
    const x = i0 + (k & 1);
    const z = j0 + (k >> 1);
    const pinned = t.pinned(x, z);
    if (pinned || t.road(x, z)) {
      const out = pinned ? QUAY : -QUAY;
      const ddx = Math.max(x - px, px - x - 1);
      const ddz = Math.max(z - pz, pz - z - 1);
      const d = Math.max(ddx, ddz) - out;
      if (d < QUAY_EASE) {
        const hold = 1 - ease(d / QUAY_EASE);
        y += ((pinned && Math.abs(t.level(x, z) - L[own]!) < 2 ? t.y(x, z) : land) - y) * hold;
      }
    }
    const cx = px - x - 0.5;
    const cz = pz - z - 0.5;
    y = Math.max(y, dryFloor(Math.sqrt(cx * cx + cz * cz) - DRY));
    if (y < WATER_Y + DRY_LIFT)
      for (const [dx, dz, r] of t.standing(x, z)) {
        const ex = px - dx;
        const ez = pz - dz;
        y = Math.max(y, dryFloor(Math.sqrt(ex * ex + ez * ez) - r - 0.05));
      }
  }
  return y;
}

/** How far over the water the ground is held where it must be dry, falling away past it. */
const DRY_LIFT = 0.03;
function dryFloor(d: number): number {
  return d <= 0 ? WATER_Y + DRY_LIFT : WATER_Y + DRY_LIFT - d * 0.9;
}

/** The ground eased to the pads of the built-on tiles near a point. */
function nearPads(t: SurfaceTiles, tx: number, tz: number, px: number, pz: number, y: number): number {
  let maxW = 0;
  let sumW = 0;
  let sumY = 0;
  const ownL = t.level(tx, tz);
  const reach = pinReach(px, pz);
  for (let dz = -PIN_SPAN; dz <= PIN_SPAN; dz++) {
    for (let dx = -PIN_SPAN; dx <= PIN_SPAN; dx++) {
      if (dx === 0 && dz === 0) continue;
      const nx = tx + dx;
      const nz = tz + dz;
      if (!t.pinned(nx, nz) || t.kind(nx, nz) !== LAND || Math.abs(t.level(nx, nz) - ownL) >= 2) continue;
      const ddx = px < nx ? nx - px : px > nx + 1 ? px - nx - 1 : 0;
      const ddz = pz < nz ? nz - pz : pz > nz + 1 ? pz - nz - 1 : 0;
      const d = Math.sqrt(ddx * ddx + ddz * ddz);
      if (d >= PIN_APRON + reach) continue;
      const w = d <= PIN_APRON ? 1 : 1 - ease((d - PIN_APRON) / reach);
      sumW += w;
      sumY += w * t.y(nx, nz);
      if (w > maxW) maxW = w;
    }
  }
  return sumW > 0 ? y + (sumY / sumW - y) * maxW : y;
}

/**
 * The ground with a pond dug in it: the shore follows a softened mask of the water's tiles, wandering
 * off it by two sizes of noise, rises from it in a short bank and shelves down from it to the bed.
 * `land` as it is where no still water is near.
 */
function pondY(
  t: SurfaceTiles,
  i0: number,
  j0: number,
  u: number,
  v: number,
  px: number,
  pz: number,
  land: number,
): number {
  const mix = (a: number, b: number, c: number, d: number): number =>
    (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  const still = mix(t.still(i0, j0), t.still(i0 + 1, j0), t.still(i0, j0 + 1), t.still(i0 + 1, j0 + 1));
  if (still <= 0) return land;
  const mask = mix(t.wet(i0, j0), t.wet(i0 + 1, j0), t.wet(i0, j0 + 1), t.wet(i0 + 1, j0 + 1));
  const wander = softNoise(px, pz, 1.9, 451) + softNoise(px, pz, 0.7, 452) * 0.5 - 0.75;
  // Above 0 dry, below 0 under water.
  const sd = 0.5 - mask + wander * SHORE_WANDER * 1.33;
  let y: number;
  if (sd >= 0) {
    const w = Math.min(1, sd / 0.24);
    const s = 1 - (1 - w) * (1 - w);
    y = WATER_Y + Math.max(0, land - WATER_Y) * (0.5 * s + 0.5 * ease(w));
  } else y = WATER_Y - POND_DEPTH * ease(-sd / 0.22);
  // A pond beside the river opens into it: away from still water the ground is the river's again.
  return land + (y - land) * ease(still / 0.1);
}

/** The height of a grid vertex of a tile as the terrain draws it: vertex (i, j) of `g` cells a side. */
export function gridSurfaceY(
  t: SurfaceTiles,
  tx: number,
  tz: number,
  i: number,
  j: number,
  g: number,
): number {
  const at = (a: number, b: number): number => tileSurfaceY(t, tx, tz, tx + a, tz + b);
  // Along an edge with a tile on a coarser grid the finer one keeps to the coarser one's straight lines,
  // so the two never part.
  if ((i === 0 || i === g) && j !== 0 && j !== g) {
    const k = g / Math.min(g, t.cells(i === 0 ? tx - 1 : tx + 1, tz));
    if (j % k !== 0) {
      const c = Math.floor(j / k) * k;
      const f = (j - c) / k;
      return at(i / g, c / g) * (1 - f) + at(i / g, (c + k) / g) * f;
    }
  } else if ((j === 0 || j === g) && i !== 0 && i !== g) {
    const k = g / Math.min(g, t.cells(tx, j === 0 ? tz - 1 : tz + 1));
    if (i % k !== 0) {
      const c = Math.floor(i / k) * k;
      const f = (i - c) / k;
      return at(c / g, j / g) * (1 - f) + at((c + k) / g, j / g) * f;
    }
  }
  return at(i / g, j / g);
}

/**
 * Height of the ground as drawn at a world point: the terrain mesh samples the smooth surface on a
 * grid and the triangles between are flat, so this interpolates the same grid the same way. Use it
 * to stand things on the ground.
 */
export function surfaceY(t: SurfaceTiles, px: number, pz: number): number {
  const x = Math.min(MAP_SIZE - 1e-6, Math.max(0, px));
  const z = Math.min(MAP_SIZE - 1e-6, Math.max(0, pz));
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  const n = t.cells(tx, tz);
  const fx = (x - tx) * n;
  const fz = (z - tz) * n;
  const i = Math.min(n - 1, Math.floor(fx));
  const j = Math.min(n - 1, Math.floor(fz));
  const a = fx - i;
  const b = fz - j;
  const at = (di: number, dj: number) => t.vertexY(tx, tz, i + di, j + dj, n);
  const y00 = at(0, 0);
  const y11 = at(1, 1);
  // Triangles follow the mesh: diagonals alternate between neighboring cells.
  if ((i + j) % 2 === 0) {
    // Diagonal from (0, 0) to (1, 1).
    if (b >= a) return y00 + (at(0, 1) - y00) * b + (y11 - at(0, 1)) * a;
    return y00 + (at(1, 0) - y00) * a + (y11 - at(1, 0)) * b;
  }
  const y10 = at(1, 0);
  const y01 = at(0, 1);
  // Diagonal from (1, 0) to (0, 1).
  if (a + b <= 1) return y00 + (y10 - y00) * a + (y01 - y00) * b;
  return y11 + (y01 - y11) * (1 - a) + (y10 - y11) * (1 - b);
}

const tilesByReader = new WeakMap<SurfaceReader, SurfaceTiles>();

/** An uncached surface view of a reader (picking, single placements). */
export function surfaceOf(reader: SurfaceReader): SurfaceTiles {
  let t = tilesByReader.get(reader);
  if (!t) {
    t = new SurfaceTiles(reader);
    tilesByReader.set(reader, t);
  }
  return t;
}

/** Where a thing stands at a world point, straight from a map reader: the ground, or a bridge's deck. */
export function groundY(reader: SurfaceReader, px: number, pz: number): number {
  const deck = reader.road ? deckAt(reader as BridgeReader, px, pz) : null;
  return deck ?? surfaceY(surfaceOf(reader), px, pz);
}
