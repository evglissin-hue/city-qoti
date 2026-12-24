// The hedges people plant, one tile long on local x: clipped box, a rose hedge and hawthorn. Each comes as
// the parts of a run, picked by `params.shape` (`HEDGE_PART`): four lengths that all meet their neighbors at
// x -0.5 and 0.5, an end to round one off, a post for a corner, and a taller pier for either side of a gate.
// The client joins them along a run (render/hedges.ts). Drawn for the crown material, as the woods are, with
// the garden's own year (`fruitTrees.ts` says how).
//
// Box is a clipped thing and is drawn as one: a body with soft shoulders, a nap of small leaves over all of it
// and, on one length in two, the shoot that has got away since Tuesday. The other two are lobes on their
// stems, held to a line.
import type { BufferGeometry } from 'three';
import type { Lobe } from '../crown';
import { mixHex, seeded, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { fruit, GROWS, PLACE, TreeBuilder, WHOLE_YEAR, winterTwigs, type PaintedCrown } from './trees';
import type { Kit, KitBuildOptions } from './types';

/** The parts of a run, as `params.shape`: the first four are lengths, one like another at their ends. */
export const HEDGE_PART = { length: 0, end: 4, post: 5, pier: 6 } as const;
export const HEDGE_LENGTHS = 4;
/** Shapes a hedge kit has. */
export const HEDGE_SHAPES = 7;

const BOX_LEAF = 0x588c42;
const ROSE_LEAF = 0x6f9a4c;
const THORN_LEAF = 0x6e9c4a;
const THORN = 0x84705f;
/** A rose hedge's flowers, a color a length; the other parts take the first. */
const ROSES: readonly number[] = [0xec86a4, 0xf6c3cf, 0xe4688c, 0xfbeae4];

type P2 = readonly [z: number, y: number];

/** The clipped section, foot to foot over the top: straight sides leaning in a little, soft shoulders. */
const SECTION: readonly P2[] = [
  [-0.102, 0],
  [-0.112, 0.09],
  [-0.109, 0.186],
  [-0.088, 0.232],
  [-0.04, 0.249],
  [0.04, 0.249],
  [0.088, 0.232],
  [0.109, 0.186],
  [0.112, 0.09],
  [0.102, 0],
];

const unit = (x: number, y: number, z: number): V3 => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};

/** How much light a height of a hedge gets. */
const levelAt = (y: number, top: number): number => 0.16 + 0.62 * Math.min(1, y / top);

/** A small spray of leaves lying on a clipped face: `out` is the way the face looks. */
export function nap(t: TreeBuilder, p: V3, out: V3, hex: number, size: number, level: number): void {
  // (It takes the light of the face it lies on: the middle of its lobe is a good way in.)
  const deep = 0.24;
  t.card({
    p: [p[0] + out[0] * 0.008, p[1] + out[1] * 0.008, p[2] + out[2] * 0.008],
    n: out,
    hex,
    w: size,
    h: size,
    place: PLACE.spray,
    grows: GROWS.leaf,
    level,
    lobe: { c: [p[0] - out[0] * deep, p[1] - out[1] * deep, p[2] - out[2] * deep], r: deep },
  });
}

/** A shoot nobody has clipped yet, standing out of the top. */
export function shoot(
  t: TreeBuilder,
  x: number,
  y: number,
  z: number,
  h: number,
  leaf: number,
  rnd: () => number,
): void {
  const lean = (rnd() - 0.5) * 0.05;
  const tip: V3 = [x + lean, y + h, z + (rnd() - 0.5) * 0.03];
  t.ribbon([[x, y - 0.02, z], [x + lean * 0.3, y + h * 0.5, z], tip], [0.005, 0.004, 0.002], 0x8aa862);
  for (const k of [0.45, 0.75, 1])
    t.card({
      p: [x + lean * k * k, y + h * k, z],
      n: [0, 1, 0],
      hex: mixHex(leaf, 0xd9e58a, 0.35),
      w: 0.034 * (1.25 - 0.35 * k),
      h: 0.034 * (1.25 - 0.35 * k),
      place: PLACE.puff,
      grows: GROWS.leaf,
      level: 0.8,
    });
}

