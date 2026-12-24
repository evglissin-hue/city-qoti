import { MAP_SIZE, Water } from '@qoti/sim';
import { hash2 } from './coords';

/**
 * The river's shape, from the map's water tiles alone. The sim's river is a run of tiles, three wide
 * (six in some valleys) and nearly straight; drawn tile by tile it is a canal. Here the same run gets
 * what a river has: a course that swings from side to side inside its tiles, a deep run under the
 * outside of every bend and a gravel shoal on the inside that shelves up out of the water, a riffle
 * where the current crosses over from one bank to the other, a pool below it, and now and then a
 * wide place with an island in it.
 *
 * Everything is a pure function of the water layer (integer hashes, + - * / and square roots), so both
 * players' laptops draw one river. Three things always hold, whatever the map (`river.test.ts`):
 * - the ground within `DRY` of a land tile's middle is dry, so nothing that stands on a bank stands in
 *   the water;
 * - a land tile's middle is exactly at its level;
 * - where water shows, the tile under it is a water tile, so a click on the water picks water.
 *
 * The sim's river can move (a bite of a bank, a shoal, an island: the valley's turn, docs/spec/23, 7). What
 * makes it this river and no other, where it bends and breaks and what stands in it, is worked out from the
 * course the valley began with (`riverBed`), so it moves only where it moved and is itself everywhere else.
 *
 * The river is kept row by row: a row is one step along the valley's flow axis (`ns`: z, else x), and
 * a bank is where it lies across the row. Values between rows run on a quadratic B-spline, so every
 * line is smooth. A map whose water is not one run a row (a test's ring, a lake) has no `River`;
 * `surface.ts` then draws its shore from a softened mask of the tiles, as it draws ponds.
 */

const N = MAP_SIZE;
/** Rows kept past both ends for the spline. */
const PAD = 2;
const ROWS = N + PAD * 2;

/** The water's surface (world units), and how far from a land tile's middle the ground is surely dry. */
export const WATER_Y = -0.06;
export const DRY = 0.42;
/** The waterline's clearance from a land tile's middle, and the bank's full height from it. */
const CLEAR = 0.5;
const CROWN = 0.09;
/** The bed's depth under the surface in a plain run, what a pool adds and what a riffle takes. */
const RUN = 0.34;
const POOL = 0.24;
const RIFFLE = 0.24;
/** The fewest rows a run of water needs to be a river. */
const MIN_ROWS = 12;
/** How fast the course may shift across from one row to the next (tiles). */
const MAX_SHIFT = 2;

export interface RiverReader {
  water(x: number, z: number): number;
  /** Counts changes to the map, for a reader whose river may move under it (the Mirror); else it never does. */
  readonly layerRevision?: number;
  /** Where the river has moved since the valley began: a tile, and what its water was then. */
  readonly riverBed?: readonly (readonly [tile: number, water: number])[];
}

/** A stone standing in the river: its middle, its radius and how far its top is over the water (tiles). */
export interface RiverStone {
  x: number;
  z: number;
  r: number;
  up: number;
  /** One of a line somebody could cross by. */
  step: boolean;
}

/**
 * An island of gravel: its middle (the row, and how far off the course's middle), half its length and
 * width, and its height. It lies along the course, whatever way that runs.
 */
export interface Eyot {
  a: number;
  c: number;
  la: number;
  lc: number;
  h: number;
}

export interface River {
  /** The river runs along z (rows are z, across is x), else along x. */
  ns: boolean;
  /** Each row's first and last water tile across. */
  lo: Int16Array;
  hi: Int16Array;
  /** The course's middle and the distance run along it, by row (padded, as everything below). */
  mid: Float32Array;
  along: Float32Array;
  /** How the river bends: above 0 the outside is the high bank, below it the low one (-1 to 1). */
  bend: Float32Array;
  /** By bank (0 the low side, 1 the high): the waterline, and where the bank is at its full height. */
  edge: readonly [Float32Array, Float32Array];
  top: readonly [Float32Array, Float32Array];
  /** By bank, 0 to 1: cut steep by the current; a gravel shoal; a shelf where reeds stand. */
  cut: readonly [Float32Array, Float32Array];
  shoal: readonly [Float32Array, Float32Array];
  reed: readonly [Float32Array, Float32Array];
  /** The deepest line across, and its depth. */
  deepAt: Float32Array;
  depth: Float32Array;
  /** 0 to 1: a riffle's broken water, and the pool below it. */
  riffle: Float32Array;
  pool: Float32Array;
  eyots: readonly Eyot[];
  stones: readonly RiverStone[];
  /** Land tiles in the middle of the run (an island the river left), as [along, across]. */
  isles: readonly (readonly [a: number, c: number])[];
}

