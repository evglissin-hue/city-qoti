// Flowers the way a painter lays them (docs/spec/17-presentation.md, Poster paint): in drifts of one
// color, a cushion of leaves under a mass of petal strokes, a few whole blooms on top for whoever
// comes close, and a spire or two standing out of the back. A drift is a patch of color from across
// the valley and flowers from the doorstep. Beds, borders, wall-foot plantings and hollyhocks all
// draw with these. Placed and turned by their own seed: no draw from a kit's random stream.
import { brushDabs, type DabBlob } from '../dabs';
import { mixHex, seeded, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';

/** One clump of one flower: where it stands, how wide and tall it grows, and its color. */
export interface Drift {
  x: number;
  z: number;
  r: number;
  h: number;
  hex: number;
}

export interface DriftOptions {
  /** The ground the drifts stand on. */
  y?: number;
  leaf?: number;
  /** Leaf and petal strokes a drift (before its size), and whole blooms a drift. */
  leaves?: number;
  petals?: number;
  blooms?: number;
  /** False leaves the drifts out of the far level. */
  far?: boolean;
}

/** Drifts of flowers: leaves below, petals massed on top, whole blooms among them. */
export function flowerDrifts(
  s: ShapeBuilder,
  drifts: readonly Drift[],
  seed: number,
  opts: DriftOptions = {},
): void {
  if (!drifts.length) return;
  const { y = 0, leaf = palette.leaf, leaves = 20, petals = 18, blooms = 2, far = true } = opts;
  const rnd = seeded(Math.floor(seed) * 131 + 17);
  s.levels(
    () => {
      const greens: DabBlob[] = [];
      const colors: DabBlob[] = [];
      for (const d of drifts) {
        const green = vary(leaf, rnd, 1);
        greens.push({
          center: [d.x, y + d.h * 0.32, d.z],
          radii: [d.r, d.h * 0.5, d.r],
          normalFrom: [d.x, y - d.h * 0.4, d.z],
          color: green,
        });
        colors.push({
          center: [d.x, y + d.h * 0.66, d.z],
          radii: [d.r * 0.88, d.h * 0.4, d.r * 0.88],
          normalFrom: [d.x, y - d.h * 0.2, d.z],
          color: d.hex,
        });
      }
      const size = Math.max(0.032, Math.min(0.055, drifts[0]!.r * 0.5));
      brushDabs(s, greens, {
        count: Math.round(leaves * drifts.length),
        size: size * 1.2,
        tintSpread: 0.34,
        skyLighten: 0.5,
        gaps: 0,
        thin: 1,
        seed: seed * 3 + 1,
        lift: -1,
        stretch: 1.15,
      });
      brushDabs(s, colors, {
        count: Math.round(petals * drifts.length),
        size,
        tintSpread: 0.42,
        skyLighten: 0.4,
        gaps: 0,
        thin: 1,
        seed: seed * 5 + 2,
        lift: 0,
      });
      s.surface(SURFACE.flowers);
      for (const d of drifts)
        for (let i = 0; i < blooms; i++) {
          const a = rnd() * Math.PI * 2;
          const k = 0.62 * Math.sqrt(rnd());
          s.bloom(
            d.x + Math.cos(a) * d.r * k,
            y + d.h * (1.06 - k * 0.3),
            d.z + Math.sin(a) * d.r * k,
            Math.min(0.034, d.r * 0.34),
            0.02,
            mixHex(d.hex, 0xffffff, rnd() * 0.18),
          );
        }
      s.surface(SURFACE.plain);
    },
    () => {
      if (!far) return;
      for (const d of drifts) {
        s.surface(SURFACE.leaf);
        s.blob(d.x, y + d.h * 0.4, d.z, d.r * 1.05, d.h * 0.42, d.r * 1.05, leaf, 0);
        s.surface(SURFACE.plain);
        s.blob(d.x, y + d.h * 0.72, d.z, d.r * 0.92, d.h * 0.4, d.r * 0.92, d.hex, 0);
      }
    },
  );
}

/**
 * A tall flower spire (a hollyhock, a foxglove, a lupin): a stem out of a rosette of broad leaves,
 * its flowers close-set up it, wide at the foot and buds at the tip. Near only.
 */
export function flowerSpire(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  h: number,
  hex: number,
  seed: number,
  leafy = true,
): void {
  s.nearOnly(() => {
    const rnd = seeded(Math.floor(seed) * 257 + Math.floor(x * 977 + z * 613));
    const lean = (rnd() - 0.5) * 0.12 * h;
    const leanZ = (rnd() - 0.5) * 0.12 * h;
    const green = vary(palette.leaf, rnd, 1);
    const at = (t: number): V3 => [x + lean * t * t, y + h * t, z + leanZ * t * t];
    // The stem, two crossed slips.
    s.surface(SURFACE.leaf);
    const [foot, tip] = [at(0), at(1)];
    for (const [dx, dz] of [
      [0.007, 0],
      [0, 0.007],
    ] as const) {
      s.tri([foot[0] - dx, y, foot[2] - dz], [foot[0] + dx, y, foot[2] + dz], tip, green, [dz, 0.2, dx]);
      s.tri([foot[0] - dx, y, foot[2] - dz], [foot[0] + dx, y, foot[2] + dz], tip, green, [-dz, 0.2, -dx]);
    }
    if (leafy)
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + rnd();
        const [ca, sa] = [Math.cos(a), Math.sin(a)];
        const l = 0.055 + rnd() * 0.025;
        const up = y + h * (0.06 + 0.12 * rnd());
        const mid: V3 = [x + ca * l * 0.6, up + 0.02, z + sa * l * 0.6];
        const end: V3 = [x + ca * l * 1.5, up - 0.015, z + sa * l * 1.5];
        const w = l * 0.42;
        s.tri([x, up - 0.02, z], [mid[0] - sa * w, mid[1], mid[2] + ca * w], end, green, [
          ca * 0.3,
          1,
          sa * 0.3,
        ]);
        s.tri(
          [x, up - 0.02, z],
          end,
          [mid[0] + sa * w, mid[1], mid[2] - ca * w],
          mixHex(green, 0xe6ee86, 0.18),
          [ca * 0.3, 1, sa * 0.3],
        );
      }
    // The flowers, a loose spiral of petal pairs, smaller and paler toward the tip.
    s.surface(SURFACE.flowers);
    const n = Math.max(6, Math.round(h / 0.025));
    for (let i = 0; i < n; i++) {
      const t = 0.32 + (0.68 * (i + 0.5)) / n;
      const p = at(t);
      const a = i * 2.4 + rnd() * 0.6;
      const r = 0.037 * (1.15 - 0.8 * ((t - 0.32) / 0.68));
      const [ca, sa] = [Math.cos(a), Math.sin(a)];
      const c: V3 = [p[0] + ca * r * 0.7, p[1], p[2] + sa * r * 0.7];
      const tone = mixHex(mixHex(hex, 0xffffff, 0.16 * t), 0x5a2450, i % 3 === 0 ? 0.14 : 0);
      const out: V3 = [ca, 0.45, sa];
      const wide = r * 1.05;
      s.tri(
        [c[0] - sa * wide, c[1] + r * 0.2, c[2] + ca * wide],
        [c[0], c[1] - r * 0.9, c[2]],
        [c[0] + sa * wide, c[1] + r * 0.2, c[2] - ca * wide],
        tone,
        out,
      );
      s.tri(
        [c[0] - sa * wide, c[1] + r * 0.2, c[2] + ca * wide],
        [c[0] + sa * wide, c[1] + r * 0.2, c[2] - ca * wide],
        [c[0], c[1] + r * 1.05, c[2]],
        mixHex(tone, 0xffffff, 0.12),
        [ca, 0.7, sa],
      );
    }
    s.surface(SURFACE.plain);
  });
}

