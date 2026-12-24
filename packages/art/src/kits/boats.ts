// What floats. A boat here is built as boats are: planks laid lapped from the keel up, a stem and a
// transom they come home to, ribs inside, a rail along the top, thwarts to sit on, and her oars laid in
// her. One builder (`clinker`) makes them all, from the skiff on the green's pond to the trader's boat at
// the River Dock, and a flat one, the punt, is made of boards (`punt`).
import { seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { farBox } from './decorFar';
import { along, bar, curl, lathe, off, rod, sheet, tone, unit } from './handwork';
import { lookOf } from './seats';
import { cask, crate, sack } from './stores';
import type { Kit } from './types';

/** Where a boat lies: her middle on her keel's line, and the way her bow points on the ground plane. */
export interface Berth {
  at: V3;
  /** Unit [x, z]. */
  bow: readonly [number, number];
}

export interface Hull {
  /** Half her length and half her beam. */
  long: number;
  beam: number;
  /** Depth amidships, and how much higher her bow and her stern stand. */
  deep: number;
  bowUp: number;
  sternUp: number;
  /** Planks a side, from the keel; their paint, the last one the sheer strake's. */
  planks: readonly number[];
  inside: number;
  /** Half the width of her transom, a share of the beam; 0 for a boat pointed at both ends. */
  transom: number;
  /** Stations along her. */
  stations?: number;
}

/** A point of a boat: `a` along her (bow ahead), `y` up from the keel's line, `c` across. */
type Place = (a: number, y: number, c: number) => V3;

export function placeOf(b: Berth): Place {
  const [bx, bz] = b.bow;
  return (a, y, c) => [b.at[0] + bx * a - bz * c, b.at[1] + y, b.at[2] + bz * a + bx * c];
}

/** A hull's lines: half its width and its height at `t` (-1 stern, 1 bow) and `k` (0 keel, 1 rail). */
function lines(h: Hull): (t: number, k: number) => readonly [c: number, y: number] {
  return (t, k) => {
    // Full amidships, drawn in to the stem; at the stern to the transom, or to a point like the bow.
    const aft = t < 0 ? -t : 0;
    const fore = t > 0 ? t : 0;
    const w = t < 0 ? 1 - (1 - h.transom) * aft ** 2.4 : 1 - fore ** 2.1;
    const rise = h.bowUp * fore ** 2.4 + h.sternUp * aft ** 2.4;
    const keel = h.bowUp * 0.62 * fore ** 3 + h.sternUp * 0.4 * aft ** 3;
    // Round in the bilge, all but upright at the rail; the ends are finer below than above.
    const fine = 1 - 0.4 * (fore ** 2 + (h.transom < 0.2 ? aft ** 2 : aft ** 2 * 0.3));
    const c = h.beam * w * (0.16 + 0.84 * Math.sin((Math.PI / 2) * Math.min(1, k * 1.04)) ** (0.9 / fine));
    return [Math.max(0, c), keel + (h.deep + rise - keel) * k ** 1.25];
  };
}

/** The far hull: the same lines in three stations and two strakes, open on top with her inside dark. */
function clinkerFar(s: ShapeBuilder, h: Hull, p: Place): void {
  const at = lines(h);
  const ts = [-1, -0.35, 0.4, 1];
  const [low, high] = [h.planks[0]!, h.planks[h.planks.length - 1]!];
  const inner = tone(h.inside, -0.2);
  for (let i = 0; i + 1 < ts.length; i++) {
    const [t, u] = [ts[i]!, ts[i + 1]!];
    const q = (tt: number, k: number, side: number, inset = 1): V3 => {
      const [c, y] = at(tt, k);
      return p(tt * h.long, y, side * c * inset);
    };
    for (const side of [-1, 1]) {
      const n = p(0, -0.2, side);
      const o = p(0, 0, 0);
      const out: V3 = [n[0] - o[0], -0.35, n[2] - o[2]];
      s.quad(q(t, 0.05, side), q(u, 0.05, side), q(u, 0.62, side), q(t, 0.62, side), low, out);
      s.quad(q(t, 0.62, side), q(u, 0.62, side), q(u, 1, side), q(t, 1, side), high, [out[0], 0, out[2]]);
      s.quad(q(t, 1, side, 0.94), q(u, 1, side, 0.94), q(u, 0.3, side, 0.7), q(t, 0.3, side, 0.7), inner, [
        -out[0],
        1,
        -out[2],
      ]);
    }
    s.quad(
      q(t, 0.3, -1, 0.75),
      q(u, 0.3, -1, 0.75),
      q(u, 0.3, 1, 0.75),
      q(t, 0.3, 1, 0.75),
      tone(h.inside, -0.34),
      [0, 1, 0],
    );
  }
  if (h.transom > 0.1) {
    const [c, y] = at(-1, 1);
    const [c0, y0] = at(-1, 0.05);
    const back = p(-1, 0, 0);
    const o = p(0, 0, 0);
    s.quad(p(-h.long, y0, -c0), p(-h.long, y0, c0), p(-h.long, y, c), p(-h.long, y, -c), high, [
      back[0] - o[0],
      0,
      back[2] - o[2],
    ]);
  }
}

/**
 * A lapped hull: every plank stands proud over the one below with a line of shade under its edge, a rail
 * runs round the top, and inside there are ribs, a floor and (where `thwarts` are given, as shares of her
 * length) boards to sit on.
 */
export function clinker(
  s: ShapeBuilder,
  h: Hull,
  b: Berth,
  rnd: () => number,
  { thwarts = [] as readonly number[], ribs = 3, plain = false } = {},
): void {
  const p = placeOf(b);
  const was = s.currentSurface;
  if (s.low) {
    s.surface(SURFACE.paintedWood);
    s.essential(() => clinkerFar(s, h, p));
    s.surface(was);
    return;
  }
  const at = lines(h);
  const n = h.stations ?? 7;
  const planks = h.planks.length;
  const ts = Array.from({ length: n + 1 }, (_, i) => -1 + (2 * i) / n);
  const o = p(0, 0, 0);
  const dir = (a: number, y: number, c: number): V3 => {
    const q = p(a, y, c);
    return [q[0] - o[0], y, q[2] - o[2]];
  };
  const lap = plain ? 0 : Math.min(0.0045, h.deep * 0.045);
  /** A point of the skin on one side: station, height share, how far proud, and in or out. */
  const skin = (t: number, k: number, side: number, proud: number, inset = 0): V3 => {
    const [c, y] = at(t, k);
    // At the stem the planks close on each other: nothing stands proud past it.
    const shut = c < 0.004 ? 0 : 1;
    return p(t * h.long, y + inset * 0.4, side * Math.max(0, c + proud * shut - inset));
  };
  for (const side of [-1, 1])
    for (let i = 0; i < n; i++) {
      const [t, u] = [ts[i]!, ts[i + 1]!];
      for (let k = 0; k < planks; k++) {
        const [k0, k1] = [k / planks, (k + 1) / planks];
        const paint = vary(h.planks[k]!, rnd, 0.35);
        s.surface(SURFACE.paintedWood);
        const lift = (k0 + k1) / 2;
        const out = dir(0, lift * 0.9 - 0.75, side);
        s.quad(
          skin(t, k0, side, lap),
          skin(u, k0, side, lap),
          skin(u, k1, side, 0),
          skin(t, k1, side, 0),
          paint,
          out,
        );
        if (k > 0 && lap)
          s.quad(
            skin(t, k0, side, lap),
            skin(u, k0, side, lap),
            skin(u, k0, side, 0),
            skin(t, k0, side, 0),
            tone(paint, -0.55),
            [0, -1, 0],
          );
      }
      // Inside: the same planks from behind, bare, in two breadths.
      s.surface(SURFACE.woodGrain);
      const wood = vary(h.inside, rnd, 0.5);
      const back = dir(0, 0.6, -side);
      s.quad(
        skin(t, 0.2, side, 0, 0.005),
        skin(u, 0.2, side, 0, 0.005),
        skin(u, 0.62, side, 0, 0.005),
        skin(t, 0.62, side, 0, 0.005),
        tone(wood, -0.26),
        back,
      );
      s.quad(
        skin(t, 0.62, side, 0, 0.005),
        skin(u, 0.62, side, 0, 0.005),
        skin(u, 1, side, 0, 0.005),
        skin(t, 1, side, 0, 0.005),
        tone(wood, -0.08),
        back,
      );
    }
  // The floor: boards along her.
  s.surface(SURFACE.woodGrain);
  for (let i = 0; i < n; i++) {
    const [t, u] = [ts[i]!, ts[i + 1]!];
    s.quad(
      skin(t, 0.2, -1, 0, 0.004),
      skin(u, 0.2, -1, 0, 0.004),
      skin(u, 0.2, 1, 0, 0.004),
      skin(t, 0.2, 1, 0, 0.004),
      tone(h.inside, i % 2 ? -0.3 : -0.36),
      [0, 1, 0],
    );
  }
  const trim = tone(palette.timber, 0.06);
  // Her ends: the transom's boards, or a stem at both.
  if (h.transom > 0.1) {
    const [c0, y0] = at(-1, 0.02);
    const [c1, y1] = at(-1, 0.55);
    const [c2, y2] = at(-1, 1);
    const top = h.planks[planks - 1]!;
    for (const [d, e, f] of [
      [-1, h.planks[0]!, top],
      [1, tone(h.inside, -0.1), h.inside],
    ] as const) {
      s.surface(d < 0 ? SURFACE.paintedWood : SURFACE.woodGrain);
      const a = -h.long + (d > 0 ? 0.006 : 0);
      s.quad(p(a, y0, -c0), p(a, y0, c0), p(a, y1, c1), p(a, y1, -c1), e, dir(d, 0, 0));
      s.quad(p(a, y1, -c1), p(a, y1, c1), p(a, y2, c2), p(a, y2, -c2), f, dir(d, 0, 0));
    }
    s.surface(SURFACE.woodGrain);
    bar(s, p(-h.long, y2, -c2), p(-h.long, y2, c2), trim, { w: 0.013, h: 0.012, wear: 0.4 });
  }
  const stem = (end: 1 | -1): void => {
    const path = [0, 0.35, 0.7, 1, 1.16].map((k): V3 => {
      const [, y] = at(end, Math.min(1, k));
      return p(end * (h.long + 0.004 + 0.012 * Math.min(1, k)), y + Math.max(0, k - 1) * h.deep, 0);
    });
    rod(s, path, 0.0085, trim, { sides: 4, tip: tone(trim, 0.3), caps: true });
  };
  stem(1);
  if (h.transom <= 0.1) stem(-1);
  // The rail, worn pale where hands and oars go over it.
  for (const side of [-1, 1])
    rod(
      s,
      ts.map((t) => skin(t, 1, side, 0.002)),
      0.0088,
      tone(trim, 0.12),
      { sides: 4 },
    );
  if (!plain)
    for (let i = 1; i <= ribs; i++) {
      const t = -0.72 + (1.36 * i) / (ribs + 1);
      for (const side of [-1, 1])
        rod(
          s,
          [0.24, 0.5, 0.78, 0.98].map((k) => skin(t, k, side, 0, 0.009)),
          0.0052,
          tone(h.inside, -0.12),
          { sides: 3 },
        );
    }
  for (const t of thwarts) {
    const k = 0.66;
    const [c] = at(t, k);
    const y = at(t, k)[1];
    const c0 = vary(tone(h.inside, 0.14), rnd, 0.6);
    bar(s, p(t * h.long, y, -c + 0.004), p(t * h.long, y, c - 0.004), c0, {
      w: h.long * 0.17,
      h: 0.011,
      wear: 0.4,
      open: 'ab',
    });
  }
  s.surface(was);
}

/** An oar from its handle to its blade's end, the blade flat to `up`. */
export function oar(s: ShapeBuilder, a: V3, b: V3, wide: number, hex: number, up: V3 = [0, 1, 0]): void {
  const f = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const side = unit([f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]]);
  const neck = along(a, b, 0.66);
  rod(s, [a, along(a, b, 0.08), neck], 0.0062, hex, { sides: 4, taper: 0.9 });
  const paint = palette.white;
  const q = (t: number, k: number): V3 => off(along(neck, b, t), side, k * wide);
  for (const d of [1, -1]) {
    const n: V3 = [up[0] * d, up[1] * d, up[2] * d];
    s.quad(q(0, -0.18), q(0, 0.18), q(0.34, 0.5), q(0.34, -0.5), hex, n);
    s.quad(q(0.34, -0.5), q(0.34, 0.5), q(1, 0.46), q(1, -0.46), paint, n);
  }
}

