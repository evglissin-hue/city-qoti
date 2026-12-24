import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from 'three';
import { rng } from './riverPaint';

/**
 * The meadow's brushes: two small tiling textures made in code (seeded, so both laptops hold the same
 * texels), read by the ground, the grass that stands on it and the country beyond. One fetch gives four
 * numbers for less than one patch of noise cost worked out in the shader, and its mipmaps melt a stroke
 * into its wash with distance where noise would shimmer.
 *
 * - The washes (`uWashes`): four fields of blots from broad to fine, R and G the washes', B clumps, A grain.
 *   Each is spread evenly over 0 to 1, so "over 0.7" is three tenths of the ground.
 * - The strokes (`uStrokes`), laid along the lie of the grass (u along it): R the tone of a dab of paint and
 *   the streaks its bristles left, G its ridge, lit on one side and dark on the other, B the pile of long
 *   grass (dark at the foot of a blade, light at its tip), A short turf. Each is 0.5 on average.
 */

/** Texels a side of the washes. */
const SIZE = 256;
/** Tiles of ground a sheet of washes covers at the scale it is read at (`WASH_READS`), near and broad. */
export const WASH_SPAN = 58;
export const WASH_SPAN_BROAD = 233;
/** And a sheet of strokes: laid fine, and with a broad brush. */
export const STROKE_SIZE = 512;
export const STROKE_SPAN = 15;
export const STROKE_SPAN_BROAD = 67;

/** Spreads a field's values evenly over 0 to 1. */
function even(a: Float32Array): Float32Array {
  const bins = 2048;
  const count = new Uint32Array(bins + 1);
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of a) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const at = (v: number): number => ((v - lo) / (hi - lo || 1)) * (bins - 1);
  for (const v of a) count[Math.floor(at(v)) + 1]!++;
  for (let i = 1; i <= bins; i++) count[i] = count[i]! + count[i - 1]!;
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) {
    const p = at(a[i]!);
    const b = Math.floor(p);
    out[i] = (count[b]! + (count[b + 1]! - count[b]!) * (p - b)) / a.length;
  }
  return out;
}

/** Tiling gradient noise over the sheet, `c` cells a side, added to `out` by `weight`. */
function swell(out: Float32Array, c: number, weight: number, seed: number): void {
  const r = rng(seed * 7919 + c * 131);
  const gx = new Float32Array(c * c);
  const gy = new Float32Array(c * c);
  for (let i = 0; i < gx.length; i++) {
    const a = r() * Math.PI * 2;
    gx[i] = Math.cos(a);
    gy[i] = Math.sin(a);
  }
  const at = new Int32Array(SIZE);
  const near = new Float32Array(SIZE);
  const ease = new Float32Array(SIZE);
  for (let i = 0; i < SIZE; i++) {
    const f = ((i + 0.5) / SIZE) * c;
    at[i] = Math.floor(f);
    const t = f - at[i]!;
    near[i] = t;
    ease[i] = t * t * t * (t * (t * 6 - 15) + 10);
  }
  for (let y = 0; y < SIZE; y++) {
    const r0 = at[y]! * c;
    const r1 = ((at[y]! + 1) % c) * c;
    const ty = near[y]!;
    const wy = ease[y]!;
    for (let x = 0; x < SIZE; x++) {
      const c0 = at[x]!;
      const c1 = (c0 + 1) % c;
      const tx = near[x]!;
      const wx = ease[x]!;
      const n00 = gx[r0 + c0]! * tx + gy[r0 + c0]! * ty;
      const n10 = gx[r0 + c1]! * (tx - 1) + gy[r0 + c1]! * ty;
      const n01 = gx[r1 + c0]! * tx + gy[r1 + c0]! * (ty - 1);
      const n11 = gx[r1 + c1]! * (tx - 1) + gy[r1 + c1]! * (ty - 1);
      const top = n00 + (n10 - n00) * wx;
      const bottom = n01 + (n11 - n01) * wx;
      out[y * SIZE + x]! += (top + (bottom - top) * wy) * weight;
    }
  }
}

function blots(cells: readonly (readonly [number, number])[], seed: number): Float32Array {
  const out = new Float32Array(SIZE * SIZE);
  cells.forEach(([c, weight], k) => swell(out, c, weight, seed + k * 31));
  return even(out);
}

function washData(): Uint8Array {
  const channels = [
    blots(
      [
        [5, 0.55],
        [11, 0.28],
        [23, 0.17],
      ],
      1201,
    ),
    blots(
      [
        [6, 0.55],
        [13, 0.28],
        [29, 0.17],
      ],
      1301,
    ),
    blots(
      [
        [26, 0.6],
        [53, 0.4],
      ],
      1401,
    ),
    blots(
      [
        [64, 0.55],
        [128, 0.45],
      ],
      1501,
    ),
  ];
  const out = new Uint8Array(SIZE * SIZE * 4);
  channels.forEach((c, k) => {
    for (let i = 0; i < c.length; i++) out[i * 4 + k] = Math.round(c[i]! * 255);
  });
  return out;
}

const N = STROKE_SIZE;
const MASK = N - 1;

/** What a dab leaves on a texel: how much of it is covered, where along the dab it is (-1 to 1) and across. */
type Laid = (i: number, cover: number, u: number, v: number) => void;

/**
 * Lays one dab on the sheet from its middle (x, y), `length` by `width` texels, turned by an angle whose
 * tangent is `lean` (off the x axis, or off the y axis when `upright`) and bowed sideways by `bow` texels.
 * `taper` is its width along it, as a share.
 */
