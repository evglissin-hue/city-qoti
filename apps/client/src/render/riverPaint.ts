import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from 'three';

/**
 * The river's brushes: two small tiling textures made in code (seeded, so both laptops hold the same
 * texels), read by the ground (the bed), the water and what stands in it. A texture and not noise in
 * the shader for two reasons: one fetch costs what a tenth of the noise did, and its mipmaps melt the
 * fine strokes with distance where noise would shimmer.
 *
 * - The ripples (`uRipple`), laid along the current (u downstream, v across): RG the surface's lean, B the
 *   pen's strokes (`STROKE_EDGE`), A soft blotches.
 * - The bed (`uBed`): water-worn stones, R how light a stone is (128 is 1), G how warm, B how far from
 *   its joints (0 in a joint), A sand between and over them.
 */

const SIZE = 256;

/** A small seeded generator (mulberry32): integers only. */
export function rng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tiling value noise over the sheet, `cu` by `cv` cells, 0 to 1. */
function field(cu: number, cv: number, seed: number): Float32Array {
  const r = rng(seed * 7919 + cu * 131 + cv);
  const table = Float32Array.from({ length: cu * cv }, () => r());
  const out = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    const fy = ((y + 0.5) / SIZE) * cv;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const wy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
    const r0 = (y0 % cv) * cu;
    const r1 = ((y0 + 1) % cv) * cu;
    for (let x = 0; x < SIZE; x++) {
      const fx = ((x + 0.5) / SIZE) * cu;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const wx = tx * tx * tx * (tx * (tx * 6 - 15) + 10);
      const a = table[r0 + (x0 % cu)]!;
      const b = table[r0 + ((x0 + 1) % cu)]!;
      const c = table[r1 + (x0 % cu)]!;
      const d = table[r1 + ((x0 + 1) % cu)]!;
      out[y * SIZE + x] = a + (b - a) * wx + (c - a) * wy + (a - b - c + d) * wx * wy;
    }
  }
  return out;
}

const byte = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));

