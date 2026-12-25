import { palette } from '@qoti/art';
import { CHUNK_SIZE, MAP_SIZE, Water, type BuildingView, type Rect } from '@qoti/sim';
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  MeshLambertMaterial,
  PerspectiveCamera,
  Vector2,
} from 'three';
import { BankDecor } from '../bankDecor';
import { duckweedAt, pondBox, type PondBox } from '../banks';
import { bridgesIn, pierStones, shadeUnder } from '../bridges';
import { BURSTS, SKY_BURSTS, WATER_BURSTS_GLSL } from '../bursts';
import { ChunkedMeshes } from '../chunks';
import { createWorldEnv, FIRST_FRAME_RADIUS, nearOf, NOISE_GLSL, type WorldEnv } from '../env';
import { RIVER_HAZE_SIZE, setRiverHaze, SKY_BAND, SKY_PAINTS_GLSL } from '../lighting';
import { LIGHT_LOOP, LIGHT_MAP_GLSL, lampQuality, lightMapUniforms } from '../lightMap';
import { riverPoint, riverPointOf } from '../river';
import { riverSheets, STROKE_EDGE } from '../riverPaint';
import { STAND_GLSL, StandMap } from '../standMap';
import { standTint } from '../standTint';
import { BANK_GRID, gridSurfaceY, surfaceY, SurfaceTiles, WATER_Y } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/**
 * Water: one thin sheet at the water line over the river's tiles and the banks around them; the
 * ground (`surface.ts`, `river.ts`) cuts the shoreline. What water does to the color of its bed is
 * painted on the bed itself (`riverPaint.ts`, `DROWN_GLSL`), once a still frame; the sheet lays over it
 * what belongs to the surface and moves: the sky and the banks held in it (`standMap.ts`), the
 * current's long strokes, the broken white of a riffle, a V behind each stone, a lace of foam at the
 * edge, and the sun's glints.
 *
 * The current is drawn in the river's own coordinates (how far downstream, how far off the middle), so
 * every stroke follows both banks round every bend.
 */

const GRID = BANK_GRID;
/**
 * The standing map's catch-up (milliseconds): a whole paint follows a change to the ground or the
 * water by `STAND_DELAY`, never sooner than `STAND_ALL_EVERY` after the last; a partial repaint
 * (trees, the town, a bridge) gathers `STAND_PART_DELAY` of changes into one small upload.
 */
const STAND_DELAY = 1200;
const STAND_ALL_EVERY = 10000;
const STAND_PART_DELAY = 3000;

/** What the river's builders read: the water's depth per tile (0 dry). */
export interface WaterReader {
  water(x: number, z: number): number;
}

/** Roads over water are bridges (`bridges.ts`): foam gathers at their piers and trails downstream. */
export interface BridgeReader {
  road(x: number, z: number): number;
  /** The way over is stepping stones, and no bridge. */
  ford?(x: number, z: number): boolean;
}

/** How far (tiles) the flow direction looks around a point to find the river's course. */
const FLOW_REACH = 9;
/** Foam trails this far (tiles) downstream of a bridge's pier, and this far around it. */
const FOAM_TRAIL = 1.7;
const FOAM_AROUND = 0.4;

function clampTile(v: number): number {
  return v < 0 ? 0 : v >= MAP_SIZE ? MAP_SIZE - 1 : v;
}

function smooth(a: number, b: number, v: number): number {
  const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a);
  return t * t * (3 - 2 * t);
}

/**
 * The river's local flow direction at the lattice point (x, z): along the banks, found as the
 * perpendicular of the gradient of the water mask blurred over `FLOW_REACH` tiles, signed downstream
 * by `dir` (the valley's flow axis). Mid-river, where the gradient vanishes, it falls back to `dir`;
 * where the course turns sideways to `dir` it slows to a halt: calm beats a seam. Length 0 to 1.
 */
export function flowAt(m: WaterReader, x: number, z: number, dir: Vector2, out: Vector2): Vector2 {
  let gx = 0;
  let gz = 0;
  let sum = 0;
  for (let dz = -FLOW_REACH; dz <= FLOW_REACH; dz++) {
    for (let dx = -FLOW_REACH; dx <= FLOW_REACH; dx++) {
      const r = Math.sqrt(dx * dx + dz * dz);
      if (r > FLOW_REACH) continue;
      const w = 1 - r / (FLOW_REACH + 1);
      sum += w;
      if (m.water(clampTile(x + dx), clampTile(z + dz)) > 0) {
        gx += w * dx;
        gz += w * dz;
      }
    }
  }
  gx /= sum;
  gz /= sum;
  const len = Math.sqrt(gx * gx + gz * gz);
  if (len < 1e-4) return out.copy(dir);
  // Perpendicular to the gradient, signed downstream.
  let tx = -gz / len;
  let tz = gx / len;
  const along = tx * dir.x + tz * dir.y;
  if (along < 0) {
    tx = -tx;
    tz = -tz;
  }
  const k = smooth(0.05, 0.35, len);
  out.set(dir.x + (tx - dir.x) * k, dir.y + (tz - dir.y) * k);
  return out.multiplyScalar(k > 0.5 ? smooth(0.1, 0.4, Math.abs(along)) : 1);
}

/**
 * The river's course as a smooth line with its length run up along it, so every point of the
 * water knows how far downstream it is (`s`) and how far off the middle (`n`). Streaks and drifting
 * foam are drawn in those two coordinates: they follow the bends and never shear.
 */
export interface CourseLine {
  /** Points (x, z pairs, tiles), upstream to downstream. */
  points: Float32Array;
  /** Distance along the line at each point (tiles), rising. */
  along: Float32Array;
  /** Half the river's width at each point (tiles). */
  half: Float32Array;
}

/** The course line of a valley's river (null with no river): `riverCourse`, rounded twice. */
export function courseLine(reader: WaterReader, flow?: 'ns' | 'we'): CourseLine | null {
  const c = riverCourse(reader, flow);
  let n = c.widths.length;
  if (n < 2) return null;
  let px = new Float32Array(n);
  let pz = new Float32Array(n);
  let hw = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    px[k] = c.points[k * 2]!;
    pz[k] = c.points[k * 2 + 1]!;
    hw[k] = c.widths[k]! / 2;
  }
  // Chaikin's corner cutting, ends kept.
  for (let pass = 0; pass < 2; pass++) {
    const m = (n - 1) * 2 + 2;
    const qx = new Float32Array(m);
    const qz = new Float32Array(m);
    const qw = new Float32Array(m);
    qx[0] = px[0]!;
    qz[0] = pz[0]!;
    qw[0] = hw[0]!;
    for (let k = 0; k < n - 1; k++) {
      for (let h = 0; h < 2; h++) {
        const t = h === 0 ? 0.25 : 0.75;
        qx[1 + k * 2 + h] = px[k]! + (px[k + 1]! - px[k]!) * t;
        qz[1 + k * 2 + h] = pz[k]! + (pz[k + 1]! - pz[k]!) * t;
        qw[1 + k * 2 + h] = hw[k]! + (hw[k + 1]! - hw[k]!) * t;
      }
    }
    qx[m - 1] = px[n - 1]!;
    qz[m - 1] = pz[n - 1]!;
    qw[m - 1] = hw[n - 1]!;
    px = qx;
    pz = qz;
    hw = qw;
    n = m;
  }
  const points = new Float32Array(n * 2);
  const along = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    points[k * 2] = px[k]!;
    points[k * 2 + 1] = pz[k]!;
    if (k > 0) {
      const ex = px[k]! - px[k - 1]!;
      const ez = pz[k]! - pz[k - 1]!;
      along[k] = along[k - 1]! + Math.sqrt(ex * ex + ez * ez);
    }
  }
  return { points, along, half: hw };
}