/** What the river is like at a point (`riverPoint` fills one). */
export interface RiverPoint {
  /** Distance downstream, and across: 0 the low bank's waterline, 1 the high bank's. */
  s: number;
  q: number;
  /** Tiles off the middle, following the banks (streamlines keep one value). */
  n: number;
  /** The current's direction in the world (unit, downstream). */
  dx: number;
  dz: number;
  /** Which bank is nearer (0 low, 1 high), and how far its waterline is (above 0 on the water). */
  side: 0 | 1;
  in: number;
  /** How far off the deepest line, where the current runs (tiles, either side). */
  off: number;
  /** 0 to 1 each, at this point. */
  riffle: number;
  slack: number;
  shoal: number;
  cut: number;
  reed: number;
  /** On an island of gravel, 0 at its waterline to 1. */
  isle: number;
}

export function riverPointOf(): RiverPoint {
  return {
    s: 0,
    q: 0,
    n: 0,
    dx: 0,
    dz: 1,
    side: 0,
    in: 0,
    off: 0,
    riffle: 0,
    slack: 0,
    shoal: 0,
    cut: 0,
    reed: 0,
    isle: 0,
  };
}

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

function smooth(a: number, b: number, v: number): number {
  const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a);
  return t * t * (3 - 2 * t);
}

