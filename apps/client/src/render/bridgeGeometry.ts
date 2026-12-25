import { mixHex, palette, seeded, SURFACE, vary, type ShapeBuilder, type V3 } from '@qoti/art';
import { Road } from '@qoti/sim';
import { deckY, LEG, NOSE, PIER_HALF, type Bridge } from './bridges';
import { WATER_Y } from './surface';

/**
 * The bridges' own shapes, one for each road. A path crosses on two bowed logs with planks laid over
 * them and a pole to hold on to; a lane on a timber trestle, braced, its feet in the stream; a street on
 * stone, two arches or more, with cutwaters against the current and a coped parapet. Whatever stands in
 * the river is dark and green where the water comes and goes.
 */

/** A point of a bridge: along it (world), up, and across it from its middle. */
type At = readonly [a: number, y: number, c: number];

/** How far a deck and its rails run on over each bank (tiles), and how deep a leg or a pier goes down. */
const LANDING = 0.36;
const BED = WATER_Y - 0.72;
/** The parapet's height over the deck, its thickness, and its coping's. */
const PARAPET = 0.17;
const THICK = 0.085;
const COPING = 0.04;

const STONE = 0xc3b59c;
const STONE_PALE = 0xd9cdb6;
const STONE_DARK = 0x8d8272;
const SETTS = 0xb5afa6;
const MOSS = 0x7f9150;
const SLIME = 0x4d5a3a;
const PLANK = palette.wood;
const LOG = 0x8b6a4c;
const POLE = 0xa98a66;

class Works {
  private readonly rnd: () => number;

  constructor(
    readonly s: ShapeBuilder,
    readonly b: Bridge,
  ) {
    this.rnd = seeded(b.line * 7919 + b.from * 104729 + (b.alongX ? 17 : 0));
  }

  roll(): number {
    return this.rnd();
  }

  tone(hex: number, k = 1): number {
    return vary(hex, this.rnd, k);
  }

  /** A point, and a direction, of the bridge's in the world. */
  p(at: At): V3 {
    const mid = this.b.line + 0.5;
    return this.b.alongX ? [at[0], at[1], mid + at[2]] : [mid + at[2], at[1], at[0]];
  }

  n(at: At): V3 {
    return this.b.alongX ? [at[0], at[1], at[2]] : [at[2], at[1], at[0]];
  }

  quad(a: At, b: At, c: At, d: At, hex: number, out: At): void {
    this.s.quad(this.p(a), this.p(b), this.p(c), this.p(d), hex, this.n(out));
  }

  /** A face whose color runs with its corners' height (`wet`): green and dark toward the water. */
  stained(a: At, b: At, c: At, d: At, hex: number, out: At): void {
    const o = this.n(out);
    const [pa, pb, pc, pd] = [this.p(a), this.p(b), this.p(c), this.p(d)];
    const [ha, hb, hc, hd] = [wet(hex, a[1]), wet(hex, b[1]), wet(hex, c[1]), wet(hex, d[1])];
    this.s.triNv(pa, pb, pc, o, o, o, ha, hb, hc);
    this.s.triNv(pa, pc, pd, o, o, o, ha, hc, hd);
  }

