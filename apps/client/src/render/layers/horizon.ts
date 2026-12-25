import { palette } from '@qoti/art';
import { MAP_SIZE } from '@qoti/sim';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
} from 'three';
import type { Mirror } from '../../state/mirror';
import { hash2 } from '../coords';
import { createWorldEnv, NOISE_GLSL, type WorldEnv } from '../env';
import { meadowPaint } from '../meadowPaint';
import { SurfaceTiles, surfaceY, WATER_Y, type SurfaceReader } from '../surface';
import { SNOW_GLSL } from '../snowfield';
import { WASH_GLSL } from '../washes';
import type { LayerContext, RenderLayer } from './types';

/**
 * Horizon: the land that goes on past the valley, in one mesh and one draw. The near hills are the
 * county next door: grass in the valley's own washes, a patchwork of hedged fields on the gentler
 * slopes and woods whose crowns catch the sun, joined to the rim's surface at their inner edge so no
 * line shows where the valley stops. Behind them ridge after ridge goes blue and pale, and the sky
 * stands over the last (`layers/sky.ts`). The river leaves as a narrowing channel that winds away into
 * the haze. Built once, from the shared map and a seed from the valley's meta, so both players see the
 * same country.
 *
 * The material is the terrain's kind of light (Lambert, the sun, the sky's fill, cloud shadows, the
 * hour's fog), so the two meet at one color at every hour; what the land is made of is painted in the
 * fragment shader from the world point.
 */

/** Rows of the rings, in tiles out from the valley's boundary: close together where the eye is. */
// A crest just outside the rim rises above the rim's edge, so from a far camera no straight edge of
// the valley's square shows.
const ROWS = [0, 0.4, 2, 5, 9, 14, 20, 27, 36, 47, 60, 76, 96, 122, 156, 205, 285, 410];
/** Hill amplitude (world units above the base) at the control distances. */
const AMP_AT = [
  [0, 0],
  [30, 13],
  [80, 17],
  [150, 30],
  [250, 41],
  [410, 52],
] as const;
/** Outline points per valley side, and arc steps per corner. */
const SIDE_SEGS = 48;
const CORNER_STEPS = 9;
/** Reach and look of the river's channel in the near band. */
const CHANNEL_LENGTH = 90;
const CHANNEL_Y = WATER_Y - 0.02;
const TROUGH_Y = WATER_Y - 0.3;
/** How far the inner edge sits under the terrain. */
const SINK = 0.03;
/** How far in from the edge the ground there is sampled, in tiles. */
const EDGE_DEEP = 3;
/** How high a wood stands over its hill (world units). */
const CANOPY = 1.5;

export interface RiverExit {
  /** The point on the valley's boundary where the river leaves, and the outward direction. */
  x: number;
  z: number;
  nx: number;
  nz: number;
  /** Tiles of water across the exit. */
  width: number;
}

export interface HorizonInput {
  size: number;
  seed: number;
  /** The terrain's surface height at a point on the valley's boundary (or just inside). */
  edgeY(px: number, pz: number): number;
  exits: RiverExit[];
}

export interface HorizonBuild {
  geometry: BufferGeometry;
  triangles: number;
  /** Vertices of the outline (one ring), and the rows built, for tests. */
  outlineCount: number;
  rows: number;
}

interface OutlinePoint {
  bx: number;
  bz: number;
  nx: number;
  nz: number;
  /** An exit's edge or middle: sampled exactly (the edge ones a little onto the rim), not by window. */
  exact?: number;
}

/** Each side: its start corner (as a share of the size), direction along it, outward normal. */
const SIDES = [
  { x: 0, z: 0, tx: 1, tz: 0, nx: 0, nz: -1 },
  { x: 1, z: 0, tx: 0, tz: 1, nx: 1, nz: 0 },
  { x: 1, z: 1, tx: -1, tz: 0, nx: 0, nz: 1 },
  { x: 0, z: 1, tx: 0, tz: -1, nx: -1, nz: 0 },
] as const;