function dab(
  x: number,
  y: number,
  length: number,
  width: number,
  lean: number,
  bow: number,
  upright: boolean,
  taper: (u: number) => number,
  laid: Laid,
): void {
  const run = length / 2 / Math.sqrt(1 + lean * lean);
  const px = Math.round(x);
  const py = Math.round(y);
  const reach = Math.ceil(run);
  for (let a = -reach; a <= reach; a++) {
    const u = a / run;
    if (u < -1 || u > 1) continue;
    const w = (width / 2) * taper(u);
    const middle = a * lean + bow * (u * u - 0.4);
    const from = Math.ceil(middle - w - 0.5);
    const to = Math.floor(middle + w + 0.5);
    for (let b = from; b <= to; b++) {
      const across = b - middle;
      const cover = Math.min(1, w - Math.abs(across) + 0.5);
      if (cover <= 0) continue;
      const v = Math.min(1, Math.max(-1, across / Math.max(w, 0.5)));
      laid(
        upright ? ((py + a) & MASK) * N + ((px + b) & MASK) : ((py + b) & MASK) * N + ((px + a) & MASK),
        cover,
        u,
        v,
      );
    }
  }
}

function strokeData(): Uint8Array {
  const r = rng(77);
  const tone = new Float32Array(N * N).fill(0.5);
  const ridge = new Float32Array(N * N).fill(0.5);
  const pile = new Float32Array(N * N).fill(0.35);
  const turf = new Float32Array(N * N).fill(0.5);
  // The paint: dabs of a flat brush, each a tone of its own with the streaks of its bristles in it.
  const streaks = new Float32Array(9);
  for (let k = 0; k < 3600; k++) {
    const length = 20 + r() * 40;
    const width = 4.5 + r() * 6.5;
    const turn = (r() - 0.5) * 0.44;
    const own = 0.5 + (r() + r() + r() - 1.5) * 0.46;
    for (let i = 0; i < streaks.length; i++) streaks[i] = (r() - 0.5) * 0.3;
    dab(
      r() * N,
      r() * N,
      length,
      width,
      turn,
      (r() - 0.5) * 5,
      false,
      (u) => (u < -0.72 ? 0.6 + (u + 1) * 1.43 : u > 0.2 ? 1 - ((u - 0.2) / 0.8) ** 2 * 0.72 : 1),
      (i, cover, u, v) => {
        const s = streaks[Math.floor((v + 1) * 4.49)]! * (0.35 + 0.65 * Math.max(0, u));
        tone[i]! += (own + s - tone[i]!) * cover;
        const edge = Math.abs(v) > 0.45 ? ((Math.abs(v) - 0.45) / 0.55) * Math.sign(v) : 0;
        ridge[i]! += (0.5 - edge * 0.36 - ridge[i]!) * cover;
      },
    );
  }
  // Long grass from above: leaves over leaves, each light at its tip.
  for (let k = 0; k < 9000; k++) {
    const length = 11 + r() * 20;
    const width = 1.7 + r() * 1.9;
    const turn = (r() - 0.5) * 0.9;
    const own = (r() - 0.5) * 0.3;
    dab(
      r() * N,
      r() * N,
      length,
      width,
      turn,
      (r() - 0.5) * 5,
      false,
      (u) => (u > -0.3 ? 1 - (u + 0.3) / 1.5 : 1),
      (i, cover, u) => {
        const t = (u + 1) / 2;
        pile[i]! += (0.16 + 0.74 * t * t * (1.7 - 0.7 * t) + own - pile[i]!) * cover;
      },
    );
  }
  // Short turf: small tufts lying every way, close in tone.
  for (let k = 0; k < 9000; k++) {
    const length = 5 + r() * 7;
    const upright = r() < 0.5;
    const turn = (r() - 0.5) * 2;
    const own = 0.5 + (r() - 0.5) * 0.62;
    dab(
      r() * N,
      r() * N,
      length,
      2.2 + r() * 2.2,
      turn,
      0,
      upright,
      (u) => 1 - 0.7 * Math.abs(u),
      (i, cover, u) => {
        turf[i]! += (own + 0.12 * u - turf[i]!) * cover * 0.85;
      },
    );
  }
  const out = new Uint8Array(N * N * 4);
  [tone, ridge, pile, turf].forEach((c, k) => {
    let sum = 0;
    for (const v of c) sum += v;
    const off = 0.5 - sum / c.length;
    for (let i = 0; i < c.length; i++)
      out[i * 4 + k] = Math.max(0, Math.min(255, Math.round((c[i]! + off) * 255)));
  });
  return out;
}

function sheet(data: Uint8Array<ArrayBufferLike>, size: number, anisotropy: number): DataTexture {
  const t = new DataTexture(data as Uint8Array<ArrayBuffer>, size, size, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

let sheets: { washes: DataTexture; strokes: DataTexture } | null = null;

/** The meadow's two sheets, made once and shared by every material that paints grass. */
export function meadowSheets(): { washes: DataTexture; strokes: DataTexture } {
  sheets ??= { washes: sheet(washData(), SIZE, 1), strokes: sheet(strokeData(), STROKE_SIZE, 2) };
  return sheets;
}

/** The sheets' uniforms, for a material's `onBeforeCompile`. */
export function meadowPaint(): { uWashes: { value: DataTexture }; uStrokes: { value: DataTexture } } {
  const { washes, strokes } = meadowSheets();
  return { uWashes: { value: washes }, uStrokes: { value: strokes } };
}
