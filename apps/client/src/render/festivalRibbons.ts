// The maypole's ribbons while they are danced: each comes down the pole in the plait as far as it has been danced, and
// from there out to somebody's hand, slack enough to swing, with an end that hangs from the fist. All of them are one
// piece of geometry, made over each frame (festivalFx.ts draws it); one that nobody has come for hangs by the pole.
import { MAYPOLE } from '@qoti/art';
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage } from 'three';

/** Points down the plait, from there to the hand, and along the end that hangs from it. */
const PLAIT = 6;
const FREE = 11;
const TAIL = 4;
const POINTS = PLAIT + FREE + TAIL;
/** The plait grows by this for each dancer passed (tiles), from this far under the top of the pole. */
const GROWS = 0.055;
const UNDER = 0.05;
/** How much a ribbon hangs through (a share of its length), and how long its end is (tiles). */
const SLACK = 0.055;
const END = 0.12;

/** A ribbon at a moment. */
export interface Ribbon {
  /** Where on the pole it is tied, as an angle from +z, and how far round the dance has taken it since (radians). */
  tied: number;
  round: number;
  /** How many its dancer has passed: the plait's length. */
  passed: number;
  /** The hand it is in, in the world, and the way that hand is going (its end trails behind it). */
  x: number;
  y: number;
  z: number;
  heading: number;
}

/** The pole: its foot in the world and the height its ribbons come from. */
export interface Pole {
  x: number;
  y: number;
  z: number;
  top: number;
}

/** Where a ribbon nobody holds hangs to: close by the pole, on its own side, clear of the ground. */
export function idleEnd(p: Pole, tied: number, out: { x: number; y: number; z: number }): void {
  out.x = p.x + Math.sin(tied) * 0.15;
  out.y = p.y + 0.3;
  out.z = p.z + Math.cos(tied) * 0.15;
}