/**
 * Where (x, z) lies on the course: `out[0]` the distance downstream of the nearest point of the
 * line, `out[1]` the signed distance off it, `out[2]`
 * how far past the bank it is (the distance less the half width, 0 inside the river).
 */
export function courseAt(line: CourseLine, x: number, z: number, out: number[]): number[] {
  const p = line.points;
  let best = Infinity;
  for (let k = 0; k < line.along.length - 1; k++) {
    const ax = p[k * 2]!;
    const az = p[k * 2 + 1]!;
    const ex = p[k * 2 + 2]! - ax;
    const ez = p[k * 2 + 3]! - az;
    const len2 = ex * ex + ez * ez;
    if (len2 < 1e-9) continue;
    let t = ((x - ax) * ex + (z - az) * ez) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ox = x - (ax + ex * t);
    const oz = z - (az + ez * t);
    const d2 = ox * ox + oz * oz;
    if (d2 >= best) continue;
    best = d2;
    const d = Math.sqrt(d2);
    out[0] = line.along[k]! + (line.along[k + 1]! - line.along[k]!) * t;
    out[1] = ez * ox - ex * oz >= 0 ? -d : d;
    out[2] = Math.max(0, d - (line.half[k]! + (line.half[k + 1]! - line.half[k]!) * t));
  }
  return out;
}

/** Past the bank by this many tiles the water is no longer the river's: it lies still. */
const STILL_FROM = 1.5;
const STILL_BY = 3.5;

/** How far a stone's wake runs downstream, in its own radii, and the steps it is laid in. */
const WAKE_LONG = 8;
const WAKE_STEPS = 5;

/**
 * One chunk of river surface. Per vertex: `wdepth` (water depth below it), `wflow` (the current's
 * direction, none on still water), `wfoam` (0 to 1, foam around a bridge's piers and trailing
 * downstream of them; on still water, how thick its duckweed lies) and `wshade` (0 to 1, how dark the water lies under a bridge). `dir` is the
 * valley's flow axis in x, z; `road` finds the bridges.
 * Per vertex too, `wcourse`: the distance downstream along the course, the distance off its middle, and
 * how still the water is there (1 a pond, a canal or water well away from the river; 0 the river);
 * `wstir`: how broken a riffle leaves it, how slack it lies along a bank, and how far it is off the
 * deepest line, where the current runs; and `wwake`: on the slips
 * of water laid behind each stone, where a point lies from it (in its radii, downstream and across) and
 * how strong the wake is there (0 everywhere else).
 * Still water has no flow. `course` is the line of a river with no shape of its own (found from the
 * reader when left out).
 */
