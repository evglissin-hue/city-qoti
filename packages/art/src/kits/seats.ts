// What one sits on out of doors. Each seat is joined the way a joiner joins it: legs that carry through
// to the arms, slats with worn edges and a gap between, a back that leans, a stretcher underneath. The
// sitting places are the renderer's (`render/sitting.ts`): the seat's height and where along it folk sit
// never move, whatever a seat looks like.
//
// `params.variant` picks a look. A bench has six: three ways of making a back (two rails, spindles under
// a bowed rail, one board cut to a shape), each in bare wood or in somebody's paint.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette, palette2 } from '../palette';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { bar, curl, cut, lathe, rod, tone, unit } from './handwork';
import type { Kit, KitBuildOptions } from './types';

const TAU = Math.PI * 2;

/** The look a build asks for (`params.variant`), 0 when it asks for none. */
export function lookOf(opts: KitBuildOptions | undefined, looks: number): number {
  const v = opts?.params?.variant;
  return typeof v === 'number' ? ((Math.floor(v) % looks) + looks) % looks : 0;
}

/** Freshly cut end grain, paler and warmer than the face it ends. */
const endGrain = (hex: number): number => mixHex(hex, 0xf2d3a0, 0.45);

// --- The bench -----------------------------------------------------------------------------------

/** How many ways a bench's back is made, and how many finishes each comes in. */
export const BENCH_BACKS = 3;
export const BENCH_FINISHES = 2;
export const BENCH_LOOKS = BENCH_BACKS * BENCH_FINISHES;

/** A back's paint, one a way of making it. */
const BENCH_PAINT = [palette.parkGreen, palette2.doors[3], 0xb4604c] as const;

/** Half the bench's length, and the lean of its back (how far it goes back a tile of height). */
const LONG = 0.18;
const RAKE = 0.12;

/** The side frames every bench stands on: leg, arm, back post, and the rail that ties them. */
function benchFrames(s: ShapeBuilder, timber: number, arm: number): void {
  const grain = endGrain(timber);
  for (const x of [-0.152, 0.152]) {
    const side = Math.sign(x);
    // The front leg carries up through the seat to the arm; it is splayed a little.
    bar(s, [x + side * 0.004, 0.002, -0.056], [x, 0.17, -0.047], timber, {
      w: 0.026,
      h: 0.026,
      up: [0, 0, -1],
      edges: 'all',
      open: 'ab',
      taper: 0.92,
    });
    // The back leg is one timber with the back's post, bent where the seat meets it.
    bar(s, [x, 0.002, 0.066], [x, 0.112, 0.053], timber, {
      w: 0.026,
      h: 0.028,
      up: [0, 0, -1],
      edges: 'all',
      open: 'ab',
    });
    bar(s, [x, 0.108, 0.053], [x, 0.255, 0.053 + 0.147 * RAKE], timber, {
      w: 0.026,
      h: 0.024,
      up: [0, 0, -1],
      edges: 'all',
      open: 'a',
      taper: 0.86,
      end: grain,
    });
    // The arm, worn pale where hands leave it, sagging a hair.
    bar(s, [x, 0.177, -0.066], [x, 0.18, 0.064], arm, {
      w: 0.034,
      h: 0.015,
      wear: 0.42,
      bow: -0.002,
      end: grain,
    });
    // The rail under the seat, its tenon showing on the outside of the leg.
    bar(s, [x, 0.092, -0.05], [x, 0.092, 0.058], timber, {
      w: 0.018,
      h: 0.022,
      soft: 0,
      open: 'ab',
      noBase: true,
    });
    for (const z of [-0.051, 0.055])
      s.quad(
        [x + side * 0.0142, 0.085, z - 0.007],
        [x + side * 0.0142, 0.085, z + 0.007],
        [x + side * 0.0142, 0.1, z + 0.007],
        [x + side * 0.0142, 0.1, z - 0.007],
        grain,
        [side, 0, 0],
      );
  }
  bar(s, [-0.15, 0.046, 0.004], [0.15, 0.046, 0.004], timber, { w: 0.018, h: 0.018, soft: 0, open: 'ab' });
}

/** Three slats with a gap between, none quite as long as the next. */
function benchSeat(s: ShapeBuilder, hex: number, rnd: () => number): void {
  for (let i = 0; i < 3; i++) {
    const z = -0.047 + i * 0.041;
    const slip = (rnd() - 0.5) * 0.008;
    const c = vary(hex, rnd, 0.9);
    bar(s, [-LONG + slip, 0.1125, z], [LONG + slip, 0.1125, z], c, {
      w: 0.034,
      h: 0.015,
      wear: 0.34,
      bow: i === 1 ? -0.0022 : 0,
      end: endGrain(c),
    });
  }
}

/** A point on the leaning back: `y` up from the ground, `o` out in front of it. */
const onBack = (x: number, y: number, o = 0): V3 => [x, y, 0.046 + (y - 0.108) * RAKE - o];
const BACK_UP: V3 = unit([0, 1, RAKE]);