function sheet(data: Uint8Array): DataTexture {
  const t = new DataTexture(data, SIZE, SIZE, RGBAFormat, UnsignedByteType);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/**
 * A tiling sea of `count` plane waves: whole waves along each side of the sheet, so it repeats without
 * a seam and shows no lattice. Along the current they are long, across it short. Fills the height's
 * lean along u and v (about -1 to 1).
 */
function waves(count: number, seed: number, lean: Float32Array, leanV: Float32Array): void {
  const r = rng(seed);
  const su = new Float64Array(SIZE);
  const cu = new Float64Array(SIZE);
  const sv = new Float64Array(SIZE);
  const cv = new Float64Array(SIZE);
  for (let k = 0; k < count; k++) {
    const len = 0.25 + 0.75 * r();
    const mu = Math.round((2 + 11 * r()) * len);
    const mv = Math.round((r() < 0.5 ? -1 : 1) * (3 + 15 * r()) * len);
    const a = 1 / Math.sqrt(mu * mu + mv * mv + 6);
    const phase = r() * Math.PI * 2;
    for (let i = 0; i < SIZE; i++) {
      const u = (i / SIZE) * Math.PI * 2 * mu + phase;
      const v = (i / SIZE) * Math.PI * 2 * mv;
      su[i] = Math.sin(u);
      cu[i] = Math.cos(u);
      sv[i] = Math.sin(v);
      cv[i] = Math.cos(v);
    }
    // The slope of a * sin(u + v) along each side.
    const au = a * mu;
    const av = a * mv;
    for (let y = 0; y < SIZE; y++) {
      const c = cv[y]!;
      const s = sv[y]!;
      const row = y * SIZE;
      for (let x = 0; x < SIZE; x++) {
        const d = cu[x]! * c - su[x]! * s;
        lean[row + x]! += au * d;
        leanV[row + x]! += av * d;
      }
    }
  }
  const k = 1.6 / Math.sqrt(count);
  for (let i = 0; i < lean.length; i++) {
    lean[i]! *= k;
    leanV[i]! *= k;
  }
}

/**
 * How the strokes are kept in the ripples' B: as distances, so a stroke's edge is crisp however near the
 * eye is and can be drawn thicker or thinner by moving the threshold. It is this at a stroke's edge, rises
 * to 1 inside and falls to a half where no stroke is near.
 */
export const STROKE_EDGE = 0.75;
/** How far from its edge a stroke is felt (a share of the sheet). */
const STROKE_REACH = 0.03;

/**
 * The water's lines as a pen draws them: families of long strokes lying side by side, each swelling and
 * drawn out to a point, bent a little the same way, and short dashes between them.
 */
function strokes(): Float32Array {
  const r = rng(21);
  const out = new Float32Array(SIZE * SIZE).fill(-1);
  const draw = (u0: number, v0: number, long: number, wide: number, bow: number, phase: number): void => {
    const gap = r() < 0.4 ? (r() - 0.5) * 1.1 : 0;
    const half = long / 2;
    const cols = Math.max(2, Math.round(half * SIZE));
    const reach = Math.ceil((wide + STROKE_REACH) * SIZE);
    const past = Math.ceil(STROKE_REACH * SIZE);
    for (let i = -cols - past; i <= cols + past; i++) {
      const t = i / cols;
      // Thickest a third of the way along, as the hand presses and lets go; some lift off and land again.
      const skip = gap === 0 ? 0 : Math.max(0, 1 - Math.abs(t - gap) * long * 9);
      const w = wide * Math.pow(Math.max(0, 1 - t * t), 0.8) * (1 - 0.35 * t) - skip * wide * 1.5;
      // (A short one bends as little as the piece of a long one it might be.)
      const mid = (v0 + bow * long * (Math.sin(t * 2.2 + phase) - Math.sin(phase))) * SIZE;
      const over = Math.max(0, Math.abs(t) - 1) * half;
      const x = (((Math.round(u0 * SIZE) + i) % SIZE) + SIZE) % SIZE;
      for (let j = Math.floor(mid) - reach; j <= Math.ceil(mid) + reach; j++) {
        const dv = (j + 0.5 - mid) / SIZE;
        const d = (Math.sqrt(dv * dv + over * over) - w) / STROKE_REACH;
        // 0 on the edge, up to 1 inside, down to -1 where it is no longer felt.
        const k = Math.max(-1, Math.min(1, -d));
        const at = (((j % SIZE) + SIZE) % SIZE) * SIZE + x;
        if (k > out[at]!) out[at] = k;
      }
    }
  };
  const FAMILIES = 13;
  for (let f = 0; f < FAMILIES; f++) {
    // Spread down the sheet's side, so every part of the river's width has its lines.
    let v = (f + 0.1 + 0.6 * r()) / FAMILIES;
    let u = r();
    const n = 1 + Math.floor(r() * 3);
    const bow = (r() - 0.5) * 0.09;
    const phase = r() * 3;
    // Few run long; most are a stroke of the wrist.
    const reach = r();
    let long = 0.12 + 0.56 * reach * reach;
    for (let k = 0; k < n; k++) {
      draw(u, v, long, 0.0034 + 0.0034 * r() + 0.004 * long, bow, phase);
      v += 0.02 + 0.012 * r();
      u += (r() - 0.5) * 0.2;
      long *= 0.35 + 0.6 * r();
    }
    // A few flicks off by themselves.
    for (let k = 0; k < 2; k++) draw(r(), r(), 0.04 + 0.09 * r() * r(), 0.0032 + 0.003 * r(), bow, phase);
  }
  for (let i = 0; i < out.length; i++) out[i] = 0.75 + out[i]! * 0.25;
  return out;
}

/** The ripples' texels. */
export function rippleTexels(): Uint8Array {
  const lean = new Float32Array(SIZE * SIZE);
  const leanV = new Float32Array(SIZE * SIZE);
  waves(34, 5, lean, leanV);
  const pen = strokes();
  const e = field(6, 6, 5);
  const f = field(15, 15, 6);
  const out = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const o = i * 4;
    out[o] = byte(0.5 + lean[i]! * 0.3);
    out[o + 1] = byte(0.5 + leanV[i]! * 0.3);
    out[o + 2] = byte(pen[i]!);
    out[o + 3] = byte(e[i]! * 0.6 + f[i]! * 0.4);
  }
  return out;
}