/** Flower colors that sit together, by the kind of garden: a drift takes one, its neighbor the next. */
export const POSIES: readonly (readonly number[])[] = [
  // Cottage pinks: rose, white, lavender, a deep red.
  [0xe4728a, 0xfaf1e4, 0xa58bd0, 0xc9485a],
  // Sunny: buttercup, cream, apricot, cornflower.
  [0xf3c542, 0xfbf0d8, 0xef9a5a, 0x5f86cf],
  // Cool: cornflower, white, violet, sky.
  [0x5b80d2, 0xf6f3ea, 0x8a6cc8, 0x93b9e6],
  // Hot: geranium, orange, gold, magenta.
  [0xdd4b3c, 0xef8a3c, 0xf4c84a, 0xc9447e],
];

/** The posy a place takes, from its seed. */
export function posyOf(seed: number): readonly number[] {
  return POSIES[Math.abs(Math.floor(seed)) % POSIES.length]!;
}

/** How far along the wall from a door's middle a wall garden leaves room for what stands by it. */
const DOORSTEP = 0.66;

/**
 * A planted border from a to b, `deep` across it: overlapping drifts, no two neighbors alike, taller
 * toward its back (`back`, the side it leans against: +1 to the left of a to b, -1 to the right).
 */
export function flowerBank(
  s: ShapeBuilder,
  a: readonly [number, number],
  b: readonly [number, number],
  deep: number,
  seed: number,
  opts: DriftOptions & { posy?: readonly number[]; tall?: number; spires?: number; back?: 1 | -1 } = {},
): void {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.sqrt(dx * dx + dz * dz);
  if (len < 0.08) return;
  const rnd = seeded(Math.floor(seed) * 389 + 29);
  const posy = opts.posy ?? posyOf(seed);
  const tall = opts.tall ?? 0.13;
  const r = deep * 0.5;
  const n = Math.max(1, Math.round(len / (r * 1.75)));
  const [nx, nz] = [(-dz / len) * (opts.back ?? 1), (dx / len) * (opts.back ?? 1)];
  const drifts: Drift[] = [];
  let last = Math.floor(rnd() * posy.length);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    if (posy.length > 1) last = (last + 1 + Math.floor(rnd() * (posy.length - 1))) % posy.length;
    const o = (rnd() - 0.5) * r * 0.5;
    drifts.push({
      x: a[0] + dx * t + nx * o,
      z: a[1] + dz * t + nz * o,
      r: r * (0.9 + 0.3 * rnd()),
      h: tall * (0.75 + 0.55 * rnd()),
      hex: posy[last]!,
    });
  }
  flowerDrifts(s, drifts, seed, opts);
  const spires = opts.spires ?? 0;
  for (let i = 0; i < spires; i++) {
    const t = (i + 0.3 + 0.4 * rnd()) / spires;
    flowerSpire(
      s,
      a[0] + dx * t + nx * r * 0.55,
      opts.y ?? 0,
      a[1] + dz * t + nz * r * 0.55,
      tall * (2.1 + 0.9 * rnd()),
      posy[Math.floor(rnd() * posy.length)]!,
      seed + i * 7,
    );
  }
}