/** The valley's outline: points along each side, and arcs round each corner (a rounded square). */
export function outlineOf(size: number, exits: readonly RiverExit[] = []): OutlinePoint[] {
  const out: OutlinePoint[] = [];
  for (let s = 0; s < 4; s++) {
    const a = SIDES[s]!;
    // Points along the side: regular ones, but where the river leaves there are points on the
    // notch's two edges and its middle instead, so the hills' inner edge follows the notch.
    const along: { u: number; exact?: number }[] = [];
    const notches = exits
      .filter((e) => e.nx === a.nx && e.nz === a.nz)
      .map((e) => ({ c: (e.x - a.x * size) * a.tx + (e.z - a.z * size) * a.tz, w: e.width }));
    for (let j = 0; j <= SIDE_SEGS; j++) {
      const u = (j / SIDE_SEGS) * size;
      if (notches.some((q) => Math.abs(u - q.c) < q.w / 2 + 5)) continue;
      along.push({ u });
    }
    for (const q of notches) {
      // The notch's two walls, nearly upright like the terrain's, and its floor between them.
      along.push(
        { u: q.c - q.w / 2, exact: -0.6 },
        { u: q.c - q.w / 2 + 0.3, exact: 0.6 },
        { u: q.c + q.w / 2 - 0.3, exact: -0.6 },
        { u: q.c + q.w / 2, exact: 0.6 },
      );
    }
    along.sort((p, q) => p.u - q.u);
    for (const { u, exact } of along) {
      out.push({ bx: a.x * size + a.tx * u, bz: a.z * size + a.tz * u, nx: a.nx, nz: a.nz, exact });
    }
    // The corner at this side's end: its normal turns from this side's to the next one's.
    const endX = (a.x + a.tx) * size;
    const endZ = (a.z + a.tz) * size;
    for (let k = 1; k < CORNER_STEPS; k++) {
      const th = (k / CORNER_STEPS) * (Math.PI / 2);
      const c = Math.cos(th);
      const sn = Math.sin(th);
      out.push({ bx: endX, bz: endZ, nx: a.nx * c + a.tx * sn, nz: a.nz * c + a.tz * sn });
    }
  }
  return out;
}