/** The box hedge: sections swept along x (or round an end), with a nap of leaves near and a few puffs far. */
function box(shape: number, far: boolean, solid: boolean, seed: number): BufferGeometry {
  const t = new TreeBuilder();
  t.bake = false;
  const rnd = seeded(seed * 37 + 11);
  const leaf = vary(BOX_LEAF, seeded(5), 0.3);
  t.s.surface(SURFACE.leaf);
  const cards = !solid && !far;
  /** A surface through rings of points with normals, one level a strip. */
  const sweep = (rings: readonly { p: V3; n: V3 }[][], top: number): void => {
    for (let k = 0; k + 1 < rings[0]!.length; k++) {
      const y = (rings[0]![k]!.p[1] + rings[0]![k + 1]!.p[1]) / 2;
      t.part(GROWS.leaf, levelAt(y, top), (s) => {
        for (let i = 0; i + 1 < rings.length; i++) {
          const [a, b, c, d] = [rings[i]![k]!, rings[i + 1]![k]!, rings[i + 1]![k + 1]!, rings[i]![k + 1]!];
          const hex = vary(leaf, rnd, 0.7);
          const out: V3 = [a.n[0] + c.n[0], a.n[1] + c.n[1], a.n[2] + c.n[2]];
          s.triNv(a.p, b.p, c.p, a.n, b.n, c.n, hex, hex, hex, out);
          s.triNv(a.p, c.p, d.p, a.n, c.n, d.n, hex, hex, hex, out);
        }
      });
    }
  };
  const normals = SECTION.map((_, i): P2 => {
    const [a, b] = [SECTION[Math.max(0, i - 1)]!, SECTION[Math.min(SECTION.length - 1, i + 1)]!];
    const n = unit(0, b[0] - a[0], -(b[1] - a[1]));
    return [n[2], n[1]];
  });
  const use = far ? [0, 2, 3, 6, 7, 9] : SECTION.map((_, i) => i);
  if (shape < HEDGE_LENGTHS) {
    // Never quite level, and true again at both ends.
    const waves = [rnd() * 6.28, rnd() * 6.28];
    const off = (x: number): number => Math.max(0, 1 - Math.pow(Math.abs(x) * 2, 4));
    const high = (x: number): number =>
      1 + off(x) * (0.035 * Math.sin(x * 7 + waves[0]!) + 0.02 * Math.sin(x * 15 + waves[1]!));
    const wide = (x: number): number => 1 + off(x) * 0.05 * Math.sin(x * 9 + waves[1]!);
    const at = (x: number, i: number): { p: V3; n: V3 } => ({
      p: [x, SECTION[i]![1] * high(x), SECTION[i]![0] * wide(x)],
      n: [0, normals[i]![1], normals[i]![0]],
    });
    const cuts = far ? 2 : 6;
    sweep(
      Array.from({ length: cuts + 1 }, (_, c) => use.map((i) => at(-0.5 + c / cuts, i))),
      0.25,
    );
    if (cards) {
      for (let i = 0; i < 96; i++) {
        // Along the sides in four rows and over the top in two, no two in a line.
        const band = i % 8;
        const x = -0.5 + (Math.floor(i / 8) + 0.5 + (rnd() - 0.5) * 0.9 + (band % 2) * 0.4) / 12;
        const k = [1.2, 1.9, 2.7, 3.7, 5.3, 6.3, 7.1, 7.8][band]! + (rnd() - 0.5) * 0.7;
        const [lo, f] = [Math.floor(k), k % 1];
        const [a, b] = [at(x, lo), at(x, lo + 1)];
        const mix = (p: V3, q: V3): V3 => [x, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f];
        const p = mix(a.p, b.p);
        const n = mix(a.n, b.n);
        nap(t, p, unit(0, n[1], n[2]), vary(leaf, rnd, 1), 0.052 + rnd() * 0.016, levelAt(p[1], 0.25));
      }
      if (shape % 2 === 0) {
        const x = (rnd() - 0.5) * 0.7;
        shoot(t, x, 0.24 * high(x), (rnd() - 0.5) * 0.1, 0.07 + rnd() * 0.05, leaf, rnd);
      }
    }
    return t.build(1);
  }
  // An end, a post and a pier stand on the joint: the section turned about its own middle (half of it, for
  // an end), squared a little, and for a pier taller, with a ball on it.
  const pier = shape === HEDGE_PART.pier;
  const lift = pier ? 1.42 : shape === HEDGE_PART.post ? 1.07 : 1;
  const girth = pier ? 1.16 : shape === HEDGE_PART.post ? 1.1 : 1;
  const steps = far ? 5 : 12;
  const from = shape === HEDGE_PART.end ? -Math.PI / 2 : -Math.PI;
  const turn = shape === HEDGE_PART.end ? Math.PI : Math.PI * 2;
  const half = SECTION.slice(5).reverse();
  const halfN = normals.slice(5).reverse();
  const keep = far ? [0, 2, 3, 4] : half.map((_, i) => i);
  const ring = (a: number): { p: V3; n: V3 }[] => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const square = 1 / Math.pow(Math.pow(Math.abs(c), 5) + Math.pow(Math.abs(s), 5), 1 / 5);
    const pts = keep.map((i) => {
      const r = half[i]![0] * girth * (shape === HEDGE_PART.end ? 1 : square);
      return {
        p: [c * r, half[i]![1] * lift, s * r] as V3,
        n: unit(c * halfN[i]![0], halfN[i]![1], s * halfN[i]![0]),
      };
    });
    return [...pts, { p: [0, 0.252 * lift, 0], n: [0, 1, 0] }];
  };
  sweep(
    Array.from({ length: steps + 1 }, (_, i) => ring(from + (turn * i) / steps)),
    0.25 * lift,
  );
  if (cards) {
    const n = shape === HEDGE_PART.end ? 14 : pier ? 46 : 34;
    for (let i = 0; i < n; i++) {
      const r = ring(from + turn * ((i * 0.618) % 1));
      const k = 0.8 + 3.6 * rnd();
      const [lo, f] = [Math.floor(k), k % 1];
      const [a, b] = [r[lo]!, r[lo + 1]!];
      const p = [0, 1, 2].map((q) => a.p[q]! + (b.p[q]! - a.p[q]!) * f) as V3;
      const q = [0, 1, 2].map((j) => a.n[j]! + (b.n[j]! - a.n[j]!) * f) as V3;
      nap(t, p, unit(...q), vary(leaf, rnd, 1), 0.05 + rnd() * 0.016, levelAt(p[1], 0.25 * lift));
    }
  }
  if (pier) {
    const ball: PaintedCrown = {
      lobes: [{ c: [0, 0.252 * lift + 0.062, 0], r: [0.082, 0.078, 0.082], color: leaf, level: 0.72 }],
      heart: [0, 0.4, 0],
      radii: [0.1, 0.12, 0.1],
      seed: seed * 3 + 1,
      style: { per: 15, size: 0.62, wrap: 1.8, loose: 0.1 },
    };
    if (solid) t.lumps(ball);
    else t.crown(ball, far);
  }
  return t.build(1);
}