  /** A squared timber or a pole from `a` to `b`, `w` across and `h` deep (half sizes), its ends closed. */
  beam(a: At, b: At, w: number, h: number, hex: number, damp = false): void {
    const da = b[0] - a[0];
    const dy = b[1] - a[1];
    const dc = b[2] - a[2];
    const len = Math.sqrt(da * da + dy * dy + dc * dc) || 1;
    // Its own two sides: one level, one square to both.
    const flat = Math.sqrt(da * da + dc * dc);
    const side: At = flat > 0.02 * len ? [-dc / flat, 0, da / flat] : [0, 0, 1];
    const up: At = [
      (dy * side[2] - dc * side[1]) / len,
      (dc * side[0] - da * side[2]) / len,
      (da * side[1] - dy * side[0]) / len,
    ];
    const lift = up[1] < 0 ? -1 : 1;
    const at = (o: At, u: number, v: number): At => [
      o[0] + side[0] * u * w + up[0] * v * h * lift,
      o[1] + side[1] * u * w + up[1] * v * h * lift,
      o[2] + side[2] * u * w + up[2] * v * h * lift,
    ];
    const RING = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const;
    for (let k = 0; k < 4; k++) {
      const [u0, v0] = RING[k]!;
      const [u1, v1] = RING[(k + 1) % 4]!;
      const mu = (u0 + u1) / 2;
      const mv = (v0 + v1) / 2;
      const out: At = [
        side[0] * mu + up[0] * mv * lift,
        side[1] * mu + up[1] * mv * lift,
        side[2] * mu + up[2] * mv * lift,
      ];
      const hue = mv < 0 ? mixHex(hex, 0x2c2320, 0.35) : mv > 0 ? mixHex(hex, 0xfff0d8, 0.12) : hex;
      const f = damp ? this.stained.bind(this) : this.quad.bind(this);
      f(at(a, u0, v0), at(a, u1, v1), at(b, u1, v1), at(b, u0, v0), hue, out);
    }
    for (const [o, k] of [
      [a, -1],
      [b, 1],
    ] as const)
      this.quad(at(o, -1, -1), at(o, 1, -1), at(o, 1, 1), at(o, -1, 1), mixHex(hex, 0xe6cda4, 0.3), [
        (da * k) / len,
        (dy * k) / len,
        (dc * k) / len,
      ]);
  }
}

/** A color a share of the way to the river's green and its dark, by its height over the water. */
function wet(hex: number, y: number): number {
  const up = y - WATER_Y;
  const moss = up < 0.02 ? 1 : up > 0.24 ? 0 : 1 - (up - 0.02) / 0.22;
  return mixHex(mixHex(hex, MOSS, moss * 0.6), SLIME, up < 0 ? 0.8 : up < 0.05 ? 0.8 * (1 - up / 0.05) : 0);
}

/** Even steps from a to b, about `step` apart, both ends in. */
function stations(a: number, b: number, step: number): number[] {
  const n = Math.max(1, Math.round((b - a) / step));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}

/** Rough stones built up under a deck's end where it lies on the bank. */
function footing(w: Works, end: 0 | 1, half: number): void {
  const { b } = w;
  const edge = end === 0 ? b.from : b.to + 1;
  const dir = end === 0 ? 1 : -1;
  const top = deckY(b, edge) - 0.05;
  w.s.surface(SURFACE.stone);
  const courses = Math.max(2, Math.round((top - WATER_Y + 0.2) / 0.16));
  for (let i = 0; i < courses; i++) {
    const y0 = WATER_Y - 0.24 + ((top - WATER_Y + 0.24) * i) / courses;
    const y1 = WATER_Y - 0.24 + ((top - WATER_Y + 0.24) * (i + 1)) / courses - 0.008;
    // Each course steps back a little up the bank and breaks its joints over the one below.
    const reach = 0.24 - (0.12 * i) / courses;
    let c = -half - 0.05 - (i % 2) * 0.05;
    while (c < half + 0.03) {
      const wide = 0.15 + w.roll() * 0.12;
      const c1 = Math.min(half + 0.08, c + wide);
      const face = edge + dir * (reach + (w.roll() - 0.5) * 0.045);
      const back = edge - dir * 0.14;
      const hex = w.tone(mixHex(STONE, STONE_DARK, w.roll() * 0.5), 1.3);
      const q: [At, At, At, At] = [
        [face, y0, c + 0.006],
        [face, y0, c1 - 0.006],
        [face, y1, c1 - 0.01],
        [face, y1, c + 0.01],
      ];
      w.stained(...q, hex, [dir, 0, 0]);
      w.quad(
        [face, y1, c + 0.01],
        [face, y1, c1 - 0.01],
        [back, y1, c1],
        [back, y1, c],
        mixHex(hex, MOSS, 0.2),
        [0, 1, 0],
      );
      for (const [side, k] of [
        [c + 0.006, -1],
        [c1 - 0.006, 1],
      ] as const)
        w.stained(
          [face, y0, side],
          [back, y0, side],
          [back, y1, side],
          [face, y1, side],
          mixHex(hex, STONE_DARK, 0.3),
          [0, 0, k],
        );
      c = c1;
    }
  }
}