/** Smooth value noise in the plane (0 to 1). */
export function softNoise(x: number, z: number, scale: number, salt: number): number {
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

/** Smooth value noise along a line (0 to 1). */
function lineNoise(s: number, scale: number, salt: number, key: number): number {
  const f = s / scale;
  const i = Math.floor(f);
  const u = f - i;
  const a = hash2(i, key, salt);
  return a + (hash2(i + 1, key, salt) - a) * u * u * (3 - 2 * u);
}

const isRiver = (w: number): boolean => w === Water.river || w === Water.riverDeep;

/** The widest an island may be across the run; past it the water is a ring round something, and no river. */
const ISLE_ACROSS = 4;
/** How deep the water is that goes by on either side of one, at its deepest. */
const ISLE_DEEP = 0.36;

interface Run {
  lo: Int16Array;
  hi: Int16Array;
  /** Land in the middle of it, as [along, across]. */
  isles: [number, number][];
}

/** One run of river water a row along the axis, end to end, round an island or two at the most; or null. */
function runs(reader: RiverReader, ns: boolean): Run | null {
  const lo = new Int16Array(N).fill(-1);
  const hi = new Int16Array(N).fill(-1);
  const isles: [number, number][] = [];
  let first = -1;
  let last = -1;
  for (let a = 0; a < N; a++) {
    let open = false;
    for (let c = 0; c < N; c++) {
      if (!isRiver(ns ? reader.water(c, a) : reader.water(a, c))) continue;
      if (!open) lo[a] = c;
      else if (c > hi[a]! + 1) {
        if (c - hi[a]! - 1 > ISLE_ACROSS) return null;
        for (let k = hi[a]! + 1; k < c; k++) isles.push([a, k]);
      }
      hi[a] = c;
      open = true;
    }
    if (!open) continue;
    if (first < 0) first = a;
    else if (last !== a - 1) return null;
    last = a;
    if (a > first && Math.abs(lo[a]! - lo[a - 1]!) > MAX_SHIFT) return null;
    if (hi[a]! - lo[a]! > 14) return null;
  }
  if (first < 0 || last - first + 1 < MIN_ROWS) return null;
  // Past its ends (a river that rises inside the map) the run goes straight on.
  for (let a = 0; a < first; a++) {
    lo[a] = lo[first]!;
    hi[a] = hi[first]!;
  }
  for (let a = last + 1; a < N; a++) {
    lo[a] = lo[last]!;
    hi[a] = hi[last]!;
  }
  return { lo, hi, isles };
}

/** The map as it was when the valley began, for a river that has moved since; else the map as it is. */
function firstMap(reader: RiverReader): RiverReader {
  const bed = reader.riverBed;
  if (!bed?.length) return reader;
  const then = new Map(bed);
  return { water: (x, z) => then.get(z * N + x) ?? reader.water(x, z) };
}

/** A bank's tiles' middles by row, and the course between two banks with its steps rounded away. */
function course(run: Run): {
  land: [Float32Array, Float32Array];
  soft: [Float32Array, Float32Array];
  mid: Float32Array;
} {
  const land: [Float32Array, Float32Array] = [new Float32Array(ROWS), new Float32Array(ROWS)];
  for (let i = 0; i < ROWS; i++) {
    const r = clamp(i - PAD, 0, N - 1);
    land[0][i] = run.lo[r]! - 0.5;
    land[1][i] = run.hi[r]! + 1.5;
  }
  const soft: [Float32Array, Float32Array] = [soften(soften(land[0])), soften(soften(land[1]))];
  const mid = new Float32Array(ROWS);
  for (let i = 0; i < ROWS; i++) mid[i] = (soft[0][i]! + soft[1][i]!) / 2;
  return { land, soft, mid };
}

/** One pass of the 1 4 6 4 1 filter over a padded row array, the ends held. */
function soften(v: Float32Array): Float32Array {
  const out = new Float32Array(ROWS);
  const at = (i: number): number => v[clamp(i, 0, ROWS - 1)]!;
  for (let i = 0; i < ROWS; i++)
    out[i] = (at(i - 2) + at(i - 1) * 4 + at(i) * 6 + at(i + 1) * 4 + at(i + 2)) / 16;
  return out;
}

/** The value of a padded row array at the point `f` of the way through its row `i`. */
function spline(v: Float32Array, i: number, f: number): number {
  const w0 = 0.5 * (1 - f) * (1 - f);
  const w2 = 0.5 * f * f;
  return v[i - 1]! * w0 + v[i]! * (1 - w0 - w2) + v[i + 1]! * w2;
}

function shapeRiver(reader: RiverReader): River | null {
  const alongZ = runs(reader, true);
  const run = alongZ ?? runs(reader, false);
  if (!run) return null;
  const ns = alongZ !== null;
  const { lo, hi } = run;
  // The river the valley began with: what it is called by, and what everything along it is measured on.
  const first = (reader.riverBed?.length ? runs(firstMap(reader), ns) : null) ?? run;
  const key = first.lo[N >> 2]! * 31 + first.lo[N >> 1]! * 7 + first.lo[N - 8]!;

  // The course: the run's middle, its steps from tile to tile rounded away.
  const now = course(run);
  const [lowLand, highLand] = now.land;
  const [lowSoft, highSoft] = now.soft;
  const mid = now.mid;
  const slope = (i: number): number =>
    (mid[clamp(i + 1, 0, ROWS - 1)]! - mid[clamp(i - 1, 0, ROWS - 1)]!) / 2;
  const mid0 = first === run ? mid : course(first).mid;
  const along = new Float32Array(ROWS);
  for (let i = 1; i < ROWS; i++) {
    const d = mid0[i]! - mid0[i - 1]!;
    along[i] = along[i - 1]! + Math.sqrt(1 + d * d);
  }
  const total = along[ROWS - 1]!;

  // The bends. A swing from side to side every seven to twelve tiles, and the course's own bends
  // over it where the valley really turns.
  const nodes: [s: number, b: number][] = [];
  let side = hash2(key, 1, 401) < 0.5 ? 1 : -1;
  for (let s = -hash2(key, 2, 402) * 8, k = 0; s < total + 14; k++) {
    nodes.push([s, side * (0.62 + 0.38 * hash2(key, k, 403))]);
    s += 6.6 + 5 * hash2(key, k, 404);
    side = -side;
  }
  const bend = new Float32Array(ROWS);
  const riffle = new Float32Array(ROWS);
  const pool = new Float32Array(ROWS);
  const wide = new Float32Array(ROWS);
  for (let i = 0; i < ROWS; i++) {
    const s = along[i]!;
    let k = 0;
    while (k < nodes.length - 2 && nodes[k + 1]![0] <= s) k++;
    const [s0, b0] = nodes[k]!;
    const [s1, b1] = nodes[k + 1]!;
    const swing = b0 + (b1 - b0) * smooth(0, 1, (s - s0) / (s1 - s0));
    const at = (j: number): number => mid[clamp(j, 0, ROWS - 1)]!;
    // Turning toward the high side puts the outside of the bend on the low one.
    const turn = clamp(-((at(i + 4) - 2 * at(i) + at(i - 4)) / 16) * 26, -1, 1);
    bend[i] = clamp(swing * (1 - Math.abs(turn) * 0.8) + turn, -1, 1);
  }

  // Where the current crosses over from one bank to the other the bed comes up: a riffle, or now and
  // then a wide place with an island.
  const eyots: Eyot[] = [];
  const riffles: { s: number; half: number }[] = [];
  let lastRiffle = -99;
  let sinceEyot = 2;
  const broad = (first.hi[N >> 1]! - first.lo[N >> 1]! + 1) / 3;
  for (let k = 0; k + 1 < nodes.length; k++) {
    const s = (nodes[k]![0] + nodes[k + 1]![0]) / 2;
    if (s < 7 || s > total - 7) continue;
    const h = hash2(key, k, 405);
    if (h > 0.74 && sinceEyot > 2) {
      sinceEyot = 0;
      let i = PAD;
      while (i < ROWS - PAD - 1 && along[i + 1]! < s) i++;
      eyots.push({
        a: i - PAD + 0.5,
        c: (hash2(key, k, 406) - 0.5) * 0.3 * broad,
        la: 1.5 + 0.9 * hash2(key, k, 407),
        lc: (0.5 + 0.14 * hash2(key, k, 408)) * (1 + (broad - 1) * 0.7),
        h: 0.1 + 0.05 * hash2(key, k, 409),
      });
      for (let j = 0; j < ROWS; j++)
        wide[j] = Math.max(wide[j]!, 1 - smooth(2.2, 4.6, Math.abs(along[j]! - s)));
      continue;
    }
    sinceEyot++;
    if (s - lastRiffle < 8.5) continue;
    lastRiffle = s;
    riffles.push({ s, half: 1.1 + 0.9 * hash2(key, k, 410) });
  }
  for (const r of riffles)
    for (let i = 0; i < ROWS; i++) {
      const d = along[i]! - r.s;
      riffle[i] = Math.max(riffle[i]!, 1 - smooth(r.half * 0.55, r.half * 1.5, Math.abs(d)));
      // The pool the riffle digs below itself.
      if (d > 0) pool[i] = Math.max(pool[i]!, smooth(r.half, r.half + 1.4, d) * (1 - smooth(3.4, 6, d)));
    }

  // An island the river has left itself: it has all of its bed there, and it does not dawdle.
  const { isles } = run;
  const parted = new Float32Array(ROWS);
  for (const [a] of isles)
    for (let i = 0; i < ROWS; i++)
      parted[i] = Math.max(parted[i]!, 1 - smooth(1.4, 4.4, Math.abs(i - PAD - a)));
  for (let i = 0; i < ROWS; i++) wide[i] = Math.max(wide[i]!, parted[i]!);

  const line = (): [Float32Array, Float32Array] => [new Float32Array(ROWS), new Float32Array(ROWS)];
  const edge = line();
  const top = line();
  const cut = line();
  const shoal = line();
  const reed = line();
  // The low bank is worked out as the high one is, mirrored (`dir`): `land` its tiles' middles.
  for (const b of [0, 1] as const) {
    const dir = b === 0 ? 1 : -1;
    const land = b === 0 ? lowLand : highLand;
    const soft = b === 0 ? lowSoft : highSoft;
    const proud = new Float32Array(ROWS);
    for (let i = 0; i < ROWS; i++) {
      let most = 0;
      for (let k = -1; k <= 1; k++) {
        const j = clamp(i + k, 0, ROWS - 1);
        most = Math.max(most, (land[j]! - soft[j]!) * dir);
      }
      proud[i] = most;
    }
    const held = soften(proud);
    for (let i = 0; i < ROWS; i++) {
      const s = along[i]!;
      // Above 0 this bank is the outside of the bend.
      const out = b === 0 ? -bend[i]! : bend[i]!;
      const wander = lineNoise(s, 3.6, 411 + b, key) - 0.5;
      const stretch = lineNoise(s, 6.5, 413 + b, key);
      cut[b][i] = smooth(0.3, 0.72, out) * smooth(0.18, 0.4, stretch) * (1 - wide[i]!);
      shoal[b][i] = smooth(0.26, 0.72, -out) * (1 - wide[i]! * 0.7);
      reed[b][i] =
        smooth(0.5, 0.64, lineNoise(s, 5.2, 415 + b, key) + Math.max(0, -out) * 0.12) *
        (1 - cut[b][i]!) *
        (1 - riffle[i]!) *
        (1 - parted[i]!) *
        (1 - shoal[b][i]! * 0.75);
      const swell = 1 + (broad - 1) * 0.6;
      let inset = (0.29 + wander * 0.3) * swell;
      inset -= 0.27 * Math.max(0, out) * swell;
      inset += 0.6 * swell * Math.max(0, -out) * Math.max(0, -out) * (1 - riffle[i]! * 0.4);
      inset -= 0.1 * riffle[i]!;
      inset *= 1 - wide[i]!;
      // Near the map's edge the river keeps to its tiles, to meet the country beyond.
      const end = Math.min(smooth(0, 7, i - PAD), smooth(0, 7, N - 1 - (i - PAD)));
      inset = Math.max(0.02, inset * end + 0.12 * (1 - end));
      const sec = Math.sqrt(1 + slope(i) * slope(i));
      edge[b][i] = soft[i]! + dir * (CLEAR * sec + held[i]! + inset);
      top[b][i] = soft[i]! + dir * (held[i]! + CROWN);
    }
  }
  settle(edge, top, lo, hi);

  const deepAt = new Float32Array(ROWS);
  const depth = new Float32Array(ROWS);
  for (let i = 0; i < ROWS; i++) {
    const w = edge[1][i]! - edge[0][i]!;
    deepAt[i] = edge[0][i]! + w * (0.5 + 0.29 * bend[i]! * (1 - wide[i]!));
    const under = Math.max(pool[i]!, smooth(0.45, 0.9, Math.abs(bend[i]!)) * 0.75);
    depth[i] = Math.max(0.085, RUN + POOL * under * (1 - riffle[i]!) - RIFFLE * riffle[i]!);
  }
  const river: River = {
    ns,
    lo,
    hi,
    mid,
    along,
    bend,
    edge,
    top,
    cut,
    shoal,
    reed,
    deepAt,
    depth,
    riffle,
    pool,
    // (An island the river left takes the place of a bar it was only thinking about.)
    eyots: isles.length ? eyots.filter((e) => isles.every(([a]) => Math.abs(a + 0.5 - e.a) > 5)) : eyots,
    stones: [],
    isles,
  };
  const stones = placeStones(river, riffles, key);
  river.stones = isles.length
    ? stones.filter((s) => holmAt(river, ns ? s.z : s.x, ns ? s.x : s.z) > s.r + 0.3)
    : stones;
  return river;
}

/** How far a point is from the nearest island (tiles, 0 on one), by its place along and across. */
function holmAt(R: Pick<River, 'isles'>, a: number, c: number): number {
  let best = 99;
  for (const [ia, ic] of R.isles) {
    const da = Math.max(ia - a, a - ia - 1, 0);
    if (da >= best) continue;
    const dc = Math.max(ic - c, c - ic - 1, 0);
    const d = Math.sqrt(da * da + dc * dc);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Holds the lines to the promises: each bank's waterline keeps `CLEAR` from every land tile's middle
 * and the bank is at full height before it reaches one, however the tiles step. A few passes push a
 * line in where it comes too near; the spline's own spread is allowed for.
 */
function settle(
  edge: readonly [Float32Array, Float32Array],
  top: readonly [Float32Array, Float32Array],
  lo: Int16Array,
  hi: Int16Array,
): void {
  for (let pass = 0; pass < 12; pass++) {
    let moved = false;
    for (const b of [0, 1] as const) {
      const dir = b === 0 ? 1 : -1;
      for (let r = 0; r < N; r++) {
        const land = b === 0 ? lo[r]! - 0.5 : hi[r]! + 1.5;
        const i = r + PAD;
        const over = land + dir * CROWN * 0.5 - spline(top[b], i, 0.5);
        if (over * dir > 0) {
          top[b][i]! += over * 1.4;
          moved = true;
        }
        for (let k = 0; k <= 4; k++) {
          const f = k / 4;
          const da = f - 0.5;
          const need = Math.sqrt(CLEAR * CLEAR - da * da);
          const short = land + dir * need - spline(edge[b], i, f);
          if (short * dir <= 0.002) continue;
          edge[b][i]! += short * (1 - Math.abs(da));
          if (f < 0.5) edge[b][i - 1]! += short * 0.5;
          if (f > 0.5) edge[b][i + 1]! += short * 0.5;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
}

/** The stones that stand in the river: a scatter across each riffle, a crossing here and there. */
function placeStones(R: River, riffles: readonly { s: number; half: number }[], key: number): RiverStone[] {
  const out: RiverStone[] = [];
  const world = (a: number, c: number): { x: number; z: number } => (R.ns ? { x: c, z: a } : { x: a, z: c });
  const free = (x: number, z: number, r: number): boolean =>
    out.every((o) => (o.x - x) * (o.x - x) + (o.z - z) * (o.z - z) > (o.r + r + 0.06) * (o.r + r + 0.06));
  const across = (a: number, q: number): number => {
    const r = clamp(Math.floor(a), 0, N - 1);
    const i = r + PAD;
    const l = spline(R.edge[0], i, a - r);
    return l + (spline(R.edge[1], i, a - r) - l) * q;
  };
  const rowAt = (s: number): number => {
    let i = PAD;
    while (i < ROWS - PAD - 1 && R.along[i + 1]! < s) i++;
    return i - PAD + clamp((s - R.along[i]!) / Math.max(1e-6, R.along[i + 1]! - R.along[i]!), 0, 1) + 0.5;
  };
  riffles.forEach((f, k) => {
    const h = (n: number): number => hash2(key + k * 17, n, 421);
    if (h(0) < 0.3) {
      // Stepping stones of the river's own making: a line from bank to bank, a little ragged.
      const n = 6;
      for (let j = 0; j < n; j++) {
        const a = rowAt(f.s) + (h(10 + j) - 0.5) * 0.36;
        const q = 0.07 + (0.86 * j) / (n - 1) + (h(20 + j) - 0.5) * 0.04;
        const { x, z } = world(a, across(a, q));
        out.push({ x, z, r: 0.15 + 0.05 * h(30 + j), up: 0.035 + 0.03 * h(40 + j), step: true });
      }
      return;
    }
    const n = 6 + Math.floor(h(1) * 5);
    for (let j = 0; j < n; j++) {
      const a = rowAt(f.s + (h(50 + j) + h(70 + j) - 1) * f.half * 1.5);
      const big = h(90 + j);
      const r = 0.07 + 0.17 * big * big;
      const { x, z } = world(a, across(a, 0.06 + 0.88 * h(110 + j)));
      if (free(x, z, r)) out.push({ x, z, r, up: 0.02 + r * (0.3 + 0.5 * h(130 + j)), step: false });
    }
  });
  // A lone boulder in a run or at the head of a pool, one every fifteen tiles or so.
  const end = R.along[ROWS - 1]!;
  for (let s = 9, k = 0; s < end - 9; k++) {
    const h = (n: number): number => hash2(key + k * 13, n, 431);
    const a = rowAt(s);
    const q = h(0) < 0.5 ? 0.12 + 0.16 * h(1) : 0.72 + 0.16 * h(1);
    const r = 0.17 + 0.15 * h(2);
    const { x, z } = world(a, across(a, q));
    if (free(x, z, r)) {
      out.push({ x, z, r, up: r * (0.45 + 0.5 * h(3)), step: false });
      if (h(4) < 0.6) {
        const b = world(a + 0.3 + 0.2 * h(5), across(a + 0.4, q) + (h(6) - 0.5) * 0.5);
        if (free(b.x, b.z, r * 0.5)) out.push({ ...b, r: r * 0.5, up: r * 0.2, step: false });
      }
    }
    s += 10 + 11 * h(7);
  }
  return out;
}

interface Kept {
  river: River | null;
  /** The map's count of changes when it was last looked at. */
  revision: number;
}

const shapes = new WeakMap<object, Kept>();

/**
 * The river of a map, worked out once and again only when it has moved (the valley's turn; ponds are dug and
 * filled, and are not the river's). Kept by the water layer's own array where the reader has one, so a
 * Mirror that loads another valley gets that valley's river.
 */
export function riverOf(reader: RiverReader): River | null {
  const own = (reader as { layers?: { water?: object } }).layers?.water ?? reader;
  const revision = reader.layerRevision ?? 0;
  const kept = shapes.get(own);
  if (kept) {
    if (kept.revision === revision || !kept.river || runsAsBefore(reader, kept.river)) {
      kept.revision = revision;
      return kept.river;
    }
  }
  const river = shapeRiver(reader);
  shapes.set(own, { river, revision });
  return river;
}

/** Whether the river is still where it was: a look along both its banks, and at its islands. */
function runsAsBefore(reader: RiverReader, R: River): boolean {
  const wet = (a: number, c: number): boolean => isRiver(R.ns ? reader.water(c, a) : reader.water(a, c));
  let dry = 0;
  for (let a = 0; a < N; a++) {
    const lo = R.lo[a]!;
    const hi = R.hi[a]!;
    // (Rows past the ends of a river that rises inside the map hold no water, then or now.)
    if (!wet(a, lo)) {
      if (wet(a, hi) || wet(a, lo - 1) || wet(a, hi + 1)) return false;
      continue;
    }
    if (!wet(a, hi) || wet(a, lo - 1) || wet(a, hi + 1)) return false;
    for (let c = lo + 1; c < hi; c++) if (!wet(a, c)) dry++;
  }
  return dry === R.isles.length && R.isles.every(([a, c]) => !wet(a, c));
}

/** The river of a water layer read as an array (row by row in z). */
export function riverOfLayer(water: ArrayLike<number> & object): River | null {
  const kept = shapes.get(water);
  if (kept) return kept.river;
  return riverOf({
    layers: { water },
    water: (x, z) => (x < 0 || z < 0 || x >= N || z >= N ? 0 : water[z * N + x]!),
  } as RiverReader);
}

/** Forgets a map's river (a test that digs one in place). */
export function forgetRiver(reader: RiverReader): void {
  shapes.delete((reader as { layers?: { water?: object } }).layers?.water ?? reader);
}

/** Whether a tile is one of the river's (its course's own water, not a pond beside it). */
export function onCourse(R: River, x: number, z: number): boolean {
  const a = R.ns ? z : x;
  const c = R.ns ? x : z;
  return a >= 0 && a < N && c >= R.lo[a]! && c <= R.hi[a]!;
}

/**
 * How high a bank stands at a share `u` of the way from the waterline (0) to its full height (1), as a
 * share of its rise. `w` is how wide it is (tiles), `rise` how high (world units). A grass bank rounds
 * over; one the current cuts stands nearly upright to just under the turf; a shoal lies low and
 * climbs late.
 */
function bankShape(u: number, w: number, rise: number, cut: number, shoal: number): number {
  const v = 1 - u;
  const s = u * u * (3 - 2 * u);
  let f = 0.42 * (1 - v * v) + 0.58 * s;
  if (cut > 0) {
    const d = (u * w) / (0.1 + 0.05 * rise);
    const face = d >= 1 ? 1 : d * d * (3 - 2 * d);
    f += (0.8 * face + 0.2 * (1 - v * v) - f) * cut;
  }
  if (shoal > 0) {
    const beach = Math.min(0.5, 0.11 / rise);
    const t = u <= 0.34 ? 0 : (u - 0.34) / 0.66;
    f += (beach * Math.min(1, u * 2) + (1 - beach) * t * t * (3 - 2 * t) - f) * shoal;
  }
  return f;
}

/** How deep the bed is at a share `v` of the way from the deepest line (0) to the waterline (1). */
function bedShape(v: number, cut: number, shoal: number): number {
  const v2 = v * v;
  let g = 1 - v2 * (0.35 + 0.65 * v);
  if (cut > 0) g += (1 - v2 * v2 * v2 - g) * cut;
  if (shoal > 0) {
    const t = 1 - v;
    g += (t * t * (1 + 1.1 * v) - g) * shoal;
  }
  return g;
}

/** How the small wander of the waterline moves it (tiles, either way), at a world point. */
function wanderAt(px: number, pz: number): number {
  return softNoise(px, pz, 0.85, 441) + softNoise(px, pz, 0.37, 442) * 0.4 - 0.7;
}

/**
 * The ground at a world point on the river's cells: the bank the land comes down by, the bed, an
 * island. `land` is the height the ground would have there without the river (its banks' level carried
 * across), which is what comes back off the banks.
 */
export function riverY(R: River, px: number, pz: number, land: number): number {
  const a = R.ns ? pz : px;
  const c = R.ns ? px : pz;
  const r = a <= 0 ? 0 : a >= N ? N - 1 : Math.floor(a);
  const f = clamp(a - r, 0, 1);
  const i = r + PAD;
  const w0 = 0.5 * (1 - f) * (1 - f);
  const w2 = 0.5 * f * f;
  const w1 = 1 - w0 - w2;
  const at = (v: Float32Array): number => v[i - 1]! * w0 + v[i]! * w1 + v[i + 1]! * w2;
  const tl = at(R.top[0]);
  const tr = at(R.top[1]);
  if (c <= tl || c >= tr) return land;
  const wob = wanderAt(px, pz);
  const low = c - tl < tr - c;
  const b = low ? 0 : 1;
  const shoal = at(R.shoal[b]);
  const cut = at(R.cut[b]);
  const amp = 0.1 + 0.12 * shoal - 0.04 * cut;
  const wl = at(R.edge[0]) + (low ? Math.max(0, wob + 0.35) * amp : 0);
  const wr = at(R.edge[1]) - (low ? 0 : Math.max(0, wob + 0.35) * amp);
  const dry = low ? wl - c : c - wr;
  if (dry > 0) {
    const w = low ? wl - tl : tr - wr;
    const rise = land - WATER_Y;
    if (rise <= 0) return land;
    return WATER_Y + rise * bankShape(Math.min(1, dry / w), w, rise, cut, shoal);
  }
  const th = at(R.deepAt);
  const deep = at(R.depth);
  // (The other bank's shape where the point lies past the deepest line from the nearer bank.)
  const under = c < th ? 0 : 1;
  const v = clamp(c < th ? (th - c) / Math.max(0.05, th - wl) : (c - th) / Math.max(0.05, wr - th), 0, 1);
  const uShoal = under === b ? shoal : at(R.shoal[under]);
  const uCut = under === b ? cut : at(R.cut[under]);
  let d = deep * bedShape(v, uCut, uShoal);
  // The bed rolls a little; more where it is deep than at the edge.
  d *= 0.86 + 0.28 * softNoise(px, pz, 1.4, 443);
  // Reeds stand on a shelf of silt a hand deep.
  const reed = at(R.reed[under]);
  if (reed > 0) {
    const off = (1 - v) * (under === 0 ? th - wl : wr - th);
    const shelf = 0.05 + 0.05 * softNoise(px, pz, 0.7, 444) + smooth(0.26, 0.6, off) * 0.6;
    if (shelf < d) d += (shelf - d) * reed;
  }
  let y = WATER_Y - Math.max(0.004, d);
  if (R.isles.length) {
    // An island the river left: dry and level over its own tiles, and a beach round them.
    const off = holmAt(R, a, c);
    if (off === 0) return land;
    // The water goes by on both sides of it, and has dug itself a way on each.
    const by = 1 - smooth(1.2, 3, off);
    if (by > 0) {
      const u = clamp((low ? c - wl : wr - c) / Math.max(0.1, (low ? c - wl : wr - c) + off), 0, 1);
      const dug = WATER_Y - ISLE_DEEP * Math.min(1, 5 * u * (1 - u));
      if (dug < y) y += (dug - y) * by;
    }
    const reach = 0.3 + wob * 0.12;
    if (off < reach) {
      const rise = land - WATER_Y;
      const u = 1 - off / reach;
      const beach = u < 0.42 ? (u / 0.42) * 0.3 * 0.42 : 0.126 + (1 - 0.126) * smooth(0.42, 1, u);
      const mound = WATER_Y - 0.03 + (rise + 0.03) * beach;
      if (mound > y) y = mound;
    }
  }
  for (const e of R.eyots) {
    const da = (a - e.a) / e.la;
    if (da * da >= 1) continue;
    const dc = (c - at(R.mid) - e.c) / e.lc;
    const m = 1 - da * da - dc * dc;
    if (m <= 0) continue;
    const up = (m + wob * 0.22 * (1 - m)) * 1.45;
    const mound = WATER_Y - 0.24 + (0.24 + e.h) * smooth(0, 1, up);
    if (mound > y) y = mound;
  }
  return y;
}

/** What the river is like at a world point (its course coordinates, its current, its kind of bank). */
export function riverPoint(R: River, px: number, pz: number, out: RiverPoint): RiverPoint {
  const a = R.ns ? pz : px;
  const c = R.ns ? px : pz;
  const r = a <= 0 ? 0 : a >= N ? N - 1 : Math.floor(a);
  const f = clamp(a - r, 0, 1);
  const i = r + PAD;
  const w0 = 0.5 * (1 - f) * (1 - f);
  const w2 = 0.5 * f * f;
  const w1 = 1 - w0 - w2;
  const at = (v: Float32Array): number => v[i - 1]! * w0 + v[i]! * w1 + v[i + 1]! * w2;
  const slopeOf = (v: Float32Array): number => v[i]! - v[i - 1]! + (v[i + 1]! - 2 * v[i]! + v[i - 1]!) * f;
  const wl = at(R.edge[0]);
  const wr = at(R.edge[1]);
  const w = Math.max(0.2, wr - wl);
  const q = (c - wl) / w;
  const qc = clamp(q, 0, 1);
  const m = slopeOf(R.mid);
  const sec = Math.sqrt(1 + m * m);
  // The distance run is taken square to the course, not along the row.
  out.s = at(R.along) + ((c - at(R.mid)) * m) / sec;
  out.q = q;
  out.n = (q - 0.5) * 2.5;
  // A streamline keeps its share of the width, so it bends with both banks.
  const lean = slopeOf(R.edge[0]) * (1 - qc) + slopeOf(R.edge[1]) * qc;
  const len = Math.sqrt(1 + lean * lean);
  out.dx = (R.ns ? lean : 1) / len;
  out.dz = (R.ns ? 1 : lean) / len;
  const b = q < 0.5 ? 0 : 1;
  out.side = b;
  out.in = b === 0 ? c - wl : wr - c;
  out.off = c - at(R.deepAt);
  out.riffle = at(R.riffle);
  out.shoal = at(R.shoal[b]);
  out.cut = at(R.cut[b]);
  out.reed = at(R.reed[b]);
  // Slack water lies along the banks, widest inside a bend and among reeds, hardly any under a cut.
  out.isle = R.isles.length ? 1 - smooth(0.1, 0.6, holmAt(R, a, c)) : 0;
  for (const e of R.eyots) {
    const da = (a - e.a) / e.la;
    const dc = (c - at(R.mid) - e.c) / e.lc;
    out.isle = Math.max(out.isle, smooth(-0.25, 0.25, 1 - da * da - dc * dc));
  }
  const lazy = 0.24 + 0.34 * Math.max(out.shoal, out.reed) - 0.18 * out.cut;
  out.slack = (1 - smooth(lazy * 0.4, lazy, out.in)) * (1 - out.riffle * 0.8);
  return out;
}

/** A bank at a point along the course, for things set along it. */
export interface BankLine {
  /** Where the waterline lies across (the line `riverY` cuts, its small wander and all). */
  c: number;
  /** Where the bank is at its full height. */
  top: number;
  /** The distance downstream, and how far the line shifts across for each tile along. */
  s: number;
  lean: number;
  cut: number;
  shoal: number;
  reed: number;
  riffle: number;
}

/** The bank on one side (0 the low, 1 the high) at `a` along the flow axis. */
export function bankAt(R: River, a: number, side: 0 | 1): BankLine {
  const r = clamp(Math.floor(a), 0, N - 1);
  const f = clamp(a - r, 0, 1);
  const i = r + PAD;
  const e = R.edge[side];
  const cut = spline(R.cut[side], i, f);
  const shoal = spline(R.shoal[side], i, f);
  const line = spline(e, i, f);
  const amp = 0.1 + 0.12 * shoal - 0.04 * cut;
  const out = Math.max(0, wanderAt(R.ns ? line : a, R.ns ? a : line) + 0.35) * amp;
  return {
    c: line + (side === 0 ? out : -out),
    top: spline(R.top[side], i, f),
    s: spline(R.along, i, f),
    lean: e[i]! - e[i - 1]! + (e[i + 1]! - 2 * e[i]! + e[i - 1]!) * f,
    cut,
    shoal,
    reed: spline(R.reed[side], i, f),
    riffle: spline(R.riffle, i, f),
  };
}
