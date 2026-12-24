// What gets laid out on a cloth, a tray or a blanket: cups and plates, a pot, a loaf, a pie with a slice
// gone, a bottle, a posy in a jar, the book somebody means to finish, and the basket it all came in. Small,
// near level only: past a lane's width a table is its cloth and a dot or two of color.
import { mixHex, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { along, cross, lathe, loft, off, rod, tone, unit } from './handwork';

const TAU = Math.PI * 2;
const TEA = 0x9a5f3a;

/** A cup with something in it, its handle at angle `turn`; 0.03 tall. */
export function cup(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  hex: number,
  turn = 0,
  tea = TEA,
): void {
  lathe(
    s,
    [
      [0.0105, y, tone(hex, -0.12)],
      [0.0165, y + 0.012, hex],
      [0.0185, y + 0.029, tone(hex, 0.4)],
      [0.0155, y + 0.024, tea],
      [0, y + 0.024, tea],
    ],
    7,
    { x, z },
  );
  const [c, d] = [Math.cos(turn), Math.sin(turn)];
  const at = (r: number, h: number): V3 => [x + c * r, y + h, z + d * r];
  rod(s, [at(0.016, 0.024), at(0.027, 0.02), at(0.0155, 0.009)], 0.0026, tone(hex, -0.06), { sides: 3 });
}

/** A plate or a saucer with a painted rim. */
export function plate(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  hex: number,
  rim: number,
): void {
  lathe(
    s,
    [
      [r * 0.62, y, tone(hex, -0.2)],
      [r, y + r * 0.16, rim],
      [r * 0.66, y + r * 0.07, hex],
      [0, y + r * 0.07, tone(hex, -0.05)],
    ],
    9,
    { x, z },
  );
}

/** A round-bellied pot, its spout toward `turn`: tea in it, or coffee when `tall`. */
export function pot(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  hex: number,
  turn: number,
  tall = false,
): void {
  const h = tall ? 1.45 : 1;
  const r = tall ? 0.026 : 0.034;
  lathe(
    s,
    [
      [r * 0.62, y, tone(hex, -0.25)],
      [r, y + 0.02 * h, hex],
      [r * 0.82, y + 0.042 * h, tone(hex, 0.12)],
      [r * 0.5, y + 0.05 * h, tone(hex, 0.3)],
      [r * 0.56, y + 0.052 * h, tone(hex, -0.18)],
      [r * 0.16, y + 0.061 * h, hex],
      [r * 0.2, y + 0.068 * h, tone(hex, 0.25)],
      [0, y + 0.071 * h, tone(hex, 0.25)],
    ],
    8,
    { x, z },
  );
  const [c, d] = [Math.cos(turn), Math.sin(turn)];
  const at = (k: number, v: number): V3 => [x + c * k, y + v * h, z + d * k];
  rod(s, [at(r * 0.8, 0.016), at(r * 1.45, 0.026), at(r * 1.8, 0.046)], 0.0072, hex, {
    sides: 4,
    taper: 0.55,
  });
  rod(s, [at(-r * 0.7, 0.04), at(-r * 1.65, 0.036), at(-r * 0.9, 0.014)], 0.0036, tone(hex, -0.18), {
    sides: 3,
  });
}

/** A loaf from `a` to `b`, slashed three times across the top. */
export function loaf(s: ShapeBuilder, a: V3, b: V3, r: number, hex = 0xc98a4b): void {
  const p = (t: number, lift = 0): V3 => {
    const q = along(a, b, t);
    return [q[0], q[1] + lift, q[2]];
  };
  loft(
    s,
    [
      [p(0), r * 0.18, r * 0.16],
      [p(0.14), r * 0.86, r * 0.74],
      [p(0.5), r, r * 0.86],
      [p(0.86), r * 0.86, r * 0.74],
      [p(1), r * 0.18, r * 0.16],
    ],
    7,
    (_, up) => (up > 0.25 ? tone(hex, 0.12) : up < -0.4 ? mixHex(hex, 0xe9c98c, 0.5) : hex),
  );
  const f = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const side = unit(cross(f, [0, 1, 0]));
  for (const t of [0.3, 0.5, 0.7]) {
    const c = p(t, r * 0.88);
    const slash = (u: number, v: number): V3 => off(off(c, side, u * r), f, v * r);
    s.quad(slash(-0.42, -0.36), slash(-0.36, -0.02), slash(0.42, 0.3), slash(0.38, 0), 0xf1d9a6, [0, 1, 0]);
  }
}

/** A pie in its dish, crimped, a slice gone from it (toward angle `turn`) and the fruit showing. */
export function pie(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  turn: number,
  fruit = 0x9a3a4a,
): void {
  const crust = 0xd9a35c;
  plate(s, x, y, z, r * 1.18, palette.white, 0xcfd9e0);
  const n = 12;
  const gone = 2;
  const at = (j: number, k: number, h: number): V3 => {
    const a = turn + (j / n) * TAU;
    return [x + Math.cos(a) * r * k, y + h, z + Math.sin(a) * r * k];
  };
  const [lo, hi, crown] = [r * 0.1, r * 0.42, r * 0.56];
  for (let j = gone; j < n; j++) {
    const up = tone(crust, j % 2 ? 0.24 : 0.02);
    const out: V3 = [Math.cos(turn + ((j + 0.5) / n) * TAU), 0.5, Math.sin(turn + ((j + 0.5) / n) * TAU)];
    s.quad(
      at(j, 0.86, lo),
      at(j + 1, 0.86, lo),
      at(j + 1, 1.04, hi),
      at(j, 1.04, hi),
      tone(crust, -0.1),
      out,
    );
    s.quad(at(j, 1.04, hi), at(j + 1, 1.04, hi), at(j + 1, 0.84, hi * 1.06), at(j, 0.84, hi * 1.06), up, [
      -out[0] * 0.3,
      1,
      -out[2] * 0.3,
    ]);
    s.tri(at(j, 0.84, hi * 1.06), at(j + 1, 0.84, hi * 1.06), [x, y + crown, z], crust, [
      out[0] * 0.3,
      1,
      out[2] * 0.3,
    ]);
  }
  // The two cut faces: fruit under a lid of crust.
  for (const [j, sign] of [
    [gone, 1],
    [n, -1],
  ] as const) {
    const a = turn + (j / n) * TAU;
    const nrm: V3 = [Math.sin(a) * sign, 0.1, -Math.cos(a) * sign];
    s.quad([x, y + lo, z], at(j, 0.86, lo), at(j, 1, hi * 0.8), [x, y + crown * 0.82, z], fruit, nrm);
    s.quad(
      [x, y + crown * 0.82, z],
      at(j, 1, hi * 0.8),
      at(j, 0.98, hi),
      [x, y + crown, z],
      tone(crust, 0.2),
      nrm,
    );
  }
}

/** A stoppered bottle with a paper label, `h` tall, facing `turn`. */
export function bottle(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  h: number,
  hex: number,
  turn = 0,
): void {
  const r = h * 0.17;
  lathe(
    s,
    [
      [r * 0.92, y, tone(hex, -0.3)],
      [r, y + h * 0.08, hex],
      [r, y + h * 0.56, tone(hex, 0.1)],
      [r * 0.42, y + h * 0.74, tone(hex, 0.3)],
      [r * 0.38, y + h * 0.9, hex],
      [r * 0.3, y + h * 0.9, 0xc39a68],
      [r * 0.34, y + h, 0xd8b483],
      [0, y + h, 0xe4c79a],
    ],
    7,
    { x, z },
  );
  const [c, d] = [Math.cos(turn), Math.sin(turn)];
  const face = (u: number, v: number): V3 => {
    const k = Math.sqrt(Math.max(0, 1 - u * u)) * 1.03;
    return [x + (c * k - d * u) * r, y + v * h, z + (d * k + c * u) * r];
  };
  for (const [u0, u1] of [
    [-0.7, 0],
    [0, 0.7],
  ] as const)
    s.quad(face(u0, 0.2), face(u1, 0.2), face(u1, 0.46), face(u0, 0.46), palette.paper, [c, 0, d]);
}

/** An apple with a stalk. */
export function apple(s: ShapeBuilder, x: number, y: number, z: number, r: number, hex: number): void {
  lathe(
    s,
    [
      [r * 0.42, y, tone(hex, -0.2)],
      [r, y + r * 0.95, hex],
      [r * 0.72, y + r * 1.68, mixHex(hex, 0xf2d36a, 0.3)],
      [0, y + r * 1.5, tone(hex, -0.35)],
    ],
    6,
    { x, z },
  );
  s.tri(
    [x - r * 0.12, y + r * 1.5, z],
    [x + r * 0.12, y + r * 1.5, z],
    [x + r * 0.2, y + r * 2.2, z],
    0x6a4a34,
    [0, 0.2, 1],
  );
}

/** A few flowers in a jar. */
export function posyJar(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  jar: number,
  hexes: readonly number[],
  rnd: () => number,
): void {
  lathe(
    s,
    [
      [0.013, y, tone(jar, -0.2)],
      [0.017, y + 0.014, jar],
      [0.011, y + 0.03, tone(jar, 0.2)],
      [0.0135, y + 0.036, tone(jar, 0.45)],
      [0.009, y + 0.034, 0x55704a],
      [0, y + 0.034, 0x55704a],
    ],
    6,
    { x, z },
  );
  const n = hexes.length;
  hexes.forEach((hex, i) => {
    const a = (i / n) * TAU + rnd() * 0.7;
    const [r, h] = [0.015 + rnd() * 0.008, 0.054 + rnd() * 0.018];
    const top: V3 = [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r];
    rod(s, [[x, y + 0.032, z], top], 0.0014, 0x6f8f4c, { sides: 3 });
    s.surface(SURFACE.flowers);
    s.blob(top[0], top[1] - 0.002, top[2], 0.0105, 0.0075, 0.0105, tone(hex, -0.08), 0);
    s.bloom(top[0], top[1] + 0.003, top[2], 0.0125, 0.012, hex);
    s.surface(SURFACE.plain);
    const leaf: V3 = [x + Math.cos(a + 0.8) * 0.02, y + 0.037, z + Math.sin(a + 0.8) * 0.02];
    s.tri(
      [x, y + 0.034, z],
      leaf,
      [x + Math.cos(a + 1.3) * 0.012, y + 0.044, z + Math.sin(a + 1.3) * 0.012],
      0x7fa257,
      [0, 1, 0],
    );
  });
}

/** A shut book lying flat: `w` along its spine, turned by `turn`. */
export function book(
  s: ShapeBuilder,
  c: V3,
  w: number,
  d: number,
  h: number,
  turn: number,
  hex: number,
): void {
  const [ct, st] = [Math.cos(turn), Math.sin(turn)];
  const at = (u: number, y: number, v: number): V3 => [
    c[0] + u * ct - v * st,
    c[1] + y,
    c[2] + u * st + v * ct,
  ];
  const way = (u: number, y: number, v: number): V3 => [u * ct - v * st, y, u * st + v * ct];
  const [W, D, i, t] = [w / 2, d / 2, 0.003, h * 0.16];
  // The leaves, set in from the boards on three sides.
  const leaves = palette.paper;
  s.quad(
    at(-W + i, t, D - i),
    at(W - i, t, D - i),
    at(W - i, h - t, D - i),
    at(-W + i, h - t, D - i),
    leaves,
    way(0, 0, 1),
  );
  for (const k of [-1, 1])
    s.quad(
      at(k * (W - i), t, -D),
      at(k * (W - i), t, D - i),
      at(k * (W - i), h - t, D - i),
      at(k * (W - i), h - t, -D),
      tone(leaves, -0.1),
      way(k, 0, 0),
    );
  // The boards and the spine.
  s.quad(at(-W, h, -D), at(W, h, -D), at(W, h, D), at(-W, h, D), tone(hex, 0.08), [0, 1, 0]);
  s.quad(at(-W, 0, -D), at(W, 0, -D), at(W, h, -D), at(-W, h, -D), tone(hex, -0.12), way(0, 0, -1));
  for (const [y0, y1] of [
    [0, t],
    [h - t, h],
  ] as const) {
    s.quad(at(-W, y0, D), at(W, y0, D), at(W, y1, D), at(-W, y1, D), hex, way(0, 0, 1));
    for (const k of [-1, 1])
      s.quad(at(k * W, y0, -D), at(k * W, y0, D), at(k * W, y1, D), at(k * W, y1, -D), hex, way(k, 0, 0));
  }
  s.quad(
    at(-W * 0.5, h + 0.0006, -D * 0.5),
    at(W * 0.5, h + 0.0006, -D * 0.5),
    at(W * 0.5, h + 0.0006, D * 0.1),
    at(-W * 0.5, h + 0.0006, D * 0.1),
    mixHex(hex, 0xf2d98f, 0.6),
    [0, 1, 0],
  );
}

/** A book left open, its leaves bowed up from the fold: `w` across both pages. */
export function openBook(s: ShapeBuilder, c: V3, w: number, d: number, turn: number, hex: number): void {
  const [ct, st] = [Math.cos(turn), Math.sin(turn)];
  const at = (u: number, y: number, v: number): V3 => [
    c[0] + u * ct - v * st,
    c[1] + y,
    c[2] + u * st + v * ct,
  ];
  const [W, D] = [w / 2, d / 2];
  s.quad(
    at(-W * 1.05, 0.001, -D * 1.06),
    at(W * 1.05, 0.001, -D * 1.06),
    at(W * 1.05, 0.001, D * 1.06),
    at(-W * 1.05, 0.001, D * 1.06),
    hex,
    [0, 1, 0],
  );
  const leaf = [
    [0, 0.004],
    [0.3, 0.013],
    [0.7, 0.012],
    [1, 0.004],
  ] as const;
  for (const k of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const [[u0, y0], [u1, y1]] = [leaf[i]!, leaf[i + 1]!];
      const up: V3 = [-k * ct * (y1 - y0), (u1 - u0) * W, -k * st * (y1 - y0)];
      s.quad(
        at(k * u0 * W, y0, -D),
        at(k * u1 * W, y1, -D),
        at(k * u1 * W, y1, D),
        at(k * u0 * W, y0, D),
        i === 0 ? tone(palette.paper, -0.1) : palette.paper,
        up,
      );
      if (i === 1)
        for (let l = 0; l < 4; l++) {
          const v = -D * 0.62 + l * D * 0.4;
          s.quad(
            at(k * u0 * W, y0 + 0.0012, v),
            at(k * u1 * W * 0.98, y1 + 0.0012, v),
            at(k * u1 * W * 0.98, y1 + 0.0012, v + D * 0.09),
            at(k * u0 * W, y0 + 0.0012, v + D * 0.09),
            0xa69a92,
            [0, 1, 0],
          );
        }
    }
}

export interface BasketOptions {
  /** A hoop over the top to carry it by, across its length. */
  handle?: boolean;
  /** How much its sides flare from the foot to the rim. */
  flare?: number;
  /** What shows inside, up to its rim. */
  fill?: number;
  /** Turned about its own upright axis. */
  turn?: number;
}

/**
 * A withy basket: an oval of rods in and out of its stakes, every other crossing in the shade, a plaited rim
 * and, if it is one to carry, a hoop. `rx` and `rz` are its rim's.
 */
export function basket(
  s: ShapeBuilder,
  c: V3,
  rx: number,
  rz: number,
  h: number,
  hex: number,
  o: BasketOptions = {},
): void {
  const { handle = true, flare = 0.24, fill, turn = 0 } = o;
  const n = 12;
  const rows = 4;
  const [ct, st] = [Math.cos(turn), Math.sin(turn)];
  const at = (j: number, k: number, y: number): V3 => {
    const a = (j / n) * TAU;
    const [x, z] = [Math.cos(a) * rx * k, Math.sin(a) * rz * k];
    return [c[0] + x * ct - z * st, c[1] + y, c[2] + x * st + z * ct];
  };
  const wide = (t: number): number => 1 - flare * (1 - t) * (1 - t * 0.35);
  for (let i = 0; i < rows; i++) {
    const [t0, t1] = [i / rows, (i + 1) / rows];
    for (let j = 0; j < n; j++) {
      const a = ((j + 0.5) / n) * TAU;
      const [ox, oz] = [Math.cos(a) / rx, Math.sin(a) / rz];
      const out = unit([ox * ct - oz * st, 0, ox * st + oz * ct]);
      const over = (i + j) % 2 === 0;
      s.quad(
        at(j, wide(t0), t0 * h),
        at(j + 1, wide(t0), t0 * h),
        at(j + 1, wide(t1), t1 * h),
        at(j, wide(t1), t1 * h),
        over ? tone(hex, 0.14) : tone(hex, -0.2),
        [out[0], over ? 0.3 : -0.15, out[2]],
      );
    }
  }
  if (fill !== undefined)
    for (let j = 1; j + 1 < n; j++)
      s.tri(at(0, 0.94, h * 0.86), at(j, 0.94, h * 0.86), at(j + 1, 0.94, h * 0.86), fill, [0, 1, 0]);
  rod(
    s,
    Array.from({ length: n + 1 }, (_, j) => at(j, 1.01, h)),
    Math.min(rx, rz) * 0.1,
    tone(hex, 0.05),
    { sides: 4 },
  );
  if (!handle) return;
  const top = Math.max(h * 1.05, rx * 0.95);
  const hoop = Array.from({ length: 9 }, (_, i): V3 => {
    const a = Math.PI * (i / 8);
    const x = Math.cos(a) * rx * 0.96;
    return [c[0] + x * ct, c[1] + h * 0.8 + Math.sin(a) * top, c[2] + x * st];
  });
  rod(s, hoop, Math.min(rx, rz) * 0.09, tone(hex, -0.08), { sides: 4 });
}