/** A rounded shrub of leaves against a wall or a corner. Near only: the ground's own shade stands for it far off. */
export function shrub(
  s: ShapeBuilder,
  x: number,
  z: number,
  r: number,
  h: number,
  seed: number,
  hex?: number,
): void {
  s.nearOnly(() => {
    const rnd = seeded(Math.floor(seed) * 97 + Math.floor(x * 431 + z * 877));
    const color = vary(hex ?? palette.leaf, rnd, 1.4);
    s.surface(SURFACE.leaf);
    s.blob(x, h * 0.4, z, r * 0.86, h * 0.5, r * 0.86, mixHex(color, 0x2c6a62, 0.35), 0);
    brushDabs(
      s,
      [
        { center: [x, h * 0.4, z], radii: [r, h * 0.56, r], normalFrom: [x, -h * 0.4, z], color },
        {
          center: [x + r * (rnd() - 0.5), h * 0.68, z + r * (rnd() - 0.5)],
          radii: [r * 0.66, h * 0.36, r * 0.66],
          normalFrom: [x, -h * 0.4, z],
          color: mixHex(color, 0xe6ee86, 0.12),
        },
      ],
      {
        count: Math.round(26 + r * 160),
        size: 0.062,
        tintSpread: 0.34,
        skyLighten: 0.6,
        gaps: 0,
        thin: 1,
        seed: Math.floor(rnd() * 1e6),
      },
    );
    s.surface(SURFACE.plain);
  });
}

