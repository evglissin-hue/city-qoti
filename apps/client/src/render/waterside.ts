import { PIECE_LINE } from '@qoti/art';
import { CHUNK_SIZE, Flags, MAP_SIZE, Water } from '@qoti/sim';
import { reedBed } from './banks';
import { bridgesIn, fordStones, type BridgeReader } from './bridges';
import { hash2 } from './coords';
import { homeDistance, mownAmount } from './ground';
import {
  bankAt,
  riverPoint,
  riverPointOf,
  softNoise,
  type BankLine,
  type River,
  type RiverStone,
} from './river';
import { surfaceOf, surfaceY, WATER_Y, type SurfaceReader, type SurfaceTiles } from './surface';

/**
 * What grows and lies at the water, and where: a pure function of the map (integer hashes and the
 * river's own shape, `river.ts`), so both players' laptops set the same stone and the same reed.
 *
 * A bank is read in strips. In the water: reeds and reedmace on their shelf of silt, flag iris at the
 * bed's edge, cress and lilies in the slack, crowfoot combed out over the riffles. At its edge:
 * forget-me-not and kingcups, worn stones, shingle and a stranded log on the shoals, the turf's ragged
 * lip and its roots over a cut bank. Over it: long grass hanging, loosestrife, meadowsweet, willowherb,
 * ferns where a bank is shaded or steep. Each kind of flower keeps to drifts of its own, some tiles
 * long with bare bank between them, so a reach has a character and the next one has another.
 *
 * Nothing stands on a road, under a building or by decor, and where the town comes down to the river
 * (its bank is pitched with stone) only what lives in the water stays, and little of that.
 */

const N = MAP_SIZE;

/** A sort of piece: the kit and its parameters, how many it comes in, and how far off it is drawn. */
export interface WatersideSort {
  id: string;
  kit: string;
  params?: Readonly<Record<string, number>>;
  /** Different ones of it (seeds). */
  seeds: number;
  /** How far it is drawn (tiles from the eye, at Medium): small things, plants, or as long as the river is. */
  reach: 'small' | 'plant' | 'stone';
  /** Left out on Low. */
  fine?: boolean;
  /** Dies back under the ice: not there in winter. */
  tender?: boolean;
}

export const WATERSIDE_SORTS: readonly WatersideSort[] = [
  { id: 'bank-fern', kit: 'bank-fern', seeds: 2, reach: 'small' },
  { id: 'bank-grass', kit: 'bank-grass', seeds: 4, reach: 'small' },
  { id: 'bank-turf', kit: 'bank-turf', seeds: 3, reach: 'small' },
  { id: 'cress', kit: 'cress-raft', seeds: 2, reach: 'small', fine: true, tender: true },
  { id: 'crowfoot', kit: 'water-crowfoot', seeds: 3, reach: 'plant', tender: true },
  { id: 'drift-log', kit: 'drift-log', seeds: 2, reach: 'stone' },
  { id: 'flag-iris', kit: 'flag-iris', seeds: 3, reach: 'plant' },
  { id: 'forget-me-not', kit: 'edge-flowers', seeds: 2, reach: 'small', fine: true },
  { id: 'kingcup', kit: 'edge-flowers', params: { kind: 1 }, seeds: 2, reach: 'small', fine: true },
  { id: 'lily', kit: 'lily-raft', seeds: 4, reach: 'plant', tender: true },
  { id: 'loosestrife', kit: 'bank-spires', seeds: 6, reach: 'plant' },
  { id: 'meadowsweet', kit: 'meadowsweet', seeds: 3, reach: 'plant' },
  { id: 'mooring-piles', kit: 'mooring-piles', seeds: 2, reach: 'stone' },
  { id: 'reed', kit: 'reed-stand', seeds: 4, reach: 'plant' },
  { id: 'reedmace', kit: 'reedmace', seeds: 3, reach: 'plant' },
  { id: 'river-stone', kit: 'river-stone', seeds: 6, reach: 'stone' },
  { id: 'shingle', kit: 'shingle', seeds: 3, reach: 'small', fine: true },
  { id: 'step-stone', kit: 'river-stone', params: { flat: 1 }, seeds: 3, reach: 'stone' },
  { id: 'turf-lip', kit: 'turf-lip', seeds: 3, reach: 'plant' },
  { id: 'willowherb', kit: 'bank-spires', params: { kind: 1 }, seeds: 5, reach: 'plant' },
];

const SORT_INDEX = new Map(WATERSIDE_SORTS.map((s, i) => [s.id, i]));

/** One piece set in the valley: its sort (an index), which one of it, where, which way, how big. */
export interface WatersidePiece {
  sort: number;
  seed: number;
  x: number;
  y: number;
  z: number;
  /** The way the piece's own +z looks (a unit vector on the ground); +x is a quarter turn from it. */
  fx: number;
  fz: number;
  /** Its size along its own axes. */
  sx: number;
  sy: number;
  sz: number;
  /** How far it drops for each tile along its own +z (the lie of the bank it stands on). */
  fall: number;
}