export function waterGeometry(
  tiles: SurfaceTiles,
  cx: number,
  cz: number,
  opts: {
    dir?: Vector2;
    road?: BridgeReader;
    course?: CourseLine | null;
  } = {},
): BufferGeometry | null {
  const m = tiles.reader;
  // The Mirror carries both: its flow axis and its road layer.
  const mirror = m as Partial<BridgeReader> & { meta?: { flow?: string } };
  const dir = opts.dir ?? (mirror.meta?.flow === 'we' ? new Vector2(1, 0) : new Vector2(0, 1));
  const road: BridgeReader | undefined =
    opts.road ?? (mirror.road ? (m as unknown as BridgeReader) : undefined);
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  tiles.cache(x0 - 2, z0 - 2, x0 + CHUNK_SIZE + 1, z0 + CHUNK_SIZE + 1);
  const river = tiles.river();
  const pos: number[] = [];
  const depth: number[] = [];
  const flowOut: number[] = [];
  const foamOut: number[] = [];
  const courseOut: number[] = [];
  const stirOut: number[] = [];
  const wakeOut: number[] = [];
  const shadeOut: number[] = [];
  const index: number[] = [];
  const P = GRID + 1;
  const d = new Float32Array(P * P);
  const ids = new Int32Array(P * P);
  const lies = riverPointOf();
  const drift = new Vector2();
  const old = [0, 0, 0];
  // A river with no shape of its own (water that is not one run a row) keeps the plain course line.
  const line = river
    ? null
    : opts.course !== undefined
      ? opts.course
      : courseLine(m, mirror.meta?.flow === 'we' ? 'we' : mirror.meta?.flow === 'ns' ? 'ns' : undefined);
  // Ponds and canals lie still: a tile is still water when it, or the water it borders, is.
  const stillTile = (tx: number, tz: number): number => {
    const own = m.water(tx, tz);
    if (own) return own === Water.pond || own === Water.canal ? 1 : 0;
    let still = 0;
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const w = m.water(clampTile(tx + dx), clampTile(tz + dz));
        if (w === Water.river || w === Water.riverDeep) return 0;
        if (w) still = 1;
      }
    return still;
  };
  // Bridges near the chunk, and what of them stands in the stream.
  const spans = road
    ? bridgesIn(
        {
          road: (x, z) => road.road(x, z),
          water: (x, z) => m.water(x, z),
          height: (x, z) => m.height(x, z),
          ford: (x, z) => road.ford?.(x, z) ?? false,
        },
        x0 - 3,
        z0 - 3,
        x0 + CHUNK_SIZE + 2,
        z0 + CHUNK_SIZE + 2,
      )
    : [];
  const piers = spans.flatMap(pierStones);
  const foamAt = (wx: number, wz: number, ux: number, uz: number): number => {
    let foam = 0;
    for (const p of piers) {
      const ex = wx - p.x;
      const ez = wz - p.z;
      const down = ex * ux + ez * uz;
      const off = Math.abs(ex * uz - ez * ux);
      const near = 1 - smooth(p.r, p.r + FOAM_AROUND, Math.sqrt(ex * ex + ez * ez));
      // Behind it a tail that widens and thins as it goes.
      const tail =
        down > 0
          ? (1 - smooth(0.2, FOAM_TRAIL, down)) * (1 - smooth(p.r + 0.05, p.r + 0.2 + down * 0.2, off))
          : 0;
      foam = Math.max(foam, down > -p.r - 0.12 ? near : 0, tail);
    }
    return foam;
  };
  // The pond each still tile belongs to, found once a pond.
  const ponds = new Map<number, PondBox | null>();
  const pondNear = (tx: number, tz: number): PondBox | null => {
    const key = tz * MAP_SIZE + tx;
    let p = ponds.get(key);
    if (p === undefined) {
      const own = m as unknown as { layers?: { water?: ArrayLike<number> } };
      p = null;
      for (let k = 0; k < 9 && !p && own.layers?.water; k++)
        p = pondBox(
          own.layers.water,
          clampTile(tx + (((k + 4) % 9) % 3) - 1),
          clampTile(tz + Math.floor(((k + 4) % 9) / 3) - 1),
        );
      ponds.set(key, p);
    }
    return p;
  };
  const vertex = (wx: number, wz: number, deep: number, still: number, pond: PondBox | null): number => {
    const id = pos.length / 3;
    pos.push(wx, WATER_Y, wz);
    depth.push(deep);
    wakeOut.push(0, 0, 0);
    shadeOut.push(spans.length ? shadeUnder(spans, wx, wz) : 0);
    if (still) {
      flowOut.push(0, 0);
      foamOut.push(pond ? duckweedAt(pond, wx, wz) : 0);
      courseOut.push(wx, wz, 1);
      stirOut.push(0, 1, 9);
      return id;
    }
    if (river) {
      riverPoint(river, wx, wz, lies);
      flowOut.push(lies.dx, lies.dz);
      foamOut.push(piers.length ? foamAt(wx, wz, lies.dx, lies.dz) : 0);
      courseOut.push(lies.s, lies.n, 0);
      stirOut.push(lies.riffle, lies.slack, lies.off);
      return id;
    }
    flowAt(m, wx, wz, dir, drift);
    let calm = 1;
    if (line) {
      courseAt(line, wx, wz, old);
      calm = smooth(STILL_FROM, STILL_BY, old[2]!);
    }
    flowOut.push(drift.x * (1 - calm), drift.y * (1 - calm));
    foamOut.push(foamAt(wx, wz, drift.x, drift.y));
    courseOut.push(old[0]!, old[1]!, calm);
    stirOut.push(0, 0, calm > 0.5 ? 9 : old[1]!);
    return id;
  };
  for (let tz = z0; tz < z0 + CHUNK_SIZE; tz++) {
    for (let tx = x0; tx < x0 + CHUNK_SIZE; tx++) {
      if (!tiles.fine(tx, tz)) continue;
      let wet = false;
      for (let j = 0; j <= GRID; j++) {
        for (let i = 0; i <= GRID; i++) {
          // On the ground's own grid, so the depth runs out exactly where the ground comes through.
          const v = WATER_Y - gridSurfaceY(tiles, tx, tz, i, j, GRID);
          d[j * P + i] = v;
          if (v > -0.01) wet = true;
        }
      }
      if (!wet) continue;
      const still = stillTile(tx, tz);
      const pond = still ? pondNear(tx, tz) : null;
      ids.fill(-1);
      const at = (i: number, j: number): number => {
        const k = j * P + i;
        if (ids[k]! < 0) ids[k] = vertex(tx + i / GRID, tz + j / GRID, d[k]!, still, pond);
        return ids[k]!;
      };
      for (let j = 0; j < GRID; j++) {
        for (let i = 0; i < GRID; i++) {
          // Skip cells that are entirely under the bank.
          const k = j * P + i;
          if (Math.max(d[k]!, d[k + 1]!, d[k + P]!, d[k + P + 1]!) < -0.01) continue;
          const a = at(i, j);
          const b = at(i + 1, j);
          const c = at(i, j + 1);
          const e = at(i + 1, j + 1);
          if ((i + j) % 2 === 0) index.push(a, c, e, a, e, b);
          else index.push(a, c, b, b, c, e);
        }
      }
    }
  }
  // Behind each stone the current parts: a slip of water from just over it down its own streamline.
  if (river)
    for (const s of [...river.stones, ...piers]) {
      if (s.x < x0 || s.z < z0 || s.x >= x0 + CHUNK_SIZE || s.z >= z0 + CHUNK_SIZE) continue;
      if (surfaceY(tiles, s.x, s.z) > WATER_Y - 0.02) continue;
      // (A stone where a bridge was built is under it, and out of the way.)
      if (s.up < 0.3 && road?.road(Math.floor(s.x), Math.floor(s.z))) continue;
      let px = s.x;
      let pz = s.z;
      let last = -1;
      for (let k = 0; k <= WAKE_STEPS; k++) {
        const a = -1.7 + ((WAKE_LONG + 1.7) * k) / WAKE_STEPS;
        riverPoint(river, px, pz, lies);
        const x = k === 0 ? s.x + lies.dx * a * s.r : px;
        const z = k === 0 ? s.z + lies.dz * a * s.r : pz;
        const half = (1.9 + Math.max(0, a) * 0.32) * s.r;
        const strength = 0.55 + 0.45 * lies.riffle - 0.4 * lies.slack;
        for (const side of [-1, 1]) {
          pos.push(x - lies.dz * half * side, WATER_Y + 0.002, z + lies.dx * half * side);
          depth.push(0.1);
          flowOut.push(lies.dx, lies.dz);
          foamOut.push(0);
          courseOut.push(lies.s, lies.n, 0);
          stirOut.push(lies.riffle, lies.slack, lies.off);
          shadeOut.push(0);
          wakeOut.push(a, (half / s.r) * side, strength);
        }
        const id = pos.length / 3 - 2;
        if (last >= 0) index.push(last, last + 1, id + 1, last, id + 1, id);
        last = id;
        const step = ((WAKE_LONG + 1.7) / WAKE_STEPS) * s.r;
        px = x + lies.dx * step;
        pz = z + lies.dz * step;
      }
    }
  tiles.uncache();
  if (index.length === 0) return null;
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  const normals = new Float32Array(pos.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  g.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  g.setAttribute('wdepth', new Float32BufferAttribute(depth, 1));
  g.setAttribute('wflow', new Float32BufferAttribute(flowOut, 2));
  g.setAttribute('wfoam', new Float32BufferAttribute(foamOut, 1));
  g.setAttribute('wcourse', new Float32BufferAttribute(courseOut, 3));
  g.setAttribute('wstir', new Float32BufferAttribute(stirOut, 3));
  g.setAttribute('wwake', new Float32BufferAttribute(wakeOut, 3));
  g.setAttribute('wshade', new Float32BufferAttribute(shadeOut, 1));
  g.setIndex(index);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * The river's nearness over the valley for the dawn haze: `RIVER_HAZE_SIZE` squared bytes, row by
 * row in z, texel i covering tiles [i * 3, i * 3 + 3). 255 over water, easing smoothly to 0 about 9
 * tiles away. Pure.
 */
export function riverNearness(reader: WaterReader): Uint8Array {
  const N = RIVER_HAZE_SIZE;
  const per = MAP_SIZE / N;
  const reach = 9;
  const dist = new Float32Array(N * N).fill(1e9);
  const span = Math.ceil((reach + per * 1.5) / per);
  for (let z = 0; z < MAP_SIZE; z++) {
    for (let x = 0; x < MAP_SIZE; x++) {
      if (!reader.water(x, z)) continue;
      const ti = Math.floor(x / per);
      const tj = Math.floor(z / per);
      for (let j = Math.max(0, tj - span); j <= Math.min(N - 1, tj + span); j++) {
        for (let i = Math.max(0, ti - span); i <= Math.min(N - 1, ti + span); i++) {
          const ex = (i + 0.5) * per - (x + 0.5);
          const ez = (j + 0.5) * per - (z + 0.5);
          // A texel holding the water tile, or touching it, counts as over it.
          const dd = Math.max(0, Math.sqrt(ex * ex + ez * ez) - per * 0.75);
          if (dd < dist[j * N + i]!) dist[j * N + i] = dd;
        }
      }
    }
  }
  const out = new Uint8Array(N * N);
  for (let k = 0; k < out.length; k++) out[k] = Math.round(255 * (1 - smooth(0, reach, dist[k]!)));
  return out;
}

/** The river's course for maps: a centerline (x, z pairs, in tiles) and its width in tiles per sample. */
export interface RiverCourse {
  points: Float32Array;
  widths: Float32Array;
}

/**
 * The river's centerline sampled every 3 tiles from where it enters the valley to where it
 * leaves, in order of increasing coordinate along its long axis (north to south, or west to east, `we`;
 * `flow` names the axis, found from the water's extent when absent). Each sample is the middle of
 * the water run nearest the previous sample (the longest run at the start); its width is the run's
 * length across the course. Empty arrays when there is no water. Pure and deterministic.
 */
export function riverCourse(reader: WaterReader, flow?: 'ns' | 'we'): RiverCourse {
  const STEP = 3;
  let minX = MAP_SIZE;
  let maxX = -1;
  let minZ = MAP_SIZE;
  let maxZ = -1;
  for (let z = 0; z < MAP_SIZE; z++)
    for (let x = 0; x < MAP_SIZE; x++)
      if (reader.water(x, z)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
  if (maxX < 0) return { points: new Float32Array(0), widths: new Float32Array(0) };
  const ns = flow ? flow === 'ns' : maxZ - minZ >= maxX - minX;
  const lo = ns ? minZ : minX;
  const hi = ns ? maxZ : maxX;
  const px: number[] = [];
  const pz: number[] = [];
  const ww: number[] = [];
  let prev = -1;
  const slices: number[] = [];
  for (let s = lo; s <= hi; s += STEP) slices.push(s);
  if (slices[slices.length - 1] !== hi) slices.push(hi);
  for (const s of slices) {
    const runs: [number, number][] = [];
    let start = -1;
    for (let c = 0; c <= MAP_SIZE; c++) {
      const wet = c < MAP_SIZE && (ns ? reader.water(c, s) : reader.water(s, c)) > 0;
      if (wet && start < 0) start = c;
      else if (!wet && start >= 0) {
        runs.push([start, c]);
        start = -1;
      }
    }
    if (runs.length === 0) continue;
    let best = runs[0]!;
    let bestScore = -1e9;
    for (const r of runs) {
      const score = prev < 0 ? r[1] - r[0] : -Math.abs((r[0] + r[1]) / 2 - prev);
      if (score > bestScore) {
        bestScore = score;
        best = r;
      }
    }
    prev = (best[0] + best[1]) / 2;
    px.push(ns ? prev : s + 0.5);
    pz.push(ns ? s + 0.5 : prev);
    ww.push(best[1] - best[0]);
  }
  // A slanting course crosses a slice on the slant: shorten the width to the true cross section.
  for (let k = 0; k < ww.length; k++) {
    const a = Math.max(0, k - 1);
    const b = Math.min(ww.length - 1, k + 1);
    const ex = px[b]! - px[a]!;
    const ez = pz[b]! - pz[a]!;
    const len = Math.sqrt(ex * ex + ez * ez);
    if (len > 1e-6) ww[k] = (ww[k]! * Math.abs(ns ? ez : ex)) / len;
  }
  const points = new Float32Array(px.length * 2);
  for (let k = 0; k < px.length; k++) {
    points[k * 2] = px[k]!;
    points[k * 2 + 1] = pz[k]!;
  }
  return { points, widths: Float32Array.from(ww) };
}

const WATER_GLSL = /* glsl */ `
// Ice. Cracks are the edges of a jittered cell pattern; skate marks are long, gently curving
// scratches along the river; snow lies in drifts toward the banks.
float qIceCracks(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(qHash(i + g), qHash(i + g + 19.7));
      float d = length(g + o - f);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
  return 1.0 - smoothstep(0.0, 0.05, d2 - d1);
}
// \`at\` in the river's own coordinates (or a pond's), \`soft\` a still read of the blotches there, \`lip\` how
// far from the lead the current keeps open.
vec3 qIce(vec2 at, vec4 soft, float depth, float snow, float fine, float lip) {
  // Milk white where it is thick over the shallows, clear and dark over the deep, the river showing through.
  float clear = smoothstep(0.1, 0.4, depth) * smoothstep(0.3, 0.62, soft.a + 0.12);
  vec3 ice = mix(vec3(0.76, 0.84, 0.87), mix(vec3(0.13, 0.27, 0.33), vec3(0.3, 0.45, 0.51), soft.a), clear * 0.8);
  // It has cracked and healed white, over and over.
  ice = mix(ice, vec3(0.88, 0.94, 0.96), qIceCracks(at * vec2(0.8, 1.2)) * (0.25 + 0.45 * clear) * fine);
  // Where folk have been round and round on it.
  float lanes = 0.0;
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float y = at.y + sin(at.x * (0.35 + fk * 0.11) + fk * 2.1) * 0.6;
    lanes += 1.0 - smoothstep(0.0, 0.03, abs(fract(y * 0.8 + fk * 0.31) - 0.5));
  }
  ice = mix(ice, vec3(0.92, 0.95, 0.97), clamp(lanes, 0.0, 1.0) * 0.3 * fine);
  float drift = smoothstep(0.42, 0.66, soft.a * 0.62 + (1.0 - smoothstep(0.02, 0.3, depth)) * 0.42);
  ice = mix(ice, vec3(0.93, 0.95, 0.98), drift * snow * 0.9);
  // Its edge over the current, thin and white.
  return mix(ice, vec3(0.95, 0.98, 1.0), (1.0 - smoothstep(0.0, 0.07, lip)) * 0.85);
}

// Rain on the water: rings that open from a drop and are gone. Two sets, a big and a small.
float qRings(vec2 wp, float rain, float px) {
  float white = 0.0;
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    float per = 1.9 + 1.3 * fk;
    vec2 q = wp * per + fk * 17.3;
    vec2 cell = floor(q);
    float h = qHash(cell + 3.1 * fk);
    if (h > rain * 0.95) continue;
    float t = fract(uClock * (0.5 + 0.35 * qHash(cell + 6.4)) + h * 13.0);
    vec2 o = fract(q) - 0.5 - 0.4 * (vec2(qHash(cell + 5.2), qHash(cell + 9.7)) - 0.5);
    float d = length(o) / per;
    float r = t * 0.17;
    float line = 1.0 - smoothstep(px * 0.5, px * 1.4 + 0.004, abs(d - r));
    float inner = 1.0 - smoothstep(px * 0.5, px * 1.4 + 0.004, abs(d - r * 0.55));
    white = max(white, max(line, inner * 0.6) * (1.0 - t) * (1.0 - t * 0.4));
  }
  return white;
}

// Leaves going down in autumn, one here and there on the current, more of them in the slack, turning as
// they go. Returns the leaf's color and how much of it covers this pixel.
vec4 qLeaves(vec2 at, float many, float px) {
  const vec2 PER = vec2(1.5, 2.1);
  vec2 q = at * PER;
  vec2 cell = floor(q);
  float h = qHash(cell + 2.7);
  if (h > many) return vec4(0.0);
  float h2 = qHash(cell + 7.9);
  float turn = h2 * 40.0 + uClock * (h2 - 0.5) * 0.8;
  vec2 o = (fract(q) - 0.5 - 0.5 * (vec2(qHash(cell + 11.3), h2) - 0.5)) / PER;
  vec2 d = vec2(o.x * cos(turn) + o.y * sin(turn), o.y * cos(turn) - o.x * sin(turn)) / (0.8 + 0.5 * h2);
  // Pointed at both ends, with a darker rib.
  float side = 0.021 * (1.0 - (d.x * d.x) / 0.0018);
  float leaf = 1.0 - smoothstep(side - px * 0.5, side + px * 0.6, abs(d.y));
  leaf *= step(abs(d.x), 0.043);
  float kind = fract(h2 * 7.3);
  vec3 c = kind < 0.45 ? vec3(0.83, 0.52, 0.08) : kind < 0.75 ? vec3(0.62, 0.2, 0.05) : vec3(0.42, 0.24, 0.1);
  return vec4(c * (0.8 + 0.4 * step(0.004, abs(d.y))), leaf);
}

// The surface is laid on in coats over whatever is seen through it: each coat is paint the day lights
// (lit) and light of its own (shine), at a cover. The sheet's own color and alpha come out of the sum.
vec3 qLit = vec3(0.0);
vec3 qShine = vec3(0.0);
float qCover = 0.0;
void qLay(vec3 lit, vec3 shine, float a) {
  qLit = lit * a + qLit * (1.0 - a);
  qShine = shine * a + qShine * (1.0 - a);
  qCover = a + qCover * (1.0 - a);
}
`;

/**
 * Lamplight trembling on the river. Light reflected toward the viewer comes from lamps beyond
 * the point, so the map is read a little farther from the camera, shaken by the ripples' lean
 * (it moves with them), stronger at grazing angles, by night squared; less on ice. None by day or on
 * Low (`uLampWater`).
 */
const WATER_LAMP_GLSL = /* glsl */ `
if (uLampWater > 0.5 && uNight > 0.01) {
  // Three reaches, each shaken a little more, so a lamp lays a long trembling streak.
  vec3 qLampL = qLightMap(wp + qAway * 0.5 + lean * 3.0) * 0.45
    + qLightMap(wp + qAway * 1.3 + lean * 6.0) * 0.35
    + qLightMap(wp + qAway * 2.4 + lean * 9.0) * 0.3;
  qGlints += qLampL * (0.35 + 0.9 * fres) * (uNight * uNight) * (1.0 - qIced * 0.7) * 1.5;
}
`;

/**
 * What the water mirrors. The sky as the dome paints it, by the mirrored ray's climb (the horizon and the
 * band over it far off, the top close by: mixed straight across, a dusk was mud), and over it the standing map's painted reflection of the banks,
 * trees and buildings in their own colors. None of the map on Low or on ice. A bank in the water is
 * dark against the sky in it, so it is laid on thicker.
 */
export const WATER_MIRROR_GLSL = /* glsl */ `
vec3 qSkyR = qSkyPaints(uSky, refl.y) * (1.0 - uNight * 0.6);
float qMirror = mix(0.11, 0.3, still) + fres * 0.68;
float qHold = mix(0.12 + fres * 0.55, qMirror, open);
if (QWATER_RICH && open > 0.01) {
  float slope = viewDir.y / max(length(viewDir.xz), 0.05);
  vec4 met = qStandReflect(wp, qAway, slope, lean * mix(3.4, 1.6, still), r2.a) * open;
  vec3 land = met.rgb * mix(vec3(1.0), uSun, 0.35) * (1.0 - 0.86 * uNight);
  qSkyR = qSkyR * (1.0 - met.a) + land * 0.8;
  qHold = mix(qHold, min(0.84, qHold + 0.4), met.a);
}
// Over the shallows the bed shows through whatever lies in the water.
qHold *= mix(0.3, 1.0, smoothstep(0.0, 0.17, vDepth));
qLay(vec3(0.0), qSkyR, qHold * (1.0 - riff * 0.35) * (1.0 - 0.8 * vShade));
`;

/** The surface, coat by coat (runs in the color step, so the light finds the finished paint). */
const WATER_COATS_GLSL = /* glsl */ `
#include <color_fragment>
vec2 wp = vQWorld.xz;
float still = clamp(vCourse.z, 0.0, 1.0);
// The river freezes from its banks inward, and the current keeps a dark lead open down its deepest line,
// wider over a riffle. Folk skate by the bank (the sim's skatingSpots), well clear of it.
float qIced = 0.0;
float qLip = 1.0;
vec4 qSoft = vec4(0.5);
if (uFrozen > 0.001) {
  qSoft = texture2D(uRipple, mix(vec2(vCourse.x * 0.085, vCourse.y * 0.17), wp * 0.11, still));
  float off = abs(vStir.z + (qSoft.a - 0.5) * 1.5);
  float lead = 0.03 + 0.12 * smoothstep(0.3, 0.7, qSoft.r) + 0.3 * vStir.x;
  qLip = off - lead;
  float grown = smoothstep(0.0, 0.25, uFrozen * 1.25 - 1.0 + clamp(abs(vStir.z) / 1.3, 0.0, 1.0));
  qIced = grown * mix(smoothstep(0.0, 0.02, qLip), 1.0, still);
}
float open = 1.0 - qIced;
float riff = vStir.x * open;
float slack = max(vStir.y, still);
float qPx = length(fwidth(wp));
// The local course (unit length; the valley's axis where the river has none).
float flowLen = length(vFlow);
vec2 fdir = flowLen > 0.02 ? vFlow / flowLen : normalize(uFlow);
vec2 fside = vec2(-fdir.y, fdir.x);
vec3 viewDir = normalize(cameraPosition - vQWorld);
vec2 qAway = -viewDir.xz * inversesqrt(max(dot(viewDir.xz, viewDir.xz), 1e-4));

// Reads of the ripples in the river's own coordinates: a slow broad one, a quicker, finer one, and a
// small one for broken water. Ponds only breathe.
vec2 c1 = mix(vec2(vCourse.x * 0.15 - uClock * 0.055, vCourse.y * 0.29), wp * 0.17 + uClock * vec2(0.005, -0.004), still);
vec2 c2 = mix(vec2(vCourse.x * 0.34 - uClock * 0.15, vCourse.y * 0.57 + 0.37), wp * 0.41 - uClock * vec2(0.007, 0.009), still);
vec4 r1 = texture2D(uRipple, c1);
vec4 r2 = QWATER_RICH ? texture2D(uRipple, c2) : vec4(r1.gr, 0.5, r1.a);
vec4 r3 = texture2D(uRipple, mix(vec2(vCourse.x * 0.8 - uClock * 0.42, vCourse.y * 1.25 + 0.2), wp * 0.9, still));
// How far a point is from the waterline (tiles), however the bed shelves.
float qShore = vDepth / max(fwidth(vDepth), 1e-5) * qPx;
// The surface's lean: calm in the pools, choppy on a riffle, next to none in slack water.
vec2 qRip = (r1.rg - 0.5) * mix(0.3, 0.09, slack) + (r2.rg - 0.5) * (mix(0.2, 0.05, slack) + 0.62 * riff);
vec2 lean = (fdir * qRip.x + fside * qRip.y) * open;
vec3 qGlints = vec3(0.0);

if (vWake.z > 0.001) {
  // Behind a stone: two arms of a V, broken as they go, and a collar of white where the water piles up.
  float a = vWake.x;
  float b = abs(vWake.y);
  float arm = abs(b - 1.05 - max(a, 0.0) * 0.23 + (r2.a - 0.5) * 0.5);
  float w = 0.13 + 0.03 * max(a, 0.0);
  float v = (1.0 - smoothstep(w * 0.45, w, arm)) * smoothstep(-1.1, -0.3, a) * (1.0 - smoothstep(2.0, 7.4, a));
  float ring = length(vWake.xy);
  float collar = smoothstep(0.86, 1.0, ring) * (1.0 - smoothstep(1.14, 1.4, ring)) * (a < 0.2 ? 1.0 : 0.55);
  float white = max(v * 0.75, collar) * smoothstep(0.56, 0.68, r3.b * 0.5 + r2.a * 0.6) * vWake.z * open * clamp(1.0 - qPx * 9.0, 0.0, 1.0);
  if (white < 0.02) discard;
  qLay(uFoam, vec3(0.0), white * 0.85);
} else {
  if (vDepth < 0.0) discard;
  // A breath of the water's own body, more of it with depth (its color is on the bed, qDrown).
  vec3 body = mix(uShallow, uMid, smoothstep(0.02, 0.2, vDepth));
  body = mix(body, uDeep, smoothstep(0.16, 0.42, vDepth)) * (1.0 - 0.3 * uNight);
  qLay(body, vec3(0.0), mix(0.05, 0.3, smoothstep(0.0, 0.4, vDepth)));
  // Under a bridge it lies dark: the vault's own shade, and the vault in it.
  qLay(vec3(0.02, 0.05, 0.05), vec3(0.0), vShade * 0.42 * open);

  vec3 wn = normalize(vec3(-lean.x, 1.0, -lean.y));
  float fres = pow(1.0 - max(dot(wn, viewDir), 0.0), 3.0);
  vec3 refl = reflect(-viewDir, wn);
  ${WATER_MIRROR_GLSL}

  // Sun in the shallows: a net of light on the stones, sliding and closing.
  if (QWATER_RICH) {
    float web = 1.0 - abs((r1.r - 0.5) * 2.6 + (r2.g - 0.5) * 2.6 + (r3.r - 0.5) * 0.7);
    web = smoothstep(0.8, 1.0, web) * smoothstep(0.0, 0.05, vDepth) * (1.0 - smoothstep(0.1, 0.3, vDepth));
    qLay(vec3(0.0), uSun * vec3(1.0, 0.95, 0.74), web * 0.16 * smoothstep(0.1, 0.5, uSunDir.y) * (1.0 - uNight) * open * clamp(1.2 - qPx * 14.0, 0.0, 1.0));
  }

  // The current, drawn as a pen would draw it: families of long lines that follow the banks and slide
  // downstream, pressed and lifted, pale where the surface catches the sky, dark in the dip beside. From
  // farther off they are laid broader, or they would be lost. None in slack water.
  float live = (1.0 - slack) * open * smoothstep(0.02, 0.1, vDepth);
  float near = clamp(1.25 - qPx * 6.0, 0.0, 1.0);
  float fat = smoothstep(0.012, 0.045, qPx) * 0.075;
  float press = (r2.a + r1.a * 0.7 - 0.85) * 0.2;
  // The paint thins and pools along a stroke, and a stroke is softer on its lee side than a cut edge.
  float ink = 0.3 + 0.7 * smoothstep(0.36, 0.64, r1.a * 0.55 + r2.a * 0.45);
  float aa1 = fwidth(r1.b) * 0.8 + 0.004;
  float aa2 = fwidth(r2.b) * 0.8 + 0.004;
  float pale = smoothstep(-aa1, aa1 + 0.03, r1.b + press + fat - ${(STROKE_EDGE + 0.015).toFixed(3)}) * ink;
  float dark = smoothstep(-aa2, aa2 + 0.03, r2.b + press * 0.6 + fat * 0.5 - ${STROKE_EDGE.toFixed(2)}) * (1.0 - pale);
  qLay(uDeep * 0.6, vec3(0.0), dark * 0.34 * near * live);
  qLay(mix(uFoam, uMid, 0.25), uSky * 0.1, pale * 0.62 * (1.0 - 0.33 * uNight) * near * live);

  // White water: on a riffle the current breaks into short dashes; at a bridge's piers; and a thin
  // lace where the water meets the bank, there and gone.
  float broken = max(r3.b, r2.b - 0.03) + (r3.a - 0.5) * 0.2;
  float aa3 = fwidth(broken) * 0.8 + 0.006;
  float churn = riff * (1.0 - smoothstep(0.16, 0.3, vDepth));
  float white = smoothstep(-aa3, aa3, broken - mix(0.9, 0.715, churn)) * step(0.04, churn);
  float fall = vFoam * open * smoothstep(0.0, 0.05, vDepth) * (1.0 - still);
  white = max(white, smoothstep(-aa3, aa3, broken - mix(0.92, 0.68, fall)) * step(0.04, fall) * 0.9);
  float breathe = 0.5 + 0.5 * sin(uClock * 0.7 + r1.a * 14.0);
  float rim = (0.012 + 0.03 * r2.a * r2.a + 0.012 * breathe) * (1.0 + 1.6 * riff);
  float lace = (1.0 - smoothstep(rim, rim + max(qPx, 0.006), qShore)) * smoothstep(0.4, 0.52, r2.a + 0.25 * riff) * open;
  white = max(white, lace * mix(0.7, 0.2, still));
  qLay(uFoam, vec3(0.0), white * 0.9 * (1.0 - 0.35 * uNight));

  // Duckweed, a green skin of small round leaves closed over a pond's one end and coming apart at its edge.
  if (still > 0.5 && vFoam > 0.01) {
    vec4 leaf = texture2D(uBed, wp * 0.93 + 0.3);
    float skin = smoothstep(0.0, 0.12, vFoam * 1.25 + leaf.b * 0.5 + (r2.a - 0.5) * 0.7 - 0.85) * open;
    vec3 green = mix(vec3(0.1, 0.24, 0.04), vec3(0.4, 0.58, 0.12), leaf.r * (0.45 + 0.55 * leaf.b));
    green = mix(green, green * vec3(1.15, 0.8, 0.5), uAutumn * 0.6);
    qLay(green * (0.85 + 0.3 * r1.a), vec3(0.0), skin * 0.96 * smoothstep(0.0, 0.03, vDepth));
  }

  // What rides on it: leaves in autumn, the rain's rings.
  if (uAutumn > 0.02) {
    vec4 leaf = qLeaves(mix(vec2(vCourse.x - uClock * 0.4, vCourse.y), wp, still), uAutumn * (0.22 + 0.4 * slack), qPx);
    qLay(leaf.rgb * (1.0 - 0.4 * uNight), vec3(0.0), leaf.a * open * clamp(1.5 - qPx * 16.0, 0.0, 1.0));
  }
  if (uRain > 0.01)
    qLay(uFoam, uSky * 0.1, qRings(wp, uRain, qPx) * 0.55 * open * clamp(1.4 - qPx * 14.0, 0.0, 1.0));

  // Frozen: ice over the water, and the sky on the ice.
  if (qIced > 0.001) {
    float fine = clamp(1.0 - qPx * 5.0, 0.0, 1.0);
    vec2 at = mix(vCourse.xy, wp, still);
    qLay(qIce(at, qSoft, vDepth, uSnow, fine, mix(qLip, 1.0, still)) * (1.0 - 0.25 * uNight), vec3(0.0), 0.97 * qIced);
    float glaze = 0.06 + fres * 0.5;
    qLay(vec3(0.0), mix(uSky, uSkyTop, 0.4) * (1.0 - uNight * 0.6), glaze * qIced * 0.6);
  }

  // The sun on the water. A low sun lays a broad warm path toward the viewer; in it, and under a high
  // sun too, small dashes flash where a ripple tips its light at the eye.
  vec3 sunD = normalize(uSunDir);
  float day = (1.0 - uNight) * (1.0 - qIced * 0.8);
  float pdot = max(dot(reflect(-viewDir, normalize(vec3(-lean.x * 0.4, 1.0, -lean.y * 0.4))), sunD), 0.0);
  qGlints += uSun * pow(pdot, 7.0) * 0.3 * (1.0 - smoothstep(0.12, 0.5, sunD.y)) * day * open;
  if (QWATER_RICH) {
    // Dashes lie level across the view, as light on water does.
    vec2 g = vec2(dot(wp, vec2(-qAway.y, qAway.x)) * 0.62, dot(wp, qAway) * 1.9);
    vec2 tip = (texture2D(uRipple, g + vec2(uClock * 0.021, -uClock * 0.034)).rg - 0.5) * (0.62 + 0.5 * riff) * (1.0 - 0.6 * still);
    vec3 gn = normalize(vec3(-lean.x - tip.x, 1.0, -lean.y - tip.y));
    float flash = max(dot(reflect(-viewDir, gn), sunD), 0.0);
    float spark = smoothstep(0.955, 0.985, flash) * clamp(1.0 - qPx * 11.0, 0.0, 1.0);
    // By night the moon's dashes are fewer and fainter, but there.
    qGlints += uSun * spark * 1.5 * (1.0 - 0.6 * uNight) * (1.0 - qIced * 0.8);
  }
  QOTI_LAMPS
}
QOTI_BURSTS
qGlints *= 1.0 - 0.85 * vShade;
float qA = clamp(qCover, 0.01, 1.0);
diffuseColor = vec4(qLit / qA, qA);
`;

function createWaterMaterial(env: WorldEnv, flow: Vector2, stand: StandMap): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
  const shallow = new Color(palette.riverShallow);
  const mid = new Color(palette.riverMid);
  const deep = new Color(palette.riverDeep);
  const foam = new Color(palette.foam);
  // Lamplight on the river from the light map (not with ?debug&lights=loop; off on Low).
  const map = !LIGHT_LOOP;
  m.onBeforeCompile = (shader) => {
    if (map) Object.assign(shader.uniforms, lightMapUniforms(env), lampQuality(env));
    Object.assign(shader.uniforms, {
      // The river flows on the running clock, at rest too (it is a moving layer: an idle frame
      // draws it over the kept picture anyway).
      uClock: env.time,
      uSkyTop: env.skyTop,
      uBand: SKY_BAND,
      uAutumn: env.autumn,
      uRain: env.rainfall,
      ...stand.uniforms,
      uRipple: { value: riverSheets().ripple },
      uBed: { value: riverSheets().bed },
      uNight: env.night,
      uSky: env.sky,
      uSun: env.sunColor,
      uSunDir: env.sunDir,
      uFlow: { value: flow },
      uFrozen: env.frozen,
      uBursts: SKY_BURSTS.at,
      uBurstColor: SKY_BURSTS.color,
      uSnow: env.snow,
      uShallow: { value: shallow },
      uMid: { value: mid },
      uDeep: { value: deep },
      uFoam: { value: foam },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'attribute float wdepth;',
          'attribute vec2 wflow;',
          'attribute float wfoam;',
          'attribute vec3 wcourse;',
          'attribute vec3 wstir;',
          'attribute vec3 wwake;',
          'attribute float wshade;',
          'varying float vShade;',
          'varying vec3 vCourse;',
          'varying float vDepth;',
          'varying vec2 vFlow;',
          'varying float vFoam;',
          'varying vec3 vStir;',
          'varying vec3 vWake;',
          'varying vec3 vQWorld;',
        ].join('\n'),
      )
      .replace(
        '#include <project_vertex>',
        [
          '#include <project_vertex>',
          'vQWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
          'vDepth = wdepth;',
          'vFlow = wflow;',
          'vFoam = wfoam;',
          'vCourse = wcourse;',
          'vStir = wstir;',
          'vWake = wwake;',
          'vShade = wshade;',
        ].join('\n'),
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'uniform float uClock;',
          'uniform vec3 uSkyTop;',
          'uniform vec3 uBand;',
          'uniform float uAutumn;',
          'uniform float uRain;',
          'uniform sampler2D uRipple;',
          'uniform sampler2D uBed;',
          'uniform float uNight;',
          'uniform vec3 uSky;',
          'uniform vec3 uSun;',
          'uniform vec3 uSunDir;',
          'uniform vec2 uFlow;',
          'uniform float uFrozen;',
          'uniform float uSnow;',
          'uniform vec3 uShallow;',
          'uniform vec3 uMid;',
          'uniform vec3 uDeep;',
          'uniform vec3 uFoam;',
          'varying vec3 vCourse;',
          'varying float vDepth;',
          'varying vec2 vFlow;',
          'varying float vFoam;',
          'varying vec3 vStir;',
          'varying vec3 vWake;',
          'varying float vShade;',
          'varying vec3 vQWorld;',
          map ? `${LIGHT_MAP_GLSL}\nuniform float uLampWater;` : '',
          // Low (no lamp water) reads the ripples twice, mirrors the sky alone and flashes no dashes.
          `uniform vec4 uBursts[${BURSTS}];\nuniform vec3 uBurstColor[${BURSTS}];`,
          map ? '#define QWATER_RICH (uLampWater > 0.5)' : '#define QWATER_RICH true',
          NOISE_GLSL,
          SKY_PAINTS_GLSL,
          STAND_GLSL,
          WATER_GLSL,
        ].join('\n'),
      )
      .replace(
        '#include <color_fragment>',
        WATER_COATS_GLSL.replace('QOTI_LAMPS', map ? WATER_LAMP_GLSL : '').replace(
          'QOTI_BURSTS',
          WATER_BURSTS_GLSL,
        ),
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (qShine + qGlints) / qA;',
      );
  };
  m.customProgramCacheKey = () => (map ? 'qoti-water-lightmap' : 'qoti-water');
  return m;
}