const benchBacks: readonly ((s: ShapeBuilder, hex: number, rnd: () => number) => void)[] = [
  // Two broad rails, bowed a hair.
  (s, hex, rnd) => {
    for (const [y, h] of [
      [0.166, 0.034],
      [0.218, 0.042],
    ] as const) {
      const c = vary(hex, rnd, 0.8);
      const slip = (rnd() - 0.5) * 0.006;
      bar(s, onBack(-LONG + 0.004 + slip, y), onBack(LONG - 0.004 + slip, y), c, {
        w: 0.013,
        h,
        up: BACK_UP,
        wear: 0.34,
        bow: 0.003,
        end: endGrain(c),
      });
    }
  },
  // Seven spindles between a low rail and a rail that rises in the middle.
  (s, hex, rnd) => {
    const c = vary(hex, rnd, 0.6);
    bar(s, onBack(-0.145, 0.148), onBack(0.145, 0.148), c, { w: 0.014, h: 0.016, up: BACK_UP, open: 'ab' });
    bar(s, onBack(-LONG - 0.004, 0.236), onBack(LONG + 0.004, 0.236), vary(hex, rnd, 0.6), {
      w: 0.017,
      h: 0.032,
      up: BACK_UP,
      wear: 0.38,
      bow: 0.024,
      end: endGrain(c),
    });
    for (let i = 0; i < 7; i++) {
      const x = -0.12 + i * 0.04;
      const lift = 0.024 * (1 - (x / 0.18) ** 2);
      rod(s, [onBack(x, 0.15), onBack(x, 0.228 + lift)], 0.0056, tone(c, i % 2 ? 0.08 : 0), { sides: 4 });
    }
  },
  // One board, its top cut to a bow with a dip either side, and a lozenge pierced in the middle.
  (s, hex, rnd) => {
    const c = vary(hex, rnd, 0.6);
    const n = 10;
    const top = (x: number): number => {
      const t = Math.abs(x) / 0.142;
      return 0.226 + 0.034 * Math.max(0, 1 - (t / 0.55) ** 2) + (t > 0.72 ? 0.012 * ((t - 0.72) / 0.28) : 0);
    };
    const lo = 0.146;
    const [front, back] = [0.006, -0.006];
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [-0.142 + (i / n) * 0.284, -0.142 + ((i + 1) / n) * 0.284];
      const [y0, y1] = [top(x0), top(x1)];
      for (const [o, d] of [
        [front, -1],
        [back, 1],
      ] as const) {
        // The edge along the top is worn pale, a finger wide.
        s.quad(
          onBack(x0, lo, o),
          onBack(x1, lo, o),
          onBack(x1, y1 - 0.007, o),
          onBack(x0, y0 - 0.007, o),
          c,
          [0, 0, d],
        );
        s.quad(
          onBack(x0, y0 - 0.007, o),
          onBack(x1, y1 - 0.007, o),
          onBack(x1, y1, o * 0.4),
          onBack(x0, y0, o * 0.4),
          tone(c, 0.36),
          [0, 1, d],
        );
      }
      s.quad(
        onBack(x0, y0, front * 0.4),
        onBack(x1, y1, front * 0.4),
        onBack(x1, y1, back * 0.4),
        onBack(x0, y0, back * 0.4),
        tone(c, 0.3),
        [0, 1, 0],
      );
    }
    s.quad(
      onBack(-0.142, lo, front),
      onBack(0.142, lo, front),
      onBack(0.142, lo, back),
      onBack(-0.142, lo, back),
      c,
      [0, -1, 0],
    );
    const dark = tone(c, -0.62);
    for (const [o, d] of [
      [front + 0.0006, -1],
      [back - 0.0006, 1],
    ] as const)
      for (const x of [-0.07, 0, 0.07]) {
        const k = x === 0 ? 1 : 0.62;
        const y = x === 0 ? 0.206 : 0.192;
        s.quad(
          onBack(x - 0.016 * k, y, o),
          onBack(x, y - 0.024 * k, o),
          onBack(x + 0.016 * k, y, o),
          onBack(x, y + 0.024 * k, o),
          dark,
          [0, 0, d],
        );
      }
  },
];

/**
 * A bench for two, back toward +z. Which back it has and whether it is painted is its look
 * (`params.variant`): the client gives the benches of one corner of town the same joiner.
 */