/** The layers of the map the placement reads. */
export interface WatersideMap {
  water: ArrayLike<number>;
  tree: ArrayLike<number>;
  road: ArrayLike<number>;
  occupant: ArrayLike<number>;
  /** The sim's flags, for the crossings the river has laid itself (`Flags.ford`); without them there are none. */
  flags?: ArrayLike<number>;
}

const inMap = (x: number, z: number): boolean => x >= 0 && z >= 0 && x < N && z < N;

function ramp(a: number, b: number, v: number): number {
  const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a);
  return t * t * (3 - 2 * t);
}

/** Pieces of one chunk, collected. */
class Bed {
  readonly out: WatersidePiece[] = [];

  constructor(
    private readonly tiles: SurfaceTiles,
    private readonly x0: number,
    private readonly z0: number,
  ) {}

  /** Whether a point is this chunk's to fill. */
  owns(x: number, z: number): boolean {
    return x >= this.x0 && z >= this.z0 && x < this.x0 + CHUNK_SIZE && z < this.z0 + CHUNK_SIZE;
  }

  ground(x: number, z: number): number {
    return surfaceY(this.tiles, x, z);
  }

  /**
   * Sets a piece facing (fx, fz), `size` a number or its size along its own three axes. Where `y` is
   * left out it stands on the ground.
   */
  put(
    id: string,
    pick: number,
    x: number,
    z: number,
    fx: number,
    fz: number,
    size: number | readonly [number, number, number],
    y?: number,
    fall = 0,
  ): void {
    if (!this.owns(x, z)) return;
    const sort = SORT_INDEX.get(id)!;
    const len = Math.sqrt(fx * fx + fz * fz) || 1;
    const [sx, sy, sz] = typeof size === 'number' ? [size, size, size] : size;
    this.out.push({
      sort,
      seed: Math.min(WATERSIDE_SORTS[sort]!.seeds - 1, Math.floor(pick * WATERSIDE_SORTS[sort]!.seeds)),
      x,
      // (Shingle lies half sunk.)
      y: y ?? this.ground(x, z) - (id === 'shingle' ? PIECE_LINE.shingle * sy : 0.008),
      z,
      fx: fx / len,
      fz: fz / len,
      sx,
      sy,
      sz,
      fall,
    });
  }

  /** How far the ground drops for each tile toward (fx, fz) (a unit vector), about a point. */
  fall(x: number, z: number, fx: number, fz: number): number {
    if (!this.owns(x, z)) return 0;
    const r = 0.14;
    return (this.ground(x - fx * r, z - fz * r) - this.ground(x + fx * r, z + fz * r)) / (2 * r);
  }
}

/** How tall the kit's stone is, and its stepping stone (packages/art kits/waterside.ts). */
export const STONE_TALL = PIECE_LINE.stone + 0.55;
export const STEP_TALL = PIECE_LINE.stone + 0.31;

/** The sorts that lie along the ground they stand on, however steep. */
const LIES = new Set(['bank-grass', 'bank-turf', 'shingle']);

/** A drift of one flower along a bank: 0 in the bare stretches, rising from its thin ends to 1 in its middle. */
const drift = (s: number, bank: number, scale: number, salt: number, from: number, wide = 0.14): number =>
  ramp(from, from + wide, softNoise(s, bank * 53 + 0.5, scale, salt));

/** Whether a tree stands within two tiles of a tile (its shade is a fern's). */
function shaded(tree: ArrayLike<number>, x: number, z: number): boolean {
  for (let dz = -2; dz <= 2; dz++)
    for (let dx = -2; dx <= 2; dx++) if (inMap(x + dx, z + dz) && tree[(z + dz) * N + x + dx]) return true;
  return false;
}

/** The pieces of one chunk of the valley. `busy` holds the tiles with decor on or beside them. */
export function watersidePieces(
  tiles: SurfaceTiles,
  map: WatersideMap,
  busy: ReadonlySet<number>,
  cx: number,
  cz: number,
): WatersidePiece[] {
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  let wet = false;
  for (let z = Math.max(0, z0 - 2); z < Math.min(N, z0 + CHUNK_SIZE + 2) && !wet; z++)
    for (let x = Math.max(0, x0 - 2); x < Math.min(N, x0 + CHUNK_SIZE + 2) && !wet; x++)
      wet = map.water[z * N + x]! > 0;
  if (!wet) return [];
  tiles.cache(x0 - 3, z0 - 3, x0 + CHUNK_SIZE + 2, z0 + CHUNK_SIZE + 2);
  const bed = new Bed(tiles, x0, z0);
  const R = tiles.river();
  if (R) alongRiver(bed, R, map, busy, x0, z0);
  stillWater(bed, tiles, map, busy, x0, z0);
  tiles.uncache();
  return bed.out;
}