function smooth(u: number): number {
  const t = u < 0 ? 0 : u > 1 ? 1 : u;
  return t * t * (3 - 2 * t);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Smooth value noise in [0, 1], one lattice cell per `scale` tiles. */
function vnoise(x: number, z: number, scale: number, seed: number): number {
  const fx = x / scale;
  const fz = z / scale;
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const u = smooth(fx - ix);
  const v = smooth(fz - iz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return mix(mix(a, b, u), mix(c, d, u), v);
}

function ampAt(d: number): number {
  for (let i = 1; i < AMP_AT.length; i++) {
    const [d1, a1] = AMP_AT[i]!;
    if (d <= d1) {
      const [d0, a0] = AMP_AT[i - 1]!;
      return mix(a0, a1, smooth((d - d0) / (d1 - d0)));
    }
  }
  return AMP_AT[AMP_AT.length - 1]![1];
}

/** Finds where the river leaves the valley: the widest run of water tiles on each side, if any. */
export function findRiverExits(size: number, waterAt: (tx: number, tz: number) => boolean): RiverExit[] {
  const exits: RiverExit[] = [];
  for (let s = 0; s < 4; s++) {
    const a = SIDES[s]!;
    let best: { start: number; len: number } | null = null;
    let start = -1;
    for (let i = 0; i <= size; i++) {
      let wet = false;
      if (i < size) {
        const tx = a.nx === 0 ? i : a.nx > 0 ? size - 1 : 0;
        const tz = a.nz === 0 ? i : a.nz > 0 ? size - 1 : 0;
        wet = waterAt(tx, tz);
      }
      if (wet && start < 0) start = i;
      if (!wet && start >= 0) {
        if (!best || i - start > best.len) best = { start, len: i - start };
        start = -1;
      }
    }
    if (!best) continue;
    const mid = best.start + best.len / 2;
    exits.push({
      x: a.nx === 0 ? mid : a.nx > 0 ? size : 0,
      z: a.nz === 0 ? mid : a.nz > 0 ? size : 0,
      nx: a.nx,
      nz: a.nz,
      width: best.len,
    });
  }
  return exits;
}

/** The seed for a valley: a hash of its meta, the same on both screens. */
export function horizonSeed(meta: {
  startArea: readonly number[];
  valleyGate: readonly number[];
  flow: string;
}): number {
  let s = 17;
  for (const v of [...meta.startArea, ...meta.valleyGate, meta.flow === 'ns' ? 1 : 2])
    s = (Math.imul(s, 31) + v) | 0;
  return Math.floor(hash2(s, s >>> 7, 91) * 65536);
}

/** An sRGB hex as a GLSL vec3 in 0 to 1 (for qSrgb). */
function glslHex(hex: number): string {
  const c = (v: number): string => (v / 255).toFixed(4);
  return `vec3(${c((hex >> 16) & 255)}, ${c((hex >> 8) & 255)}, ${c(hex & 255)})`;
}

const COL_NEAR = new Color().setHex(palette.horizonNear);
const COL_FAR = new Color().setHex(palette.horizonFar);
const COL_RIVER = new Color().setHex(palette.riverMid);

/** Vertex attributes grow as plain arrays, then become one indexed geometry. */
class Soup {
  pos: number[] = [];
  col: number[] = [];
  /** Per vertex: tiles out from the valley, woods weight, and what it is (0 land, 1 the river). */
  meta: number[] = [];
  idx: number[] = [];
  vertex(x: number, y: number, z: number, c: Color, out: number, woods: number, river: number): number {
    this.pos.push(x, y, z);
    this.col.push(c.r, c.g, c.b);
    this.meta.push(out, woods, river);
    return this.pos.length / 3 - 1;
  }
}

/** Builds the horizon: pure and deterministic from its input. */
export function buildHorizon(input: HorizonInput): HorizonBuild {
  const { size, seed } = input;
  // The river winds on into the hills: its sideways drift (tiles) at a distance past the rim.
  const meander = (e: RiverExit, along: number): number =>
    Math.sin(along * 0.075 + (seed % 97) * 0.13 + e.x * 0.01) * Math.min(Math.max(along, 0) * 0.3, 9);
  const outline = outlineOf(size, input.exits);
  const n = outline.length;
  const soup = new Soup();

  // The rim's surface at each outline point, the lowest of three samples along the edge so the
  // inner edge stays a hair under the terrain; and the mean as the hills' base level.
  const rim: number[] = [];
  /** How steeply the ground comes up to its edge at each point (a rise of one a tile at most). */
  const steep: number[] = [];
  /**
   * And how far its edge rises over this mesh's between one point and the next: right behind it the land comes
   * up by as much, so none of the hill is hidden there and the pen finds no step to draw.
   */
  const skirt: number[] = [];
  let mean = 0;
  const clamp = (v: number) => Math.min(size - 1e-3, Math.max(1e-3, v));
  for (let i = 0; i < n; i++) {
    const o = outline[i]!;
    // Samples along the edge (its tangent is the normal turned a quarter), a hair inside.
    const tx = -o.nz;
    const tz = o.nx;
    let y = Infinity;
    for (const k of o.exact === undefined ? [-4, 0, 4] : [o.exact]) {
      y = Math.min(y, input.edgeY(clamp(o.bx + tx * k - o.nx * 0.002), clamp(o.bz + tz * k - o.nz * 0.002)));
    }
    rim.push(y - SINK);
    mean += y;
    const inside = input.edgeY(clamp(o.bx - o.nx * 1.5), clamp(o.bz - o.nz * 1.5));
    steep.push(o.exact === undefined ? Math.min(1, Math.max(0, (y - inside) / 1.5)) : 0);
    let top = y;
    for (let k = -4; k <= 4 && o.exact === undefined; k++)
      top = Math.max(top, input.edgeY(clamp(o.bx + tx * k), clamp(o.bz + tz * k)));
    skirt.push(o.exact === undefined ? Math.min(1.4, top - y + SINK + 0.05) : 0);
  }
  mean /= n;
  const base = Math.max(mean, 1);

  const troughAt = (x: number, z: number): number => {
    let t = 0;
    for (const e of input.exits) {
      const along = (x - e.x) * e.nx + (z - e.z) * e.nz;
      if (along < -2) continue;
      const lat = Math.abs((x - e.x) * e.nz - (z - e.z) * e.nx - meander(e, along));
      // The river's own valley opens as it goes and rises slowly into the far hills: no wall at its end.
      const w = 5 + e.width * 0.5 + Math.max(0, along) * 0.12;
      const lengthFade = 1 - smooth((along - CHANNEL_LENGTH * 0.45) / (CHANNEL_LENGTH * 2.1));
      t = Math.max(t, (1 - smooth((lat - w) / (10 + Math.max(0, along) * 0.2))) * lengthFade);
    }
    return t;
  };

  const heightAt = (i: number, d: number, x: number, z: number): number => {
    const soft =
      0.55 * vnoise(x, z, 46, seed) + 0.3 * vnoise(x, z, 19, seed + 7) + 0.15 * vnoise(x, z, 8, seed + 13);
    // Farther out the hills fold into ridges, long ones, so the last of the land is a skyline.
    const r1 = 1 - Math.abs(2 * vnoise(x, z, 118, seed + 61) - 1);
    const r2 = 1 - Math.abs(2 * vnoise(x, z, 52, seed + 67) - 1);
    const h = mix(soft, 0.62 * r1 * r1 + 0.26 * r2 + 0.12 * soft, smooth((d - 70) / 110));
    // The crest: hills outside the rim, 1.5 to 6.5 above its edge, rising over nine tiles (over three they
    // stood as a wall round the valley).
    // They go on up from the edge as steeply as the ground comes to it: a shelf there would hide behind the
    // edge, and the pen would draw the whole of it as a line across the woods.
    const on = steep[i]!;
    const swell = smooth(d / 9) * (1.5 + 5 * vnoise(x, z, 14, seed + 51)) * (1 - 0.55 * on);
    const crest = (swell + (on * d) / (1 + d / 6)) * (1 - smooth((d - 14) / 22));
    const behind = skirt[i]! * smooth(d / 0.4) * (1 - smooth((d - 0.4) / 5));
    let y = mix(rim[i]!, base, smooth(d / 40)) + ampAt(d) * h * 1.25 + crest + behind;
    y = mix(y, TROUGH_Y, troughAt(x, z) * smooth(d / 14));
    return y;
  };

  // Rings of hills.
  const ring: number[][] = [];
  for (let r = 0; r < ROWS.length; r++) {
    const d = ROWS[r]!;
    const row: number[] = [];
    for (let i = 0; i < n; i++) {
      const o = outline[i]!;
      const x = o.bx + o.nx * d;
      const z = o.bz + o.nz * d;
      // Woods on about a third of the near land, thinning toward the far ridges; the shader frays
      // their edges and draws the crowns, the mesh only lifts them.
      const wn = 0.68 * vnoise(x, z, 34, seed + 29) + 0.32 * vnoise(x, z, 13, seed + 31);
      const woods = smooth((wn - 0.42) / 0.16) * smooth((d - 1) / 4) * (1 - troughAt(x, z));
      const y = heightAt(i, d, x, z) + CANOPY * woods * (1 - smooth((d - 90) / 80));
      const c = COL_NEAR.clone().lerp(COL_FAR, smooth((d - 90) / 160));
      // A little tonal drift so the slopes are painted, not flat.
      c.multiplyScalar(0.9 + 0.2 * vnoise(x, z, 26, seed + 3));
      row.push(soup.vertex(x, y, z, c, d, woods, 0));
    }
    ring.push(row);
  }
  for (let r = 0; r + 1 < ROWS.length; r++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = ring[r]![i]!;
      const b = ring[r]![j]!;
      const c = ring[r + 1]![j]!;
      const d = ring[r + 1]![i]!;
      soup.idx.push(a, b, c, a, c, d);
    }
  }
  const landEnd = soup.idx.length;

  // The river's channels: a ribbon that narrows and takes the hills' color as it goes.
  const CH_ROWS = 12;
  for (const e of input.exits) {
    const tx = -e.nz;
    const tz = e.nx;
    const w0 = Math.max(2.2, e.width * 0.5);
    const rows: [number, number][] = [];
    for (let k = 0; k < CH_ROWS; k++) {
      const a = 0.3 + (k / (CH_ROWS - 1)) * (CHANNEL_LENGTH - 0.3);
      const t = k / (CH_ROWS - 1);
      // It narrows as it goes and winds away into the haze, rather than ending at a stub.
      const w = w0 * (1 - 0.6 * t);
      const m = meander(e, a);
      const x = e.x + e.nx * a - tx * m;
      const z = e.z + e.nz * a - tz * m;
      const l = soup.vertex(x - tx * w, CHANNEL_Y, z - tz * w, COL_RIVER, a, 0, 1);
      const rr = soup.vertex(x + tx * w, CHANNEL_Y, z + tz * w, COL_RIVER, a, 0, 1);
      rows.push([l, rr]);
    }
    for (let k = 0; k + 1 < CH_ROWS; k++) {
      const [l0, r0] = rows[k]!;
      const [l1, r1] = rows[k + 1]!;
      soup.idx.push(l0, r0, r1, l0, r1, l1);
    }
  }
  const channelsEnd = soup.idx.length;

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(soup.pos), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(soup.col), 3));
  geometry.setAttribute('aMeta', new BufferAttribute(new Float32Array(soup.meta), 3));
  geometry.setIndex(soup.idx);
  geometry.computeVertexNormals();
  // The channels' ribbons face up by hand, so the light lies flat on the water.
  const normal = geometry.getAttribute('normal') as BufferAttribute;
  for (let t = landEnd; t < channelsEnd; t++) normal.setXYZ(soup.idx[t]!, 0, 1, 0);
  normal.needsUpdate = true;
  geometry.computeBoundingSphere();
  return { geometry, triangles: soup.idx.length / 3, outlineCount: n, rows: ROWS.length };
}