/** Planks laid across from bank to bank, no two quite alike; `step` from one to the next. */
function planking(w: Works, half: number, step: number): void {
  const { b } = w;
  w.s.surface(SURFACE.woodGrain);
  const from = b.from - LANDING * 0.7;
  const at = stations(from, b.to + 1 + LANDING * 0.7, step);
  for (let i = 0; i + 1 < at.length; i++) {
    const a0 = at[i]! + 0.007;
    const a1 = at[i + 1]! - 0.007;
    const lift = (w.roll() - 0.5) * 0.012;
    const y0 = deckY(b, a0) + lift;
    const y1 = deckY(b, a1) + lift;
    const l = -half + (w.roll() - 0.5) * 0.045;
    const r = half + (w.roll() - 0.5) * 0.045;
    const hex = w.tone(w.roll() < 0.12 ? mixHex(PLANK, 0xe2cba0, 0.5) : PLANK, 1.7);
    const under = mixHex(hex, 0x3a2b22, 0.45);
    const t = 0.032;
    w.quad([a0, y0, l], [a1, y1, l], [a1, y1, r], [a0, y0, r], hex, [0, 1, 0]);
    w.quad([a0, y0 - t, l], [a0, y0 - t, r], [a0, y0, r], [a0, y0, l], under, [-1, 0, 0]);
    w.quad([a1, y1 - t, l], [a1, y1 - t, r], [a1, y1, r], [a1, y1, l], under, [1, 0, 0]);
    w.quad(
      [a0, y0 - t, l],
      [a1, y1 - t, l],
      [a1, y1, l],
      [a0, y0, l],
      mixHex(hex, 0xf0dcb4, 0.25),
      [0, 0, -1],
    );
    w.quad(
      [a0, y0 - t, r],
      [a1, y1 - t, r],
      [a1, y1, r],
      [a0, y0, r],
      mixHex(hex, 0xf0dcb4, 0.25),
      [0, 0, 1],
    );
    w.quad([a0, y0 - t, l], [a1, y1 - t, l], [a1, y1 - t, r], [a0, y0 - t, r], under, [0, -1, 0]);
  }
}

/** A path's bridge: two bowed logs, planks, and a crooked pole each side to keep a hand on. */
function footbridge(w: Works): void {
  const { b } = w;
  const from = b.from - LANDING;
  const to = b.to + 1 + LANDING;
  footing(w, 0, b.half * 0.86);
  footing(w, 1, b.half * 0.86);
  w.s.surface(SURFACE.woodGrain);
  const run = stations(from, to, 0.55);
  for (const c of [-b.half * 0.52, b.half * 0.52])
    for (let i = 0; i + 1 < run.length; i++)
      w.beam(
        [run[i]!, deckY(b, run[i]!) - 0.085, c],
        [run[i + 1]!, deckY(b, run[i + 1]!) - 0.085, c],
        0.045,
        0.05,
        w.tone(LOG, 0.5),
      );
  for (const a of b.piers) trestle(w, a, b.half * 0.72, 0.035, false);
  planking(w, b.half - 0.03, 0.142);
  w.s.surface(SURFACE.woodGrain);
  const posts = stations(from + 0.1, to - 0.1, 0.62);
  for (const [side, k] of [
    [0, -1],
    [1, 1],
  ] as const) {
    if (b.joined[side]) continue;
    const c = k * (b.half - 0.01);
    // The hand pole is what was to hand: thick at one end, a little bent, tied on where it crosses a post.
    let last: At | null = null;
    let low: At | null = null;
    posts.forEach((a, i) => {
      const foot = deckY(b, a);
      const lean = k * (0.015 + w.roll() * 0.02);
      const top = foot + 0.27 + (w.roll() - 0.5) * 0.03;
      w.beam(
        [a, foot - 0.12, c],
        [a + (w.roll() - 0.5) * 0.02, top + 0.02, c + lean],
        0.02,
        0.02,
        w.tone(LOG, 1.2),
      );
      const rail: At = [a, top - 0.012, c + lean * 0.9 + (w.roll() - 0.5) * 0.01];
      const lower: At = [a, foot + 0.13 + (w.roll() - 0.5) * 0.02, c + lean * 0.5];
      if (last) w.beam(last, rail, 0.019 - i * 0.0006, 0.017, w.tone(POLE, 1));
      if (low) w.beam(low, lower, 0.011, 0.011, w.tone(POLE, 1.4));
      last = rail;
      low = lower;
    });
  }
}