/** Everything along the river's two banks, row by row of its course, and what stands in the stream. */
function alongRiver(
  bed: Bed,
  R: River,
  map: WatersideMap,
  busy: ReadonlySet<number>,
  x0: number,
  z0: number,
): void {
  const from = R.ns ? z0 : x0;
  const c0 = R.ns ? x0 : z0;
  const tile = (a: number, c: number): number => (R.ns ? a * N + c : c * N + a);
  const p = riverPointOf();
  for (let r = Math.max(0, from); r < Math.min(N, from + CHUNK_SIZE); r++) {
    if (R.hi[r]! < c0 - 2 || R.lo[r]! > c0 + CHUNK_SIZE + 1) continue;
    // A bridge: nothing grows in its row.
    let crossed = false;
    for (let c = R.lo[r]!; c <= R.hi[r]!; c++) if (map.road[tile(r, c)]) crossed = true;
    if (crossed) continue;
    for (const side of [0, 1] as const) {
      const land = side === 0 ? R.lo[r]! - 1 : R.hi[r]! + 1;
      if (land < 0 || land >= N) continue;
      const i = tile(r, land);
      const [lx, lz] = R.ns ? [land, r] : [r, land];
      const taken = map.road[i]! > 0 || map.occupant[i]! > 0 || map.water[i]! > 0;
      const town = ramp(0.2, 0.6, mownAmount(homeDistance(map.occupant, lx, lz)));
      alongBank(bed, R, r, side, {
        taken: taken || busy.has(i),
        town,
        shade: shaded(map.tree, lx, lz),
      });
    }
    midstream(bed, R, r, p);
  }
  // (Where a bridge was built the stones under it are out of its way.)
  const bare = R.stones.filter((s) => !map.road[Math.floor(s.z) * N + Math.floor(s.x)]);
  for (const s of [...bare, ...crossings(map, x0, z0)]) {
    if (!bed.owns(s.x, s.z)) continue;
    const h = (n: number): number => hash2(Math.floor(s.x * 16), Math.floor(s.z * 16), n);
    // Its foot is in the bed and its top where the river's plan has it, whatever the depth.
    const foot = Math.min(bed.ground(s.x, s.z), WATER_Y - 0.05) - 0.05;
    const tall = (WATER_Y + s.up - foot) / (s.step ? STEP_TALL : STONE_TALL);
    const turn = h(701) * Math.PI * 2;
    bed.put(
      s.step ? 'step-stone' : 'river-stone',
      h(700),
      s.x,
      s.z,
      Math.sin(turn),
      Math.cos(turn),
      [s.r, tall, s.r],
      foot,
    );
  }
  for (const e of R.eyots) {
    if (e.a < from - 4 || e.a > from + CHUNK_SIZE + 4) continue;
    island(bed, R, e);
  }
}

/** The stones of every crossing the river has laid across a chunk. */
function crossings(map: WatersideMap, x0: number, z0: number): RiverStone[] {
  const { flags } = map;
  if (!flags) return [];
  const at = (x: number, z: number): number => z * N + x;
  const reader: BridgeReader = {
    road: (x, z) => map.road[at(x, z)]!,
    water: (x, z) => map.water[at(x, z)]!,
    height: () => 0,
    ford: (x, z) => (flags[at(x, z)]! & Flags.ford) !== 0,
  };
  return bridgesIn(reader, x0, z0, x0 + CHUNK_SIZE - 1, z0 + CHUNK_SIZE - 1)
    .filter((b) => b.ford)
    .flatMap(fordStones);
}

/** What a stretch of bank is given over to besides the river. */
interface Bankside {
  taken: boolean;
  /** 0 out in the country, 1 where the town's stone comes down to the water. */
  town: number;
  shade: boolean;
}