export function waterLayer(): RenderLayer {
  let chunks: ChunkedMeshes | null = null;
  let material: MeshLambertMaterial | null = null;
  let env: WorldEnv | null = null;
  let start: readonly number[] = [0, 0, 0, 0];
  let mirror: LayerContext['mirror'] | null = null;
  let banks: BankDecor | null = null;
  // The river's line (found again when the water changes) and what the water mirrors.
  let course: CourseLine | null | undefined;
  let stand: StandMap | null = null;
  let standTiles: SurfaceTiles | null = null;
  // What the map has to catch up with: all of it (the ground or the water changed), or only the
  // trees in these rects, the town, the bridges in those. One catch-up serves a burst of changes.
  let standDue = 0;
  let standAll = false;
  let standTown = false;
  let standTrees: Rect[] = [];
  let standRoads: Rect[] = [];
  let standPainted = -Infinity;
  const paintStand = () => {
    if (!stand || !standTiles || !mirror) return;
    if (standAll) {
      const t = standTiles;
      t.cache(0, 0, MAP_SIZE - 1, MAP_SIZE - 1);
      stand.paint(mirror, (x, z) => surfaceY(t, x, z) - WATER_Y);
      t.uncache();
      standPainted = performance.now();
    } else stand.repaint(mirror, standTrees, standTown, standRoads);
    standDue = 0;
    standAll = false;
    standTown = false;
    standTrees = [];
    standRoads = [];
  };

  return {
    id: 'water',
    motion: 'moving',
    init(ctx: LayerContext) {
      env = ctx.env ?? createWorldEnv(new PerspectiveCamera());
      mirror = ctx.mirror;
      banks = new BankDecor(mirror);
      setRiverHaze(env.haze, riverNearness(mirror));
      const flow = ctx.mirror.meta.flow === 'ns' ? new Vector2(0, 0.35) : new Vector2(0.35, 0);
      // (Every building in the Mirror is a whole view; the map only asks for the few by the water.)
      stand = new StandMap((b) => standTint(b as BuildingView));
      standTiles = new SurfaceTiles(ctx.mirror);
      standAll = true;
      paintStand();
      material = createWaterMaterial(env, flow, stand);
      const tiles = new SurfaceTiles(ctx.mirror);
      const m = ctx.mirror;
      chunks = new ChunkedMeshes(
        ctx.scene,
        material,
        (cx, cz) => {
          if (course === undefined) course = courseLine(m, m.meta.flow === 'we' ? 'we' : 'ns');
          return waterGeometry(tiles, cx, cz, { course });
        },
        2,
        true,
        4,
      );
      chunks.markAll();
      chunks.rebuild(Infinity, nearOf(env, ctx.mirror.meta.startArea), FIRST_FRAME_RADIUS);
      start = ctx.mirror.meta.startArea;
    },
    update(change) {
      if (!chunks) return;
      if (change.full) chunks.markAll();
      let wet = change.full;
      // The standing map follows the trees and the town a few seconds behind, repainting only round
      // what differs; the ground or the water changing paints all of it, at most every ten seconds.
      const all = change.full || change.rects.has('height') || change.rects.has('water');
      const trees = change.rects.get('tree');
      const roads = change.rects.get('road');
      if (all || trees || roads || change.buildings) {
        if (all) standAll = true;
        if (trees) standTrees.push(...trees);
        if (roads) standRoads.push(...roads);
        if (change.buildings) standTown = true;
        const now = performance.now();
        const due = standAll
          ? Math.max(now + STAND_DELAY, standPainted + STAND_ALL_EVERY)
          : now + STAND_PART_DELAY;
        if (!standDue || (standAll && due > standDue)) standDue = due;
      }
      if (change.decor) for (const rect of banks?.changed() ?? []) chunks.markRect(rect, 2);
      for (const layer of ['water', 'height', 'occupant', 'road'] as const) {
        // The flow reads the water a few tiles out, and foam reaches a bridge's neighbors.
        const pad = layer === 'water' ? 6 : 2;
        for (const rect of change.rects.get(layer) ?? []) {
          chunks.markRect(rect, pad);
          if (layer === 'water') wet = true;
        }
      }
      if (wet) course = undefined;
      if (wet && env && mirror) setRiverHaze(env.haze, riverNearness(mirror));
    },
    frame() {
      if (standDue && performance.now() >= standDue) paintStand();
      const rebuilt = chunks ? chunks.rebuild(3, nearOf(env ?? undefined, start)) : false;
      return rebuilt || !!env?.motion;
    },
    dispose() {
      chunks?.dispose();
      material?.dispose();
      stand?.dispose();
    },
  };
}