/**
 * Woods along the valley's edge in world space, the same on both sides of it, so the ground's
 * rim (`qRim` in ground.ts) and the horizon's crest paint one ragged band of woods across the line
 * where they meet. `d` is tiles outside the valley's edge (negative inside). Needs `NOISE_GLSL`.
 */
export const RIM_WOODS_GLSL = /* glsl */ `
float qRimWoods(vec2 wp, float d) {
  float n = qFbm(wp * 0.1 + 3.7);
  float hug = 1.0 - smoothstep(0.0, 5.0, abs(d + 1.0));
  return smoothstep(0.46, 0.6, n + 0.06 * hug) * (1.0 - smoothstep(7.0, 13.0, abs(d)));
}
`;

/**
 * A wood as paint: small crowns, lit on top and cool at the foot, the nearer standing before the farther, in
 * greens that go by groves; thinning at its edge to single trees out on the grass. The rim of the ground
 * (`qRim`) and the country beyond lay the same one. Needs `NOISE_GLSL`.
 */
export const CROWNS_GLSL = /* glsl */ `
// Where a crown stands on a slope: the map's own place, drawn out up a steep one so a crown there is round
// too and not a scale as tall as the hill. n is the ground's normal, y its height.
vec2 qCrownAt(vec2 wp, float y, vec3 n) { return wp - n.xz * (y - 5.0) / (1.0 + max(n.y, 0.0)); }
// Oaks; ash and birch, lighter and yellower; here and there a stand that is dark and cool.
vec3 qGrove(vec3 oak, vec4 blot, vec4 broad) {
  float g = blot.r * 0.62 + broad.b * 0.38;
  vec3 c = mix(oak, oak * vec3(1.75, 1.3, 0.74), smoothstep(0.55, 0.64, g));
  return mix(c, oak * vec3(0.7, 0.84, 1.02), smoothstep(0.42, 0.33, g));
}
// The grass between the woods once the trees are bare: old straw, whatever green it had.
vec3 qOldGrass(vec3 c, vec4 blot, vec4 laid, float bare) {
  return mix(c, mix(qSrgb(vec3(0.74, 0.67, 0.48)), qSrgb(vec3(0.6, 0.53, 0.44)), blot.b) * (0.8 + 0.4 * laid.r), bare * 0.8);
}
// w is how thick the wood stands (0 to 1), eye and sun the ways to them over the ground, px a pixel in tiles,
// away the eye's distance, fine the small brush's dabs there (washes.ts), white and snow the snow there and how
// much of it lies, bare how far its leaves are down. rgb its color, a how much of the place it takes.
vec4 qCrowns(vec2 at, float w, vec3 leaf, vec2 eye, vec2 sun, float px, float away, vec4 fine, vec3 white, float snow, float bare) {
  if (w < 0.02) return vec4(leaf, 0.0);
  const float CROWNS = 1.65;
  // The dabs ruffle every edge: a crown is leaves, not a ball.
  vec2 g = at * CROWNS + (fine.ra - 0.5) * vec2(0.5, 1.0);
  vec2 b = floor(g);
  float front = -1e6;
  float gap = 9.0;
  vec2 off = vec2(0.0);
  float id = 0.5;
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++) {
      vec2 c = b + vec2(float(i), float(j));
      float h = qHash(c + 5.3);
      // A tree stands or it does not, so a wood's edge is trees and not a line.
      if (w + (h - 0.5) * 0.9 < 0.5) continue;
      vec2 m = c + 0.5 + (vec2(qHash(c + 3.1), qHash(c + 8.7)) - 0.5) * 0.7;
      vec2 o = (g - m) / (0.46 + 0.4 * qHash(c + 1.9));
      float d = dot(o, o);
      gap = min(gap, d);
      float nearer = dot(m, eye);
      if (d < 1.0 && nearer > front) { front = nearer; off = o; id = h; }
    }
  bool on = front > -1e5;
  vec3 body = leaf * (0.84 + 0.36 * fract(id * 7.31));
  float lit = dot(off, normalize(sun + 1e-4)) * 0.3 - dot(off, eye) * 0.6 + (fine.a - 0.5) * 1.6 + (fine.r - 0.5) * 0.4;
  // (Shade is blue in a leaf and only dim among twigs.)
  vec3 dim = mix(vec3(0.46, 0.64, 0.76), vec3(0.74, 0.7, 0.76), bare);
  vec3 col = mix(body * (dim + 0.03), body, smoothstep(-0.7, 0.05, lit));
  col = mix(col, body * vec3(1.55, 1.36, 0.92), smoothstep(0.1, 0.75, lit) * 0.85);
  // Snow lies on the tops of them.
  col = mix(col, white, snow * smoothstep(-0.5, 0.9, lit + (fine.g - 0.5) * 0.9) * 0.62);
  // Between them it is dim in the thick of the wood, and out at its edge there is grass with their shade on it.
  if (!on) col = leaf * dim;
  float there = on ? 1.0 : max(smoothstep(0.55, 0.85, w), 0.45 * (1.0 - smoothstep(1.0, 2.2, gap)));
  float melt = smoothstep(0.16, 0.5, px);
  // (A bare wood is a haze of twigs, and no crown in it stands out from the next.)
  vec3 haze = mix(leaf * vec3(0.94, 0.98, 0.94), white, snow * 0.42) * (1.0 + (fine.r - 0.5) * 0.55 * bare);
  col = mix(col, haze, max(melt, 0.72 * bare));
  // The farther off, the more of it is air.
  col = mix(col, qSrgb(${glslHex(palette.horizonFar)}), 0.5 * smoothstep(30.0, 200.0, away));
  return vec4(col, mix(there, smoothstep(0.3, 0.7, w), melt));
}
`;