/** One row of one bank, all its strips. */
function alongBank(bed: Bed, R: River, r: number, side: 0 | 1, by: Bankside): void {
  const h = (n: number): number => hash2(r * 2 + side, n, 640);
  const toward = side === 0 ? 1 : -1;
  const wild = 1 - by.town;
  /** The point `d` tiles up the bank from the waterline at `a` (below 0 out in the water). */
  const at = (b: BankLine, a: number, d: number): [number, number] => {
    // Square to the bank, not to the row.
    const k = 1 / Math.sqrt(1 + b.lean * b.lean);
    const c = b.c - toward * d * k;
    const along = Math.min(r + 0.999, Math.max(r, a + b.lean * toward * d * k));
    return R.ns ? [c, along] : [along, c];
  };
  /** Set a piece facing the water, its own +z out over it, turned by a little. */
  const set = (
    id: string,
    n: number,
    b: BankLine,
    a: number,
    d: number,
    size: number | readonly [number, number, number],
    y?: number,
    turn = 0.5,
  ): void => {
    const [x, z] = at(b, a, d);
    const w = (h(n + 1) - 0.5) * turn * 2;
    // Toward the water, square to the bank.
    const nc = toward;
    const na = -b.lean * toward;
    const [fx, fz] = R.ns ? [nc + na * w, na - nc * w] : [na + nc * w, nc - na * w];
    const k = 1 / Math.sqrt(fx * fx + fz * fz);
    bed.put(id, h(n), x, z, fx, fz, size, y, LIES.has(id) ? bed.fall(x, z, fx * k, fz * k) : 0);
  };

  const mid = bankAt(R, r + 0.5, side);
  const rise = by.taken ? 0 : bed.ground(...at(mid, r + 0.5, 0.45)) - WATER_Y;

  if (!by.taken && wild > 0.5) {
    // The turf's lip over a bank the river has cut, a tile of it a row, its roots down the face.
    if (mid.cut > 0.45 && rise > 0.26) {
      const d = 0.15 + 0.03 * rise;
      const tall = Math.min(1.1, rise / 0.5);
      const y = bed.ground(...at(mid, r + 0.5, d + 0.1)) + 0.004 - PIECE_LINE.lip * tall;
      set('turf-lip', 10, mid, r + 0.5, d, [1.12, tall, 1.1], y, 0.06);
    }
    // Long grass all along, thin on a shoal, in bare stretches here and there.
    for (let k = 0; k < 4; k++) {
      const a = r + (k + 0.15 + h(20 + k) * 0.7) / 4;
      const b = bankAt(R, a, side);
      const thick = 0.3 + 0.9 * drift(b.s, side, 2.6, 611, 0.22) - b.shoal * 0.85;
      if (h(24 + k) > thick * wild) continue;
      const d = b.cut > 0.45 ? 0.2 + h(28 + k) * 0.12 : 0.02 + h(28 + k) * h(32 + k) * 0.26 + b.shoal * 0.25;
      set('bank-grass', 36 + k * 2, b, a, d, 0.75 + h(44 + k) * 0.6);
    }
    // The meadow's own turf down the bank to the long grass: its carpet ends at the river's tiles, and
    // lies too flat for a bank that rounds over before them.
    const shore = Math.max(
      Math.abs(mid.c - (side === 0 ? R.lo[r]! : R.hi[r]! + 1)) + 0.15,
      Math.abs(mid.top - mid.c),
    );
    for (let k = 0; k < 10; k++) {
      const a = r + ((k & 1) + 0.12 + h(300 + k) * 0.76) / 2;
      const b = bankAt(R, a, side);
      const d = 0.16 + (k >> 1) * 0.25 + (h(310 + k) - 0.5) * 0.12;
      if (d > shore || (b.cut > 0.45 && d < 0.3)) continue;
      const [x, z] = at(b, a, d);
      if (!bed.owns(x, z)) continue;
      const up = bed.ground(x, z) - WATER_Y;
      if (up < 0.07 || (b.shoal > 0.2 && up < 0.19)) continue;
      set('bank-turf', 320 + k * 2, b, a, d, 0.85 + h(340 + k) * 0.35, undefined, 0.8);
    }
    // The flowers, each in its own drifts.
    for (let k = 0; k < 4; k++) {
      const a = r + (k + 0.1 + h(50 + k) * 0.8) / 4;
      const b = bankAt(R, a, side);
      const roll = h(54 + k) / Math.max(0.2, wild);
      const loose = drift(b.s, side, 4.6, 621, 0.5, 0.3) * (1 - b.shoal);
      const sweet = drift(b.s, side, 5.4, 622, 0.5, 0.28) * (1 - b.shoal * 0.6);
      const herb = drift(b.s, side, 4.2, 623, 0.44, 0.3) * Math.max(b.shoal, b.cut * 0.6);
      const n = 60 + k * 6;
      if (roll < loose * 0.8) set('loosestrife', n, b, a, 0.06 + h(n + 2) * 0.18, 0.8 + h(n + 3) * 0.45);
      else if (roll < herb * 0.7) set('willowherb', n, b, a, 0.34 + h(n + 2) * 0.26, 0.85 + h(n + 3) * 0.45);
      if (h(n + 4) < sweet * 0.62 * wild)
        set('meadowsweet', n + 2, b, a, 0.26 + h(n + 5) * 0.28, 0.85 + h(n + 1) * 0.45);
    }
    // Low flowers right at the edge.
    for (let k = 0; k < 3; k++) {
      const a = r + (k + h(90 + k)) / 3;
      const b = bankAt(R, a, side);
      if (b.cut > 0.5) continue;
      const blue = drift(b.s, side, 3.7, 624, 0.54);
      const gold = drift(b.s, side, 3.9, 625, 0.62);
      if (h(93 + k) < blue * 0.75 * wild)
        set('forget-me-not', 96 + k * 2, b, a, -0.01 + h(102 + k) * 0.09, 0.85 + h(105 + k) * 0.5);
      else if (h(93 + k) < gold * 0.8 * wild)
        set('kingcup', 96 + k * 2, b, a, h(102 + k) * 0.1, 0.9 + h(105 + k) * 0.5);
    }
    // Ferns on a steep bank's face and in the shade of trees.
    const fern = (mid.cut > 0.5 && rise > 0.26 ? 0.5 : 0) + (by.shade ? 0.5 : 0);
    for (let k = 0; k < 2; k++) {
      if (h(110 + k) > fern) continue;
      const a = r + (k + h(112 + k)) / 2;
      const b = bankAt(R, a, side);
      set(
        'bank-fern',
        114 + k * 2,
        b,
        a,
        b.cut > 0.5 ? 0.09 + h(118 + k) * 0.05 : 0.1 + h(118 + k) * 0.3,
        0.8 + h(120 + k) * 0.6,
      );
    }
    // Shingle where a shoal comes up out of the water, a log left on some of them.
    if (mid.shoal > 0.35)
      for (let k = 0; k < 4; k++) {
        if (h(130 + k) > mid.shoal * 1.1) continue;
        const a = r + (k + h(134 + k)) / 4;
        const b = bankAt(R, a, side);
        set('shingle', 138 + k * 2, b, a, -0.14 + h(146 + k) * 0.48, 0.8 + h(150 + k) * 0.7, undefined, 3);
      }
    const peak = R.shoal[side];
    if (peak[r + 2]! > 0.75 && peak[r + 2]! >= peak[r + 1]! && peak[r + 2]! > peak[r + 3]! && h(155) < 0.4) {
      const b = bankAt(R, r + 0.5, side);
      const d = 0.16 + 0.12 * h(158);
      const size = 0.85 + 0.35 * h(159);
      set(
        'drift-log',
        156,
        b,
        r + 0.5,
        d,
        size,
        bed.ground(...at(b, r + 0.5, d)) - PIECE_LINE.log * size,
        0.5,
      );
    }
  }

  // Old mooring piles where the town comes down to a bank with some water under it.
  if (by.town > 0.05 && mid.shoal < 0.4 && mid.riffle < 0.3 && h(160) < 0.09) {
    const size = 0.9 + 0.35 * h(161);
    set(
      'mooring-piles',
      162,
      mid,
      r + 0.5,
      -0.3 - 0.12 * h(164),
      size,
      WATER_Y - PIECE_LINE.piles * size,
      0.3,
    );
  }

  // In the water. The town leaves the reeds alone, but thins them.
  const keep = by.taken ? 0.35 : 1 - 0.6 * by.town;
  if (mid.reed > 0.25) {
    // One bed is one kind of reed, its ends and its front trimmed with iris.
    const mace = hash2(Math.floor(mid.s / 9), side, 661) < 0.32;
    for (let k = 0; k < 7; k++) {
      if (h(170 + k) > mid.reed * 1.15 * keep) continue;
      const a = r + (k + h(177 + k)) / 7;
      const b = bankAt(R, a, side);
      const d = 0.03 - (((k * 3) % 7) / 7) * 0.5 - h(184 + k) * 0.08;
      if (b.riffle > 0.5 || (d < -0.12 && b.reed < 0.5)) continue;
      const [x, z] = at(b, a, d);
      const y = bed.ground(x, z);
      if (y < WATER_Y - 0.2) continue;
      set(
        mace && h(191 + k) < 0.85 ? 'reedmace' : 'reed',
        198 + k * 2,
        b,
        a,
        d,
        0.82 + h(212 + k) * 0.4,
        y - 0.01,
        3,
      );
    }
  }
  for (let k = 0; k < 2; k++) {
    const a = r + (k + h(220 + k)) / 2;
    const b = bankAt(R, a, side);
    if (b.cut > 0.5 || b.riffle > 0.5) continue;
    // Iris at the thin ends of a bed, and in small stands of its own.
    const end = ramp(0.08, 0.3, b.reed) * (1 - ramp(0.55, 0.85, b.reed));
    const own = drift(b.s, side, 3.3, 626, 0.66);
    if (h(222 + k) < Math.max(end * 0.8, own * 0.8) * keep)
      set('flag-iris', 224 + k * 2, b, a, 0.03 - h(228 + k) * 0.16, 0.85 + h(230 + k) * 0.45, undefined, 3);
    // Cress in the slack along the edge.
    const green = drift(b.s, side, 3.1, 627, 0.55) * (1 - b.shoal * 0.5) * (1 - b.riffle);
    if (h(232 + k) < green * 0.8 * keep) {
      const d = -0.12 - h(234 + k) * 0.16;
      const [x, z] = at(b, a, d);
      if (bed.ground(x, z) < WATER_Y - 0.012)
        set('cress', 236 + k * 2, b, a, d, 0.8 + h(240 + k) * 0.5, WATER_Y + 0.003, 0.3);
    }
  }
}