/** Two legs in the river under a deck at `a`, splayed, with a cap across them and a brace between. */
function trestle(w: Works, a: number, half: number, thick: number, braced: boolean): void {
  const { b } = w;
  w.s.surface(SURFACE.woodGrain);
  const cap = deckY(b, a) - 0.15;
  const splay = half + 0.07;
  for (const k of [-1, 1])
    w.beam([a, BED, k * splay], [a, cap, k * half], thick, thick, w.tone(LOG, 1), true);
  w.beam(
    [a, cap, -half - 0.07],
    [a, cap, half + 0.07],
    thick * 0.95,
    thick * 0.95,
    w.tone(palette.darkWood, 1),
  );
  if (!braced) return;
  const y0 = WATER_Y + 0.05;
  w.beam(
    [a - thick, y0, -splay * 0.98],
    [a - thick, cap - 0.05, half * 0.98],
    0.014,
    0.022,
    w.tone(LOG, 1),
    true,
  );
  w.beam(
    [a + thick, y0, splay * 0.98],
    [a + thick, cap - 0.05, -half * 0.98],
    0.014,
    0.022,
    w.tone(LOG, 1),
    true,
  );
}

/** A lane's bridge: three beams on braced trestles, close planks with a kerb down each side, and squared rails. */
function trestleBridge(w: Works): void {
  const { b } = w;
  const from = b.from - LANDING;
  const to = b.to + 1 + LANDING;
  footing(w, 0, b.half);
  footing(w, 1, b.half);
  w.s.surface(SURFACE.woodGrain);
  const run = stations(from, to, 0.7);
  for (const c of [-b.half * 0.7, 0, b.half * 0.7])
    for (let i = 0; i + 1 < run.length; i++)
      w.beam(
        [run[i]!, deckY(b, run[i]!) - 0.085, c],
        [run[i + 1]!, deckY(b, run[i + 1]!) - 0.085, c],
        0.034,
        0.052,
        w.tone(palette.darkWood, 0.6),
      );
  for (const a of b.piers) {
    trestle(w, a, b.half * 0.84, LEG, true);
    // Raked up against whatever the river brings down.
    w.beam(
      [a, BED + 0.2, -b.half - 0.42],
      [a, WATER_Y + 0.2, -b.half * 0.9],
      LEG * 0.8,
      LEG * 0.8,
      w.tone(LOG, 1),
      true,
    );
  }
  planking(w, b.half - 0.02, 0.155);
  w.s.surface(SURFACE.woodGrain);
  const posts = stations(from + 0.08, to - 0.08, 0.78);
  for (const [side, k] of [
    [0, -1],
    [1, 1],
  ] as const) {
    if (b.joined[side]) continue;
    const c = k * (b.half - 0.05);
    const out = k * (b.half + 0.012);
    for (let i = 0; i + 1 < posts.length; i++) {
      const [a0, a1] = [posts[i]!, posts[i + 1]!];
      const [y0, y1] = [deckY(b, a0), deckY(b, a1)];
      w.beam([a0, y0 + 0.022, c], [a1, y1 + 0.022, c], 0.026, 0.022, w.tone(PLANK, 1));
      w.beam([a0, y0 + 0.3, out], [a1, y1 + 0.3, out], 0.028, 0.02, w.tone(PLANK, 1));
      w.beam([a0, y0 + 0.165, out], [a1, y1 + 0.165, out], 0.014, 0.022, w.tone(palette.darkWood, 1));
    }
    for (const a of posts) {
      const y = deckY(b, a);
      w.beam([a, y - 0.14, out], [a, y + 0.34, out], 0.027, 0.027, w.tone(palette.darkWood, 1));
    }
  }
}

