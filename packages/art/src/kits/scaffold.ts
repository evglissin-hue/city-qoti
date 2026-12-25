// The builders' own: poles stood in the ground and lashed, never nailed; putlogs through to the wall,
// planks laid over them that give under a barrow, a ladder tied at its head, a wheel on a bracket and a
// rope; and what lies about at the foot of it (a trestle, a tub of lime, a heap of sand with the shovel in).
import { mixHex, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { along, bar, block, curl, lathe, off, rod, tone, unit } from './handwork';

const TAU = Math.PI * 2;
const POLE = 0xcfae7c;
const HEMP = 0xcdb27c;
const IRON = 0x6f7078;
const endGrain = (hex: number): number => mixHex(hex, 0xf6ddb0, 0.55);

/** A new sawn timber from a to b, `half` half as thick: pale, sharp, its ends still white. */
export function timber(s: ShapeBuilder, a: V3, b: V3, half: number, hex: number): void {
  s.levels(
    () => {
      const was = s.currentSurface;
      s.surface(SURFACE.woodGrain);
      const upright = Math.abs(b[1] - a[1]) > 0.9 * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      bar(s, a, b, hex, {
        w: half * 2,
        h: half * 2,
        soft: 0.2,
        wear: 0.24,
        end: endGrain(hex),
        ...(upright ? { up: [0, 0, 1] as V3 } : {}),
      });
      s.surface(was);
    },
    () => beam(s, a, b, half, hex),
  );
}

/** Three turns of rope where two poles cross at `p`, round the way `f` runs, the end left hanging. */
function lash(s: ShapeBuilder, p: V3, f: V3, r: number): void {
  s.nearOnly(() => {
    s.surface(SURFACE.plain);
    for (const k of [-0.011, 0, 0.011])
      rod(
        s,
        [off(p, f, k - 0.0045), off(p, f, k + 0.0045)],
        r + (k === 0 ? 0.0022 : 0),
        k === 0 ? tone(HEMP, 0.12) : tone(HEMP, -0.08),
        { sides: 6 },
      );
    rod(
      s,
      [
        [p[0] + r, p[1], p[2] + r],
        [p[0] + r * 1.5, p[1] - 0.045, p[2] + r * 1.6],
      ],
      0.0028,
      HEMP,
      { sides: 3 },
    );
  });
}

/** A fir pole, a hair crooked, thinner at its top; `far` it is a stick. */
function pole(s: ShapeBuilder, a: V3, b: V3, r: number, hex: number, rnd: () => number): void {
  const bend = (rnd() - 0.5) * 0.018;
  const own = vary(hex, rnd, 1.1);
  s.levels(
    () => {
      s.surface(SURFACE.timber);
      const m = along(a, b, 0.5);
      rod(s, [a, [m[0] + bend, m[1], m[2] - bend * 0.6], b], r, own, {
        sides: 6,
        taper: 0.82,
        tip: tone(own, 0.14),
        caps: true,
      });
    },
    () => beam(s, a, b, r * 0.9, hex),
  );
}

export interface ScaffoldBay {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** How high the work has got to. */
  h: number;
}

/**
 * A scaffold round the front (+z) and the right side of a wall that stands at [x0, x1] by [z0, z1]: a lift of
 * planks a bit over halfway up, a rail over it, a brace across the front and a ladder.
 */
export function scaffoldRound(s: ShapeBuilder, q: ScaffoldBay, rnd: () => number): void {
  const { x0, z0, x1, z1, h } = q;
  const hex = vary(POLE, rnd, 0.5);
  const o = 0.16;
  const front = z1 + o;
  const right = x1 + o;
  const level = h * 0.55;
  const R = 0.0145;
  const xs = [x0 - o, (x0 + x1) / 2, right];
  const zs = [z0 - o, (z0 + z1) / 2];
  for (const x of xs)
    pole(s, [x, 0, front], [x + (rnd() - 0.5) * 0.02, h + 0.17 + rnd() * 0.08, front], R, hex, rnd);
  for (const z of zs)
    pole(s, [right, 0, z], [right, h + 0.17 + rnd() * 0.08, z + (rnd() - 0.5) * 0.02], R, hex, rnd);
  // Ledgers along, outside the standards, a hand past each end.
  for (const y of [level - 0.012, h + 0.1]) {
    pole(s, [x0 - o - 0.07, y, front + 0.022], [right + 0.07, y + 0.004, front + 0.022], 0.012, hex, rnd);
    pole(s, [right + 0.022, y, z0 - o - 0.06], [right + 0.022, y, front + 0.06], 0.012, hex, rnd);
    for (const x of xs) lash(s, [x, y, front + 0.01], [0, 1, 0], 0.0215);
    for (const z of zs) lash(s, [right + 0.01, y, z], [0, 1, 0], 0.0215);
  }
  s.nearOnly(() => {
    // Putlogs from the ledger through to the wall, and a brace across the face.
    s.surface(SURFACE.timber);
    for (let i = 0; i <= 4; i++) {
      const x = x0 - o + 0.08 + ((right - x0 + o - 0.16) * i) / 4;
      rod(
        s,
        [
          [x, level + 0.004, z1 - 0.02],
          [x, level + 0.004, front + 0.075],
        ],
        0.0092,
        tone(hex, -0.12),
        { sides: 5, caps: true },
      );
    }
    for (let i = 0; i < 3; i++) {
      const z = z0 - o + 0.1 + ((z1 - z0) * i) / 3;
      rod(
        s,
        [
          [x1 - 0.02, level + 0.004, z],
          [right + 0.075, level + 0.004, z],
        ],
        0.0092,
        tone(hex, -0.12),
        { sides: 5, caps: true },
      );
    }
    rod(
      s,
      [
        [xs[0]! - 0.02, 0.06, front + 0.036],
        [xs[1]! + 0.04, level + 0.05, front + 0.036],
      ],
      0.0105,
      tone(hex, -0.06),
      { sides: 5, caps: true },
    );
    lash(s, [xs[0]!, 0.09, front + 0.02], [0, 1, 0], 0.021);
    // The feet, on flat stones.
    s.surface(SURFACE.plain);
    for (const x of xs)
      block(s, [x, 0.009, front], [0.036, 0.009, 0.032], palette.foundation, rnd, {
        soft: 0.006,
        turn: rnd(),
      });
  });
  // The planks: three wide, one of them short, all of them splashed.
  const deck = vary(0xd8ae78, rnd, 0.5);
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      const n = 3;
      const w = (front + 0.045 - (z1 + 0.012)) / n;
      for (let i = 0; i < n; i++) {
        const z = z1 + 0.012 + (i + 0.5) * w;
        const own = vary(deck, rnd, 1.2);
        const [a, b] = [x0 - o - 0.05 - rnd() * 0.05, right + 0.02 + rnd() * 0.06];
        bar(s, [a, level + 0.024, z], [b, level + 0.024, z], own, {
          w: w - 0.005,
          h: 0.019,
          wear: 0.3,
          soft: 0.2,
          bow: -0.006,
          end: endGrain(own),
        });
        for (let k = 0; k < 2; k++) {
          const x = a + 0.1 + rnd() * (b - a - 0.2);
          s.quad(
            [x - 0.02, level + 0.0342, z - 0.012],
            [x + 0.016, level + 0.0342, z - 0.018],
            [x + 0.024, level + 0.0342, z + 0.012],
            [x - 0.012, level + 0.0342, z + 0.016],
            palette.plasterCream,
            [0, 1, 0],
          );
        }
      }
      const wide = right + 0.045 - (x1 + 0.012);
      for (let i = 0; i < 2; i++) {
        const own = vary(deck, rnd, 1.2);
        const x = x1 + 0.012 + ((i + 0.5) * wide) / 2;
        bar(s, [x, level + 0.024, z0 - o - 0.04], [x, level + 0.024, z1 - 0.01], own, {
          w: wide / 2 - 0.005,
          h: 0.019,
          wear: 0.3,
          soft: 0.2,
          bow: -0.005,
          end: endGrain(own),
        });
      }
    },
    () => {
      s.box(x0 - o, level + 0.01, z1 + 0.02, right, level + 0.034, front + 0.05, deck);
      s.box(x1 + 0.02, level + 0.01, z0 - o, right + 0.04, level + 0.034, z1 + 0.02, deck);
    },
  );
  // The ladder, tied at its head.
  const L = x0 + 0.1;
  const [foot, head]: [V3, V3] = [
    [L, 0, front + 0.3],
    [L, level + 0.17, front + 0.02],
  ];
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      const ash = vary(0xc99f6b, rnd, 0.7);
      for (const k of [-1, 1])
        rod(
          s,
          [
            [foot[0] + k * 0.058, foot[1], foot[2]],
            [head[0] + k * 0.048, head[1], head[2]],
          ],
          0.0098,
          ash,
          { sides: 5, caps: true },
        );
      const n = Math.max(5, Math.round((level + 0.17) / 0.075));
      for (let i = 1; i < n; i++) {
        const c = along(foot, head, i / n);
        const w = 0.058 - 0.01 * (i / n);
        rod(
          s,
          [
            [c[0] - w, c[1], c[2]],
            [c[0] + w, c[1], c[2]],
          ],
          0.0066,
          tone(ash, i % 3 ? 0.2 : 0.36),
          { sides: 4 },
        );
      }
      lash(
        s,
        [head[0] - 0.05, level + 0.03, along(foot, head, (level + 0.03) / head[1])[2]],
        unit([0, 1, 0]),
        0.014,
      );
    },
    () => {
      for (const k of [-1, 1])
        beam(s, [foot[0] + k * 0.054, 0, foot[2]], [head[0] + k * 0.05, head[1], head[2]], 0.009, 0xc99f6b);
    },
  );
  s.surface(SURFACE.plain);
}