/** Out in the stream: crowfoot over the riffles, lilies where a pool lies slack. */
function midstream(bed: Bed, R: River, r: number, p: ReturnType<typeof riverPointOf>): void {
  const h = (n: number): number => hash2(r, n, 650);
  const lo = bankAt(R, r + 0.5, 0);
  const hi = bankAt(R, r + 0.5, 1);
  const w = hi.c - lo.c;
  for (let k = 0; k < 5; k++) {
    const a = r + h(10 + k);
    const q = 0.1 + 0.8 * h(20 + k);
    const c = lo.c + w * q;
    const [x, z] = R.ns ? [c, a] : [a, c];
    if (!bed.owns(x, z)) continue;
    riverPoint(R, x, z, p);
    const depth = WATER_Y - bed.ground(x, z);
    // +z is the piece's side, so it faces a quarter turn off the current: its own +x runs downstream.
    const [fx, fz] = [-p.dz, p.dx];
    const weed = drift(p.s, 7, 4.4, 628, 0.42) * Math.max(ramp(0.15, 0.5, p.riffle), 0.35 * (1 - p.slack));
    if (depth > 0.04 && depth < 0.34 && h(30 + k) < weed * 0.8) {
      bed.put('crowfoot', h(40 + k), x, z, fx, fz, 0.8 + h(50 + k) * 0.6, WATER_Y + 0.002);
      continue;
    }
    const pads =
      drift(p.s, p.side, 6.2, 629, 0.5) * ramp(0.02, 0.3, p.slack) * (1 - ramp(0.1, 0.3, p.riffle));
    if (depth > 0.1 && h(60 + k) < pads * 0.95)
      bed.put(
        'lily',
        h(70 + k),
        x,
        z,
        h(80 + k) - 0.5,
        h(90 + k) - 0.5,
        0.85 + h(100 + k) * 0.7,
        WATER_Y + 0.002,
      );
  }
}