/**
 * The country's paint, from the world point: grass washes, hedged fields, woods. `d` is tiles out from
 * the valley, `woods` the mesh's own weight, `px` a pixel in tiles (patterns melt before they alias).
 */
const LAND_GLSL = /* glsl */ `
uniform vec3 uSeasonTint;
uniform vec3 uHzSun;
uniform float uSnow;
uniform float uNight;
uniform float uAutumn;
uniform float uBare;
varying vec3 vHzMeta;
varying vec3 vHzWorld;
varying float vHzUp;
varying vec3 vHzNormal;
vec3 qCountry(vec3 col, vec2 wp, float d, float woodsV, float px) {
  // Grass in the valley's own washes; farther out the washes are all that is left of it.
  QTurf t = qReadTurf(wp, dFdx(wp), dFdy(wp));
  vec3 grass = qDabsOf(t.fine, t.laid, qWashOf(t.blot, t.broad, col, 0.0), 1.0);
  // Fields on the gentle ground, in parcels of a few sizes, their hedges between them.
  vec2 fp = vec2(0.94 * wp.x + 0.34 * wp.y, 0.94 * wp.y - 0.34 * wp.x) + (vec2(qNoise(wp * 0.03), qNoise(wp * 0.03 + 9.0)) - 0.5) * 9.0;
  float rowF = floor(fp.y / 12.5);
  vec2 fc = vec2(fp.x / 17.0 + qHash(vec2(rowF, 3.7)), fp.y / 12.5);
  vec2 id = floor(fc);
  vec2 f = fract(fc);
  float worked = smoothstep(0.42, 0.52, qNoise(wp * 0.021 + 17.0)) * smoothstep(5.0, 12.0, d) * (1.0 - smoothstep(105.0, 160.0, d)) * smoothstep(0.86, 0.94, vHzUp);
  float h = qHash(id + 2.3);
  vec3 field = h < 0.2 ? qSrgb(vec3(0.90, 0.80, 0.50)) : h < 0.42 ? qSrgb(vec3(0.68, 0.80, 0.42)) : h < 0.54 ? qSrgb(vec3(0.74, 0.60, 0.48)) : h < 0.66 ? qSrgb(vec3(0.83, 0.84, 0.50)) : grass;
  field = mix(field, field * vec3(1.05, 0.93, 0.76), uAutumn * 0.6);
  float drill = 0.5 + 0.5 * sin((h < 0.5 ? fp.y : fp.x) * 7.0);
  field *= 1.0 - 0.1 * drill * (1.0 - smoothstep(0.12, 0.4, px)) * step(h, 0.66);
  float e = min(min(f.x, 1.0 - f.x) * 17.0, min(f.y, 1.0 - f.y) * 12.5) + (qNoise(wp * 0.9) - 0.5) * 0.7;
  float hedge = 1.0 - smoothstep(0.45, 0.95 + px * 0.4, e);
  vec3 leaf = qSrgb(${glslHex(palette.horizonWoods)});
  vec3 land = mix(grass, field, worked * 0.9);
  land = mix(land, leaf * (0.72 + 0.4 * qNoise(wp * 1.6)), hedge * worked * 0.85);
  // Woods, their edge frayed; the ragged woods at the valley's rim are the ground's own (qRim).
  float woods = smoothstep(0.38, 0.62, woodsV + (qNoise(wp * 0.33 + 5.0) - 0.5) * 0.55 + (qNoise(wp * 0.9) - 0.5) * 0.2);
  float edgeD = max(max(-wp.x, -wp.y), max(wp.x - ${MAP_SIZE.toFixed(1)}, wp.y - ${MAP_SIZE.toFixed(1)}));
  woods = max(woods, qRimWoods(wp, edgeD));
  vec3 fall = mix(qSrgb(vec3(0.85, 0.58, 0.25)), qSrgb(vec3(0.72, 0.36, 0.22)), t.blot.g);
  leaf = mix(qGrove(leaf, t.blot, t.broad) * uSeasonTint, fall, uAutumn * 0.85);
  leaf = mix(leaf, qSrgb(vec3(0.55, 0.46, 0.45)), uBare * 0.95);
  vec3 ray = cameraPosition - vHzWorld;
  vec3 white = qSnowOn(normalize(vHzNormal), uHzSun.xz, t);
  vec4 crowns = qCrowns(qCrownAt(wp, vHzWorld.y, normalize(vHzNormal)), woods, leaf, normalize(ray.xz), uHzSun.xz, px, length(ray), t.fine, white, uSnow, uBare);
  land *= mix(vec3(1.0), uSeasonTint, 0.6);
  // Winter's grass is old straw, and the snow lies on all of it but the steepest, which it leaves in streaks.
  // (Right behind the valley's edge the mesh stands steep, out of sight: that is no cliff.)
  land = qOldGrass(land, t.blot, t.laid, uBare);
  float lies = uSnow * smoothstep(0.34, 0.56, max(vHzUp, 1.0 - d * 0.12) + (t.laid.r - 0.5) * 0.5 + (t.blot.b - 0.5) * 0.2) * 0.95;
  land = mix(mix(land, white, lies), crowns.rgb, crowns.a);
  // Far off it is all one color, the ridge's own.
  vec3 ridge = mix(col * mix(1.0, 0.74, woods), qSrgb(vec3(0.94, 0.95, 0.98)), lies * (1.0 - 0.45 * woods));
  return qByMoon(mix(land, ridge, smoothstep(120.0, 250.0, d)), uNight * (1.0 - uSnow));
}
`;

