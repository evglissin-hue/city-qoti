// What people grow in beds, borders, boxes and pots (docs/spec/17-presentation.md, What people plant). A kit
// plans it in colors, a drift of each: here every drift gets the flower a gardener would put in for its color
// and its place (`sorts.ts`), sown for the plant sheet (`ShapeBuilder.sow`), with what comes up there before
// it in spring and what follows it in the autumn; the kit itself draws only the low cushion of leaves they
// stand in. Climbers are here too. Placed and turned by their own seed: no draw from a kit's random stream.
import { brushDabs, type DabBlob } from '../dabs';
import { mixHex, seeded, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { CLIMB } from './climbers';
import { HEDGE_PART } from './hedges';
import { bulbOf, lateOf, sortOf, type Row, type Sort } from './sorts';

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
  /** False leaves the cushions out of the far level. */
  far?: boolean;
  /** How high the flowers stand over what the plan gives them (a window box keeps its low). */
  lush?: number;
}

/** Sows one flower so many tiles high at a place. */
export function sow(s: ShapeBuilder, sort: Sort, at: V3, high: number, roll: number): void {
  s.sow(sort.herb, sort.shape, at, Math.floor(roll * 1e6), Math.max(0.5, Math.min(1.3, high / sort.tall)));
}

/**
 * A low heap on the ground, no two sides alike, `h` high: leaves, straw, earth. Its foot in `foot`, its top in
 * `lit`. Far off it is a plain tent of itself.
 */
export function mound(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  foot: number,
  lit: number,
  sides = 7,
): void {
  const rnd = seeded(Math.floor((x * 977 + z * 613 + y * 211) * 97));
  const n = s.low ? 5 : sides;
  const top: V3 = [x, y + h, z];
  const ring = (k: number, up: number): V3[] =>
    Array.from({ length: n }, (_, i) => {
      const a = ((i + 0.5 * k) / n) * Math.PI * 2 + rnd() * 0.4;
      const q = r * k * (0.82 + 0.34 * rnd());
      return [x + Math.cos(a) * q, y + up * (0.85 + 0.3 * rnd()), z + Math.sin(a) * q];
    });
  const low = ring(1, 0);
  const mid = s.low ? low : ring(0.66, h * 0.74);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const out: V3 = [mid[i]![0] - x, r * 0.8, mid[i]![2] - z];
    if (!s.low) s.quad(low[i]!, low[j]!, mid[j]!, mid[i]!, vary(foot, rnd, 1), out);
    s.tri(mid[i]!, mid[j]!, top, vary(lit, rnd, 1.2), [out[0] * 0.3, 1, out[2] * 0.3]);
  }
}

/** The low cushion of leaves a clump stands in: what is left of it in winter, and from across the valley. */
export function cushion(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  leaf: number,
  far = true,
): void {
  const draw = (): void => {
    s.surface(SURFACE.leaf);
    mound(s, x, y, z, r * 0.94, h * 0.27, mixHex(leaf, 0x2c5a4a, 0.42), mixHex(leaf, 0xb9cf6a, 0.12), 6);
    s.surface(SURFACE.plain);
  };
  if (far) draw();
  else s.nearOnly(draw);
}

/** Drifts of flowers, each a clump of one kind through its year. */
export function flowerDrifts(
  s: ShapeBuilder,
  drifts: readonly Drift[],
  seed: number,
  opts: DriftOptions = {},
): void {
  const { y = 0, leaf = palette.leaf, far = true, lush = 1.6 } = opts;
  const rnd = seeded(Math.floor(seed) * 131 + 17);
  for (const d of drifts) {
    cushion(s, d.x, y, d.z, d.r, d.h, vary(leaf, rnd, 1), far);
    const row: Row = d.h < 0.115 ? 0 : d.h < 0.2 ? 1 : 2;
    const main = sortOf(d.hex, row, rnd());
    const high = d.h * lush;
    // As many as cover the ground it has.
    const wide = Math.max(0.09, high * 0.82);
    const n = Math.max(1, Math.min(4, Math.round(1.1 * ((2 * d.r) / wide) ** 2)));
    const turn = rnd() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = turn + i * 2.4;
      const q = n > 1 ? d.r * 0.62 * Math.sqrt((i + 0.5) / n) : 0;
      sow(s, main, [d.x + Math.cos(a) * q, y, d.z + Math.sin(a) * q], high * (0.88 + 0.26 * rnd()), rnd());
    }
    if (rnd() < 0.78) {
      const [bulb, roll] = [bulbOf(d.hex, rnd()), rnd()];
      for (const k of [-1, 1])
        sow(
          s,
          bulb,
          [d.x + k * d.r * 0.4, y, d.z + (roll - 0.5) * d.r],
          bulb.tall * (0.72 + 0.2 * roll),
          rnd(),
        );
    }
    if (row > 0 && rnd() < 0.42) {
      const late = lateOf(d.hex, rnd());
      sow(s, late, [d.x, y, d.z], Math.max(high, late.tall * 0.72), rnd());
    }
  }
}