/** An island: shingle about its foot, a stranded log at its head, grass and flowers on its back. */
function island(bed: Bed, R: River, e: River['eyots'][number]): void {
  const h = (n: number): number => hash2(Math.floor(e.a * 8), n, 655);
  const at = (da: number, dc: number): [number, number] => {
    const a = e.a + da * e.la;
    const i = Math.min(N - 1, Math.max(0, Math.floor(a))) + 2;
    const c = R.mid[i]! + e.c + dc * e.lc;
    return R.ns ? [c, a] : [a, c];
  };
  const put = (id: string, n: number, x: number, z: number, size: number): void =>
    bed.put(id, h(n), x, z, h(n + 1) - 0.5, h(n + 2) - 0.5, size);
  for (let k = 0; k < 16; k++) {
    const t = (k + h(10 + k)) / 16;
    const da = -0.86 + 1.72 * t;
    const room = Math.sqrt(1 - da * da);
    const [x, z] = at(da, (h(30 + k) * 2 - 1) * room * 0.8);
    if (bed.ground(x, z) > WATER_Y - 0.05) put('shingle', 50 + k * 3, x, z, 0.8 + h(100 + k) * 0.7);
  }
  for (let k = 0; k < 9; k++) {
    const [x, z] = at((h(120 + k) - 0.42) * 0.95, (h(130 + k) - 0.5) * 0.9);
    if (bed.ground(x, z) < WATER_Y + 0.04) continue;
    put(
      k < 6 ? 'bank-grass' : h(140) < 0.5 ? 'willowherb' : 'loosestrife',
      150 + k * 3,
      x,
      z,
      0.8 + h(180 + k) * 0.4,
    );
  }
  if (h(190) < 0.6) {
    const [x, z] = at(-0.5, 0.1);
    const lie = 0.35 + h(191) * 0.5;
    const [fx, fz] = R.ns ? [1, lie] : [lie, 1];
    const size = 0.8 + 0.3 * h(193);
    bed.put('drift-log', h(192), x, z, fx, fz, size, bed.ground(x, z) - PIECE_LINE.log * size);
  }
}

/** How deep a wading bird goes in (tiles under the surface). */
const WADE = 0.07;

/** Where a wading bird's feet are at a point of the river: on a stone, on the bed where it is shallow, else as deep as it goes. */
export function wadeY(reader: SurfaceReader, x: number, z: number): number {
  const tiles = surfaceOf(reader);
  let y = Math.max(WATER_Y - WADE, surfaceY(tiles, x, z));
  for (const s of tiles.river()?.stones ?? []) {
    const d2 = (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z);
    if (d2 < s.r * s.r * 0.5) y = Math.max(y, WATER_Y + s.up * (1 - d2 / (s.r * s.r)));
  }
  return y;
}