/** The two that are lobes on stems. */
interface Living {
  leaf: number;
  top: number;
  wide: number;
  per: number;
  /** How far its lobes stray from the line it is held to. */
  loose: number;
  flower: readonly number[];
  bunches: number;
  berry: number;
}
const LIVING: Readonly<Record<'rose' | 'thorn', Living>> = {
  rose: {
    leaf: ROSE_LEAF,
    top: 0.27,
    wide: 0.13,
    per: 9,
    loose: 1,
    flower: ROSES,
    bunches: 3,
    berry: 0xc8412c,
  },
  thorn: {
    leaf: THORN_LEAF,
    top: 0.3,
    wide: 0.125,
    per: 10,
    loose: 0.6,
    flower: [0xfdf8ee],
    bunches: 4,
    berry: 0xb3302c,
  },
};

function living(
  kind: 'rose' | 'thorn',
  shape: number,
  far: boolean,
  solid: boolean,
  seed: number,
): BufferGeometry {
  const H = LIVING[kind];
  const t = new TreeBuilder();
  t.bake = false;
  const rnd = seeded(seed * 41 + (kind === 'rose' ? 3 : 7));
  const leaf = vary(H.leaf, seeded(9), 0.4);
  const length = shape < HEDGE_LENGTHS;
  const lobes: Lobe[] = [];
  const put = (x: number, y: number, z: number, r: number, h: number, level: number): void => {
    const toward = rnd() < 0.5 ? 0xb5c653 : 0x3f7a4a;
    const color = vary(mixHex(leaf, toward, 0.04 + rnd() * 0.12), rnd, 0.6);
    lobes.push({ c: [x, y, z], r: [r, h, H.wide * (0.94 + rnd() * 0.12)], color, level });
  };
  if (length) {
    // The middles of the first and the last lie so that a neighbor's close the gap; between them each its own.
    const n = 5;
    for (let i = 0; i < n; i++) {
      const loose = i === 0 || i === n - 1 ? 0 : H.loose;
      const h = H.top * (0.48 + (rnd() - 0.5) * 0.07 * loose);
      put(
        -0.4 + i * 0.2 + (rnd() - 0.5) * 0.05 * loose,
        h + 0.006,
        (rnd() - 0.5) * 0.03 * loose,
        0.145,
        h,
        0.5 + rnd() * 0.12,
      );
    }
    // One that is a little ahead of the rest.
    put((rnd() - 0.5) * 0.6, H.top * 0.86, (rnd() - 0.5) * 0.05, 0.1, H.top * 0.26, 0.76);
  } else {
    const k = shape === HEDGE_PART.pier ? 1.36 : shape === HEDGE_PART.post ? 1.08 : 0.98;
    const r = shape === HEDGE_PART.end ? 0.115 : 0.15;
    put(0, H.top * 0.5 * k, 0, r, H.top * 0.5 * k, 0.55);
    if (shape === HEDGE_PART.pier) put(0, H.top * 1.18, 0, 0.12, 0.1, 0.8);
  }
  const crown: PaintedCrown = {
    lobes,
    heart: [0, H.top * 0.42, 0],
    radii: [length ? 0.6 : 0.2, H.top * 0.62, 0.2],
    seed: seed * 3 + 4,
    style: { per: H.per, size: 0.58, wrap: 1.55, loose: 0.2 },
  };
  if (solid) return t.lumps(crown).build(1);
  // The stems it stands on, which winter shows; hawthorn's were bent over and staked once.
  t.s.surface(SURFACE.timber);
  const stems = length ? (far ? 0 : 5) : 1;
  for (let i = 0; i < stems; i++) {
    const lean = kind === 'thorn' ? 0.16 : (rnd() - 0.5) * 0.1;
    const x = length ? -0.44 + i * 0.2 + (rnd() - 0.5) * 0.05 - (kind === 'thorn' ? 0.04 : 0) : 0;
    const z = (rnd() - 0.5) * 0.05;
    t.ribbon(
      [
        [x, 0, z],
        [x + lean * 0.5, H.top * 0.5, -z],
        [x + lean, H.top * 0.9, z],
      ],
      [0.013, 0.01, 0.005],
      vary(kind === 'thorn' ? THORN : palette.bark, rnd, 0.8),
      { grows: GROWS.twig },
    );
  }
  t.s.surface(SURFACE.leaf);
  t.crown(crown, far);
  winterTwigs(
    t,
    far && length ? { ...crown, lobes: lobes.slice(0, 5) } : crown,
    { twig: 0x937a6d, sprays: far ? 1 : 2 },
    far,
    rnd,
  );
  const blossom = H.flower[shape % H.flower.length]!;
  fruit(
    t,
    crown,
    { berries: H.berry, blossom, bunches: H.bunches, size: kind === 'rose' ? 0.62 : 0.78 },
    far,
    WHOLE_YEAR,
    rnd,
  );
  return t.build(1);
}