/** Stones a side of the bed's sheet. */
const STONES = 12;

/**
 * The bed's texels: water-worn stones, a few big ones among many small, each an oval lying along the
 * current with a lit shoulder, and sand in the gaps they leave.
 */
export function bedTexels(): Uint8Array {
  const r = rng(77);
  const n = STONES * STONES;
  const px = new Float32Array(n);
  const py = new Float32Array(n);
  const size = new Float32Array(n);
  const turn = new Float32Array(n);
  const tone = new Float32Array(n);
  const warm = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    px[i] = 0.08 + 0.84 * r();
    py[i] = 0.08 + 0.84 * r();
    const big = r();
    size[i] = big > 0.88 ? 0.78 + 0.14 * r() : 0.36 + 0.24 * big;
    turn[i] = (r() - 0.5) * 0.7;
    tone[i] = r();
    warm[i] = r();
  }
  const sand = field(7, 7, 11);
  const grain = field(61, 61, 12);
  const out = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    const gy = ((y + 0.5) / SIZE) * STONES;
    const cy = Math.floor(gy);
    for (let x = 0; x < SIZE; x++) {
      const gx = ((x + 0.5) / SIZE) * STONES;
      const cx = Math.floor(gx);
      // How deep inside each stone the texel is; the deepest wins, the next one makes the joint.
      let in1 = -9;
      let in2 = -9;
      let best = 0;
      let bx = 0;
      let by = 0;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const k = ((cy + j + STONES) % STONES) * STONES + ((cx + i + STONES) % STONES);
          const ex = gx - (cx + i + px[k]!);
          const ey = gy - (cy + j + py[k]!);
          const sx = ex + ey * turn[k]!;
          const sy = (ey - ex * turn[k]!) * 1.28;
          const d = size[k]! - Math.sqrt(sx * sx + sy * sy);
          if (d > in1) {
            in2 = in1;
            in1 = d;
            best = k;
            bx = sx / size[k]!;
            by = sy / size[k]!;
          } else if (d > in2) in2 = d;
        }
      const i = y * SIZE + x;
      const o = i * 4;
      const body = Math.max(0, Math.min(1, Math.min(in1 * 7, (in1 - in2) * 5 + 0.2)));
      // Lit from the upper left; the far shoulder and the gap about it in shade.
      const dome = -(bx * 0.5 + by * 0.72);
      const light = 0.7 + 0.6 * tone[best]! + dome * 0.2 + (grain[i]! - 0.5) * 0.16;
      const gap = 0.5 + 0.2 * sand[i]!;
      out[o] = byte((gap + (light - gap) * body) / 2);
      out[o + 1] = byte(0.45 + (warm[best]! - 0.45) * body);
      out[o + 2] = byte(body);
      out[o + 3] = byte(sand[i]! * 0.72 + grain[i]! * 0.28);
    }
  }
  return out;
}

let made: { ripple: DataTexture; bed: DataTexture } | null = null;

/** The two sheets, made once a page. */
export function riverSheets(): { ripple: DataTexture; bed: DataTexture } {
  made ??= { ripple: sheet(rippleTexels()), bed: sheet(bedTexels()) };
  return made;
}

/**
 * GLSL: what water does to the color of anything under it. `qDrown(c, d)`: `c` seen through `d` world
 * units of water. Red goes first, so a pale stone is tea gold in a hand of water, jade in the run and
 * lost in the deep's own blue green.
 */
export const DROWN_GLSL = /* glsl */ `
vec3 qDrown(vec3 c, float d) {
  vec3 keep = exp(-max(d, 0.0) * vec3(8.2, 3.1, 3.7));
  vec3 deep = mix(vec3(0.09, 0.27, 0.25), vec3(0.025, 0.155, 0.2), smoothstep(0.12, 0.5, d));
  return c * mix(vec3(1.0), vec3(0.93, 0.9, 0.7), smoothstep(0.0, 0.03, d)) * keep + deep * (1.0 - keep.g);
}
`;