/**
 * A wading bird's place by a river tile: a stone it likes, if one stands near, else the shallows between
 * the tile's middle and its bank, which lies toward (bx, bz).
 */
export function wadingSpot(
  reader: SurfaceReader,
  x: number,
  z: number,
  bx: number,
  bz: number,
): [number, number] {
  const mx = x + 0.5;
  const mz = z + 0.5;
  // (A map with no heights to it, in a test, has no bed to look for.)
  const tiles = (reader as Partial<SurfaceReader>).height ? surfaceOf(reader) : null;
  const R = tiles?.river();
  if (!tiles || !R) return [mx + bx * 0.2, mz + bz * 0.2];
  let best: [number, number] | null = null;
  let near = 2.2 * 2.2;
  for (const s of R.stones) {
    const d2 = (s.x - mx) * (s.x - mx) + (s.z - mz) * (s.z - mz);
    if (s.step || s.r < 0.2 || d2 > near) continue;
    near = d2;
    best = [s.x, s.z];
  }
  if (best) return best;
  // Where the bed lies nearest to wading depth on the way to the bank.
  let off = Infinity;
  for (let t = -0.5; t <= 1.3; t += 0.06) {
    const [px, pz] = [mx + bx * t, mz + bz * t];
    const d = Math.abs(WATER_Y - surfaceY(tiles, px, pz) - WADE * 0.8);
    if (d >= off) continue;
    off = d;
    best = [px, pz];
  }
  return best!;
}

/** How much water a duck needs under it, and how wide it keeps of a stone (tiles). */
const AFLOAT = 0.05;
const BERTH = 0.1;
/** The farthest it paddles from the middle of its water, and the step its room is felt out in. */
const PADDLE = 1.5;
const FEEL = 0.15;
const ROUND: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Room for a duck about a water tile: the middle of the open water there, and how far it may paddle from
 * it along x and along z (tiles). Null where a shoal, an island, a stone or a bridge leaves it none.
 */
export function swimRoom(
  tiles: SurfaceTiles,
  x: number,
  z: number,
): { x: number; z: number; rx: number; rz: number } | null {
  let cx = x + 0.5;
  let cz = z + 0.5;
  const near = (tiles.river()?.stones ?? []).filter(
    (s) => Math.abs(s.x - cx) < 2 * PADDLE + 1 && Math.abs(s.z - cz) < 2 * PADDLE + 1,
  );
  const open = (px: number, pz: number): boolean =>
    surfaceY(tiles, px, pz) < WATER_Y - AFLOAT &&
    !tiles.road(Math.floor(px), Math.floor(pz)) &&
    near.every((s) => {
      const r = s.r + BERTH;
      return (s.x - px) * (s.x - px) + (s.z - pz) * (s.z - pz) > r * r;
    });
  if (!open(cx, cz)) return null;
  const reach = (dx: number, dz: number): number => {
    let t = 0;
    while (t < PADDLE && open(cx + dx * (t + FEEL), cz + dz * (t + FEEL))) t += FEEL;
    return t;
  };
  const [west, east] = [reach(-1, 0), reach(1, 0)];
  cx += (east - west) / 2;
  let rx = (west + east) / 2;
  const [north, south] = [reach(0, -1), reach(0, 1)];
  cz += (south - north) / 2;
  let rz = (north + south) / 2;
  // Whether a stone keeps clear of the box about the middle.
  const clear = (s: { x: number; z: number; r: number }): boolean => {
    const dx = Math.max(0, Math.abs(s.x - cx) - rx);
    const dz = Math.max(0, Math.abs(s.z - cz) - rz);
    const r = s.r + BERTH;
    return dx * dx + dz * dz > r * r;
  };
  // It goes round and round in this box, so the box is drawn in until all of it is open water.
  for (let k = 0; k < 8 && rx > 0.15 && rz > 0.15; k++) {
    if (near.every(clear) && ROUND.every(([i, j]) => open(cx + i * rx, cz + j * rz)))
      return { x: cx, z: cz, rx, rz };
    rx *= 0.8;
    rz *= 0.8;
  }
  return null;
}

const SIDES: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * How far from a point (tiles, toward the water at (dx, dz)) the ground meets the water, or null
 * where it does not within a tile and a half (a cliff, a quay).
 */
export function waterline(
  tiles: SurfaceTiles,
  px: number,
  pz: number,
  dx: number,
  dz: number,
): number | null {
  let prev = surfaceY(tiles, px, pz);
  if (prev <= WATER_Y) return null;
  for (let step = 1; step <= 15; step++) {
    const t = step / 10;
    const y = surfaceY(tiles, px + dx * t, pz + dz * t);
    if (y <= WATER_Y) return t - 0.1 * ((WATER_Y - y) / Math.max(1e-4, prev - y));
    prev = y;
  }
  return null;
}