/** The land's material: the terrain's light and fog, with the country painted in. */
function landMaterial(env: WorldEnv): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  // The fog keeps the far ridges a little apart from the sky (lighting.ts, FOG_FRAGMENT).
  m.defines = { ...m.defines, Q_FAR_LAND: '' };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      ...meadowPaint(),
      uSeasonTint: env.seasonTint,
      uHzSun: env.sunDir,
      uSnow: env.snow,
      uNight: env.night,
      uAutumn: env.autumn,
      uBare: env.bare,
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 aMeta;\nvarying vec3 vHzMeta;\nvarying vec3 vHzWorld;\nvarying float vHzUp;\nvarying vec3 vHzNormal;',
      )
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvHzMeta = aMeta;\nvHzWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvHzNormal = normalize(mat3(modelMatrix) * objectNormal);\nvHzUp = vHzNormal.y;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        ['#include <common>', NOISE_GLSL, RIM_WOODS_GLSL, CROWNS_GLSL, WASH_GLSL, SNOW_GLSL, LAND_GLSL].join(
          '\n',
        ),
      )
      .replace(
        '#include <color_fragment>',
        [
          '#include <color_fragment>',
          'if (vHzMeta.z < 0.5) {',
          '  float qHzPx = length(fwidth(vHzWorld.xz));',
          '  diffuseColor.rgb = qCountry(diffuseColor.rgb, vHzWorld.xz, vHzMeta.x, vHzMeta.y, qHzPx);',
          '}',
        ].join('\n'),
      );
  };
  m.customProgramCacheKey = () => 'qoti-country';
  return m;
}