/** A gin wheel on a bracket at `p` over the way `f` leans out, its rope down to `y0` and a bucket on it. */
export function ginWheel(s: ShapeBuilder, p: V3, f: V3, y0: number, rnd: () => number): void {
  const out = off(p, f, 0.17);
  pole(s, off(p, f, -0.06), off(p, f, 0.21), 0.0125, POLE, rnd);
  s.nearOnly(() => {
    s.surface(SURFACE.timber);
    rod(s, [[p[0], p[1] - 0.13, p[2]], off(out, f, -0.03)], 0.0092, tone(POLE, -0.1), { sides: 5 });
    s.surface(SURFACE.wroughtIron);
    const c: V3 = [out[0], out[1] - 0.05, out[2]];
    rod(
      s,
      [
        [out[0], out[1] - 0.01, out[2]],
        [out[0], out[1] - 0.03, out[2]],
      ],
      0.0046,
      IRON,
      { sides: 4 },
    );
    rod(s, curl(c, f, [0, 1, 0], 0.026, 0.026, 0, TAU, 12), 0.0062, IRON, { sides: 4 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      const d: V3 = [f[0] * Math.cos(a), Math.sin(a), f[2] * Math.cos(a)];
      rod(s, [off(c, d, -0.024), off(c, d, 0.024)], 0.0026, IRON, { sides: 3 });
    }
    s.surface(SURFACE.plain);
    const down = off(c, f, 0.03);
    const back = off(c, f, -0.03);
    rod(s, [down, [down[0], y0 + 0.1, down[2]]], 0.0046, HEMP, { sides: 4 });
    rod(
      s,
      [
        back,
        [back[0] - f[0] * 0.02, y0 * 0.4, back[2] - f[2] * 0.02],
        [back[0] - f[0] * 0.07, 0.012, back[2] - f[2] * 0.05],
      ],
      0.0046,
      HEMP,
      { sides: 4 },
    );
    mortarBucket(s, down[0], y0, down[2]);
  });
}

/** A tin pail of mortar, its trowel stuck in it. */
export function mortarBucket(s: ShapeBuilder, x: number, y: number, z: number): void {
  s.nearOnly(() => {
    const was = s.currentSurface;
    const tin = 0x9ea4a8;
    s.surface(SURFACE.zinc);
    lathe(
      s,
      [
        [0.034, y, tone(tin, -0.2)],
        [0.046, y + 0.066, tin],
        [0.048, y + 0.07, tone(tin, 0.36)],
        [0.042, y + 0.06, tone(tin, -0.2)],
        [0, y + 0.062, 0xe6ddc9],
      ],
      9,
      { x, z },
    );
    rod(
      s,
      [
        [x - 0.046, y + 0.064, z],
        [x - 0.03, y + 0.104, z],
        [x + 0.03, y + 0.104, z],
        [x + 0.046, y + 0.064, z],
      ],
      0.0032,
      IRON,
      { sides: 4 },
    );
    s.surface(was);
  });
}

/** A few bricks set down on a plank at (x, y, z), a course and a half. */
export function fewBricks(s: ShapeBuilder, x: number, y: number, z: number, rnd: () => number): void {
  s.nearOnly(() => {
    for (let i = 0; i < 7; i++) {
      const [row, k] = i < 4 ? [0, i] : [1, i - 3.5];
      const t = (rnd() - 0.5) * 0.24;
      block(
        s,
        [x + k * 0.052, y + 0.0135 + row * 0.027, z + (rnd() - 0.5) * 0.01],
        [0.0225, 0.013, 0.046],
        vary(0xb9654c, rnd, 1.8),
        rnd,
        { soft: 0.0035, turn: t, wear: 0.24 },
      );
    }
  });
}

/** A saw trestle at (x, z), a plank half through on it and the saw left in the cut. */
export function trestle(s: ShapeBuilder, x: number, z: number, turn: number, rnd: () => number): void {
  s.nearOnly(() => {
    const was = s.currentSurface;
    const [c, d] = [Math.cos(turn), Math.sin(turn)];
    const P = (u: number, y: number, v: number): V3 => [x + u * c - v * d, y, z + u * d + v * c];
    const wood = vary(palette.wood, rnd, 0.8);
    s.surface(SURFACE.woodGrain);
    for (const u of [-0.13, 0.13]) {
      for (const v of [-1, 1])
        rod(s, [P(u, 0, v * 0.075), P(u * 0.94, 0.2, v * -0.012)], 0.0098, wood, { sides: 5, caps: true });
      rod(s, [P(u, 0.07, -0.05), P(u, 0.07, 0.05)], 0.006, tone(wood, -0.1), { sides: 4 });
    }
    bar(s, P(-0.155, 0.176, 0), P(0.155, 0.176, 0), wood, {
      w: 0.03,
      h: 0.03,
      wear: 0.36,
      end: endGrain(wood),
    });
    const plank = vary(0xe0b983, rnd, 0.7);
    bar(s, P(-0.24, 0.202, 0.006), P(0.27, 0.202, -0.004), plank, {
      w: 0.084,
      h: 0.018,
      wear: 0.3,
      end: endGrain(plank),
    });
    s.surface(SURFACE.zinc);
    const steel = 0xaab1b7;
    const q: [V3, V3, V3, V3] = [
      P(0.19, 0.17, 0.05),
      P(0.19, 0.225, -0.06),
      P(0.19, 0.29, -0.028),
      P(0.19, 0.262, 0.075),
    ];
    for (const k of [-1, 1]) s.quad(...q, k > 0 ? steel : tone(steel, -0.12), [c * k, 0, d * k]);
    s.surface(SURFACE.woodGrain);
    rod(s, [P(0.19, 0.262, 0.07), P(0.19, 0.31, 0.1), P(0.19, 0.29, 0.125)], 0.0095, 0x9a6638, {
      sides: 5,
      caps: true,
    });
    s.surface(was);
  });
}

/** A heap of sand with the shovel stood in it. */
export function sandHeap(s: ShapeBuilder, x: number, z: number, r: number, rnd: () => number): void {
  const sand = vary(0xe3cd98, rnd, 0.5);
  s.levels(
    () => {
      const n = 11;
      const lump = Array.from({ length: n }, () => 0.86 + rnd() * 0.28);
      const at = (j: number, k: number, y: number): V3 => {
        const a = (j / n) * TAU;
        const q = r * k * lump[j % n]!;
        return [x + Math.cos(a) * q, y, z + Math.sin(a) * q * 0.8];
      };
      const nn = (p: V3, up: number): V3 => unit([p[0] - x, up, p[2] - z]);
      s.surface(SURFACE.dirt);
      for (let j = 0; j < n; j++) {
        const [a, b, c, d] = [
          at(j, 1, 0.001),
          at(j + 1, 1, 0.001),
          at(j + 1, 0.52, r * 0.34),
          at(j, 0.52, r * 0.34),
        ];
        s.triNv(
          a,
          b,
          c,
          nn(a, r * 0.8),
          nn(b, r * 0.8),
          nn(c, r * 1.2),
          tone(sand, -0.12),
          tone(sand, -0.12),
          sand,
        );
        s.triNv(a, c, d, nn(a, r * 0.8), nn(c, r * 1.2), nn(d, r * 1.2), tone(sand, -0.12), sand, sand);
        s.triNv(
          d,
          c,
          [x + r * 0.05, r * 0.52, z],
          nn(d, r * 1.2),
          nn(c, r * 1.2),
          [0, 1, 0],
          sand,
          sand,
          tone(sand, 0.2),
        );
      }
      s.surface(SURFACE.woodGrain);
      rod(
        s,
        [
          [x + r * 0.24, r * 0.3, z + 0.01],
          [x + r * 0.5, r * 0.3 + 0.27, z + 0.05],
        ],
        0.0082,
        0xcfae7c,
        { sides: 5 },
      );
      rod(
        s,
        [
          [x + r * 0.5 - 0.03, r * 0.3 + 0.274, z + 0.05],
          [x + r * 0.5 + 0.03, r * 0.3 + 0.274, z + 0.05],
        ],
        0.0078,
        0xe0c49a,
        { sides: 5, caps: true },
      );
      s.surface(SURFACE.plain);
    },
    () => s.cylinder(x, z, r * 0.95, r * 0.15, 0, r * 0.5, sand, 7),
  );
}

/** A stake with a rag on it, knocked in at a corner of what is to be. */
export function stakeAt(s: ShapeBuilder, x: number, z: number, flag: number, rnd: () => number): void {
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      const l = (rnd() - 0.5) * 0.03;
      bar(s, [x, 0, z], [x + l, 0.265, z], 0xb88a58, {
        w: 0.024,
        h: 0.024,
        up: [0, 0, 1],
        edges: 'all',
        soft: 0.4,
        wear: 0.3,
        end: 0xe8cd9c,
        open: 'a',
      });
      s.surface(SURFACE.cloth);
      const p = (u: number, v: number): V3 => [
        x + l * 0.9 + 0.013 + Math.sin(u * 5) * 0.007,
        0.252 - v * 0.052 - u * 0.012,
        z + u * 0.075,
      ];
      for (let i = 0; i < 3; i++) {
        const [a, b] = [i / 3, (i + 1) / 3];
        for (const k of [-1, 1]) {
          if (i < 2) s.quad(p(a, 0), p(b, 0), p(b, 1), p(a, 1), k > 0 ? flag : tone(flag, -0.16), [k, 0, 0]);
          else
            for (const v of [0, 0.5])
              s.tri(p(a, v), p(a, v + 0.5), p(b, v ? 1 : 0), k > 0 ? flag : tone(flag, -0.16), [k, 0, 0]);
        }
      }
      s.surface(SURFACE.plain);
    },
    () => {
      beam(s, [x, 0, z], [x, 0.26, z], 0.014, 0xb88a58);
      s.box(x - 0.002, 0.2, z, x + 0.002, 0.25, z + 0.06, flag);
    },
  );
}