/** Ponds: a reed bed along one side, flowers and long grass round the rest, lilies out on the water. */
function stillWater(
  bed: Bed,
  tiles: SurfaceTiles,
  map: WatersideMap,
  busy: ReadonlySet<number>,
  x0: number,
  z0: number,
): void {
  const still = (x: number, z: number): boolean => {
    if (!inMap(x, z)) return false;
    const w = map.water[z * N + x]!;
    return w === Water.pond || w === Water.canal || (w > 0 && tiles.kind(x, z) === 2);
  };
  for (let z = Math.max(0, z0 - 1); z < Math.min(N, z0 + CHUNK_SIZE + 1); z++)
    for (let x = Math.max(0, x0 - 1); x < Math.min(N, x0 + CHUNK_SIZE + 1); x++) {
      const i = z * N + x;
      const h = (n: number): number => hash2(x, z, n + 800);
      if (still(x, z)) {
        if (map.road[i] || map.occupant[i]) continue;
        // Lilies crowd in families, never at the far side of the pond from each other by chance.
        const pads = softNoise(x, z, 2.6, 631);
        for (let k = 0; k < 2; k++) {
          if (h(1 + k) > ramp(0.3, 0.55, pads) * 0.9) continue;
          const px = x + 0.12 + h(4 + k) * 0.76;
          const pz = z + 0.12 + h(7 + k) * 0.76;
          if (bed.ground(px, pz) > WATER_Y - 0.09) continue;
          bed.put(
            'lily',
            h(10 + k),
            px,
            pz,
            h(13 + k) - 0.5,
            h(16 + k) - 0.5,
            0.95 + h(19 + k) * 0.7,
            WATER_Y + 0.002,
          );
        }
        continue;
      }
      if (map.water[i] || map.road[i] || map.occupant[i] || busy.has(i)) continue;
      const wild = 1 - ramp(0.2, 0.6, mownAmount(homeDistance(map.occupant, x, z))) * 0.55;
      const reeds = reedBed(map.water, x, z);
      for (const [dx, dz] of SIDES) {
        if (!still(x + dx, z + dz)) continue;
        const spots = 4;
        for (let k = 0; k < spots; k++) {
          const n = 40 + (dx + 1) * 90 + (dz + 1) * 30 + k * 7;
          const along = (k + 0.15 + 0.7 * h(n)) / spots - 0.5;
          const sx = x + 0.5 + dz * along;
          const sz = z + 0.5 + dx * along;
          const line = waterline(tiles, sx, sz, dx, dz);
          if (line === null) continue;
          const at = (d: number): [number, number] => [sx + dx * (line - d), sz + dz * (line - d)];
          const put = (id: string, m: number, d: number, size: number, y?: number): void => {
            const [px, pz] = at(d);
            const w = h(n + m + 1) - 0.5;
            const fall = LIES.has(id) ? bed.fall(px, pz, dx, dz) : 0;
            bed.put(id, h(n + m), px, pz, dx - dz * w, dz + dx * w, size, y, fall);
          };
          for (let j = 0; j < 2; j++) {
            const d = 0.17 + j * 0.27 + h(n + 33 + j) * 0.08;
            if (d < line + 0.1) put('bank-turf', 35 + j * 2, d, 0.85 + h(n + 39 + j) * 0.35);
          }
          if (reeds) {
            const mace = hash2(x >> 3, z >> 3, 662) < 0.4;
            for (let j = 0; j < 2; j++) {
              const d = 0.05 - j * 0.2 - h(n + 11 + j) * 0.12;
              const y = bed.ground(...at(d));
              if (y > WATER_Y - 0.2)
                put(mace ? 'reedmace' : 'reed', 13 + j * 2, d, 0.8 + h(n + 17 + j) * 0.35, y - 0.01);
            }
            if (k === 0 && h(n + 19) < 0.6) put('flag-iris', 20, 0.02, 0.9 + h(n + 22) * 0.35);
          }
          if (h(n + 23) < 0.62 * wild) put('bank-grass', 24, 0.03 + h(n + 26) * 0.12, 0.7 + h(n + 27) * 0.5);
          const [px, pz] = at(0.1);
          const kind = softNoise(px, pz, 2.1, 632);
          if (h(n + 28) < 0.55 * wild) {
            if (kind > 0.66) put('forget-me-not', 29, 0.03 + h(n + 31) * 0.06, 0.9 + h(n + 32) * 0.4);
            else if (kind < 0.3) put('loosestrife', 29, 0.1 + h(n + 31) * 0.14, 0.75 + h(n + 32) * 0.35);
            else if (kind < 0.4) put('kingcup', 29, 0.03 + h(n + 31) * 0.06, 0.9 + h(n + 32) * 0.4);
          }
        }
      }
    }
}