/** A line coiled down on a deck: three turns and a tail. */
export function coil(s: ShapeBuilder, c: V3, r: number, hex = 0xcdb27c): void {
  const path: V3[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const a = t * Math.PI * 2 * 2.6;
    const rr = r * (0.42 + 0.58 * t);
    path.push([c[0] + Math.cos(a) * rr, c[1] + 0.005 + (1 - t) * 0.006, c[2] + Math.sin(a) * rr]);
  }
  rod(s, path, r * 0.13, hex, { sides: 3, tip: tone(hex, -0.12) });
}

// --- The rowing boat --------------------------------------------------------------------------------

/**
 * How deep the rowing boat sits when it floats: its waterline is this far above the keel, which is
 * the kit's y 0. The renderer rides it on the water's surface at this draft.
 */
export const ROWING_BOAT_DRAFT = 0.045;
export const BOAT_LOOKS = 4;

/** Her paint, the bottom's, the side's and the sheer strake's, and what somebody left in her. */
const SKIFFS: readonly (readonly [number, number, number])[] = [
  [palette.white, palette.white, palette.accentRed],
  [0x8fb0b4, palette.white, palette.navy],
  [palette.white, 0xe9dcb8, palette.parkGreen],
  [0xb98a5e, 0xc79a6a, palette.mustard],
];