export const bench: Kit = {
  id: 'bench',
  kind: 'decor',
  build: (opts) => {
    const look = lookOf(opts, BENCH_LOOKS);
    const kind = look % BENCH_BACKS;
    const painted = look >= BENCH_BACKS;
    const rnd = seeded((opts?.seed ?? 2) + look * 17);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const wood = painted ? BENCH_PAINT[kind]! : vary([palette.wood, 0xa88a68, 0xc49a68][kind]!, rnd, 0.6);
    const timber = painted
      ? tone(BENCH_PAINT[kind]!, -0.34)
      : [palette.timber, 0x7c6553, palette.darkWood][kind]!;
    const face = painted ? SURFACE.paintedWood : SURFACE.woodGrain;
    s.surface(face);
    s.levels(
      () => {
        benchFrames(s, timber, painted ? tone(wood, -0.1) : tone(timber, 0.1));
        benchSeat(s, wood, rnd);
        benchBacks[kind]!(s, wood, rnd);
      },
      () => {
        for (const x of [-0.166, 0.138]) {
          farBox(s, x, 0, -0.06, x + 0.028, 0.185, -0.032, timber);
          farBox(s, x, 0, 0.045, x + 0.028, 0.255, 0.075, timber);
        }
        farBox(s, -LONG, 0.1, -0.064, LONG, 0.12, 0.052, tone(wood, 0.06));
        farBox(s, -0.176, kind === 2 ? 0.146 : 0.15, 0.05, 0.176, kind === 0 ? 0.24 : 0.258, 0.068, wood);
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The iron bench -------------------------------------------------------------------------------

/**
 * A park bench with cast iron scrolled side frames and timber slats painted park green. The seat
 * and places are the wooden bench's (seat top 0.12, two along x, back toward +z), so residents
 * sit on it the same way.
 */
export const ironBench: Kit = {
  id: 'iron-bench',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 41);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const iron = palette.metal;
    const green = vary(palette.parkGreen, rnd, 0.3);
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        for (const x of [-0.166, 0.166]) {
          const p = (y: number, z: number): V3 => [x, y, z];
          // The front leg: a paw, a knee, up to the arm, which rolls over in a scroll.
          rod(
            s,
            [
              p(0.006, -0.088),
              p(0.012, -0.066),
              p(0.06, -0.049),
              p(0.11, -0.057),
              p(0.166, -0.05),
              p(0.186, -0.022),
              p(0.184, 0.052),
            ],
            0.0092,
            iron,
            { sides: 4, taper: 0.9 },
          );
          rod(
            s,
            curl(p(0.164, -0.066), [0, 0, 1], [0, 1, 0], 0.02, 0.007, 0.9, 5.4, 6),
            0.0062,
            tone(iron, 0.14),
            {
              sides: 3,
            },
          );
          // The back leg and the post in one long bend.
          rod(
            s,
            [p(0.006, 0.096), p(0.012, 0.074), p(0.06, 0.058), p(0.115, 0.05), p(0.2, 0.06), p(0.262, 0.074)],
            0.0092,
            iron,
            { sides: 4, taper: 0.86 },
          );
          lathe(
            s,
            [
              [0.006, 0.256, iron],
              [0.0145, 0.27, tone(iron, 0.28)],
              [0, 0.287, iron],
            ],
            5,
            { x, z: 0.075 },
          );
          // A leaf of iron between the legs.
          rod(
            s,
            [p(0.03, -0.055), p(0.078, -0.034), p(0.09, 0), p(0.078, 0.034), p(0.03, 0.062)],
            0.0064,
            iron,
            { sides: 3 },
          );
        }
        rod(
          s,
          [
            [-0.166, 0.05, 0.003],
            [0.166, 0.05, 0.003],
          ],
          0.0058,
          iron,
          { sides: 3 },
        );
      },
      () => {
        for (const x of [-0.166, 0.166]) {
          farBox(s, x - 0.012, 0, -0.085, x + 0.012, 0.186, -0.045, iron);
          farBox(s, x - 0.012, 0, 0.05, x + 0.012, 0.28, 0.086, iron);
          farBox(s, x - 0.012, 0.172, -0.07, x + 0.012, 0.19, 0.056, iron);
        }
      },
    );
    s.surface(SURFACE.paintedWood);
    s.levels(
      () => {
        for (let i = 0; i < 4; i++) {
          const z = -0.049 + i * 0.0295;
          const c = vary(green, rnd, 0.5);
          bar(s, [-0.186, 0.11325, z], [0.186, 0.11325, z], c, {
            w: 0.024,
            h: 0.0135,
            wear: 0.3,
            end: tone(c, 0.2),
          });
        }
        for (let i = 0; i < 4; i++) {
          const y = 0.148 + i * 0.0315;
          const c = vary(green, rnd, 0.5);
          const z = 0.048 + (y - 0.115) * 0.17;
          bar(s, [-0.182, y, z], [0.182, y, z], c, {
            w: 0.012,
            h: 0.025,
            up: unit([0, 1, 0.17]),
            wear: 0.3,
            end: tone(c, 0.2),
          });
        }
      },
      () => {
        farBox(s, -0.186, 0.106, -0.062, 0.186, 0.12, 0.052, green);
        farBox(s, -0.182, 0.138, 0.048, 0.182, 0.256, 0.07, green);
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- Bent round ------------------------------------------------------------------------------------

/**
 * A board bent to an arc about the origin: `r0` to `r1` across, `y0` to `y1` thick, from angle `a0` to
 * `a1` (0 is +z), its two upper edges worn.
 */
function bentBoard(
  s: ShapeBuilder,
  [r0, r1]: readonly [number, number],
  [y0, y1]: readonly [number, number],
  [a0, a1]: readonly [number, number],
  steps: number,
  hex: (i: number) => number,
): void {
  const c = Math.min(0.004, (y1 - y0) * 0.35, (r1 - r0) * 0.35);
  const p = (a: number, r: number, y: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r];
  for (let i = 0; i < steps; i++) {
    const [t, u] = [a0 + ((a1 - a0) * i) / steps, a0 + ((a1 - a0) * (i + 1)) / steps];
    const m = (t + u) / 2;
    const out: V3 = [Math.sin(m), 0, Math.cos(m)];
    const back: V3 = [-out[0], 0, -out[2]];
    const h = hex(i);
    const worn = tone(h, 0.34);
    s.quad(p(t, r0 + c, y1), p(u, r0 + c, y1), p(u, r1 - c, y1), p(t, r1 - c, y1), tone(h, 0.07), [0, 1, 0]);
    s.quad(p(t, r0, y0), p(u, r0, y0), p(u, r1, y0), p(t, r1, y0), tone(h, -0.12), [0, -1, 0]);
    s.quad(p(t, r1, y0), p(u, r1, y0), p(u, r1, y1 - c), p(t, r1, y1 - c), h, out);
    s.quad(p(t, r0, y0), p(u, r0, y0), p(u, r0, y1 - c), p(t, r0, y1 - c), h, back);
    s.quad(p(t, r1, y1 - c), p(u, r1, y1 - c), p(u, r1 - c, y1), p(t, r1 - c, y1), worn, [out[0], 1, out[2]]);
    s.quad(p(t, r0, y1 - c), p(u, r0, y1 - c), p(u, r0 + c, y1), p(t, r0 + c, y1), worn, [
      back[0],
      1,
      back[2],
    ]);
  }
  if (a1 - a0 > TAU - 0.01) return;
  for (const [a, sign] of [
    [a0, -1],
    [a1, 1],
  ] as const)
    s.quad(p(a, r0, y0), p(a, r1, y0), p(a, r1, y1), p(a, r0, y1), endGrain(hex(0)), [
      Math.cos(a) * sign,
      0,
      -Math.sin(a) * sign,
    ]);
}

/** A seat bent round: two boards, a back of two more, on turned legs. `inside`: its back is to the middle. */
function roundSeat(
  s: ShapeBuilder,
  radius: number,
  a0: number,
  a1: number,
  wood: number,
  inside: boolean,
  rnd: () => number,
): void {
  const full = a1 - a0 > TAU - 0.01;
  const steps = Math.max(5, Math.round(((a1 - a0) * radius) / 0.085));
  const posts = full ? 6 : 4;
  const hexes = Array.from({ length: steps }, () => vary(wood, rnd, 0.7));
  const timber = palette.timber;
  // The boards are joined over the legs, so their colors change there.
  const board = (k: number) => (i: number) =>
    vary(hexes[(Math.floor((i / steps) * posts) * 3 + k) % steps]!, () => 0.5, 0);
  const rb = inside ? radius - 0.064 : radius + 0.064;
  s.surface(SURFACE.woodGrain);
  s.levels(
    () => {
      bentBoard(s, [radius - 0.058, radius - 0.003], [0.114, 0.13], [a0, a1], steps, board(0));
      bentBoard(s, [radius + 0.003, radius + 0.058], [0.114, 0.13], [a0, a1], steps, board(1));
      bentBoard(s, [rb - 0.006, rb + 0.006], [0.164, 0.194], [a0, a1], steps, board(2));
      bentBoard(s, [rb - 0.007, rb + 0.007], [0.21, 0.25], [a0, a1], steps, board(1));
      for (let i = 0; i < (full ? posts : posts + 1); i++) {
        const a = full ? a0 + ((a1 - a0) * i) / posts : a0 + 0.06 + ((a1 - a0 - 0.12) * i) / posts;
        const at = (r: number, y: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r];
        const out: V3 = [Math.sin(a), 0, Math.cos(a)];
        const o = { w: 0.024, h: 0.024, up: out, edges: 'all' as const, open: 'ab' as const };
        const front = inside ? radius + 0.034 : radius - 0.034;
        bar(s, at(front + (inside ? 0.012 : -0.012), 0), at(front, 0.116), timber, o);
        // The back leg runs on up as the back's post.
        const lean = inside ? -0.012 : 0.012;
        bar(s, at(rb - lean, 0), at(rb + (inside ? -0.012 : 0.012), 0.262), timber, {
          ...o,
          open: 'a',
          end: endGrain(timber),
          taper: 0.86,
        });
        bar(s, at(radius - 0.058, 0.104), at(radius + 0.058, 0.104), timber, {
          w: 0.02,
          h: 0.018,
          soft: 0,
          open: 'ab',
        });
      }
    },
    () => {
      const n = full ? 10 : 5;
      const p = (a: number, r: number, y: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r];
      for (let i = 0; i < n; i++) {
        const [t, u] = [a0 + ((a1 - a0) * i) / n, a0 + ((a1 - a0) * (i + 1)) / n];
        const m = (t + u) / 2;
        const out: V3 = [Math.sin(m), 0, Math.cos(m)];
        const c = hexes[i % steps]!;
        s.quad(
          p(t, radius - 0.058, 0.13),
          p(u, radius - 0.058, 0.13),
          p(u, radius + 0.058, 0.13),
          p(t, radius + 0.058, 0.13),
          tone(c, 0.07),
          [0, 1, 0],
        );
        for (const k of [-1, 1])
          s.quad(p(t, rb, 0.15), p(u, rb, 0.15), p(u, rb, 0.25), p(t, rb, 0.25), c, [
            out[0] * k,
            0,
            out[2] * k,
          ]);
        const rim = inside ? radius + 0.058 : radius - 0.058;
        const face = inside ? 1 : -1;
        s.quad(p(t, rim, 0.105), p(u, rim, 0.105), p(u, rim, 0.13), p(t, rim, 0.13), c, [
          out[0] * face,
          0,
          out[2] * face,
        ]);
      }
      for (let i = 0; i <= (full ? 4 : 3); i++) {
        const a = a0 + ((a1 - a0) * (i + (full ? 0.5 : 0.2))) / (full ? 5 : 3.4);
        farCylinder(s, Math.sin(a) * radius, Math.cos(a) * radius, 0.03, 0.03, 0, 0.12, timber, 3, a, false);
      }
    },
  );
  s.surface(SURFACE.plain);
}

export const curvedBench: Kit = {
  id: 'curved-bench',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 32);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A gentle crescent: seat faces -z (toward the arc's center), back to +z.
    roundSeat(s, 0.32, -0.75, 0.75, vary(palette.wood, rnd, 0.6), false, rnd);
    return s.stand().build().translate(0, 0, -0.18);
  },
};

export const ringBench: Kit = {
  id: 'ring-bench',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 33);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A full ring with its back to the middle, made to sit around a tree trunk.
    roundSeat(s, 0.3, 0, TAU, vary(palette.wood, rnd, 0.6), true, rnd);
    return s.stand().build();
  },
};

// --- The log ---------------------------------------------------------------------------------------

/** A mushroom at (x, z): a pale stem, a cap that turns down at its rim. */
export function mushroom(
  s: ShapeBuilder,
  x: number,
  z: number,
  h: number,
  r: number,
  cap: number,
  lean = 0,
): void {
  lathe(
    s,
    [
      [r * 0.34, 0, 0xe6d8bc],
      [r * 0.26, h * 0.82, 0xf6eddb],
      [r * 0.92, h * 0.74, 0xd9c8a8],
      [r, h * 0.84, tone(cap, -0.12)],
      [r * 0.66, h * 1.1, cap],
      [0, h * 1.22, tone(cap, 0.22)],
    ],
    6,
    { x, z, lean: [lean, lean * 0.4] },
  );
}

/** The end of a log at (x, y, z), looking along x: bark, sapwood and a heart off the middle. */
function logEnd(s: ShapeBuilder, rim: readonly V3[], heart: V3, wood: number, sign: number): void {
  const n: V3 = [sign, 0, 0];
  const ring = rim.map((p): V3 => [
    p[0] + sign * 0.002,
    heart[1] + (p[1] - heart[1]) * 0.84,
    heart[2] + (p[2] - heart[2]) * 0.84,
  ]);
  const core = rim.map((p): V3 => [
    p[0] + sign * 0.0026,
    heart[1] + (p[1] - heart[1]) * 0.4,
    heart[2] + (p[2] - heart[2]) * 0.4,
  ]);
  for (let i = 0; i + 1 < rim.length; i++) {
    s.tri(heart, ring[i]!, ring[i + 1]!, wood, n);
    s.tri([heart[0] + sign * 0.0026, heart[1], heart[2]], core[i]!, core[i + 1]!, tone(wood, -0.16), n);
  }
}

/**
 * A log split along its length, flat side up, on two chocks with a notch cut to take it, a stump at one
 * end with somebody's cup on it and a family of mushrooms at the other.
 */
export const logSeat: Kit = {
  id: 'log-seat',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 503);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const bark = vary(palette.bark, rnd, 0.4);
    const heart = vary(0xd9b98a, rnd, 0.3);
    s.surface(SURFACE.woodGrain);
    // The split log's belly, from one edge of the sawn face round under it to the other.
    const belly: readonly (readonly [number, number])[] = [
      [0.066, 0.147],
      [0.065, 0.122],
      [0.043, 0.094],
      [0.004, 0.083],
      [-0.038, 0.092],
      [-0.063, 0.12],
      [-0.064, 0.147],
    ];
    const xs = [-0.215, -0.07, 0.08, 0.212];
    const fat = [1.06, 0.97, 1.02, 0.92];
    const at = (i: number, k: number): V3 => {
      const [z, y] = belly[k]!;
      return [xs[i]!, 0.147 + (y - 0.147) * fat[i]!, z * fat[i]!];
    };
    s.levels(
      () => {
        for (let i = 0; i < 3; i++) {
          for (let k = 0; k + 1 < belly.length; k++) {
            const m = [belly[k]![0] + belly[k + 1]![0], belly[k]![1] + belly[k + 1]![1] - 0.27] as const;
            const c = tone(bark, (rnd() - 0.6) * 0.3);
            s.quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), c, [0, m[1], m[0]]);
          }
          // The sawn face, worn pale down its middle.
          const [f, g] = [fat[i]! * 0.062, fat[i + 1]! * 0.062];
          const y = 0.15;
          for (const [a, b, c] of [
            [-1, -0.45, 0],
            [-0.45, 0.4, 0.26],
            [0.4, 1, 0.02],
          ] as const)
            s.quad(
              [xs[i]!, y, a * f],
              [xs[i + 1]!, y, a * g],
              [xs[i + 1]!, y, b * g],
              [xs[i]!, y, b * f],
              tone(heart, c),
              [0, 1, 0],
            );
          for (const d of [-1, 1])
            s.quad(
              at(i, d < 0 ? 6 : 0),
              at(i + 1, d < 0 ? 6 : 0),
              [xs[i + 1]!, y, d * g],
              [xs[i]!, y, d * f],
              tone(heart, -0.2),
              [0, 0.4, d],
            );
        }
        for (const [i, sign] of [
          [0, -1],
          [3, 1],
        ] as const) {
          const rim = belly.map((_, k) => at(i, k));
          const outer = rim.map((p): V3 => [p[0] + sign * 0.0005, p[1], p[2]]);
          for (let k = 1; k + 1 < outer.length; k++)
            s.tri(outer[0]!, outer[k]!, outer[k + 1]!, tone(bark, -0.1), [sign, 0, 0]);
          logEnd(s, rim, [xs[i]!, 0.138, 0.006], heart, sign);
        }
        // The chocks: two short logs laid across, their ends showing.
        for (const x of [-0.14, 0.135]) {
          rod(
            s,
            [
              [x, 0.046, -0.082],
              [x + 0.004, 0.046, 0.08],
            ],
            0.05,
            tone(bark, -0.16),
            { sides: 7 },
          );
          for (const [z, d] of [
            [-0.0825, -1],
            [0.0805, 1],
          ] as const)
            for (let k = 0; k < 7; k++) {
              const [a, b] = [(k / 7) * TAU, ((k + 1) / 7) * TAU];
              const q = (t: number): V3 => [x + Math.cos(t) * 0.044, 0.046 + Math.sin(t) * 0.044, z];
              s.tri([x, 0.05, z], q(a), q(b), tone(heart, -0.1), [0, 0, d]);
            }
        }
        // The stump, its roots cut round, its rings on top.
        lathe(
          s,
          [
            [0.078, 0, tone(bark, -0.2)],
            [0.064, 0.03, bark],
            [0.056, 0.1, tone(bark, 0.08)],
            [0.057, 0.158, bark],
            [0.05, 0.163, tone(heart, -0.1)],
            [0.022, 0.1635, tone(heart, 0.1)],
            [0, 0.1635, tone(heart, -0.22)],
          ],
          8,
          { x: 0.3, z: 0.02, lean: [0.03, 0] },
        );
        s.surface(SURFACE.plain);
        const [cx, cz, cy] = [0.318, 0.008, 0.1635];
        lathe(
          s,
          [
            [0.013, cy, palette.white],
            [0.016, cy + 0.012, palette.white],
            [0.016, cy + 0.02, palette.enamelBlue],
            [0.0165, cy + 0.024, palette.enamelBlue],
            [0.0165, cy + 0.034, palette.white],
            [0.0135, cy + 0.034, 0xe7dfce],
            [0, cy + 0.022, 0x7a4f35],
          ],
          7,
          { x: cx, z: cz },
        );
        rod(
          s,
          [
            [cx, cy + 0.03, cz - 0.015],
            [cx, cy + 0.028, cz - 0.026],
            [cx, cy + 0.012, cz - 0.025],
            [cx, cy + 0.009, cz - 0.014],
          ],
          0.0028,
          palette.white,
          { sides: 3 },
        );
        for (let i = 0; i < 4; i++)
          mushroom(
            s,
            -0.262 + (i % 2) * 0.03 - i * 0.006,
            0.046 - i * 0.026,
            0.026 + rnd() * 0.03,
            0.014 + rnd() * 0.009,
            i === 1 ? palette.accentRed : 0xc98f52,
            (rnd() - 0.5) * 0.3,
          );
      },
      () => {
        for (const x of [-0.14, 0.135])
          farBox(s, x - 0.045, 0, -0.08, x + 0.045, 0.09, 0.08, tone(bark, -0.16));
        for (const d of [-1, 1]) {
          s.quad(
            [-0.215, 0.15, 0.064 * d],
            [0.212, 0.15, 0.06 * d],
            [0.212, 0.088, 0.02 * d],
            [-0.215, 0.085, 0.02 * d],
            bark,
            [0, -0.3, d],
          );
          s.tri([d * 0.214, 0.15, -0.062], [d * 0.214, 0.15, 0.062], [d * 0.214, 0.085, 0], heart, [d, 0, 0]);
        }
        s.quad(
          [-0.215, 0.15, -0.064],
          [0.212, 0.15, -0.06],
          [0.212, 0.15, 0.06],
          [-0.215, 0.15, 0.064],
          tone(heart, 0.1),
          [0, 1, 0],
        );
        farCylinder(s, 0.303, 0.02, 0.07, 0.057, 0, 0.163, bark, 5, 0, false);
        farCylinder(s, 0.303, 0.02, 0.057, 0, 0.162, 0.166, heart, 5);
        s.surface(SURFACE.plain);
        farBox(s, 0.304, 0.163, -0.006, 0.332, 0.197, 0.022, palette.white);
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The settle ------------------------------------------------------------------------------------

/**
 * A settle: a bench with a high paneled back between two boards sawn to a curve, wings at the shoulder
 * and an arm lower down, a little wider than the bench and twice as tall behind, so it keeps the wind off
 * two necks at once.
 */
export const settle: Kit = {
  id: 'settle',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 71);
    const wood = vary(mixHex(palette.wood, palette.timber, 0.35), rnd, 0.5);
    const field = vary(mixHex(wood, palette.foundation, 0.12), rnd, 0.4);
    const frame = palette.timber;
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    s.surface(SURFACE.woodGrain);
    // An end board from the side, [z, y]: a foot cut out below, the arm's round nose, the wing.
    const end: readonly (readonly [number, number])[] = [
      [-0.074, 0],
      [-0.044, 0],
      [-0.024, 0.034],
      [0.022, 0.034],
      [0.044, 0],
      [0.082, 0],
      [0.088, 0.47],
      [0.03, 0.474],
      [0.008, 0.446],
      [0.006, 0.39],
      [0.03, 0.326],
      [0.024, 0.262],
      [-0.012, 0.222],
      [-0.058, 0.216],
      [-0.079, 0.198],
      [-0.077, 0.172],
      [-0.064, 0.158],
    ];
    s.levels(
      () => {
        for (const x of [-0.198, 0.198])
          cut(s, end, [x, 0, 0], [0, 0, 1], [0, 1, 0], 0.026, frame, { edge: tone(frame, 0.3) });
        for (const [z, w] of [
          [-0.039, 0.05],
          [0.018, 0.056],
        ] as const) {
          const c = vary(wood, rnd, 0.5);
          bar(s, [-0.186, 0.116, z], [0.186, 0.116, z], c, {
            w,
            h: 0.018,
            wear: 0.34,
            open: 'ab',
            bow: -0.002,
          });
        }
        bar(s, [-0.186, 0.092, -0.052], [0.186, 0.092, -0.052], frame, { w: 0.014, h: 0.032, open: 'ab' });
        // The back: a board behind, two rails and four stiles round three fielded panels.
        s.box(-0.186, 0.12, 0.064, 0.186, 0.452, 0.076, tone(field, -0.1), 'b');
        for (const [y, h] of [
          [0.142, 0.036],
          [0.436, 0.036],
        ] as const)
          bar(s, [-0.186, y, 0.058], [0.186, y, 0.058], frame, { w: 0.016, h, open: 'ab', wear: 0.26 });
        for (let i = 0; i < 4; i++) {
          const x = -0.176 + i * 0.1173;
          bar(s, [x, 0.158, 0.058], [x, 0.42, 0.058], frame, {
            w: 0.022,
            h: 0.016,
            up: [0, 0, -1],
            open: 'ab',
            wear: 0.2,
          });
          if (i === 3) continue;
          // Each panel stands proud in the middle and falls away to its frame.
          const [x0, x1, y0, y1] = [x + 0.013, x + 0.1043, 0.162, 0.416];
          const c = vary(field, rnd, 0.6);
          const b = 0.013;
          const [zi, zo] = [0.056, 0.064];
          const inner = [
            [x0 + b, y0 + b],
            [x1 - b, y0 + b],
            [x1 - b, y1 - b],
            [x0 + b, y1 - b],
          ] as const;
          const outer = [
            [x0, y0],
            [x1, y0],
            [x1, y1],
            [x0, y1],
          ] as const;
          s.quad([...inner[0], zi], [...inner[1], zi], [...inner[2], zi], [...inner[3], zi], c, [0, 0, -1]);
          for (let k = 0; k < 4; k++) {
            const j = (k + 1) % 4;
            const lit = k === 2 ? 0.26 : k === 0 ? -0.2 : 0.06;
            s.quad(
              [...outer[k]!, zo],
              [...outer[j]!, zo],
              [...inner[j]!, zi],
              [...inner[k]!, zi],
              tone(c, lit),
              [0, 0, -1],
            );
          }
        }
        // The capping rail, bowed up over the middle.
        bar(s, [-0.216, 0.468, 0.056], [0.216, 0.468, 0.056], frame, {
          w: 0.064,
          h: 0.018,
          bow: 0.012,
          wear: 0.4,
          end: endGrain(frame),
        });
      },
      () => {
        for (const x of [-0.211, 0.185]) {
          farBox(s, x, 0, -0.076, x + 0.026, 0.215, 0.085, frame);
          farBox(s, x, 0.215, 0.012, x + 0.026, 0.47, 0.086, frame, 'b');
        }
        farBox(s, -0.185, 0.1, -0.062, 0.185, 0.125, 0.05, tone(wood, 0.1));
        farBox(s, -0.216, 0.12, 0.055, 0.216, 0.48, 0.085, field);
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The moon bench --------------------------------------------------------------------------------

/**
 * A bench for looking up from: its back a pale crescent moon cut from one board, a brass star on its
 * tip, the seat painted midnight blue. The back faces +z, like the plain bench.
 */
export const moonBench: Kit = {
  id: 'moon-bench',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 521);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const night = vary(palette.navy, rnd, 0.2);
    const moon = vary(0xf0e2b0, rnd, 0.15);
    s.surface(SURFACE.paintedWood);
    // The crescent, horns up: an outer arc and an inner one that comes to meet it.
    const crescent = (n: number): [number, number][] => {
      const [r, cy] = [0.185, 0.212];
      const [a0, a1] = [-0.62, Math.PI + 0.28];
      const out: [number, number][] = [];
      for (let i = 0; i <= n; i++) {
        const a = a0 - ((a0 + TAU - a1) * i) / n;
        out.push([Math.cos(a) * r, cy + Math.sin(a) * r * 0.86]);
      }
      for (let i = n - 1; i > 0; i--) {
        const a = a0 - ((a0 + TAU - a1) * i) / n;
        const t = i / n;
        const k = 1 - 0.44 * Math.sin(Math.PI * t) ** 0.8;
        out.push([Math.cos(a) * r * k, cy + 0.012 + Math.sin(a) * r * 0.86 * k]);
      }
      return out;
    };
    // It leans on its horns: the moon as it hangs in the west, a little tipped.
    const tip = 0.2;
    const u: V3 = [Math.cos(tip), Math.sin(tip), 0];
    const v: V3 = [-Math.sin(tip), Math.cos(tip), 0];
    s.levels(
      () => {
        for (const x of [-0.15, 0.15]) {
          const side = Math.sign(x);
          // A leg board waisted in the middle, on a foot.
          cut(
            s,
            [
              [-0.062, 0],
              [0.062, 0],
              [0.056, 0.022],
              [0.03, 0.05],
              [0.036, 0.08],
              [0.056, 0.11],
              [-0.056, 0.11],
              [-0.036, 0.08],
              [-0.03, 0.05],
              [-0.056, 0.022],
            ],
            [x, 0, 0],
            [0, 0, 1],
            [0, 1, 0],
            0.026,
            tone(night, -0.12),
            { edge: tone(night, 0.18) },
          );
          bar(s, [x + side * 0.012, 0.066, 0], [x + side * 0.03, 0.066, 0], tone(night, 0.2), {
            w: 0.014,
            h: 0.022,
            open: 'a',
          });
        }
        bar(s, [-0.14, 0.066, 0], [0.14, 0.066, 0], night, { w: 0.014, h: 0.022, open: 'ab' });
        for (const z of [-0.031, 0.031])
          bar(s, [-0.195, 0.12, z], [0.195, 0.12, z], vary(night, rnd, 0.4), {
            w: 0.056,
            h: 0.02,
            wear: 0.32,
            end: tone(night, 0.24),
          });
        cut(s, crescent(12), [0, 0, 0.054], u, v, 0.017, moon, {
          edge: tone(moon, 0.5),
          back: tone(moon, -0.08),
        });
        // Three craters nobody asked for.
        for (const [cx, cy, r] of [
          [-0.135, 0.12, 0.016],
          [-0.02, 0.07, 0.013],
          [-0.158, 0.21, 0.009],
        ] as const)
          for (const d of [-1, 1])
            for (let k = 0; k < 6; k++) {
              const q = (j: number, rr: number): V3 => {
                const a = (j / 6) * TAU;
                const [p, w] = [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
                return [u[0] * p + v[0] * w, u[1] * p + v[1] * w, 0.054 + d * 0.0092];
              };
              s.tri(q(0, 0), q(k, r), q(k + 1, r), tone(moon, -0.2), [0, 0, d]);
            }
        s.surface(SURFACE.plain);
        const star: [number, number][] = Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * TAU + Math.PI / 2;
          const r = i % 2 ? 0.0125 : 0.031;
          return [Math.cos(a) * r, Math.sin(a) * r];
        });
        rod(
          s,
          [
            [0.13, 0.14, 0.054],
            [0.148, 0.33, 0.054],
          ],
          0.003,
          palette.metal,
          { sides: 3 },
        );
        cut(s, star, [0.149, 0.35, 0.054], [1, 0, 0], [0, 1, 0], 0.009, palette.mustard, {
          edge: tone(palette.mustard, 0.4),
        });
      },
      () => {
        for (const x of [-0.163, 0.137]) farBox(s, x, 0, -0.055, x + 0.026, 0.11, 0.055, tone(night, -0.12));
        farBox(s, -0.195, 0.11, -0.06, 0.195, 0.13, 0.06, night);
        cut(s, crescent(6), [0, 0, 0.054], u, v, 0.02, moon, { noEdge: true });
        s.surface(SURFACE.plain);
        farBox(s, 0.125, 0.326, 0.048, 0.173, 0.374, 0.06, palette.mustard);
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};