/** What hangs over the front of a box or the rim of a pot, its head at `at`. */
export function trail(s: ShapeBuilder, at: V3, long: number, hex: number, seed: number): void {
  const rnd = seeded(Math.floor(seed) * 71 + Math.floor(at[0] * 977 + at[2] * 613) + 3);
  const [red, cool] = [(hex >> 16) & 255, hex & 255];
  const warm = red > cool + 60;
  const blue = cool > red + 40;
  const [herb, shape, tall] = warm
    ? (['nasturtium', rnd() < 0.5 ? 0 : 2, 0.18] as const)
    : (['lobelia', blue ? 0 : rnd() < 0.7 ? 1 : 2, 0.16] as const);
  const high = long * (0.85 + 0.3 * rnd());
  sow(s, { herb, shape, tall }, [at[0], at[1] - high * 0.95, at[2]], high, rnd());
}

/** A few low flowers round the foot of something, out at `r` from (x, z): nobody planned them. */
export function footFlowers(
  s: ShapeBuilder,
  x: number,
  z: number,
  r: number,
  n: number,
  seed: number,
  y = 0,
): void {
  const rnd = seeded(Math.floor(seed) * 149 + 7);
  const posy = posyOf(seed);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.7;
    const at: V3 = [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
    const low = sortOf(posy[i % posy.length]!, 0, rnd());
    sow(s, low, at, low.tall * (0.66 + 0.2 * rnd()), rnd());
    const bulb = bulbOf(posy[i % posy.length]!, rnd());
    if (i % 2) sow(s, bulb, at, bulb.tall * 0.66, rnd());
  }
}

/**
 * A flower that stands up out of the back of a bed (a hollyhock, a delphinium, a foxglove), and in winter the
 * dry frame of it, if nobody has cut it down.
 */
export function flowerSpire(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  h: number,
  hex: number,
  seed: number,
): void {
  const rnd = seeded(Math.floor(seed) * 257 + Math.floor(x * 977 + z * 613));
  sow(s, sortOf(hex, 2, rnd()), [x, y, z], h * 1.55, rnd());
  if (rnd() < 0.5) s.sow('skeleton', Math.floor(rnd() * 3), [x, y, z], Math.floor(rnd() * 1e6), 0.7);
}

/** Flower colors that sit together, by the kind of garden: a drift takes one, its neighbor the next. */
export const POSIES: readonly (readonly number[])[] = [
  // Cottage pinks: rose, white, lavender, a deep red.
  [0xe4728a, 0xfaf1e4, 0xa58bd0, 0xc9485a],
  // Sunny: buttercup, cream, apricot, cornflower.
  [0xf3c542, 0xfbf0d8, 0xef9a5a, 0x5f86cf],
  // Cool, with a rose in it: cornflower, white, violet.
  [0x5b80d2, 0xf6f3ea, 0xe4728a, 0x8a6cc8],
  // Hot: geranium, orange, gold, magenta.
  [0xdd4b3c, 0xef8a3c, 0xf4c84a, 0xc9447e],
  // An old border: rose, violet, cream, crimson.
  [0xf09ab4, 0x9a78d0, 0xfbf3e0, 0xc9485a],
  // White and blush, with one thing in it that is neither.
  [0xfaf6ea, 0xf3b6c4, 0xf6f3ea, 0xf3c542],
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
  // Along the front something low spills over the edge.
  const edge = Math.round(n / 2.4);
  for (let i = 0; i < edge; i++) {
    const t = (i + 0.2 + 0.6 * rnd()) / edge;
    const low = sortOf(posy[Math.floor(rnd() * posy.length)]!, 0, rnd());
    sow(
      s,
      low,
      [a[0] + dx * t - nx * r * 0.72, opts.y ?? 0, a[1] + dz * t - nz * r * 0.72],
      tall * (0.95 + 0.4 * rnd()),
      rnd(),
    );
  }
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

/** A shrub at a corner of a house: somebody clips it round, or lets it flower. */
export function shrub(s: ShapeBuilder, x: number, z: number, r: number, h: number, seed: number): void {
  const rnd = seeded(Math.floor(seed) * 97 + Math.floor(x * 431 + z * 877));
  const kind = (['hedge-box', 'hedge-rose', 'hedge-box', 'hedge-thorn'] as const)[Math.floor(rnd() * 4)]!;
  s.plant(kind, [x, 0, z], Math.floor(rnd() * 1e6), (h + r) / 0.36, rnd() * 6.28, HEDGE_PART.post);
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

/**
 * Something that has got up the corner of a house and along under its eaves: the front's left corner
 * (`side` false), or the front end of its right side. `x`, `z` is that corner, `eaves` how high the wall is.
 */
export function cornerClimber(
  s: ShapeBuilder,
  x: number,
  z: number,
  eaves: number,
  side: boolean,
  seed: number,
): void {
  const rnd = seeded(Math.floor(seed) * 211 + 31);
  const shape = CLIMB.corner + (rnd() < 0.5 ? 0 : 1);
  s.plant(grower(0.25 + 0.75 * rnd()), [x, 0, z], seed, eaves / 1.02, side ? Math.PI / 2 : 0, shape);
}

/** What somebody has growing up something of theirs, by its dice: a rose more often than not. */
export function grower(roll: number): 'climbing-rose' | 'creeper' | 'wisteria' {
  return roll < 0.62 ? 'climbing-rose' : roll < 0.82 ? 'wisteria' : 'creeper';
}

/**
 * A climber round a door in a wall facing +z: rooted beside the step, up the wall, over the head of the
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
  const rnd = seeded(Math.floor(seed) * 37 + 9);
  const shape = (left ? CLIMB.left : CLIMB.right) + (rnd() < 0.5 ? 0 : 1);
  s.plant(grower(rnd()), [doorU, 0, wallZ], seed, (head / 0.68 + halfW / 0.14) / 2, 0, shape);
}