/**
 * What grows at the foot of a home's front wall, either side of the door: a planted border under the
 * windows with hollyhocks standing over it, and a shrub to round off each corner. `keep` lists the
 * stretches along the wall that something else stands in (a bench, a bay window).
 */
export function wallGarden(
  s: ShapeBuilder,
  x0: number,
  x1: number,
  wallZ: number,
  deep: number,
  doorU: number,
  seed: number,
  keep: readonly (readonly [number, number])[] = [],
  posy: readonly number[] = posyOf(seed),
): void {
  if (deep < 0.07) return;
  // The step stays clear, and a stretch of wall beside it on the roomier side: boots, churns and the
  // autumn's pumpkins are set down there (dressing.ts), and a bed right up to the door left them nowhere.
  const roomy = doorU - x0 > x1 - doorU ? -1 : 1;
  const step = [doorU, doorU + roomy * DOORSTEP].sort((a, b) => a - b) as [number, number];
  const taken = [[doorU - 0.22, doorU + 0.22] as const, step, ...keep].slice().sort((a, b) => a[0] - b[0]);
  const free: [number, number][] = [];
  let from = x0 + 0.03;
  for (const [a, b] of taken) {
    if (a - from > 0.12) free.push([from, Math.min(a, x1 - 0.03)]);
    from = Math.max(from, b);
  }
  if (x1 - 0.03 - from > 0.12) free.push([from, x1 - 0.03]);
  const z = wallZ + 0.02 + deep / 2;
  free.forEach(([a, b], i) => {
    flowerBank(s, [a, z], [b, z], deep, seed + i * 13, {
      posy,
      tall: 0.13,
      spires: Math.max(1, Math.round((b - a) / 0.34)),
      back: -1,
      leaves: 13,
      petals: 15,
      blooms: 1,
      far: false,
    });
  });
}

export interface ClimberOptions {
  leaf?: number;
  posy?: readonly number[];
  /** Leaf and petal strokes a tile of its length, and whole blooms a tile. */
  leaves?: number;
  petals?: number;
  blooms?: number;
  /** How much of its girth it has across the wall it climbs (1 round, less for flat against it). */
  flat?: number;
  /** The way it faces, where it is flat against something. */
  out?: V3;
}

/**
 * A climber along a path (up a post, over an arch, round a door): a rope of leaves of girth `r`
 * with its flowers opening on the outside of it. Near only; a kit that needs it far draws its own
 * stand-in.
 */