/** The cloth of `n` ribbons: a strip each, its two edges a vertex apart. */
export function ribbonGeometry(n: number): BufferGeometry {
  const g = new BufferGeometry();
  const verts = n * POINTS * 2;
  const at = (): BufferAttribute => {
    const a = new BufferAttribute(new Float32Array(verts * 3), 3);
    a.setUsage(DynamicDrawUsage);
    return a;
  };
  g.setAttribute('position', at());
  g.setAttribute('normal', at());
  const color = new Float32Array(verts * 3);
  const c = new Color();
  const index: number[] = [];
  for (let k = 0; k < n; k++) {
    c.setHex(MAYPOLE.ribbons[k % MAYPOLE.ribbons.length]!);
    for (let i = 0; i < POINTS * 2; i++) c.toArray(color, (k * POINTS * 2 + i) * 3);
    for (let i = 0; i + 1 < POINTS; i++) {
      const v = (k * POINTS + i) * 2;
      index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
  }
  g.setAttribute('color', new BufferAttribute(color, 3));
  g.setIndex(index);
  return g;
}

const line = new Float64Array(POINTS * 3);

/** The middle of ribbon `k` from the top of the pole to its end, at `time` seconds (it stirs a little in the air). */
export function ribbonLine(p: Pole, r: Ribbon, k: number, time: number): Float64Array {
  const top = p.y + p.top - UNDER;
  const long = r.passed * GROWS;
  let o = 0;
  for (let i = 0; i < PLAIT; i++) {
    const u = i / (PLAIT - 1);
    const a = r.tied + r.round * u;
    // Over one and under the next, all the way down.
    const out = MAYPOLE.thick + 0.012 + (k % 2 ? 1 : -1) * 0.004 * Math.sin(Math.PI * r.passed * u);
    line[o++] = p.x + Math.sin(a) * out;
    line[o++] = top - long * u;
    line[o++] = p.z + Math.cos(a) * out;
  }
  const [fx, fy, fz] = [line[o - 3]!, line[o - 2]!, line[o - 1]!];
  const [dx, dy, dz] = [r.x - fx, r.y - fy, r.z - fz];
  const length = Math.hypot(dx, dy, dz);
  const flat = Math.hypot(dx, dz) || 1;
  for (let i = 1; i <= FREE; i++) {
    const u = i / FREE;
    const bow = 4 * u * (1 - u);
    const stir = bow * 0.014 * Math.sin(time * 2.7 + k * 1.9 + u * 5);
    line[o++] = fx + dx * u + (dz / flat) * stir;
    line[o++] = fy + dy * u - bow * SLACK * length;
    line[o++] = fz + dz * u - (dx / flat) * stir;
  }
  for (let i = 1; i <= TAIL; i++) {
    const u = i / TAIL;
    const back = 0.045 * u * u + 0.012 * u * Math.sin(time * 3.4 + k * 2.3 + u * 2);
    line[o++] = r.x - Math.sin(r.heading) * back;
    line[o++] = r.y - END * u;
    line[o++] = r.z - Math.cos(r.heading) * back;
  }
  return line;
}

/** Lays ribbon `k` along its line, `wide` tiles from edge to edge, turning a little on the way as cloth does. */
export function layRibbon(
  g: BufferGeometry,
  k: number,
  p: Pole,
  r: Ribbon,
  time: number,
  wide: number,
): void {
  const pts = ribbonLine(p, r, k, time);
  const pos = g.getAttribute('position').array as Float32Array;
  const nor = g.getAttribute('normal').array as Float32Array;
  for (let i = 0; i < POINTS; i++) {
    const [a, b] = [Math.max(0, i - 1) * 3, Math.min(POINTS - 1, i + 1) * 3];
    let [tx, ty, tz] = [pts[b]! - pts[a]!, pts[b + 1]! - pts[a + 1]!, pts[b + 2]! - pts[a + 2]!];
    const t = Math.hypot(tx, ty, tz);
    // (Before anybody has been passed there is no plait yet: a ribbon goes down the pole by nothing at all.)
    if (t < 1e-6) [tx, ty, tz] = [0, -1, 0];
    else {
      tx /= t;
      ty /= t;
      tz /= t;
    }
    const [x, y, z] = [pts[i * 3]!, pts[i * 3 + 1]!, pts[i * 3 + 2]!];
    // The way out from the pole, square to the ribbon: it lies flat against the wood, and leaves it so.
    let [nx, nz] = [x - p.x, z - p.z];
    const n0 = Math.hypot(nx, nz) || 1;
    nx /= n0;
    nz /= n0;
    const along = nx * tx + nz * tz;
    let [ux, uy, uz] = [nx - tx * along, -ty * along, nz - tz * along];
    const u = Math.hypot(ux, uy, uz) || 1;
    ux /= u;
    uy /= u;
    uz /= u;
    let [sx, sy, sz] = [ty * uz - tz * uy, tz * ux - tx * uz, tx * uy - ty * ux];
    const twist =
      i < PLAIT ? 0 : ((i - PLAIT) / FREE) * 1.9 * (k % 2 ? 1 : -1) + 0.25 * Math.sin(time * 1.3 + k);
    const [c, s] = [Math.cos(twist), Math.sin(twist)];
    [sx, ux] = [sx * c + ux * s, ux * c - sx * s];
    [sy, uy] = [sy * c + uy * s, uy * c - sy * s];
    [sz, uz] = [sz * c + uz * s, uz * c - sz * s];
    const half = wide / 2;
    const v = (k * POINTS + i) * 6;
    pos[v] = x - sx * half;
    pos[v + 1] = y - sy * half;
    pos[v + 2] = z - sz * half;
    pos[v + 3] = x + sx * half;
    pos[v + 4] = y + sy * half;
    pos[v + 5] = z + sz * half;
    for (const w of [v, v + 3]) {
      nor[w] = ux;
      nor[w + 1] = uy;
      nor[w + 2] = uz;
    }
  }
}