const shapeOf = (opts: KitBuildOptions | undefined): number => {
  const asked = opts?.params?.['shape'];
  return typeof asked === 'number' ? Math.min(HEDGE_SHAPES - 1, Math.max(0, Math.floor(asked))) : 0;
};

const hedge = (
  id: string,
  draw: (shape: number, far: boolean, solid: boolean, seed: number) => BufferGeometry,
): Kit => ({
  id,
  kind: 'nature',
  build: (opts) =>
    draw(
      shapeOf(opts),
      opts?.lod === 'low',
      opts?.params?.['solid'] === 1,
      opts?.seed ?? 61 + shapeOf(opts) * 13,
    ),
});

export const boxHedge: Kit = hedge('hedge-box', box);
export const roseHedge: Kit = hedge('hedge-rose', (...a) => living('rose', ...a));
export const thornHedge: Kit = hedge('hedge-thorn', (...a) => living('thorn', ...a));

/**
 * A hedge from a to b as somebody keeps it, `size` of a grown one: its lengths drawn out a little to come out
 * even, and an end to round off either side. For a kit that has a hedge of its own (a garden's, a churchyard's).
 */
export function plantHedge(
  s: ShapeBuilder,
  kind: 'hedge-box' | 'hedge-rose' | 'hedge-thorn',
  a: readonly [number, number],
  b: readonly [number, number],
  seed: number,
  size: number,
): void {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  // (The rounded ends stand out by half its thickness.)
  const len = Math.sqrt(dx * dx + dz * dz) - 0.2 * size;
  const yaw = -Math.atan2(dz, dx);
  const l = len + 0.2 * size;
  const at = (k: number): V3 => {
    const t = (k + 0.1 * size) / l;
    return [a[0] + dx * t, 0, a[1] + dz * t];
  };
  if (len < 0.12) {
    s.plant(kind, [a[0] + dx / 2, 0, a[1] + dz / 2], seed, size, yaw, HEDGE_PART.post);
    return;
  }
  const n = Math.max(1, Math.round(len / (size * 1.3)));
  for (let i = 0; i < n; i++)
    s.plant(
      kind,
      at((len * (i + 0.5)) / n),
      seed + i,
      size,
      yaw,
      (Math.abs(Math.floor(seed)) + i * 3) % HEDGE_LENGTHS,
      len / n / size,
    );
  s.plant(kind, at(0), seed, size, yaw + Math.PI, HEDGE_PART.end);
  s.plant(kind, at(len), seed, size, yaw, HEDGE_PART.end);
}