export function climber(
  s: ShapeBuilder,
  path: readonly V3[],
  r: number,
  seed: number,
  opts: ClimberOptions = {},
): void {
  if (path.length < 2) return;
  s.nearOnly(() => {
    const { leaf = palette.leaf, leaves = 60, petals = 42, blooms = 9, flat = 1, out } = opts;
    const posy = opts.posy ?? posyOf(seed);
    const rnd = seeded(Math.floor(seed) * 173 + 61);
    let length = 0;
    const spots: V3[] = [];
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, b] = [path[i]!, path[i + 1]!];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const n = Math.max(1, Math.round(d / (r * 1.5)));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        spots.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
      }
      length += d;
    }
    // Girth across the wall it is flat against, whole along it.
    const squash = (k: number): V3 => {
      const g = r * k;
      return out && flat < 1
        ? [g * (1 - (1 - flat) * Math.abs(out[0])), g, g * (1 - (1 - flat) * Math.abs(out[2]))]
        : [g, g, g];
    };
    const greens: DabBlob[] = [];
    const colors: DabBlob[] = [];
    spots.forEach((p, i) => {
      const k = 0.85 + 0.35 * rnd();
      greens.push({ center: p, radii: squash(k), color: vary(leaf, rnd, 1.1) });
      if (i % 2 === 0 || rnd() < 0.35)
        colors.push({
          center: [p[0] + (out?.[0] ?? 0) * r * 0.35, p[1] + r * 0.3, p[2] + (out?.[2] ?? 0) * r * 0.35],
          radii: squash(0.82 * k),
          normalFrom: p,
          color: posy[Math.floor(rnd() * Math.min(2, posy.length))]!,
        });
    });
    brushDabs(s, greens, {
      count: Math.round(leaves * length) + 6,
      size: Math.max(0.036, r * 0.95),
      tintSpread: 0.34,
      skyLighten: 0.5,
      gaps: 0,
      thin: 1,
      seed: seed * 7 + 3,
      stretch: 1.15,
    });
    brushDabs(s, colors, {
      count: Math.round(petals * length) + 4,
      size: Math.max(0.03, r * 0.72),
      tintSpread: 0.4,
      skyLighten: 0.4,
      gaps: 0,
      thin: 1,
      seed: seed * 11 + 5,
      lift: 0,
    });
    s.surface(SURFACE.flowers);
    const whole = Math.round(blooms * length);
    for (let i = 0; i < whole; i++) {
      const p = spots[Math.floor(rnd() * spots.length)]!;
      const a = rnd() * Math.PI * 2;
      s.bloom(
        p[0] + (out ? out[0] * r * 0.9 : Math.cos(a) * r * 0.7),
        p[1] + r * (0.3 + 0.5 * rnd()),
        p[2] + (out ? out[2] * r * 0.9 : Math.sin(a) * r * 0.7),
        Math.min(0.03, r * 0.5),
        0.018,
        mixHex(posy[Math.floor(rnd() * Math.min(2, posy.length))]!, 0xffffff, 0.15 * rnd()),
      );
    }
    s.surface(SURFACE.plain);
  });
}

/** The roses that grow round a door: each its own two colors. */
const DOOR_ROSES: readonly (readonly number[])[] = [
  [0xe4728a, 0xf7d6dc],
  [0xc9485a, 0xe4728a],
  [0xf6e7c4, 0xf3c56a],
  [0xa58bd0, 0xd9cdf0],
];

/**
 * A rose round a door in a wall facing +z: rooted beside the step, up the wall, over the head of the
 * door and a little way down the other side. `left` says which side it is planted.
 */
export function doorRose(
  s: ShapeBuilder,
  doorU: number,
  wallZ: number,
  halfW: number,
  head: number,
  seed: number,
  left: boolean,
): void {
  const d = left ? -1 : 1;
  const [u, z] = [halfW + 0.055, wallZ + 0.03];
  const over = Array.from({ length: 5 }, (_, i): V3 => {
    const a = Math.PI * (i / 4);
    return [doorU + d * Math.cos(a) * u, head - 0.08 + Math.sin(a) * 0.15, z];
  });
  climber(
    s,
    [
      [doorU + d * (u + 0.02), 0.02, z + 0.02],
      [doorU + d * u, head * 0.5, z],
      ...over,
      [doorU - d * u, head * 0.62, z],
    ],
    0.052,
    seed,
    {
      posy: DOOR_ROSES[Math.abs(Math.floor(seed)) % DOOR_ROSES.length]!,
      leaves: 50,
      petals: 40,
      blooms: 5,
      flat: 0.55,
      out: [0, 0, 1],
    },
  );
}