/** A small clinker-built boat, bow toward +x: two thwarts, a pair of oars laid in her, her painter coiled forward. */
export const rowingBoat: Kit = {
  id: 'rowing-boat',
  kind: 'decor',
  build: (opts) => {
    const look = lookOf(opts, BOAT_LOOKS);
    const rnd = seeded((opts?.seed ?? 46) + look * 13);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const [bottom, side, sheer] = SKIFFS[look]!;
    const wood = vary(palette.wood, rnd, 0.5);
    const berth: Berth = { at: [0, 0, 0], bow: [1, 0] };
    const h: Hull = {
      long: 0.31,
      beam: 0.138,
      deep: 0.108,
      bowUp: 0.05,
      sternUp: 0.02,
      planks: [bottom, bottom, side, sheer],
      inside: wood,
      transom: 0.72,
    };
    clinker(s, h, berth, rnd, { thwarts: [-0.62, -0.06, 0.46] });
    s.surface(SURFACE.woodGrain);
    const pale = vary(palette.plasterButter, rnd, 0.3);
    s.levels(
      () => {
        oar(s, [0.17, 0.094, 0.03], [-0.268, 0.105, 0.062], 0.036, pale);
        oar(s, [0.155, 0.097, -0.052], [-0.262, 0.108, -0.03], 0.036, tone(pale, -0.08));
        // Rowlocks amidships, and a ring in the stem.
        s.surface(SURFACE.wroughtIron);
        for (const d of [-1, 1])
          rod(
            s,
            curl([0.012, 0.126, d * 0.139], [1, 0, 0], [0, 1, 0], 0.011, 0.011, 2.6, 6.8, 5),
            0.003,
            palette.metal,
            { sides: 3 },
          );
        s.surface(SURFACE.plain);
        coil(s, [0.205, 0.05, 0], 0.036);
        if (look === 1) {
          // A creel, and somebody's hat on the stern thwart.
          lathe(
            s,
            [
              [0.024, 0.036, 0x9a7244],
              [0.031, 0.056, 0xb98d58],
              [0.026, 0.078, 0x9a7244],
              [0.03, 0.082, 0xc9a06a],
              [0, 0.088, 0xb98d58],
            ],
            7,
            { x: -0.105, z: 0.05 },
          );
          lathe(
            s,
            [
              [0.036, 0.0855, 0xd9b96a],
              [0.038, 0.09, 0xe3c67e],
              [0.019, 0.092, 0xb0522f],
              [0.0185, 0.099, 0xd9b96a],
              [0, 0.108, 0xe3c67e],
            ],
            8,
            { x: -0.19, z: -0.02 },
          );
        } else if (look === 2) {
          // A folded rug and a basket for the afternoon.
          s.surface(SURFACE.cloth);
          bar(s, [-0.225, 0.0915, -0.03], [-0.225, 0.0915, 0.042], palette.accentRed, {
            w: 0.05,
            h: 0.014,
            wear: 0.3,
          });
          bar(s, [-0.2235, 0.1035, -0.024], [-0.2235, 0.1035, 0.04], palette.plasterButter, {
            w: 0.044,
            h: 0.011,
            wear: 0.3,
          });
        } else if (look === 3) {
          // A lantern on the bow for the eels, and a net.
          lathe(
            s,
            [
              [0.019, 0.036, 0x7f8f86],
              [0.05, 0.043, 0x93a39a],
              [0.036, 0.062, 0x7f8f86],
              [0, 0.07, 0x93a39a],
            ],
            7,
            { x: -0.1, z: -0.02 },
          );
        }
      },
      () => {
        for (const d of [-1, 1])
          farBox(s, -0.265, 0.098, d * 0.045 - 0.011, 0.16, 0.11, d * 0.045 + 0.011, pale);
        for (const x of [-0.19, 0.14])
          farBox(s, x - 0.024, 0.076, -0.1, x + 0.024, 0.09, 0.1, tone(wood, 0.12));
      },
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
};

// --- Others ------------------------------------------------------------------------------------------

/**
 * A skiff for a building's yard or jetty: the same boat with less in her. `alongX` lays her bow toward
 * +x, else +z.
 */
export function skiff(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  alongX: boolean,
  paint: number,
  rnd: () => number,
): void {
  skiffAt(s, { at: [x, y, z], bow: alongX ? [1, 0] : [0, 1] }, paint, rnd);
}

/** The same skiff on a berth of its own. */
export function skiffAt(s: ShapeBuilder, berth: Berth, paint: number, rnd: () => number): void {
  const wood = vary(palette.wood, rnd, 0.5);
  clinker(
    s,
    {
      long: 0.36,
      beam: 0.142,
      deep: 0.094,
      bowUp: 0.05,
      sternUp: 0.016,
      planks: [tone(paint, -0.3), paint, palette.white],
      inside: wood,
      transom: 0.66,
      stations: 5,
    },
    berth,
    rnd,
    { thwarts: [-0.5, 0.12], ribs: 2 },
  );
  const p = placeOf(berth);
  const was = s.currentSurface;
  s.surface(SURFACE.woodGrain);
  s.nearOnly(() => {
    oar(s, p(0.2, 0.086, 0.03), p(-0.31, 0.1, 0.055), 0.036, palette.plasterButter);
    oar(s, p(0.18, 0.088, -0.05), p(-0.3, 0.102, -0.03), 0.036, palette.plasterButter);
  });
  s.surface(was);
}

/**
 * A punt: long, flat and square at both ends, three boards a side and a deck at the stern to stand on, her
 * pole laid along her.
 */
export function punt(s: ShapeBuilder, b: Berth, hex: number, rnd: () => number, long = 0.52): void {
  const p = placeOf(b);
  const o = p(0, 0, 0);
  const dir = (a: number, y: number, c: number): V3 => {
    const q = p(a, y, c);
    return [q[0] - o[0], y, q[2] - o[2]];
  };
  const was = s.currentSurface;
  const [w, h] = [0.115, 0.07];
  // Her side view: the ends come up in a flat slope.
  const under = [
    [-long, h * 0.72],
    [-long * 0.62, 0],
    [long * 0.62, 0],
    [long, h * 0.72],
  ] as const;
  const inner = vary(palette.wood, rnd, 0.5);
  s.essential(() => {
    s.surface(SURFACE.paintedWood);
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const [a, c] = [under[i]!, under[i + 1]!];
        s.quad(
          p(a[0], a[1], side * w * 0.92),
          p(c[0], c[1], side * w * 0.92),
          p(c[0], h, side * w),
          p(a[0], h, side * w),
          i === 1 ? hex : tone(hex, -0.06),
          dir(0, 0, side),
        );
        s.quad(
          p(a[0], a[1] + 0.01, side * w * 0.86),
          p(c[0], c[1] + 0.01, side * w * 0.86),
          p(c[0], h, side * w * 0.94),
          p(a[0], h, side * w * 0.94),
          tone(inner, -0.12),
          dir(0, 0.3, -side),
        );
      }
    s.surface(SURFACE.woodGrain);
    for (let i = 0; i < 3; i++) {
      const [a, c] = [under[i]!, under[i + 1]!];
      s.quad(
        p(a[0], a[1] + 0.01, -w * 0.86),
        p(c[0], c[1] + 0.01, -w * 0.86),
        p(c[0], c[1] + 0.01, w * 0.86),
        p(a[0], a[1] + 0.01, w * 0.86),
        tone(inner, -0.28),
        [0, 1, 0],
      );
      s.quad(
        p(a[0], a[1], -w * 0.92),
        p(c[0], c[1], -w * 0.92),
        p(c[0], c[1], w * 0.92),
        p(a[0], a[1], w * 0.92),
        tone(hex, -0.3),
        [0, -1, 0],
      );
    }
    for (const e of [-1, 1])
      s.quad(
        p(e * long, h * 0.72, -w),
        p(e * long, h * 0.72, w),
        p(e * long, h, w),
        p(e * long, h, -w),
        hex,
        dir(e, 0, 0),
      );
  });
  s.nearOnly(() => {
    s.surface(SURFACE.woodGrain);
    for (const side of [-1, 1])
      bar(
        s,
        p(-long, h + 0.002, side * w * 0.97),
        p(long, h + 0.002, side * w * 0.97),
        tone(palette.timber, 0.1),
        { w: 0.014, h: 0.01, wear: 0.4 },
      );
    for (const a of [-long * 0.86, -long * 0.72, long * 0.86])
      bar(s, p(a, h - 0.002, -w * 0.95), p(a, h - 0.002, w * 0.95), vary(inner, rnd, 0.8), {
        w: long * 0.13,
        h: 0.01,
        wear: 0.36,
        open: 'ab',
      });
    bar(s, p(-0.04, h * 0.6, -w * 0.9), p(-0.04, h * 0.6, w * 0.9), tone(inner, 0.16), {
      w: 0.07,
      h: 0.012,
      wear: 0.36,
      open: 'ab',
    });
    rod(s, [p(-long * 1.04, h + 0.012, 0.05), p(long * 1.16, h + 0.02, 0.034)], 0.0075, 0xd2b182, {
      sides: 5,
      caps: true,
    });
  });
  s.surface(was);
}

/**
 * The trader's boat: broader and deeper, a tarred bottom under two pale planks and a painted sheer, a mast
 * stepped forward with her sail furled along the yard, and a cargo amidships under half a tilt.
 */
export function tradersBoat(s: ShapeBuilder, b: Berth, paint: number, rnd: () => number): void {
  const wood = vary(0xb08a5e, rnd, 0.4);
  const h: Hull = {
    long: 0.62,
    beam: 0.225,
    deep: 0.17,
    bowUp: 0.11,
    sternUp: 0.07,
    planks: [0x54474a, 0x6a5a56, 0xcbb18a, 0xd8c096, paint],
    inside: wood,
    transom: 0.05,
    stations: 8,
  };
  clinker(s, h, b, rnd, { thwarts: [-0.7, 0.56], ribs: 4 });
  const p = placeOf(b);
  const was = s.currentSurface;
  const o = p(0, 0, 0);
  const spar = 0xc8a270;
  const canvas = 0xf0e3c6;
  // The mast and the yard, lowered to a man's height and slung a little askew, the sail rolled along it.
  const [mx, my] = [0.2, 0.86];
  const yard = [p(mx - 0.4, 0.5, 0.05), p(mx + 0.36, 0.64, -0.03)] as const;
  s.surface(SURFACE.woodGrain);
  s.levels(
    () => {
      rod(s, [p(mx, 0.04, 0), p(mx, my, 0)], 0.0145, spar, { sides: 6, taper: 0.7, caps: true });
      rod(s, [yard[0], yard[1]], 0.0095, tone(spar, -0.1), { sides: 5, caps: true });
      s.surface(SURFACE.cloth);
      // The furled sail hangs in bights between its ties.
      const ties = 6;
      for (let i = 0; i < ties; i++) {
        const [t, u] = [0.04 + (0.92 * i) / ties, 0.04 + (0.92 * (i + 1)) / ties];
        const r = 0.02 + 0.012 * Math.sin(Math.PI * ((t + u) / 2));
        const down = (q: V3, k: number): V3 => [q[0], q[1] - k, q[2]];
        const c = vary(canvas, rnd, 0.6);
        rod(
          s,
          [
            down(along(yard[0], yard[1], t), 0.012),
            down(along(yard[0], yard[1], (t + u) / 2), r + 0.006),
            down(along(yard[0], yard[1], u), 0.012),
          ],
          r,
          c,
          { sides: 5 },
        );
      }
      for (let i = 1; i < ties; i++) {
        const q = along(yard[0], yard[1], 0.04 + (0.92 * i) / ties);
        rod(
          s,
          [
            [q[0], q[1] + 0.014, q[2]],
            [q[0], q[1] - 0.034, q[2]],
          ],
          0.02,
          0xa9875c,
          { sides: 5 },
        );
      }
      // Shrouds and a stay.
      s.surface(SURFACE.plain);
      const rope = 0x8a7250;
      for (const [a, c] of [
        [mx - 0.1, 0.19],
        [mx - 0.1, -0.19],
        [0.6, 0],
      ] as const)
        rod(s, [p(mx, my - 0.03, 0), p(a, 0.19 + (c === 0 ? 0.07 : 0), c)], 0.0028, rope, { sides: 3 });
      // A pennant, for whoever is looking out for her.
      const top = p(mx, my - 0.01, 0);
      const tail = p(mx - 0.15, my - 0.05, 0.03);
      for (const d of [1, -1])
        s.tri(top, [top[0], top[1] - 0.05, top[2]], tail, paint, [o[2] - tail[2] + 0.01, 0, d]);
    },
    () => {
      rod(s, [p(mx, 0.1, 0), p(mx, my, 0)], 0.016, spar, { sides: 3 });
      rod(s, [yard[0], yard[1]], 0.032, canvas, { sides: 4 });
    },
  );
  // Her cargo: two casks, a crate, sacks, and a tilt over the stern half on three hoops.
  s.levels(
    () => {
      const q = p(-0.04, 0.052, -0.07);
      cask(s, q, 0.062, 0.15, vary(palette.wood, rnd, 0.6), rnd, { staves: 9, hoops: 2 });
      const r = p(0.075, 0.052, 0.062);
      cask(s, r, 0.056, 0.136, vary(0xa07a54, rnd, 0.6), rnd, { staves: 9, hoops: 2 });
      crate(
        s,
        p(-0.03, 0.05, 0.078),
        [0.055, 0.09, 0.05],
        Math.atan2(b.bow[1], b.bow[0]),
        0xc6a071,
        'cabbages',
        rnd,
      );
      const k = p(0.33, 0.07, -0.02);
      sack(s, k[0], k[1], k[2], 0.05, 0.12, 0xd8c7a0, rnd);
      const m = p(0.36, 0.08, 0.075);
      sack(s, m[0], m[1], m[2], 0.042, 0.1, 0xcbb78c, rnd);
      s.surface(SURFACE.cloth);
      const hoop = (t: number, u: number): V3 => {
        const a = Math.PI * u;
        const along0 = -0.46 + 0.3 * t;
        const sag = 1 - 0.07 * Math.sin(Math.PI * ((t * 2) % 1));
        return p(along0, 0.15 + Math.sin(a) * 0.17 * sag, -Math.cos(a) * 0.186);
      };
      sheet(s, 4, 7, hoop, (t, u) =>
        tone(canvas, Math.floor(t * 4) % 2 ? -0.1 : 0.04 - 0.1 * Math.abs(u - 0.5)),
      );
    },
    () => {
      s.surface(SURFACE.woodGrain);
      const c = p(0.02, 0, 0);
      farBox(s, c[0] - 0.1, c[1] + 0.05, c[2] - 0.1, c[0] + 0.1, c[1] + 0.2, c[2] + 0.1, palette.wood);
      s.surface(SURFACE.cloth);
      sheet(
        s,
        1,
        4,
        (t, u) => p(-0.46 + 0.3 * t, 0.15 + Math.sin(Math.PI * u) * 0.17, -Math.cos(Math.PI * u) * 0.186),
        () => canvas,
      );
    },
  );
  s.surface(was);
}