/** A street's bridge: arches of cut stone, piers with cutwaters, a coped parapet and setts between. */
function stoneBridge(w: Works): void {
  const { b, s } = w;
  const long = b.to - b.from + 1;
  const from = b.from - LANDING;
  const to = b.to + 1 + LANDING;
  const face = b.half;
  const way = b.half - THICK;
  const spring = WATER_Y + 0.05;
  // The clear openings between the abutments and the piers.
  const walls = [b.from + 0.1, ...b.piers, b.from + long - 0.1];
  const arches = walls.slice(1).map((a1, i) => {
    const a0 = walls[i]! + (i === 0 ? 0 : PIER_HALF);
    const end = a1 - (i === walls.length - 2 ? 0 : PIER_HALF);
    const mid = (a0 + end) / 2;
    return { a0, a1: end, mid, r: (end - a0) / 2, rise: Math.max(0.16, deckY(b, mid) - 0.15 - spring) };
  });
  type Arch = (typeof arches)[number];
  const on = (x: Arch, t: number, out = 0): At => {
    // A half ellipse; `out` moves off it square to the curve.
    const co = -Math.cos(t * Math.PI);
    const si = Math.sin(t * Math.PI);
    const na = co / x.r;
    const ny = si / x.rise;
    const l = Math.sqrt(na * na + ny * ny) || 1;
    return [x.mid + co * x.r + (na / l) * out, spring + si * x.rise + (ny / l) * out, 0];
  };
  const STEPS = 10;

  s.surface(SURFACE.stone);
  for (const x of arches) {
    // The vault, in its own shade: this is the dark under a bridge.
    for (let i = 0; i < STEPS; i++) {
      const p = on(x, i / STEPS);
      const q = on(x, (i + 1) / STEPS);
      const m = on(x, (i + 0.5) / STEPS, -1);
      const c = on(x, (i + 0.5) / STEPS);
      w.quad(
        [p[0], p[1], -face],
        [q[0], q[1], -face],
        [q[0], q[1], face],
        [p[0], p[1], face],
        mixHex(STONE_DARK, 0x2b2a2c, 0.5),
        [m[0] - c[0], m[1] - c[1], 0],
      );
    }
    // Its sides below the spring, down into the river.
    for (const [a, k] of [
      [x.a0, 1],
      [x.a1, -1],
    ] as const)
      w.stained(
        [a, BED, -face],
        [a, BED, face],
        [a, spring, face],
        [a, spring, -face],
        mixHex(STONE_DARK, 0x2b2a2c, 0.3),
        [k, 0, 0],
      );
  }

  const course = stations(from, to, 0.21);
  for (const [side, k] of [
    [0, -1],
    [1, 1],
  ] as const) {
    if (b.joined[side]) continue;
    const c = k * face;
    const out: At = [0, 0, k];
    s.surface(SURFACE.stone);
    // The wall over each arch, and solid beside it.
    for (const x of arches)
      for (let i = 0; i < STEPS; i++) {
        const p = on(x, i / STEPS);
        const q = on(x, (i + 1) / STEPS);
        w.stained(
          [p[0], p[1], c],
          [q[0], q[1], c],
          [q[0], deckY(b, q[0]), c],
          [p[0], deckY(b, p[0]), c],
          STONE,
          out,
        );
      }
    const solid = [from, ...arches.flatMap((x) => [x.a0, x.a1]), to];
    for (let i = 0; i < solid.length; i += 2) {
      const cuts = stations(solid[i]!, solid[i + 1]!, 0.25);
      for (let j = 0; j + 1 < cuts.length; j++) {
        const [a0, a1] = [cuts[j]!, cuts[j + 1]!];
        const levels = [BED, WATER_Y, WATER_Y + 0.07, WATER_Y + 0.26];
        for (let v = 0; v < levels.length; v++) {
          const y0 = levels[v]!;
          const last = v === levels.length - 1;
          const [t0, t1] = last ? [deckY(b, a0), deckY(b, a1)] : [levels[v + 1]!, levels[v + 1]!];
          w.stained([a0, y0, c], [a1, y0, c], [a1, t1, c], [a0, t0, c], STONE, out);
        }
      }
    }
    // The ring of each arch, stone by stone, standing a hair proud of the wall, a keystone at its head.
    for (const x of arches) {
      const n = 11;
      for (let i = 0; i < n; i++) {
        const key = i === (n - 1) / 2;
        const deep = key ? 0.13 : 0.092;
        const [t0, t1] = [(i + 0.05) / n, (i + 0.95) / n];
        const cc = c + k * (key ? 0.02 : 0.012);
        const [p0, p1, q1, q0] = [on(x, t0), on(x, t1), on(x, t1, deep), on(x, t0, deep)];
        const hex = w.tone(i % 2 ? STONE_PALE : mixHex(STONE_PALE, STONE, 0.6), 0.9);
        w.stained([p0[0], p0[1], cc], [p1[0], p1[1], cc], [q1[0], q1[1], cc], [q0[0], q0[1], cc], hex, out);
      }
    }
    // Cutwaters: a nose of stone at each pier, up and down the stream, with a sloped cap.
    for (const a of b.piers) {
      const top = spring + 0.16;
      const nose = k * (face + NOSE);
      for (const d of [-1, 1]) {
        const side0: At = [a + d * PIER_HALF, 0, c];
        for (const [y0, y1] of [
          [BED, WATER_Y],
          [WATER_Y, WATER_Y + 0.07],
          [WATER_Y + 0.07, top],
        ] as const)
          w.stained(
            [side0[0], y0, c],
            [a, y0, nose],
            [a, y1, nose],
            [side0[0], y1, c],
            mixHex(STONE, d < 0 ? STONE_PALE : STONE_DARK, 0.3),
            [d * NOSE, 0, k * PIER_HALF],
          );
        s.tri(
          w.p([side0[0], top, c]),
          w.p([a, top, nose]),
          w.p([a, top + 0.2, c]),
          mixHex(STONE_PALE, MOSS, 0.35),
          w.n([d * 0.5, 1, k * 0.8]),
        );
      }
    }
    // The band at the deck's level, the parapet and its coping.
    for (let i = 0; i + 1 < course.length; i++) {
      const [a0, a1] = [course[i]!, course[i + 1]!];
      const [y0, y1] = [deckY(b, a0), deckY(b, a1)];
      const [t0, t1] = [y0 + PARAPET, y1 + PARAPET];
      const band = c + k * 0.022;
      s.surface(SURFACE.stone);
      w.quad(
        [a0, y0 - 0.03, band],
        [a1, y1 - 0.03, band],
        [a1, y1 + 0.012, band],
        [a0, y0 + 0.012, band],
        STONE_PALE,
        out,
      );
      w.quad(
        [a0, y0 + 0.012, c],
        [a1, y1 + 0.012, c],
        [a1, y1 + 0.012, band],
        [a0, y0 + 0.012, band],
        STONE_PALE,
        [0, 1, 0],
      );
      w.quad([a0, y0, c], [a1, y1, c], [a1, t1, c], [a0, t0, c], STONE, out);
      w.quad(
        [a0, y0, k * way],
        [a1, y1, k * way],
        [a1, t1, k * way],
        [a0, t0, k * way],
        mixHex(STONE, STONE_DARK, 0.18),
        [0, 0, -k],
      );
      s.surface(SURFACE.plain);
      const hex = w.tone(w.roll() < 0.2 ? mixHex(STONE_PALE, MOSS, 0.4) : STONE_PALE, 1.1);
      const [c0, c1] = [k * (way - 0.018), k * (face + 0.02)];
      const [j0, j1] = [a0 + 0.004, a1 - 0.004];
      w.quad(
        [j0, t0 + COPING, c0],
        [j1, t1 + COPING, c0],
        [j1, t1 + COPING, c1],
        [j0, t0 + COPING, c1],
        hex,
        [0, 1, 0],
      );
      w.quad(
        [j0, t0, c1],
        [j1, t1, c1],
        [j1, t1 + COPING, c1],
        [j0, t0 + COPING, c1],
        mixHex(hex, STONE_DARK, 0.12),
        out,
      );
      w.quad(
        [j0, t0, c0],
        [j1, t1, c0],
        [j1, t1 + COPING, c0],
        [j0, t0 + COPING, c0],
        mixHex(hex, STONE_DARK, 0.2),
        [0, 0, -k],
      );
      w.quad([j1, t1, c0], [j1, t1, c1], [j1, t1 + COPING, c1], [j1, t1 + COPING, c0], STONE_DARK, [1, 0, 0]);
      w.quad(
        [j0, t0, c0],
        [j0, t0, c1],
        [j0, t0 + COPING, c1],
        [j0, t0 + COPING, c0],
        STONE_DARK,
        [-1, 0, 0],
      );
    }
    // A squat pillar closes each end of it.
    for (const a of [from, to]) {
      const y = deckY(b, a);
      const [c0, c1] = [k * (way - 0.03), k * (face + 0.03)];
      const p = w.p([a - 0.075, 0, Math.min(c0, c1)]);
      const q = w.p([a + 0.075, 0, Math.max(c0, c1)]);
      s.surface(SURFACE.stone);
      s.box(p[0], y - 0.14, p[2], q[0], y + PARAPET + 0.07, q[2], STONE);
      s.surface(SURFACE.plain);
      s.box(
        p[0] - 0.014,
        y + PARAPET + 0.07,
        p[2] - 0.014,
        q[0] + 0.014,
        y + PARAPET + 0.105,
        q[2] + 0.014,
        STONE_PALE,
      );
    }
  }
  // The way over: setts, crowned a little, from line to line where two bridges lie side by side.
  s.surface(SURFACE.cobble);
  const lo = b.joined[0] ? -0.5 : -way;
  const hi = b.joined[1] ? 0.5 : way;
  for (let i = 0; i + 1 < course.length; i++) {
    const [a0, a1] = [course[i]!, course[i + 1]!];
    const [y0, y1] = [deckY(b, a0) + 0.006, deckY(b, a1) + 0.006];
    for (const [c0, c1, l, r] of [
      [lo, 0, 0, 0.014],
      [0, hi, 0.014, 0],
    ] as const)
      w.quad([a0, y0 + l, c0], [a1, y1 + l, c0], [a1, y1 + r, c1], [a0, y0 + r, c1], SETTS, [0, 1, 0]);
  }
}

/** Builds one bridge into `s`. */
export function buildBridge(s: ShapeBuilder, b: Bridge): void {
  // (Stepping stones are the river's: they are set out with its others, `waterside.ts`.)
  if (b.ford) return;
  const w = new Works(s, b);
  if (b.kind === Road.street) stoneBridge(w);
  else if (b.kind === Road.lane) trestleBridge(w);
  else footbridge(w);
  s.surface(SURFACE.plain);
}