/**
 * The ground's height at points within two tiles of the map's edge, which `buildHorizon` asks for by the
 * thousand: the tiles along a side of the map are worked out together, once, when a point on it is first asked.
 */
export function edgeReader(map: SurfaceReader, size: number): (px: number, pz: number) => number {
  const sides: (SurfaceTiles | undefined)[] = [];
  const far = size - EDGE_DEEP;
  const [lo, hi] = [-2, size + 1];
  return (px, pz) => {
    const on = pz < EDGE_DEEP ? 0 : px > far ? 1 : pz > far ? 2 : 3;
    let tiles = sides[on];
    if (!tiles) {
      tiles = sides[on] = new SurfaceTiles(map);
      const [near, away] = on === 0 || on === 3 ? [lo, EDGE_DEEP + 2] : [far - 2, hi];
      if (on === 0 || on === 2) tiles.cache(lo, near, hi, away);
      else tiles.cache(near, lo, away, hi);
    }
    return surfaceY(tiles, px, pz);
  };
}

export function horizonLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let env: WorldEnv | null = null;
  let mesh: Mesh | null = null;
  let geometry: BufferGeometry | null = null;
  let material: MeshLambertMaterial | null = null;
  let shown = true;

  return {
    id: 'horizon',
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      const mirror: Mirror = c.mirror;
      const size = MAP_SIZE;
      const input: HorizonInput = {
        size,
        seed: horizonSeed(mirror.meta),
        edgeY: edgeReader(mirror, size),
        exits: findRiverExits(size, (x, z) => mirror.water(x, z) > 0),
      };
      const built = buildHorizon(input);
      geometry = built.geometry;
      material = landMaterial(env);
      mesh = new Mesh(geometry, material);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.matrixAutoUpdate = false;
      mesh.userData.qotiShadows = false;
      mesh.visible = !env.skipScene;
      shown = mesh.visible;
      ctx.scene.add(mesh);
    },
    update() {},
    frame() {
      if (!mesh || !env) return false;
      const want = !env.skipScene;
      if (want === shown) return false;
      shown = want;
      mesh.visible = want;
      return true;
    },
    dispose() {
      if (mesh) ctx?.scene.remove(mesh);
      geometry?.dispose();
      material?.dispose();
    },
  };
}
