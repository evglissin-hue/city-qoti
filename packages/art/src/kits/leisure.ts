// Where one eats, lies down, swings and reads out of doors: the cafe's table and its two chairs, the deck
// chairs, the picnic, the hammock, the children's swing and their see-saw, the swing seat under its canopy,
// the reading nook, the miller's bench and the lookout's.
//
// Where folk sit on them is the renderer's (`render/sitting.ts`): a seat's height and its places never
// move. `params.variant` picks a look, and the cloths, the crockery and the paint go with it.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette, palette2 } from '../palette';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { along, bar, block, cobble, curl, cut, lathe, loft, off, rod, sheet, tone, unit } from './handwork';
import { apple, basket, book, bottle, cup, loaf, openBook, pie, plate, posyJar, pot } from './laid';
import { flameBox, restOf } from './lamplight';
import { smallLantern } from './lanterns';
import { lookOf } from './seats';
import type { Kit } from './types';

const TAU = Math.PI * 2;

const endGrain = (hex: number): number => mixHex(hex, 0xf2d3a0, 0.45);

/** A piece's own frame: `u` across, `y` up, `v` toward its back. */
type Frame = (u: number, y: number, v: number) => V3;

// --- The cafe table -------------------------------------------------------------------------------

export const TABLE_LOOKS = 3;

/** Where the two chairs stand (the angle round the table) and how far out. */
const CHAIR_ANGLES = [Math.PI * 0.15, Math.PI * 1.1] as const;
const CHAIR_OUT = 0.3;
/** The top of the table. */
const TOP = 0.325;

/** Four splayed legs a chair stands on. */
function chairLegs(s: ShapeBuilder, P: Frame, hex: number, w: number, spread: number): void {
  for (const u of [-1, 1])
    for (const v of [-1, 1])
      rod(s, [P(u * w, 0.186, v * w), P(u * (w + spread), 0, v * (w + spread))], 0.0082, hex, {
        sides: 5,
        taper: 0.78,
      });
}

/** Bent beech: a round cane seat, a hoop for a back and a smaller hoop in it. */
function bentwoodChair(s: ShapeBuilder, x: number, z: number, P: Frame, hex: number): void {
  lathe(
    s,
    [
      [0.052, 0.177, tone(hex, -0.2)],
      [0.069, 0.183, hex],
      [0.067, 0.2, tone(hex, 0.34)],
      [0.053, 0.198, 0xe3c793],
      [0, 0.194, 0xcfae78],
    ],
    10,
    { x, z },
  );
  chairLegs(s, P, hex, 0.044, 0.014);
  rod(
    s,
    Array.from({ length: 9 }, (_, i) => {
      const a = (i / 8) * TAU;
      return P(Math.cos(a) * 0.052, 0.086, Math.sin(a) * 0.052);
    }),
    0.0042,
    hex,
    { sides: 3 },
  );
  const hoop = (w: number, h: number, lean: number): V3[] =>
    Array.from({ length: 9 }, (_, i) => {
      const a = Math.PI * (i / 8);
      const y = Math.sin(a) ** 0.72;
      return P(Math.cos(a) * w, 0.19 + y * h, 0.05 + y * lean);
    });
  rod(s, hoop(0.06, 0.176, 0.028), 0.0078, tone(hex, 0.1), { sides: 5 });
  rod(s, hoop(0.032, 0.124, 0.02), 0.0052, hex, { sides: 4 });
}

/** A ladder back and a rush seat, its rushes running in to the middle from all four rails. */
function ladderChair(s: ShapeBuilder, P: Frame, hex: number, turn: number): void {
  const rush = 0xd9bd7c;
  const q = [
    P(-0.063, 0.198, -0.062),
    P(0.063, 0.198, -0.062),
    P(0.056, 0.198, 0.056),
    P(-0.056, 0.198, 0.056),
  ];
  const mid = P(0, 0.19, 0);
  for (let i = 0; i < 4; i++) {
    const [a, b] = [q[i]!, q[(i + 1) % 4]!];
    const [c, d] = [along(a, mid, 0.5), along(b, mid, 0.5)];
    s.quad(a, b, d, c, i % 2 ? rush : tone(rush, -0.14), [0, 1, 0]);
    s.tri(c, d, mid, i % 2 ? tone(rush, -0.1) : tone(rush, 0.12), [0, 1, 0]);
    const low = (p: V3): V3 => [p[0], p[1] - 0.022, p[2]];
    s.quad(a, b, low(b), low(a), tone(rush, -0.22), [a[0] + b[0] - mid[0] * 2, 0, a[2] + b[2] - mid[2] * 2]);
  }
  for (const u of [-1, 1]) {
    rod(s, [P(u * 0.064, 0, -0.066), P(u * 0.062, 0.206, -0.061)], 0.0088, hex, { sides: 5, caps: true });
    rod(s, [P(u * 0.062, 0, 0.066), P(u * 0.057, 0.2, 0.056), P(u * 0.053, 0.366, 0.082)], 0.0088, hex, {
      sides: 5,
      taper: 0.82,
      caps: true,
    });
    for (const y of [0.066, 0.12])
      rod(s, [P(u * 0.063, y, -0.064), P(u * 0.06, y + 0.006, 0.06)], 0.0046, tone(hex, -0.08), { sides: 3 });
  }
  rod(s, [P(-0.063, 0.093, -0.064), P(0.063, 0.093, -0.064)], 0.0052, hex, { sides: 4 });
  // Three rungs, each bowed to a back.
  const back: V3 = [Math.cos(turn), 0, Math.sin(turn)];
  for (let i = 0; i < 3; i++) {
    const y = 0.238 + i * 0.044;
    const v = 0.0585 + (y - 0.2) * 0.156;
    const w = 0.0555 - (y - 0.2) * 0.024;
    bar(s, P(-w, y, v), P(w, y, v), tone(hex, 0.05 * i), {
      w: 0.021 + i * 0.003,
      h: 0.007,
      up: back,
      soft: 0,
      bow: 0.007,
      open: 'ab',
    });
  }
}

/** A garden chair of bent iron: a dished seat, crossed legs, two curls in its back. */
function ironChair(s: ShapeBuilder, x: number, z: number, P: Frame, hex: number): void {
  s.surface(SURFACE.wroughtIron);
  lathe(
    s,
    [
      [0.056, 0.184, tone(hex, -0.2)],
      [0.068, 0.192, hex],
      [0.066, 0.2, tone(hex, 0.36)],
      [0.05, 0.196, tone(hex, 0.05)],
      [0, 0.191, tone(hex, -0.08)],
    ],
    10,
    { x, z },
  );
  for (const u of [-1, 1])
    for (const v of [-1, 1])
      rod(
        s,
        [P(u * 0.05, 0.19, v * 0.05), P(u * 0.026, 0.1, v * 0.05), P(u * -0.052, 0.004, v * 0.058)],
        0.0052,
        hex,
      );
  const hoop = Array.from({ length: 9 }, (_, i) => {
    const a = Math.PI * (i / 8);
    const y = Math.sin(a) ** 0.6;
    return P(Math.cos(a) * 0.06, 0.19 + y * 0.172, 0.045 + y * 0.034);
  });
  rod(s, hoop, 0.0058, tone(hex, 0.1));
  const up = unit([P(0, 1, 0.198)[0] - P(0, 0, 0)[0], 1, P(0, 1, 0.198)[2] - P(0, 0, 0)[2]]);
  for (const u of [-1, 1]) {
    const across = unit([P(u, 0, 0)[0] - P(0, 0, 0)[0], 0, P(u, 0, 0)[2] - P(0, 0, 0)[2]]);
    const heart = P(u * 0.027, 0.287, 0.0645);
    rod(
      s,
      [
        P(u * 0.008, 0.2, 0.047),
        ...curl(heart, across, up, 0.028, 0.011, Math.PI * 1.05, -Math.PI * 0.85, 7),
      ],
      0.0038,
      hex,
      {
        sides: 3,
      },
    );
  }
  s.surface(SURFACE.plain);
}

/** The table's leg: a turned column on three feet, or a scrolled iron one. */
function tableFoot(s: ShapeBuilder, hex: number, iron: boolean): void {
  if (iron) s.surface(SURFACE.wroughtIron);
  lathe(
    s,
    [
      [0.016, 0.05, tone(hex, -0.2)],
      [0.027, 0.075, hex],
      [0.013, 0.104, tone(hex, 0.12)],
      [0.013, 0.2, hex],
      [0.024, 0.236, tone(hex, 0.16)],
      [0.014, 0.262, hex],
      [0.04, 0.3, tone(hex, -0.12)],
    ],
    7,
  );
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.35;
    const at = (r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
    if (iron)
      rod(
        s,
        [at(0.012, 0.09), at(0.062, 0.076), at(0.098, 0.03), at(0.112, 0.006), at(0.126, 0.012)],
        0.0088,
        hex,
        { taper: 0.6 },
      );
    else
      bar(s, at(0.012, 0.07), at(0.125, 0.012), hex, {
        w: 0.022,
        h: 0.026,
        wear: 0.36,
        bow: 0.012,
        taper: 0.72,
        end: endGrain(hex),
      });
  }
  s.surface(SURFACE.plain);
}

/** The bare top: boards cut round, a gap between, the ring of a wet cup on them. */
function boardTop(s: ShapeBuilder, hex: number, rnd: () => number): void {
  const R = 0.19;
  s.surface(SURFACE.woodGrain);
  const n = 5;
  for (let i = 0; i < n; i++) {
    const [z0, z1] = [-R + (i / n) * 2 * R + 0.0016, -R + ((i + 1) / n) * 2 * R - 0.0016];
    const side = (z: number): number => Math.sqrt(Math.max(0, R * R - z * z));
    const steps = [0, 0.5, 1].map((t) => z0 + (z1 - z0) * t);
    const rim = [
      ...steps.map((z) => [side(z), z] as const),
      ...steps.reverse().map((z) => [-side(z), z] as const),
    ];
    const board = vary(hex, rnd, 1.1);
    cut(s, rim, [0, TOP - 0.011, 0], [1, 0, 0], [0, 0, 1], 0.022, board, { edge: tone(board, 0.26) });
  }
  s.surface(SURFACE.plain);
}

/** A cloth over a round table: flat to the rim, over it, and down in folds. */
function drapedCloth(
  s: ShapeBuilder,
  folds: number,
  hem: number,
  hex: (around: number, down: number) => number,
): void {
  const nu = folds * 2;
  sheet(
    s,
    nu,
    4,
    (u, v) => {
      const a = u * TAU;
      const f = Math.cos(a * folds) * 0.5 + 0.5;
      if (v <= 0.25) return [Math.cos(a) * (0.002 + v * 0.62), TOP + 0.003, Math.sin(a) * (0.002 + v * 0.62)];
      if (v <= 0.5) {
        const t = (v - 0.25) / 0.25;
        const r = 0.157 + t * 0.033;
        return [Math.cos(a) * r, TOP + 0.003 - t * t * 0.014, Math.sin(a) * r];
      }
      const t = (v - 0.5) / 0.5;
      const r = 0.19 + t * (0.004 + f * 0.03);
      const y = TOP - 0.011 - t * (TOP - 0.011 - hem) - t * (1 - f) * 0.012;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    },
    hex,
    { single: true },
  );
}

/** A square cloth laid over a round table, its corners hanging. */
function squareCloth(
  s: ShapeBuilder,
  half: number,
  turn: number,
  hex: (i: number, j: number) => number,
  n: number,
): void {
  const [c, d] = [Math.cos(turn), Math.sin(turn)];
  sheet(
    s,
    n,
    n,
    (v, u) => {
      const [x, z] = [(u * 2 - 1) * half, (v * 2 - 1) * half];
      const r = Math.hypot(x, z);
      const over = Math.max(0, r - 0.186);
      // What hangs goes nearly straight down, creased in the middle of its corner.
      const k = over > 0 ? (0.186 + over * 0.2) / r : 1;
      return [(x * c - z * d) * k, TOP + 0.004 - over * 0.96, (x * d + z * c) * k];
    },
    (v, u) => hex(Math.floor(u * n), Math.floor(v * n)),
    { single: true },
  );
}

export const cafeTable: Kit = {
  id: 'cafe-table',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 21);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const look = lookOf(opts, TABLE_LOOKS);
    // Resting `bare` (no outlet with Treats in reach), the cloth and what was laid on it are cleared
    // away and the top's own boards show: seats only.
    const bare = restOf(opts) === 'bare';
    const wood = [mixHex(palette.darkWood, 0x9c5b3c, 0.35), palette.wood, palette2.doors[4]!][look]!;
    const spread = [palette.plasterCream, 0xc7604f, 0xe9e4da][look]!;
    s.levels(
      () => {
        tableFoot(s, look === 2 ? wood : tone(wood, -0.12), look === 2);
        CHAIR_ANGLES.forEach((a, i) => {
          const [x, z] = [Math.cos(a) * CHAIR_OUT, Math.sin(a) * CHAIR_OUT];
          // `v` runs out from the table, `u` to the sitter's right. Nobody pushes a chair in quite straight.
          const t = a + (i ? -0.13 : 0.1);
          const [c, d] = [Math.cos(t), Math.sin(t)];
          const P: Frame = (u, y, v) => [x + c * v - d * u, y, z + d * v + c * u];
          s.surface(SURFACE.woodGrain);
          const own = vary(wood, rnd, 0.7);
          if (look === 0) bentwoodChair(s, x, z, P, own);
          else if (look === 1) ladderChair(s, P, own, t);
          else ironChair(s, x, z, P, own);
          s.surface(SURFACE.plain);
        });
        if (bare) {
          boardTop(s, look === 0 ? mixHex(palette.wood, palette.darkWood, 0.25) : palette.wood, rnd);
          return;
        }
        s.surface(SURFACE.cloth);
        if (look === 0) {
          drapedCloth(s, 11, 0.215, (_, v) => (v > 0.78 ? tone(spread, -0.07) : spread));
          s.surface(SURFACE.plain);
          squareCloth(
            s,
            0.112,
            0.5,
            (i, j) => (i === 0 || j === 0 || i === 4 || j === 4 ? 0xb9604f : 0xe5b3a4),
            5,
          );
        } else if (look === 1) {
          const mid = mixHex(spread, palette.white, 0.52);
          squareCloth(
            s,
            0.215,
            0.42,
            (i, j) => (i % 2 && j % 2 ? spread : i % 2 || j % 2 ? mid : palette.white),
            11,
          );
        } else {
          s.surface(SURFACE.plain);
          lathe(
            s,
            [
              [0.176, TOP - 0.02, tone(spread, -0.18)],
              [0.19, TOP - 0.012, spread],
              [0.186, TOP, tone(spread, 0.4)],
              [0, TOP, spread],
            ],
            18,
          );
        }
        s.surface(SURFACE.plain);
        const y = TOP + (look === 0 ? 0.009 : look === 1 ? 0.0045 : 0.0005);
        const china = [palette.white, 0x9fc0d2, 0xf0dcae][look]!;
        const rim = [0xb9604f, palette.white, palette2.doors[4]!][look]!;
        for (const [i, a] of CHAIR_ANGLES.entries()) {
          const [x, z] = [Math.cos(a + 0.24) * 0.125, Math.sin(a + 0.24) * 0.125];
          plate(s, x, y - (look === 0 ? 0.005 : 0), z, 0.03, china, rim);
          cup(s, x, y + 0.002 - (look === 0 ? 0.005 : 0), z, china, a + 1 + i, i ? 0x6e4632 : 0x9a5f3a);
        }
        if (look === 1) pot(s, 0.012, y, -0.03, china, 2.4);
        else if (look === 2) pot(s, 0.03, y, -0.035, 0x6d7f86, 0.8, true);
        else {
          plate(s, 0.055, y, -0.05, 0.038, china, rim);
          for (const [dx, dz] of [
            [-0.012, 0.004],
            [0.013, -0.006],
          ] as const)
            lathe(
              s,
              [
                [0.013, y + 0.004, 0xb87a40],
                [0.016, y + 0.013, 0xd7a058],
                [0.009, y + 0.021, 0xe8bd7c],
                [0, y + 0.022, 0xe8bd7c],
              ],
              6,
              { x: 0.055 + dx, z: -0.05 + dz },
            );
        }
        const flowers = [
          [palette.flowerA, palette.white, palette.flowerA],
          [palette.flowerC, palette.flowerB, palette.white],
          [palette.flowerD, palette.flowerB, palette.flowerD],
        ][look]!;
        posyJar(
          s,
          look === 0 ? -0.022 : -0.045,
          y,
          look === 0 ? 0.014 : 0.035,
          [0x9db9c4, 0xc7805f, 0x7f9f97][look]!,
          flowers,
          rnd,
        );
      },
      () => {
        farCylinder(s, 0, 0, 0.05, 0.02, 0, 0.27, tone(wood, -0.2), 3, 0, false);
        const top = bare
          ? look === 0
            ? mixHex(palette.wood, palette.darkWood, 0.25)
            : palette.wood
          : look === 1
            ? mixHex(spread, palette.white, 0.4)
            : spread;
        const drop = bare || look === 2 ? 0.024 : 0.1;
        farCylinder(s, 0, 0, bare || look === 2 ? 0.18 : 0.2, 0.186, TOP - drop, TOP, top, 7);
        for (const a of CHAIR_ANGLES) {
          const [c, d] = [Math.cos(a), Math.sin(a)];
          const at = (u: number, y: number, v: number): V3 => [
            c * (CHAIR_OUT + v) - d * u,
            y,
            d * (CHAIR_OUT + v) + c * u,
          ];
          s.quad(
            at(-0.06, 0.2, -0.06),
            at(0.06, 0.2, -0.06),
            at(0.06, 0.2, 0.06),
            at(-0.06, 0.2, 0.06),
            look === 1 ? 0xd9bd7c : wood,
            [0, 1, 0],
          );
          for (const k of [-1, 1]) {
            s.quad(
              at(k * 0.055, 0.02, -0.055),
              at(k * 0.055, 0.02, 0.06),
              at(k * 0.055, 0.2, 0.06),
              at(k * 0.055, 0.2, -0.055),
              tone(wood, -0.3),
              [-d * k, 0, c * k],
            );
            s.quad(
              at(-0.055, 0.2, 0.06),
              at(0.055, 0.2, 0.06),
              at(0.045, 0.355, 0.082),
              at(-0.045, 0.355, 0.082),
              wood,
              [c * k, 0, d * k],
            );
          }
        }
      },
    );
    return s.stand().build();
  },
};

// --- Deck chairs ----------------------------------------------------------------------------------

export const DECK_LOOKS = 3;

/** Each deck chair's middle and its turn (positive turns the front toward -x). */
const DECK_CHAIRS = [
  { x: -0.11, turn: -0.14 },
  { x: 0.11, turn: 0.14 },
] as const;
/** The two canvases of each look: the broad stripe and the ground it is on. */
const CANVAS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [palette.accentRed, palette.plasterCream],
    [palette.teal, palette.plasterCream],
  ],
  [
    [palette.navy, palette.white],
    [palette.mustard, palette.white],
  ],
  [
    [0x7f9a5a, palette.plasterCream],
    [0xd9886a, palette.plasterCream],
  ],
];
/** The sling's line, `[v, y]`: the front rail, the dip one sits in, the head of the back. */
const SLING = [
  [-0.088, 0.137],
  [-0.05, 0.106],
  [-0.01, 0.089],
  [0.035, 0.098],
  [0.075, 0.15],
  [0.108, 0.218],
  [0.137, 0.287],
] as const;

/** The point of the sling at `t` (0 the front rail, 1 the head). */
function slingAt(t: number): readonly [number, number] {
  const k = t * (SLING.length - 1);
  const i = Math.min(SLING.length - 2, Math.floor(k));
  const [a, b] = [SLING[i]!, SLING[i + 1]!];
  return [a[0] + (b[0] - a[0]) * (k - i), a[1] + (b[1] - a[1]) * (k - i)];
}

export const deckChairs: Kit = {
  id: 'deck-chairs',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 47);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const look = lookOf(opts, DECK_LOOKS);
    const W = 0.071;
    DECK_CHAIRS.forEach((chair, i) => {
      const [c, n] = [Math.cos(chair.turn), Math.sin(chair.turn)];
      const P: Frame = (u, y, v) => [chair.x + u * c + v * n, y, v * c - u * n];
      const side: V3 = [c, 0, -n];
      const wood = vary([palette.wood, 0xd9b98c, palette.darkWood][look]!, rnd, 0.5);
      const [stripe, ground] = CANVAS[look]![i]!;
      s.surface(SURFACE.cloth);
      s.levels(
        () => {
          // Nine stripes, the canvas slack between its rails and belled a little across.
          sheet(
            s,
            9,
            9,
            (u, t) => {
              const [v, y] = slingAt(t);
              const slack = Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, t * 1.4)) * 0.008;
              return P(-W + u * 2 * W, y - slack, v);
            },
            (u) => (Math.floor(u * 9) % 2 ? ground : stripe),
          );
          s.surface(SURFACE.woodGrain);
          for (const u of [-1, 1]) {
            const o = { w: 0.0125, h: 0.0175, wear: 0.4, end: endGrain(wood) } as const;
            // The long frame up to the head, the short one across it to the front rail, and the prop
            // behind that the notches hold.
            bar(s, P(u * (W + 0.0085), 0.004, -0.108), P(u * (W + 0.0085), 0.3, 0.143), wood, o);
            bar(
              s,
              P(u * (W + 0.0215), 0.004, 0.124),
              P(u * (W + 0.0215), 0.15, -0.094),
              tone(wood, -0.08),
              o,
            );
            bar(s, P(u * (W + 0.0215), 0.205, 0.066), P(u * (W + 0.0215), 0.03, 0.09), tone(wood, 0.06), {
              ...o,
              h: 0.012,
            });
            const pin = P(u * (W + 0.029), 0.093, -0.032);
            lathe(
              s,
              [
                [0.0055, pin[1] - 0.004, palette.metal],
                [0, pin[1] + 0.003, tone(palette.metal, 0.4)],
              ],
              5,
              { x: pin[0], z: pin[2] },
            );
          }
          for (const [v, y, w] of [
            [SLING[0][0], SLING[0][1], 0.03],
            [SLING[6][0], SLING[6][1], 0.016],
            [-0.097, 0.016, 0.014],
            [0.112, 0.012, 0.03],
            [0.085, 0.066, 0.028],
          ] as const)
            rod(s, [P(-W - w, y, v), P(W + w, y, v)], 0.0068, tone(wood, 0.12), { sides: 5, caps: true });
        },
        () => {
          for (const [u0, u1, hex] of [
            [-W, -0.024, stripe],
            [-0.024, 0.024, ground],
            [0.024, W, stripe],
          ] as const)
            for (const [[v0, y0], [v1, y1]] of [
              [SLING[0], SLING[3]],
              [SLING[3], SLING[6]],
            ] as const) {
              const up: V3 = [-(y1 - y0) * n, v1 - v0, -(y1 - y0) * c];
              const q = [P(u0, y0, v0), P(u1, y0, v0), P(u1, y1, v1), P(u0, y1, v1)] as const;
              s.quad(...q, hex, up);
              s.quad(...q, tone(hex, -0.16), [-up[0], -up[1], -up[2]]);
            }
          s.surface(SURFACE.woodGrain);
          for (const u of [-1, 1])
            for (const [a, b] of [
              [P(u * (W + 0.012), 0.004, -0.108), P(u * (W + 0.012), 0.29, 0.14)],
              [P(u * (W + 0.018), 0.004, 0.124), P(u * (W + 0.018), 0.142, -0.09)],
            ] as const) {
              const lift = (p: V3): V3 => [p[0], p[1] + 0.022, p[2]];
              s.quad(a, b, lift(b), lift(a), wood, off([0, 0, 0], side, u));
            }
        },
      );
    });
    // What was put down between them.
    s.nearOnly(() => {
      s.surface(SURFACE.plain);
      if (look === 0) {
        book(s, [-0.005, 0.002, -0.12], 0.062, 0.044, 0.016, 0.5, palette.teal);
        bottle(s, 0.0, 0, -0.03, 0.074, 0xd9b45a, -1.6);
      } else if (look === 1) {
        // A straw hat on the grass.
        const straw = 0xe6cb8b;
        s.surface(SURFACE.thatch);
        lathe(
          s,
          [
            [0.05, 0.003, tone(straw, 0.2)],
            [0.028, 0.009, straw],
            [0.026, 0.009, palette.navy],
            [0.0255, 0.019, palette.navy],
            [0.0255, 0.019, straw],
            [0.02, 0.034, tone(straw, 0.18)],
            [0, 0.036, straw],
          ],
          10,
          { x: 0.004, z: -0.1, lean: [0.2, 0.1] },
        );
        s.surface(SURFACE.plain);
      } else {
        plate(s, 0, 0.001, -0.075, 0.034, palette.white, 0x8fb0a0);
        for (const [x, z] of [
          [-0.01, -0.07],
          [0.012, -0.082],
        ] as const)
          apple(s, x, 0.004, z, 0.0125, [0xcf5a42, 0xb8bd52][x > 0 ? 1 : 0]!);
      }
    });
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The picnic -----------------------------------------------------------------------------------

export const PICNIC_LOOKS = 3;

export const picnicBlanket: Kit = {
  id: 'picnic-blanket',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 523);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const look = lookOf(opts, PICNIC_LOOKS);
    // The blanket follows the grass it is thrown on, one corner turned over: gingham, a plaid rug, or a
    // patchwork somebody's aunt will want back.
    const H = 0.3;
    const lie = (x: number, z: number): number =>
      0.007 + 0.005 * (Math.sin(x * 19 + 1.3) * Math.cos(z * 15 - 0.6) + 1) + 0.002 * Math.sin((x + z) * 34);
    const N = look === 2 ? 6 : 12;
    const wool = [palette.accentRed, 0x4f7a72, 0xd99a5b][look]!;
    const quilt = [0xd98f86, 0xf0d9a0, 0x8fb0b8, 0xefe4d2, 0xa9b97a, 0xc9849a] as const;
    const color = (i: number, j: number): number => {
      if (look === 0)
        return i % 2 && j % 2 ? wool : i % 2 || j % 2 ? mixHex(wool, palette.white, 0.5) : palette.white;
      if (look === 1) {
        const band = (k: number): number => (k % 6 === 1 || k % 6 === 2 ? 1 : k % 6 === 4 ? 2 : 0);
        const [a, b] = [band(i), band(j)];
        const g = wool;
        if (a === 2 || b === 2) return a && b ? 0xe9d28c : mixHex(g, 0xe9d28c, 0.55);
        return a && b ? tone(g, -0.38) : a || b ? tone(g, -0.18) : tone(g, 0.12);
      }
      return quilt[(i * 2 + j * 3 + ((i * j) % 3)) % quilt.length]!;
    };
    s.surface(SURFACE.cloth);
    s.levels(
      () => {
        sheet(
          s,
          N,
          N,
          (v, u) => {
            let [x, z] = [(u * 2 - 1) * H, (v * 2 - 1) * H];
            // The +x +z corner folded back over along a slant.
            const over = x + z - H * 1.5;
            let lift = 0;
            if (over > 0) {
              x -= over * 0.94;
              z -= over * 0.94;
              lift = 0.004 + Math.sin(Math.min(1, over / 0.1) * Math.PI * 0.5) * 0.013;
            }
            // Hems never lie quite straight.
            const wob = 1 + 0.02 * Math.sin((x - z) * 21);
            return [x * wob, lie(x, z) + lift, z * wob];
          },
          (v, u) => color(Math.floor(u * N), Math.floor(v * N)),
          { back: (h) => mixHex(h, palette.plasterCream, 0.55) },
        );
        // A fringe at two ends.
        if (look === 1)
          for (const z of [-1, 1])
            for (let i = 0; i < 22; i++) {
              const x = -H + ((i + 0.5) / 22) * 2 * H;
              if (z > 0 && x > H * 0.42) continue;
              const y = lie(x, z * H);
              s.tri(
                [x - 0.006, y, z * H],
                [x + 0.006, y, z * H],
                [x + (rnd() - 0.5) * 0.012, 0.003, z * (H + 0.026)],
                tone(wool, 0.2),
                [0, 1, 0],
              );
            }
        s.surface(SURFACE.thatch);
        const wicker = vary(0xc8a064, rnd, 0.2);
        const [bx, bz] = [-0.185, -0.115];
        basket(s, [bx, 0.012, bz], 0.082, 0.058, 0.082, wicker, { turn: 0.35, fill: 0xf3e9d6 });
        s.surface(SURFACE.plain);
        // A cloth over the basket's side and the loaf that will not fit in it.
        s.surface(SURFACE.cloth);
        const napkin = [0x9fc0d2, palette.white, 0xd98f86][look]!;
        sheet(
          s,
          3,
          3,
          (u, v) => [
            bx + 0.03 + u * 0.05,
            0.098 - v * v * 0.058 + Math.sin(u * 9) * 0.003,
            bz + 0.02 + v * 0.052,
          ],
          (u, v) => (Math.floor(u * 3 + v * 3) % 2 ? napkin : tone(napkin, 0.3)),
        );
        s.surface(SURFACE.plain);
        loaf(s, [bx - 0.055, 0.088, bz - 0.022], [bx + 0.052, 0.128, bz + 0.012], 0.0235);
        const lay = (x: number, z: number): number => lie(x, z) + 0.002;
        pie(s, 0.045, lay(0.045, 0.055), 0.055, 0.056, 0.3, [0x9a3a4a, 0x5a4a78, 0xc9743a][look]!);
        bottle(s, -0.075, lay(-0.075, 0.0), 0.0, 0.112, [0x6fa36a, 0xb9604f, 0xd9b45a][look]!, 0.9);
        const china = [palette.white, 0xf0dcae, 0x9fc0d2][look]!;
        for (const [x, z, a] of [
          [-0.015, 0.155, 0.4],
          [0.105, -0.045, 2.2],
          [0.02, -0.105, 4],
        ] as const) {
          cup(s, x, lay(x, z), z, china, a, 0xd9a24a);
          const [px, pz] = [x + Math.cos(a + 2) * 0.052, z + Math.sin(a + 2) * 0.046];
          plate(s, px, lay(px, pz), pz, 0.031, china, wool);
        }
        for (const [x, z, h] of [
          [0.15, 0.075, 0xcf5a42],
          [0.172, 0.052, 0xb8bd52],
          [0.143, 0.045, 0xcf5a42],
        ] as const)
          apple(s, x, lay(x, z), z, 0.0135, h);
      },
      () => {
        const mid = look === 0 ? mixHex(wool, palette.white, 0.45) : look === 1 ? wool : 0xd9bb9a;
        s.quad([-H, 0.012, -H], [H, 0.012, -H], [H, 0.012, H], [-H, 0.012, H], mid, [0, 1, 0]);
        for (const t of [-0.5, 0.5]) {
          s.quad(
            [-H, 0.0135, t * H - 0.04],
            [H, 0.0135, t * H - 0.04],
            [H, 0.0135, t * H + 0.04],
            [-H, 0.0135, t * H + 0.04],
            tone(mid, 0.2),
            [0, 1, 0],
          );
          s.quad(
            [t * H - 0.04, 0.015, -H],
            [t * H + 0.04, 0.015, -H],
            [t * H + 0.04, 0.015, H],
            [t * H - 0.04, 0.015, H],
            tone(mid, 0.2),
            [0, 1, 0],
          );
        }
        s.surface(SURFACE.plain);
        farCylinder(s, -0.185, -0.115, 0.05, 0.062, 0.01, 0.1, 0xc8a064, 5, 0.3);
        farCylinder(s, 0.045, 0.055, 0.052, 0.046, 0.012, 0.04, 0xd9a35c, 5);
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The hammock ----------------------------------------------------------------------------------

export const HAMMOCK_LOOKS = 3;

export const hammock: Kit = {
  id: 'hammock',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 519);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const look = lookOf(opts, HAMMOCK_LOOKS);
    // Two posts leaning away from what they carry, a stripe of canvas between them on fans of cord, a
    // pillow at one end and a book somebody fell asleep over.
    const bark = vary([0x9a7a58, 0xb08a62, 0x8a6f58][look]!, rnd, 0.6);
    const stripes = [
      [palette.accentRed, palette.plasterCream, palette.navy, palette.plasterCream],
      [0x6f9a94, palette.plasterCream, 0x6f9a94, 0xe2b151],
      [0xd9886a, 0xf3dfc0, 0xb9604f, 0xf3dfc0],
    ][look]!;
    const rope = 0xcdb27c;
    const X = 0.268;
    const sag = (u: number): number => 0.345 - 0.165 * (1 - (2 * u - 1) * (2 * u - 1));
    const wide = (u: number): number => 0.112 - 0.018 * (1 - (2 * u - 1) ** 2);
    const at = (u: number, v: number): V3 => {
      const w = wide(u);
      const k = v * 2 - 1;
      return [-X + 2 * X * u, sag(u) - 0.032 * (1 - k * k) * Math.sin(Math.PI * (0.12 + u * 0.76)), k * w];
    };
    const head = (x: number): V3 => [x * 1.02, 0.448, 0];
    s.levels(
      () => {
        for (const x of [-0.4, 0.4]) {
          const k = Math.sign(x);
          s.surface(SURFACE.timber);
          lathe(
            s,
            [
              [0.036, 0, tone(bark, -0.22)],
              [0.031, 0.05, bark],
              [0.029, 0.3, tone(bark, 0.08)],
              [0.03, 0.47, bark],
              [0.021, 0.488, endGrain(bark)],
              [0, 0.49, endGrain(bark)],
            ],
            7,
            { x: x * 0.965, lean: [k * 0.075, 0], turn: rnd() },
          );
          // A peg and a guy behind each, and the stones it was wedged with.
          s.surface(SURFACE.plain);
          rod(
            s,
            [
              [x * 1.03, 0.43, 0],
              [k * 0.485, 0.012, 0.0],
            ],
            0.0036,
            rope,
            { sides: 3 },
          );
          rod(
            s,
            [
              [k * 0.476, 0.04, 0],
              [k * 0.49, 0, 0],
            ],
            0.0065,
            tone(bark, 0.2),
            { sides: 4, caps: true },
          );
          s.surface(SURFACE.plain);
          for (let i = 0; i < 3; i++) {
            const a = rnd() * 0.8 + i * 2.1;
            cobble(s, x * 0.965 + Math.cos(a) * 0.046, Math.sin(a) * 0.046, 0.019, 0.018, 0xb9b0a2, rnd);
          }
          s.surface(SURFACE.plain);
          // The turns of rope round the post, and the ring the cords run to.
          for (const dy of [0, 0.011])
            rod(
              s,
              Array.from({ length: 7 }, (_, i): V3 => {
                const a = (i / 6) * TAU;
                return [x * 0.965 + k * 0.034 + Math.cos(a) * 0.034, 0.446 + dy, Math.sin(a) * 0.034];
              }),
              0.0052,
              i2(rope, dy),
              { sides: 3 },
            );
          const ring: V3 = [k * 0.352, 0.428, 0];
          rod(s, [head(k * 0.378), ring], 0.0046, rope, { sides: 3 });
          const end = k < 0 ? 0 : 1;
          for (let i = 0; i < 6; i++) rod(s, [ring, at(end, i / 5)], 0.0021, tone(rope, 0.1), { sides: 3 });
          // The spreader that holds the canvas open.
          rod(s, [at(end, 0), at(end, 0.5), at(end, 1)], 0.0066, tone(palette.wood, 0.1), {
            sides: 5,
            caps: true,
          });
        }
        s.surface(SURFACE.cloth);
        sheet(s, 12, 8, at, (_, v) => stripes[Math.floor(v * 8) % 4]!);
        // The pillow, dented, and the book.
        loft(
          s,
          [
            [[-0.215, sag(0.1) - 0.002, -0.068], 0.02, 0.008],
            [[-0.205, sag(0.12) + 0.004, -0.04], 0.043, 0.021],
            [[-0.198, sag(0.13) - 0.001, 0], 0.045, 0.016],
            [[-0.205, sag(0.12) + 0.004, 0.04], 0.043, 0.021],
            [[-0.215, sag(0.1) - 0.002, 0.068], 0.02, 0.008],
          ],
          8,
          () => palette.white,
        );
        s.surface(SURFACE.plain);
        openBook(s, [0.055, sag(0.6) - 0.021, 0.01], 0.082, 0.052, 0.5, palette.teal);
      },
      () => {
        for (const x of [-0.4, 0.4]) {
          farCylinder(s, x, 0, 0.034, 0.03, 0, 0.486, bark, 5);
          const k = Math.sign(x);
          const e = k < 0 ? 0 : 1;
          s.tri(at(e, 0), at(e, 1), head(k * 0.39), rope, [0, 1, 0]);
          s.tri(at(e, 0), at(e, 1), head(k * 0.39), tone(rope, -0.2), [0, -1, 0]);
        }
        s.surface(SURFACE.cloth);
        sheet(s, 4, 3, at, (_, v) => stripes[Math.floor(v * 3) % 3 === 1 ? 1 : 0]!);
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

/** The second turn of a rope lies in the first one's shade. */
const i2 = (hex: number, dy: number): number => (dy ? tone(hex, 0.12) : tone(hex, -0.12));

// --- The swing ------------------------------------------------------------------------------------

export const SWING_LOOKS = 3;
const PLAY_PAINT = [0x8fb8d9, 0xe0707a, 0xf0ca55] as const;

/** Bare trodden earth, ragged at its edge, with grass standing round it. */
function trodden(s: ShapeBuilder, x: number, z: number, rx: number, rz: number, rnd: () => number): void {
  const n = 10;
  const earth = 0xa8855c;
  const rim = Array.from({ length: n }, (_, i): V3 => {
    const a = (i / n) * TAU;
    const k = 0.8 + rnd() * 0.34;
    return [x + Math.cos(a) * rx * k, 0.0015, z + Math.sin(a) * rz * k];
  });
  s.surface(SURFACE.dirt);
  for (let i = 0; i < n; i++)
    s.triN(rim[i]!, rim[(i + 1) % n]!, [x, 0.0055, z], [0, 1, 0], i % 3 ? earth : tone(earth, 0.1));
  s.surface(SURFACE.plain);
  s.nearOnly(() => {
    for (let i = 0; i < n; i++) {
      const p = rim[i]!;
      const a = Math.atan2(p[2] - z, p[0] - x);
      s.grassBlade(p[0], p[2], 0.022 + rnd() * 0.026, 0.008, 0.012, a, 0x6f9a48, 0xa8c86a, 1);
    }
  });
}

/** Rope turned round a pole that runs along x, from x0 to x1. */
function lashing(
  s: ShapeBuilder,
  x0: number,
  x1: number,
  y: number,
  z: number,
  r: number,
  hex: number,
): void {
  const n = 3;
  for (let i = 0; i < n; i++) {
    const [a, b] = [x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 0.86)) / n];
    rod(
      s,
      [
        [a, y, z],
        [b, y, z],
      ],
      r,
      i % 2 ? tone(hex, -0.12) : hex,
      { sides: 6 },
    );
  }
}

export const swing: Kit = {
  id: 'swing',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 173);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const look = lookOf(opts, SWING_LOOKS);
    // Poles lashed at the top and a crossbar worn by the ropes: a painted plank to stand or sit on, and
    // the grass gone under it. Every frame leans its own hair.
    const paint = PLAY_PAINT[look]!;
    const bark = vary([0xa98a66, 0xc4a27c, 0x96785c][look]!, rnd, 0.5);
    const Y = 0.622;
    const rope = 0xd3b987;
    trodden(s, 0, 0, 0.17, 0.1, rnd);
    s.levels(
      () => {
        s.surface(SURFACE.timber);
        for (const x of [-0.268, 0.268])
          for (const z of [-1, 1]) {
            const c = vary(bark, rnd, 0.8);
            const slip = (rnd() - 0.5) * 0.016;
            const [foot, top]: [V3, V3] = [
              [x + Math.sign(x) * 0.026 + slip, 0.004, z * 0.158],
              [x, Y + 0.062, z * -0.016],
            ];
            rod(s, [foot, along(foot, top, 0.5 + rnd() * 0.1), top], 0.0185, c, {
              sides: 6,
              taper: 0.78,
              tip: tone(c, 0.12),
            });
            const e = unit([top[0] - foot[0], top[1] - foot[1], top[2] - foot[2]]);
            rod(s, [off(top, e, -0.001), off(top, e, 0.0012)], 0.0145, endGrain(c), { sides: 6, caps: true });
          }
        for (const x of [-0.272, 0.272]) {
          bar(s, [x, 0.2, -0.104], [x, 0.21, 0.104], tone(bark, 0.05), {
            w: 0.02,
            h: 0.024,
            edges: 'all',
            open: 'ab',
          });
          // Stones set at the feet, so it stays where it was put.
          s.surface(SURFACE.plain);
          cobble(s, x * 1.1, 0.176, 0.024, 0.024, 0xb9b0a2, rnd);
          cobble(s, x * 1.12, -0.172, 0.02, 0.02, 0xc4bbab, rnd);
          s.surface(SURFACE.timber);
        }
        rod(
          s,
          [
            [-0.335, Y + 0.004, 0],
            [0, Y - 0.004, 0],
            [0.335, Y + 0.002, 0],
          ],
          0.0205,
          tone(bark, -0.08),
          { sides: 7, caps: true, taper: 0.9 },
        );
        for (const x of [-0.336, 0.336])
          rod(
            s,
            [
              [x, Y + 0.003, 0],
              [x + Math.sign(x) * 0.0015, Y + 0.003, 0],
            ],
            0.0165,
            endGrain(bark),
            { sides: 7, caps: true },
          );
        s.surface(SURFACE.plain);
        for (const x of [-0.268, 0.268]) lashing(s, x - 0.024, x + 0.024, Y + 0.004, 0, 0.0265, rope);
        // The ropes, a loop round the bar and a knot under the seat, one a hair longer than the other.
        for (const [x, y] of [
          [-0.092, 0.148],
          [0.092, 0.154],
        ] as const) {
          lashing(s, x * 1.06 - 0.011, x * 1.06 + 0.011, Y, 0, 0.0245, tone(rope, 0.1));
          rod(
            s,
            [
              [x * 1.06, Y - 0.018, 0],
              [x * 1.02, 0.4, 0.002],
              [x, y - 0.014, 0.006],
            ],
            0.0044,
            rope,
            { sides: 4 },
          );
          lathe(
            s,
            [
              [0.003, y - 0.034, tone(rope, -0.2)],
              [0.0095, y - 0.022, rope],
              [0.004, y - 0.011, tone(rope, 0.2)],
            ],
            6,
            { x, z: 0.006 },
          );
        }
        s.surface(SURFACE.paintedWood);
        bar(s, [-0.122, 0.15, 0.006], [0.122, 0.157, 0.006], paint, {
          w: 0.076,
          h: 0.016,
          wear: 0.5,
          edges: 'all',
          end: tone(paint, 0.4),
        });
        // The paint gone where everybody sits.
        s.surface(SURFACE.woodGrain);
        s.quad(
          [-0.052, 0.1599, -0.022],
          [0.056, 0.1631, -0.02],
          [0.046, 0.1629, 0.029],
          [-0.058, 0.1597, 0.027],
          mixHex(paint, 0xd9b98c, 0.62),
          [0, 1, 0],
        );
        s.surface(SURFACE.plain);
        const at = (x: number, z: number, k: number): void => {
          for (let i = 0; i < 3; i++) {
            const a = rnd() * TAU;
            const [px, pz] = [x + Math.cos(a) * 0.022, z + Math.sin(a) * 0.022];
            const y = 0.03 + rnd() * 0.02;
            s.grassBlade(px, pz, y, 0.0045, 0.004, a, 0x5f8a48, 0x7fa85a, 1);
            s.surface(SURFACE.flowers);
            s.bloom(
              px,
              y,
              pz,
              0.0125,
              0.009,
              [palette.white, palette.flowerB, palette.flowerA][(i + k) % 3]!,
            );
            s.surface(SURFACE.plain);
          }
        };
        at(-0.3, 0.125, 0);
        at(0.31, -0.13, look);
      },
      () => {
        for (const x of [-0.28, 0.28])
          for (const z of [-1, 1]) {
            const [a, b]: [V3, V3] = [
              [x, 0, z * 0.158],
              [x, Y + 0.05, 0],
            ];
            for (const [u, n] of [
              [
                [0.02, 0, 0],
                [0, 0, z],
              ],
              [
                [0, 0, 0.02],
                [Math.sign(x), 0, 0],
              ],
            ] as const) {
              const m = (p: V3, k: number): V3 => [p[0] + u[0] * k, p[1], p[2] + u[2] * k];
              s.quad(m(a, -1), m(a, 1), m(b, 1), m(b, -1), bark, n as unknown as V3);
            }
          }
        farBox(s, -0.33, Y - 0.016, -0.018, 0.33, Y + 0.02, 0.018, tone(bark, -0.08), 'b');
        for (const x of [-0.094, 0.094]) {
          s.quad(
            [x - 0.004, 0.15, 0],
            [x + 0.004, 0.15, 0],
            [x + 0.004, Y, 0],
            [x - 0.004, Y, 0],
            rope,
            [0, 0, 1],
          );
          s.quad(
            [x - 0.004, 0.15, 0],
            [x + 0.004, 0.15, 0],
            [x + 0.004, Y, 0],
            [x - 0.004, Y, 0],
            rope,
            [0, 0, -1],
          );
        }
        farBox(s, -0.122, 0.142, -0.034, 0.122, 0.162, 0.042, paint, 'b');
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The see-saw ----------------------------------------------------------------------------------

export const SEESAW_LOOKS = 4;

export const seeSaw: Kit = {
  id: 'see-saw',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 167);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const look = lookOf(opts, SEESAW_LOOKS);
    // A long plank over a half barrel of a log between two painted cheeks, down at whichever end somebody
    // got off last; a seat and a handle at each end, and a straw bag to come down on.
    const down = look % 2 ? 1 : -1;
    const paint = PLAY_PAINT[(look >> 1) + (look % 2)]!;
    const wood = vary(palette.wood, rnd, 0.5);
    const PIVOT = 0.116;
    /** A point `u` along the plank (below 0 toward the low end), `h` over its middle line, at `z`. */
    const slope = 0.235;
    const P: Frame = (u, h, z) => [-down * (u - h * slope), PIVOT + 0.01 + u * slope + h, z];
    s.surface(SURFACE.plain);
    trodden(s, down * 0.325, 0, 0.075, 0.08, rnd);
    trodden(s, down * -0.33, 0, 0.055, 0.065, rnd);
    s.levels(
      () => {
        s.surface(SURFACE.paintedWood);
        for (const z of [-0.058, 0.058])
          cut(
            s,
            [
              [-0.07, 0],
              [0.07, 0],
              [0.052, 0.016],
              [0.03, 0.12],
              [0.016, 0.14],
              [-0.016, 0.14],
              [-0.03, 0.12],
              [-0.052, 0.016],
            ],
            [0, 0, z],
            [1, 0, 0],
            [0, 1, 0],
            0.018,
            paint,
            { edge: tone(paint, 0.4) },
          );
        s.surface(SURFACE.timber);
        rod(
          s,
          [
            [0, PIVOT - 0.036, -0.052],
            [0, PIVOT - 0.036, 0.052],
          ],
          0.034,
          tone(palette.darkWood, 0.08),
          { sides: 8 },
        );
        s.surface(SURFACE.wroughtIron);
        rod(
          s,
          [
            [0, 0.112, -0.077],
            [0, 0.112, 0.077],
          ],
          0.0085,
          palette.metal,
          { sides: 6, caps: true },
        );
        s.surface(SURFACE.woodGrain);
        bar(s, P(-0.36, 0, 0), P(0.36, 0, 0), wood, {
          w: 0.072,
          h: 0.018,
          wear: 0.42,
          edges: 'all',
          end: endGrain(wood),
          bow: -0.004,
        });
        s.surface(SURFACE.paintedWood);
        for (const k of [-1, 1]) {
          // A painted seat with round corners, its handle in front of it, and a band toward the middle.
          const c = P(k * 0.312, 0.0135, 0);
          const [u, v] = [unit([-down, slope, 0]), unit([down * slope, 1, 0])];
          cut(
            s,
            [
              [-0.044, -0.03],
              [-0.03, -0.044],
              [0.03, -0.044],
              [0.044, -0.03],
              [0.044, 0.03],
              [0.03, 0.044],
              [-0.03, 0.044],
              [-0.044, 0.03],
            ],
            c,
            u,
            [0, 0, 1],
            0.012,
            paint,
            { edge: tone(paint, 0.42) },
          );
          const band = P(k * 0.16, 0.0096, 0);
          s.quad(
            off(off(band, u, -0.018), [0, 0, 1], -0.0355),
            off(off(band, u, 0.018), [0, 0, 1], -0.0355),
            off(off(band, u, 0.018), [0, 0, 1], 0.0355),
            off(off(band, u, -0.018), [0, 0, 1], 0.0355),
            paint,
            v,
          );
          s.surface(SURFACE.wroughtIron);
          const h = P(k * 0.243, 0.008, 0);
          const up = (y: number, z: number): V3 => [h[0] + v[0] * y, h[1] + v[1] * y, z];
          rod(
            s,
            [
              up(0, -0.026),
              up(0.066, -0.028),
              up(0.084, -0.016),
              up(0.084, 0.016),
              up(0.066, 0.028),
              up(0, 0.026),
            ],
            0.0048,
            0x6a6f78,
            { sides: 4 },
          );
          s.surface(SURFACE.paintedWood);
          rod(s, [up(0.084, -0.017), up(0.084, 0.017)], 0.0082, tone(paint, 0.2), { sides: 6, caps: true });
        }
        // The straw bag under the end that is down.
        s.surface(SURFACE.cloth);
        const bag = 0xd8bd8a;
        loft(
          s,
          [
            [[down * 0.325, 0.013, -0.07], 0.02, 0.008],
            [[down * 0.325, 0.017, -0.045], 0.048, 0.017],
            [[down * 0.325, 0.018, 0], 0.052, 0.018],
            [[down * 0.325, 0.017, 0.045], 0.048, 0.017],
            [[down * 0.325, 0.013, 0.07], 0.02, 0.008],
          ],
          7,
          (_, up) => (up > 0 ? bag : tone(bag, -0.2)),
        );
      },
      () => {
        s.surface(SURFACE.paintedWood);
        for (const z of [-1, 1])
          s.quad(
            [-0.064, 0, z * 0.066],
            [0.064, 0, z * 0.066],
            [0.02, 0.14, z * 0.066],
            [-0.02, 0.14, z * 0.066],
            paint,
            [0, 0, z],
          );
        for (const x of [-1, 1])
          s.quad(
            [x * 0.064, 0, -0.066],
            [x * 0.064, 0, 0.066],
            [x * 0.02, 0.14, 0.066],
            [x * 0.02, 0.14, -0.066],
            tone(paint, -0.1),
            [x, 0.3, 0],
          );
        const [a, b, c, d] = [
          P(-0.36, 0.009, -0.036),
          P(0.36, 0.009, -0.036),
          P(0.36, 0.009, 0.036),
          P(-0.36, 0.009, 0.036),
        ];
        s.surface(SURFACE.woodGrain);
        s.quad(a, b, c, d, tone(wood, 0.1), [0, 1, 0]);
        const low = (p: V3): V3 => [p[0], p[1] - 0.018, p[2]];
        s.quad(a, b, low(b), low(a), wood, [0, 0, -1]);
        s.quad(d, c, low(c), low(d), wood, [0, 0, 1]);
        s.surface(SURFACE.paintedWood);
        for (const k of [-1, 1]) {
          const q = (u: number, z: number): V3 => P(k * u, 0.021, z);
          s.quad(q(0.268, -0.044), q(0.356, -0.044), q(0.356, 0.044), q(0.268, 0.044), paint, [0, 1, 0]);
          const h = (y: number, z: number): V3 => P(k * 0.243, y, z);
          for (const n of [-1, 1])
            s.quad(h(0.01, -0.026), h(0.01, 0.026), h(0.092, 0.026), h(0.092, -0.026), 0x6a6f78, [n, 0, 0]);
        }
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The swing seat -------------------------------------------------------------------------------

export const SWING_SEAT_LOOKS = 3;

export const swingSeat: Kit = {
  id: 'swing-seat',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 535);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const look = lookOf(opts, SWING_SEAT_LOOKS);
    // A seat for two on chains under a striped canopy with a scalloped edge: slats, a back of spindles
    // under a bowed rail, cushions, and a rug over the arm for when the sun goes in.
    const frame = vary([palette.plasterCream, 0x7f9f97, 0xf0e2c0][look]!, rnd, 0.15);
    const canvas = [palette.teal, palette.accentRed, palette.navy][look]!;
    const pale = palette.white;
    const wood = vary([palette.wood, 0xd1ab7c, palette.wood][look]!, rnd, 0.4);
    const EAVE = 0.585;
    const RIDGE = 0.69;
    /** The canopy: from the front eave (v 0) over the ridge to the back one, slack between its poles. */
    const cloth = (u: number, v: number): V3 => {
      const k = Math.abs(v * 2 - 1);
      const slack = 0.016 * Math.sin(Math.PI * k) + 0.008 * Math.sin(Math.PI * u) * (1 - k);
      return [-0.345 + u * 0.69, EAVE + (RIDGE - EAVE) * (1 - k) - slack, (v * 2 - 1) * 0.215];
    };
    s.levels(
      () => {
        s.surface(SURFACE.paintedWood);
        const post = { w: 0.026, h: 0.026, edges: 'all', wear: 0.34, open: 'b' } as const;
        for (const x of [-0.302, 0.302]) {
          for (const z of [-1, 1])
            bar(s, [x + Math.sign(x) * 0.012, 0.004, z * 0.185], [x, 0.672, z * 0.006], frame, {
              ...post,
              up: [0, 0, 1],
              taper: 0.86,
            });
          bar(s, [x + Math.sign(x) * 0.008, 0.075, -0.158], [x + Math.sign(x) * 0.008, 0.075, 0.158], frame, {
            w: 0.018,
            h: 0.024,
            open: 'ab',
            noBase: true,
          });
          // The two arms that hold the canopy's eaves out.
          for (const z of [-1, 1])
            rod(
              s,
              [
                [x, 0.52, z * 0.05],
                [x, 0.556, z * 0.14],
                [x, EAVE - 0.006, z * 0.212],
              ],
              0.0062,
              frame,
              { sides: 4 },
            );
        }
        for (const [y, z, r] of [
          [0.664, 0, 0.0145],
          [EAVE - 0.006, -0.212, 0.0068],
          [EAVE - 0.006, 0.212, 0.0068],
        ] as const)
          rod(
            s,
            [
              [-0.342, y, z],
              [0.342, y, z],
            ],
            r,
            tone(frame, -0.08),
            { sides: 5, caps: true },
          );
        s.surface(SURFACE.woodGrain);
        for (let i = 0; i < 4; i++) {
          const c = vary(wood, rnd, 0.8);
          bar(s, [-0.206, 0.191, -0.056 + i * 0.034], [0.206, 0.191, -0.056 + i * 0.034], c, {
            w: 0.028,
            h: 0.013,
            wear: 0.36,
            end: endGrain(c),
            bow: -0.002,
          });
        }
        const up: V3 = [0, 0.985, 0.17];
        const onBack = (x: number, y: number): V3 => [x, y, 0.058 + (y - 0.2) * 0.172];
        for (let i = 0; i < 9; i++) {
          const x = -0.172 + i * 0.043;
          rod(s, [onBack(x, 0.196), onBack(x, 0.326 + 0.016 * Math.cos((x / 0.2) * 1.4))], 0.0052, wood, {
            sides: 4,
          });
        }
        bar(s, onBack(-0.2, 0.332), onBack(0.2, 0.332), tone(wood, 0.06), {
          w: 0.018,
          h: 0.03,
          up,
          bow: 0.022,
          wear: 0.4,
          end: endGrain(wood),
        });
        for (const x of [-0.198, 0.198]) {
          bar(s, [x, 0.19, -0.07], [x, 0.19, 0.066], tone(wood, -0.16), { w: 0.018, h: 0.02, open: '' });
          rod(
            s,
            [
              [x, 0.196, -0.058],
              [x, 0.268, -0.062],
            ],
            0.0075,
            wood,
            { sides: 5 },
          );
          rod(
            s,
            [
              [x, 0.196, 0.058],
              [x, 0.334, 0.082],
            ],
            0.008,
            wood,
            { sides: 5 },
          );
          bar(s, [x, 0.274, -0.082], [x, 0.278, 0.074], tone(wood, 0.08), {
            w: 0.026,
            h: 0.012,
            wear: 0.5,
            end: endGrain(wood),
          });
        }
        s.surface(SURFACE.wroughtIron);
        // Four chains, their links turned one across the next.
        for (const x of [-0.214, 0.214])
          for (const [a, b] of [
            [
              [x, 0.652, -0.004],
              [x, 0.276, -0.064],
            ],
            [
              [x, 0.652, 0.004],
              [x, 0.286, 0.07],
            ],
          ] as [V3, V3][]) {
            const n = 7;
            for (let i = 0; i < n; i++) {
              const [p, q] = [along(a, b, i / n), along(a, b, (i + 1.12) / n)];
              rod(s, [p, q], i % 2 ? 0.0042 : 0.0034, i % 2 ? 0x8d8f96 : 0x6f727a, { sides: 3 });
            }
          }
        s.surface(SURFACE.awning);
        sheet(s, 12, 8, cloth, (u) => (Math.floor(u * 12) % 2 ? pale : canvas));
        // The scallops along both eaves, one a stripe.
        for (const z of [-1, 1])
          for (let i = 0; i < 12; i++) {
            const [x0, x1] = [-0.345 + (i / 12) * 0.69, -0.345 + ((i + 1) / 12) * 0.69];
            const w = x1 - x0;
            const hex = i % 2 ? pale : canvas;
            const zz = z * 0.2155;
            const q: V3[] = [
              [x0, EAVE, zz],
              [x1, EAVE, zz],
              [x1, EAVE - 0.026, zz],
              [x0 + w * 0.72, EAVE - 0.043, zz],
              [x0 + w * 0.28, EAVE - 0.043, zz],
              [x0, EAVE - 0.026, zz],
            ];
            for (let k = 1; k < 5; k++) {
              s.tri(q[0]!, q[k]!, q[k + 1]!, hex, [0, 0.1, z]);
              s.tri(q[0]!, q[k]!, q[k + 1]!, tone(hex, -0.18), [0, 0, -z]);
            }
          }
        s.surface(SURFACE.cloth);
        // Two cushions that have been leaned on, and the rug over one arm.
        for (const [x, hex, tip] of [
          [-0.118, [0xe2b151, 0x8fb0b8, 0xd98f86][look]!, 0.12],
          [0.072, tone(canvas, 0.2), -0.1],
        ] as const) {
          const c: V3 = [x, 0.248, 0.046];
          loft(
            s,
            [
              [[c[0] - 0.045, c[1] - tip * 0.05, c[2]], 0.012, 0.034],
              [[c[0] - 0.024, c[1] - tip * 0.03, c[2] - 0.003], 0.021, 0.046],
              [[c[0] + 0.024, c[1] + tip * 0.03, c[2] - 0.003], 0.021, 0.046],
              [[c[0] + 0.045, c[1] + tip * 0.05, c[2]], 0.012, 0.034],
            ],
            7,
            () => hex,
          );
        }
        const rug = [0xd98f86, 0xe9d2a0, 0xe2b151][look]!;
        sheet(
          s,
          4,
          6,
          (u, v) => {
            const z = -0.052 + u * 0.082;
            const a = (v - 0.42) * 2;
            const y = 0.287 - Math.max(0, Math.abs(a) - 0.12) * 0.11;
            return [
              0.198 + Math.max(-1, Math.min(1, a * 3)) * 0.0195,
              y,
              z + Math.sin(u * 7 + v * 2) * 0.002,
            ];
          },
          (_, v) => (Math.floor(v * 6) % 2 ? rug : tone(rug, 0.4)),
        );
      },
      () => {
        s.surface(SURFACE.paintedWood);
        for (const x of [-0.302, 0.302])
          for (const z of [-1, 1])
            for (const n of [-1, 1])
              s.quad(
                [x, 0, z * 0.185 - 0.014],
                [x, 0, z * 0.185 + 0.014],
                [x, 0.66, 0.012],
                [x, 0.66, -0.012],
                frame,
                [n, 0, 0],
              );
        s.surface(SURFACE.woodGrain);
        farBox(s, -0.206, 0.178, -0.07, 0.206, 0.198, 0.07, wood);
        for (const n of [-1, 1])
          s.quad(
            [-0.2, 0.2, 0.06],
            [0.2, 0.2, 0.06],
            [0.2, 0.35, 0.086],
            [-0.2, 0.35, 0.086],
            tone(wood, 0.05),
            [0, 0, n],
          );
        s.surface(SURFACE.awning);
        for (let i = 0; i < 5; i++) {
          const [u0, u1] = [i / 5, (i + 1) / 5];
          const hex = i % 2 ? pale : canvas;
          const at = (u: number, k: number, y: number): V3 => [-0.345 + u * 0.69, y, k * 0.2155];
          for (const k of [-1, 1]) {
            s.quad(at(u0, k, EAVE), at(u1, k, EAVE), at(u1, 0, RIDGE), at(u0, 0, RIDGE), hex, [
              0,
              1,
              k * 0.45,
            ]);
            s.quad(at(u0, k, EAVE), at(u1, k, EAVE), at(u1, k, EAVE - 0.036), at(u0, k, EAVE - 0.036), hex, [
              0,
              0,
              k,
            ]);
          }
        }
        for (const k of [-1, 1])
          s.quad(
            [-0.345, EAVE, k * 0.2155],
            [0.345, EAVE, k * 0.2155],
            [0.345, RIDGE, 0],
            [-0.345, RIDGE, 0],
            tone(canvas, -0.2),
            [0, -1, 0],
          );
      },
    );
    s.surface(SURFACE.plain);
    // Grown to the villagers' scale (they sit and stand at it).
    s.scale(1.2);
    return s.stand().build();
  },
};

// --- A little straw roof --------------------------------------------------------------------------

/**
 * A small thatched roof, its ridge along x: bundles laid from the eaves up in three courses, cut thick at
 * the eaves, a roll along the ridge with its skirt cut in points and pegged with hazel.
 */
export function strawRoof(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  eave: number,
  ridge: number,
  hex: number,
  rnd: () => number,
): void {
  const zm = (z0 + z1) / 2;
  const d = (z1 - z0) / 2;
  const n = Math.max(6, Math.round((x1 - x0) / 0.058));
  const thick = 0.034;
  /** The slope, rounded over: 0 the eaves, 1 the ridge. */
  const rise = (t: number): number => eave + (ridge - eave) * (t + 0.17 * Math.sin(Math.PI * t));
  const drop = Array.from({ length: n + 1 }, () => rnd() * 0.011);
  s.surface(SURFACE.thatch);
  for (const k of [-1, 1]) {
    const at = (i: number, t: number, lift = 0): V3 => [
      x0 + ((x1 - x0) * i) / n,
      rise(t) + lift,
      zm + k * d * (1 - t),
    ];
    for (let i = 0; i < n; i++) {
      const straw = vary(hex, rnd, 1.1);
      // The cut ends: thick, rounded under, paler than what lies on them.
      const cutAt = (j: number, y: number, out: number): V3 => [
        x0 + ((x1 - x0) * j) / n,
        eave + y - drop[j]!,
        zm + k * (d + out),
      ];
      const ends = mixHex(straw, 0xf6e6b8, 0.42);
      s.quad(
        cutAt(i, -thick, -0.026),
        cutAt(i + 1, -thick, -0.026),
        cutAt(i + 1, -thick * 0.55, 0.004),
        cutAt(i, -thick * 0.55, 0.004),
        tone(ends, -0.18),
        [0, -0.5, k],
      );
      s.quad(
        cutAt(i, -thick * 0.55, 0.004),
        cutAt(i + 1, -thick * 0.55, 0.004),
        at(i + 1, 0, 0.004),
        at(i, 0, 0.004),
        ends,
        [0, 0.5, k],
      );
      for (const [c, [t0, t1]] of (
        [
          [0, 0.36],
          [0.36, 0.7],
          [0.7, 1],
        ] as const
      ).entries()) {
        const lift = c ? 0.009 : 0.004;
        const own = (i + c) % 2 ? tone(straw, 0.1) : tone(straw, -0.07);
        const nrm: V3 = [0, d, k * (ridge - eave) * (1.25 - c * 0.35)];
        s.quad(at(i, t0, lift), at(i + 1, t0, lift), at(i + 1, t1), at(i, t1), own, nrm);
        // The lip of the course above throws a line of shade on the one below.
        if (c)
          s.quad(
            at(i, t0, -0.001),
            at(i + 1, t0, -0.001),
            at(i + 1, t0, lift),
            at(i, t0, lift),
            tone(own, 0.3),
            [0, 0.2, k],
          );
      }
    }
    s.quad(
      [x0, eave - thick, zm + k * (d - 0.026)],
      [x1, eave - thick, zm + k * (d - 0.026)],
      [x1, ridge - 0.03, zm],
      [x0, ridge - 0.03, zm],
      tone(hex, -0.42),
      [0, -1, 0],
    );
  }
  // The gables: the thatch's own thickness, and the dark under it.
  for (const [x, sign] of [
    [x0, -1],
    [x1, 1],
  ] as const) {
    const steps = [0, 0.36, 0.7, 1];
    for (const k of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const [t0, t1] = [steps[i]!, steps[i + 1]!];
        const top = (t: number): V3 => [x, rise(t) + 0.004, zm + k * d * (1 - t)];
        const under = (t: number): V3 => [x, rise(t) - thick - 0.004, zm + k * (d - 0.026) * (1 - t)];
        s.quad(top(t0), top(t1), under(t1), under(t0), mixHex(hex, 0xf6e6b8, 0.34), [sign, 0.1, 0]);
      }
  }
  // The ridge.
  const roll = mixHex(hex, 0x9a7a48, 0.3);
  const cap = (a: number, r: number): readonly [number, number] => [
    ridge - 0.012 + Math.cos(a) * r,
    zm + Math.sin(a) * r,
  ];
  const m = Math.round(n * 0.75);
  for (let i = 0; i < m; i++) {
    const [xa, xb] = [
      x0 - 0.006 + ((x1 - x0 + 0.012) * i) / m,
      x0 - 0.006 + ((x1 - x0 + 0.012) * (i + 1)) / m,
    ];
    const own = i % 2 ? roll : tone(roll, 0.12);
    for (let j = 0; j < 4; j++) {
      const [a0, a1] = [-1.25 + j * 0.625, -1.25 + (j + 1) * 0.625];
      const [[ya, za], [yb, zb]] = [cap(a0, 0.032), cap(a1, 0.032)];
      s.quad([xa, ya, za], [xb, ya, za], [xb, yb, zb], [xa, yb, zb], own, [
        0,
        Math.cos((a0 + a1) / 2),
        Math.sin((a0 + a1) / 2),
      ]);
    }
    for (const k of [-1, 1]) {
      const [y, z] = cap(k * 1.25, 0.032);
      const t = 0.72;
      s.tri([xa, y, z], [xb, y, z], [(xa + xb) / 2, rise(t) + 0.014, zm + k * d * (1 - t) * 1.02], own, [
        0,
        0.8,
        k,
      ]);
    }
  }
  s.surface(SURFACE.woodGrain);
  for (const k of [-1, 1]) {
    const [y, z] = cap(k * 0.95, 0.0345);
    rod(
      s,
      [
        [x0, y, z],
        [x1, y, z],
      ],
      0.0028,
      0x8a6a44,
      { sides: 3 },
    );
  }
  s.surface(SURFACE.plain);
}

// --- The reading nook -----------------------------------------------------------------------------

const BINDINGS = [0xb9604f, 0x476f99, 0xd9a83f, 0x458a85, 0x7a8f4e, 0xd9a08f, 0x8a5f7a, 0xe6d5b0] as const;

/** A row of spines from z0 toward z1 on a shelf at height y, seen from both sides of an open case. */
function shelfOfBooks(
  s: ShapeBuilder,
  x0: number,
  x1: number,
  y: number,
  z0: number,
  z1: number,
  tall: number,
  rnd: () => number,
): void {
  let z = z0;
  let last = -1;
  while (z < z1 - 0.02) {
    const w = 0.017 + rnd() * 0.014;
    const h = tall * (0.74 + rnd() * 0.24);
    let c = Math.floor(rnd() * BINDINGS.length);
    if (c === last) c = (c + 3) % BINDINGS.length;
    last = c;
    const hex = BINDINGS[c]!;
    // Now and then one has slid down against the next.
    const lean = rnd() < 0.22 && z > z0 + 0.03 ? -0.012 : 0;
    const e = 0.004 * rnd();
    const P = (x: number, yy: number, zz: number): V3 => [x, y + yy * h, z + zz * w + lean * yy];
    const [a, b] = [x0 + e, x1 - e];
    s.quad(P(a, 1, 0), P(b, 1, 0), P(b, 1, 1), P(a, 1, 1), tone(palette.paper, -0.06), [0, 1, 0]);
    for (const [x, sign] of [
      [a, -1],
      [b, 1],
    ] as const) {
      s.quad(P(x, 0, 0), P(x, 0, 1), P(x, 1, 1), P(x, 1, 0), hex, [sign, 0, 0]);
      const gilt = mixHex(hex, 0xf2d98f, 0.62);
      const t = x + sign * 0.0006;
      s.quad(P(t, 0.68, 0.1), P(t, 0.68, 0.9), P(t, 0.8, 0.9), P(t, 0.8, 0.1), gilt, [sign, 0, 0]);
    }
    s.quad(P(a, 0, 0), P(b, 0, 0), P(b, 1, 0), P(a, 1, 0), tone(hex, -0.14), [0, 0, -1]);
    s.quad(P(a, 0, 1), P(b, 0, 1), P(b, 1, 1), P(a, 1, 1), tone(hex, -0.14), [0, 0, 1]);
    z += w + 0.0015 + Math.max(0, -lean);
  }
}

export const readingNook: Kit = {
  id: 'reading-nook',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 527);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A settle under a little straw roof on four crooked posts, a case of books for its end wall that is
    // open to both sides, a lantern over it all, and the book somebody will be back for.
    const wood = vary(palette.wood, rnd, 0.3);
    const post = palette.darkWood;
    const straw = vary(palette.roofThatch, rnd, 0.25);
    s.levels(
      () => {
        s.surface(SURFACE.plain);
        for (const x of [-0.27, 0.27])
          for (const z of [-0.15, 0.15]) cobble(s, x, z, 0.036, 0.024, 0xc4bbab, rnd);
        s.surface(SURFACE.timber);
        for (const x of [-0.27, 0.27])
          for (const z of [-0.15, 0.15]) {
            const c = vary(post, rnd, 0.9);
            const bend = (rnd() - 0.5) * 0.02;
            rod(
              s,
              [
                [x * 1.02, 0.01, z],
                [x + bend, 0.24, z + bend * 0.6],
                [x, 0.532, z * 0.98],
              ],
              0.0175,
              c,
              { sides: 6, taper: 0.86 },
            );
            // Braces grown to the bend.
            rod(
              s,
              [
                [x, 0.4, z * 0.98],
                [x * 0.88, 0.482, z * 0.98],
                [x * 0.72, 0.526, z * 0.98],
              ],
              0.0088,
              tone(c, 0.08),
              { sides: 4 },
            );
          }
        for (const z of [-0.15, 0.15])
          bar(s, [-0.315, 0.532, z], [0.315, 0.532, z], post, {
            w: 0.026,
            h: 0.026,
            edges: 'all',
            end: endGrain(post),
          });
        for (const x of [-0.27, 0.27])
          bar(s, [x, 0.552, -0.19], [x, 0.552, 0.19], post, {
            w: 0.024,
            h: 0.022,
            edges: 'all',
            end: endGrain(post),
          });
        strawRoof(s, -0.345, -0.222, 0.345, 0.222, 0.548, 0.7, straw, rnd);
        // The settle: a boarded back between shaped ends, a seat over a drawer, two cushions.
        s.surface(SURFACE.woodGrain);
        for (const x of [-0.228, 0.116])
          cut(
            s,
            [
              [-0.028, 0],
              [0.14, 0],
              [0.156, 0.31],
              [0.138, 0.336],
              [0.112, 0.318],
              [0.098, 0.2],
              [0.02, 0.188],
              [-0.018, 0.206],
              [-0.036, 0.186],
              [-0.024, 0.13],
            ],
            [x, 0.002, 0],
            [0, 0, 1],
            [0, 1, 0],
            0.02,
            tone(wood, -0.08),
            { edge: tone(wood, 0.32) },
          );
        bar(s, [-0.22, 0.118, 0.046], [0.108, 0.118, 0.046], wood, {
          w: 0.14,
          h: 0.018,
          wear: 0.4,
          open: 'ab',
        });
        s.quad(
          [-0.218, 0.012, -0.012],
          [0.106, 0.012, -0.012],
          [0.106, 0.108, -0.012],
          [-0.218, 0.108, -0.012],
          tone(wood, -0.1),
          [0, 0, -1],
        );
        s.quad(
          [-0.13, 0.034, -0.0135],
          [0.02, 0.034, -0.0135],
          [0.02, 0.09, -0.0135],
          [-0.13, 0.09, -0.0135],
          tone(wood, 0.16),
          [0, 0, -1],
        );
        for (let i = 0; i < 6; i++) {
          const x = -0.217 + i * 0.0542;
          bar(s, [x + 0.026, 0.126, 0.124], [x + 0.026, 0.302 + (i % 2) * 0.006, 0.142], vary(wood, rnd, 1), {
            w: 0.052,
            h: 0.011,
            up: [0, 0.1, -1],
            soft: 0.2,
          });
        }
        bar(s, [-0.226, 0.316, 0.143], [0.114, 0.316, 0.143], tone(wood, 0.1), {
          w: 0.03,
          h: 0.016,
          wear: 0.5,
          open: 'ab',
          bow: 0.005,
        });
        s.surface(SURFACE.cloth);
        const teal = vary(palette.teal, rnd, 0.2);
        for (const x of [-0.136, 0.024]) {
          const c = x < 0 ? teal : tone(teal, 0.12);
          block(s, [x, 0.143, 0.04], [0.077, 0.0155, 0.062], c, rnd, {
            soft: 0.013,
            wear: 0.24,
            rough: 0.0015,
            turn: x * 0.1,
          });
          for (const dx of [-0.032, 0.032])
            lathe(
              s,
              [
                [0.0055, 0.158, tone(c, 0.4)],
                [0, 0.1605, tone(c, 0.4)],
              ],
              4,
              { x: x + dx, z: 0.04 },
            );
        }
        loft(
          s,
          [
            [[-0.215, 0.196, 0.07], 0.012, 0.03],
            [[-0.196, 0.2, 0.084], 0.024, 0.045],
            [[-0.156, 0.206, 0.094], 0.024, 0.046],
            [[-0.132, 0.206, 0.09], 0.012, 0.032],
          ],
          7,
          () => palette.mustard,
        );
        // The case.
        s.surface(SURFACE.woodGrain);
        const oak = tone(post, 0.06);
        for (const z of [-0.144, 0.144])
          bar(s, [0.21, 0, z], [0.21, 0.376, z], oak, {
            w: 0.092,
            h: 0.014,
            up: [0, 0, 1],
            edges: 'all',
            open: 'a',
          });
        for (const y of [0.026, 0.186, 0.362])
          bar(s, [0.21, y, -0.138], [0.21, y, 0.138], tone(oak, y > 0.3 ? 0.12 : -0.05), {
            w: y > 0.3 ? 0.1 : 0.086,
            h: 0.014,
            open: 'ab',
            wear: 0.4,
          });
        s.surface(SURFACE.plain);
        shelfOfBooks(s, 0.172, 0.248, 0.033, -0.134, 0.136, 0.136, rnd);
        shelfOfBooks(s, 0.172, 0.248, 0.193, -0.134, 0.07, 0.146, rnd);
        // What is left of the upper shelf: two lying flat with a jar on them; a globe on top.
        book(s, [0.21, 0.193, 0.104], 0.056, 0.05, 0.017, 1.5, BINDINGS[1]);
        book(s, [0.208, 0.21, 0.102], 0.052, 0.046, 0.015, 1.72, BINDINGS[2]);
        posyJar(s, 0.21, 0.225, 0.104, 0xc7805f, [palette.flowerB, palette.white], rnd);
        const sea = 0x86b4c4;
        lathe(
          s,
          [
            [0.018, 0.369, tone(oak, -0.2)],
            [0.006, 0.376, oak],
            [0.006, 0.386, palette.metal],
          ],
          6,
          { x: 0.21, z: -0.07 },
        );
        lathe(
          s,
          [
            [0.012, 0.386, sea],
            [0.03, 0.402, sea],
            [0.034, 0.42, 0xa9bf7a],
            [0.027, 0.439, sea],
            [0.01, 0.452, palette.white],
            [0, 0.454, palette.white],
          ],
          8,
          { x: 0.21, z: -0.07 },
        );
        openBook(s, [-0.02, 0.1595, 0.034], 0.1, 0.066, 0.28, BINDINGS[0]);
        // Books by the seat that never made it back to the shelf, a cup on them.
        for (let i = 0; i < 4; i++)
          book(
            s,
            [-0.012 + (rnd() - 0.5) * 0.01, 0.004 + i * 0.019, -0.112],
            0.07 - i * 0.004,
            0.052,
            0.018,
            0.2 + (rnd() - 0.5) * 0.7,
            BINDINGS[(i * 3 + 2) % BINDINGS.length]!,
          );
        cup(s, -0.012, 0.081, -0.112, palette.white, 0.8);
        rod(
          s,
          [
            [-0.05, 0.66, 0],
            [-0.05, 0.512, 0],
          ],
          0.0022,
          palette.ink,
          { sides: 3 },
        );
        smallLantern(s, flameBox(-0.074, 0.436, -0.024, -0.026, 0.492, 0.024), 0x4a4650, true);
      },
      () => {
        s.surface(SURFACE.timber);
        for (const x of [-0.27, 0.27])
          for (const z of [-0.15, 0.15])
            farBox(s, x - 0.016, 0, z - 0.016, x + 0.016, 0.54, z + 0.016, post, 'b t');
        s.surface(SURFACE.thatch);
        s.gable(-0.345, -0.222, 0.345, 0.222, 0.526, 0.72, straw, true);
        s.surface(SURFACE.woodGrain);
        farBox(s, -0.228, 0, -0.012, 0.116, 0.112, 0.12, tone(wood, -0.08));
        farBox(s, -0.228, 0.112, 0.112, 0.116, 0.325, 0.145, wood);
        s.surface(SURFACE.cloth);
        s.quad(
          [-0.21, 0.158, -0.02],
          [0.1, 0.158, -0.02],
          [0.1, 0.158, 0.1],
          [-0.21, 0.158, 0.1],
          palette.teal,
          [0, 1, 0],
        );
        s.surface(SURFACE.woodGrain);
        farBox(s, 0.166, 0, -0.148, 0.254, 0.37, 0.148, tone(post, 0.06));
        s.surface(SURFACE.plain);
        for (const n of [-1, 1])
          for (const [y, h] of [
            [0.034, 0.118],
            [0.194, 0.126],
          ] as const) {
            const x = 0.21 + n * 0.0455;
            for (let i = 0; i < 3; i++)
              s.quad(
                [x, y, -0.134 + i * 0.09],
                [x, y, -0.05 + i * 0.09],
                [x, y + h, -0.05 + i * 0.09],
                [x, y + h, -0.134 + i * 0.09],
                BINDINGS[(i * 2 + (y > 0.1 ? 1 : 0)) % 8]!,
                [n, 0, 0],
              );
          }
      },
    );
    s.surface(SURFACE.plain);
    // Grown to the villagers' scale (they sit and stand at it).
    s.scale(1.2);
    return s.stand().build();
  },
};

// --- The miller's bench ---------------------------------------------------------------------------

export const millstoneBench: Kit = {
  id: 'millstone-bench',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 31);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // An old stone off the mill stood on its edge for a back, its furrows still in its face, wedged into a
    // bed of cobbles; in front of it a thick plank on two blocks. A sack of the last grist leans on the end.
    const grit = 0xcfc4b0;
    const R = 0.205;
    const [cy, z0, z1] = [0.228, 0.094, 0.15];
    const lean = 0.1;
    const wood = vary(palette.wood, rnd, 0.6);
    /** A point of the stone: from its eye, `x` and `y` across its face, `z` back into it. */
    const F: Frame = (x, y, v) => [x, cy + y - v * lean, z0 + v + y * lean];
    s.levels(
      () => {
        const n = 20;
        const rim = (a: number, r: number, v: number): V3 => F(Math.cos(a) * r, Math.sin(a) * r, v);
        const thick = z1 - z0;
        s.surface(SURFACE.plain);
        const chip = Array.from({ length: n }, () => 0.985 + rnd() * 0.02);
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
          const m = (a + b) / 2;
          const out: V3 = [Math.cos(m), Math.sin(m), 0];
          const [ra, rb] = [R * chip[i]!, R * chip[j]!];
          const e = 0.009;
          const own = tone(grit, i % 3 ? 0 : -0.08);
          s.quad(rim(a, ra, e), rim(b, rb, e), rim(b, rb, thick - e), rim(a, ra, thick - e), own, out);
          for (const [v, w, sz] of [
            [e, 0, -1],
            [thick - e, thick, 1],
          ] as const) {
            s.quad(rim(a, ra, v), rim(b, rb, v), rim(b, rb - e, w), rim(a, ra - e, w), tone(grit, 0.3), [
              out[0],
              out[1],
              sz,
            ]);
            s.quad(
              rim(a, ra - e, w),
              rim(b, rb - e, w),
              rim(b, 0.05, w),
              rim(a, 0.05, w),
              tone(grit, sz < 0 ? 0.08 : -0.04),
              [0, 0, sz],
            );
          }
          // The eye, cut right through.
          s.quad(
            rim(a, 0.05, 0),
            rim(b, 0.05, 0),
            rim(b, 0.05, thick),
            rim(a, 0.05, thick),
            tone(grit, -0.3),
            [-out[0], -out[1], 0],
          );
        }
        // The dressing: eight harps, a long furrow and two short ones that run into it.
        const furrow = (a0: number, r0: number, a1: number, r1: number): void => {
          const [p, q] = [rim(a0, r0, -0.0012), rim(a1, r1, -0.0012)];
          const f = unit([q[0] - p[0], q[1] - p[1], 0]);
          const w: V3 = [-f[1] * 0.0034, f[0] * 0.0034, 0];
          s.quad(off(p, w, -1), off(p, w, 1), off(q, w, 0.5), off(q, w, -0.5), tone(grit, -0.34), [0, 0, -1]);
        };
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU + 0.2;
          furrow(a, 0.056, a + 0.24, R - 0.012);
          furrow(a + 0.17, 0.112, a + 0.47, R - 0.012);
          furrow(a + 0.31, 0.15, a + 0.64, R - 0.012);
        }
        // An iron hoop shrunk round it, and what it stands wedged in.
        s.surface(SURFACE.wroughtIron);
        for (let i = 0; i < n; i++) {
          const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
          const m = (a + b) / 2;
          s.quad(
            rim(a, R * 1.012, 0.022),
            rim(b, R * 1.012, 0.022),
            rim(b, R * 1.012, 0.035),
            rim(a, R * 1.012, 0.035),
            0x7b6a62,
            [Math.cos(m), Math.sin(m), 0],
          );
        }
        s.surface(SURFACE.plain);
        for (const [x, z, r, h] of [
          [-0.108, 0.112, 0.042, 0.062],
          [0.112, 0.116, 0.04, 0.058],
          [-0.062, 0.172, 0.036, 0.04],
          [0.055, 0.176, 0.038, 0.044],
          [0.0, 0.18, 0.03, 0.03],
          [-0.165, 0.138, 0.026, 0.026],
          [0.166, 0.142, 0.024, 0.026],
        ] as const)
          cobble(s, x, z, r, h, vary(0xbcb2a2, rnd, 0.9), rnd);
        for (const x of [-0.165, 0.165])
          block(s, [x, 0.062, 0.018], [0.036, 0.062, 0.056], vary(0xc4b8a4, rnd, 0.8), rnd, {
            soft: 0.013,
            rough: 0.005,
            turn: x * 0.3,
            batter: 0.94,
          });
        s.surface(SURFACE.woodGrain);
        bar(s, [-0.244, 0.142, 0.014], [0.244, 0.142, 0.014], wood, {
          w: 0.122,
          h: 0.036,
          wear: 0.4,
          edges: 'all',
          soft: 0.36,
          end: endGrain(wood),
          bow: -0.003,
        });
        // The split at one end, and the butterfly let in to stop it.
        s.quad(
          [0.244 - 0.075, 0.1604, 0.02],
          [0.2435, 0.1604, 0.017],
          [0.2435, 0.1604, 0.0225],
          [0.244 - 0.075, 0.1604, 0.0212],
          tone(wood, -0.5),
          [0, 1, 0],
        );
        for (const k of [-1, 1])
          s.tri(
            [0.196, 0.1608, 0.0205],
            [0.196 + k * 0.012, 0.1608, 0.011],
            [0.196 + k * 0.012, 0.1608, 0.03],
            tone(palette.darkWood, -0.1),
            [0, 1, 0],
          );
        // The sack, slumped, its neck tied.
        s.surface(SURFACE.cloth);
        const flax = 0xe0cfa6;
        lathe(
          s,
          [
            [0.034, 0, tone(flax, -0.25)],
            [0.052, 0.022, flax],
            [0.05, 0.07, tone(flax, 0.08)],
            [0.036, 0.104, flax],
            [0.013, 0.119, tone(flax, -0.14)],
            [0.026, 0.138, tone(flax, 0.3)],
            [0.008, 0.131, tone(flax, -0.3)],
          ],
          9,
          { x: 0.302, z: 0.05, lean: [-0.1, 0.16] },
        );
        s.surface(SURFACE.plain);
        rod(
          s,
          Array.from({ length: 7 }, (_, i): V3 => [
            0.29 + Math.cos((i / 6) * TAU) * 0.0145,
            0.119,
            0.069 + Math.sin((i / 6) * TAU) * 0.0145,
          ]),
          0.0028,
          0x9a5a44,
          { sides: 3 },
        );
        // A sprig of oats left in the eye of the stone.
        for (let i = 0; i < 4; i++) {
          const top: V3 = [-0.03 + i * 0.02, cy + 0.072 - Math.abs(i - 1.5) * 0.008, 0.078];
          rod(s, [[0, cy - 0.03, 0.112], top], 0.0018, 0xc9a653, { sides: 3 });
          s.blob(top[0], top[1], top[2], 0.006, 0.014, 0.006, 0xe3c06a, 0);
        }
      },
      () => {
        const n = 8;
        s.surface(SURFACE.plain);
        const p = (i: number, v: number): V3 =>
          F(Math.cos((i / n) * TAU + 0.39) * R, Math.sin((i / n) * TAU + 0.39) * R, v);
        for (let i = 0; i < n; i++) {
          const m = ((i + 0.5) / n) * TAU + 0.39;
          s.quad(p(i, 0), p(i + 1, 0), p(i + 1, 0.056), p(i, 0.056), grit, [Math.cos(m), Math.sin(m), 0]);
          s.tri(F(0, 0, 0), p(i, 0), p(i + 1, 0), tone(grit, 0.04), [0, 0, -1]);
          s.tri(F(0, 0, 0.056), p(i, 0.056), p(i + 1, 0.056), tone(grit, -0.04), [0, 0, 1]);
        }
        const q = (x: number, y: number): V3 => F(x, y, -0.002);
        s.quad(
          q(-0.045, -0.045),
          q(0.045, -0.045),
          q(0.045, 0.045),
          q(-0.045, 0.045),
          tone(grit, -0.4),
          [0, 0, -1],
        );
        for (const x of [-0.165, 0.165])
          farBox(s, x - 0.036, 0, -0.038, x + 0.036, 0.124, 0.072, 0xc4b8a4, 'b t');
        s.surface(SURFACE.woodGrain);
        farBox(s, -0.244, 0.124, -0.047, 0.244, 0.16, 0.075, wood, '');
        s.surface(SURFACE.cloth);
        farCylinder(s, 0.302, 0.056, 0.05, 0.018, 0, 0.128, 0xe0cfa6, 5);
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The lookout's bench --------------------------------------------------------------------------

export const lookoutBench: Kit = {
  id: 'lookout-bench',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 71);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A half log on two stones with a rough back behind it (toward +z), and a brass glass on three legs
    // beside it, drawn out and pointed at the horizon.
    const wood = vary(palette.wood, rnd, 0.6);
    const brass = 0xc8963e;
    const eye: V3 = [0.262, 0.338, 0.036];
    const aim = unit([0.2, 0.17, -1]);
    s.levels(
      () => {
        s.surface(SURFACE.plain);
        for (const x of [-0.128, 0.122])
          block(s, [x, 0.045, 0.004], [0.032, 0.046, 0.05], vary(0xbfb5a4, rnd, 0.9), rnd, {
            soft: 0.014,
            rough: 0.006,
            turn: x,
            batter: 0.9,
          });
        // The half log: flat on top where it was split, bark below.
        const m = 7;
        const log = (x: number, j: number): V3 => {
          const a = Math.PI + (j / m) * Math.PI;
          const r = 0.064 + Math.sin(x * 23) * 0.002;
          return [x, 0.118 + Math.sin(a) * r * 0.62, 0.0 + Math.cos(a) * r];
        };
        const bark = 0x86684e;
        const ends = [-0.2, -0.06, 0.08, 0.2];
        s.surface(SURFACE.timber);
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < m; j++) {
            const a = Math.PI + ((j + 0.5) / m) * Math.PI;
            s.quad(
              log(ends[i]!, j),
              log(ends[i + 1]!, j),
              log(ends[i + 1]!, j + 1),
              log(ends[i]!, j + 1),
              (i + j) % 3 ? bark : tone(bark, 0.14),
              [0, Math.sin(a), Math.cos(a)],
            );
          }
        s.surface(SURFACE.woodGrain);
        for (const [x, sign] of [
          [-0.2, -1],
          [0.2, 1],
        ] as const)
          for (let j = 0; j < m; j++)
            s.tri([x, 0.112, 0], log(x, j), log(x, j + 1), endGrain(wood), [sign, 0, 0]);
        bar(s, [-0.2, 0.119, 0], [0.2, 0.119, 0], tone(wood, 0.1), {
          w: 0.124,
          h: 0.006,
          wear: 0.5,
          noBase: true,
        });
        // The back: two posts let into the log and a board split, not sawn.
        for (const x of [-0.13, 0.13])
          rod(
            s,
            [
              [x, 0.1, 0.05],
              [x * 1.04, 0.262, 0.082],
            ],
            0.0115,
            tone(wood, -0.14),
            { sides: 6, caps: true, taper: 0.86 },
          );
        cut(
          s,
          [
            [-0.196, -0.024],
            [-0.05, -0.029],
            [0.09, -0.024],
            [0.198, -0.027],
            [0.19, 0.02],
            [0.06, 0.029],
            [-0.08, 0.024],
            [-0.188, 0.03],
          ],
          [0, 0.214, 0.06],
          [1, 0, 0],
          unit([0, 1, 0.2]),
          0.015,
          wood,
          { edge: tone(wood, 0.36) },
        );
        // Three legs, a collar, and the glass in its three draws.
        const head: V3 = [eye[0], eye[1] - 0.032, eye[2]];
        for (const a of [0.5, 2.6, 4.7])
          rod(
            s,
            [head, [eye[0] + Math.cos(a) * 0.072, 0, eye[2] + Math.sin(a) * 0.072]],
            0.0088,
            tone(palette.darkWood, 0.06),
            { sides: 5, taper: 0.74 },
          );
        s.surface(SURFACE.zinc);
        lathe(
          s,
          [
            [0.015, head[1] - 0.012, tone(brass, -0.2)],
            [0.017, head[1] + 0.006, brass],
            [0.008, head[1] + 0.014, tone(brass, 0.3)],
            [0.008, eye[1] - 0.008, brass],
          ],
          6,
          { x: eye[0], z: eye[2] },
        );
        const P = (t: number): V3 => off(eye, aim, t);
        for (const [a, b, r, hex] of [
          [-0.105, -0.05, 0.0112, tone(brass, 0.12)],
          [-0.052, 0.012, 0.0142, brass],
          [0.01, 0.115, 0.0182, 0x7a4f3a],
          [0.108, 0.135, 0.0212, brass],
        ] as const) {
          rod(s, [P(a), P(b)], r, hex, { sides: 8 });
          rod(s, [P(b - 0.003), P(b + 0.004)], r * 1.16, tone(brass, 0.34), { sides: 8, caps: true });
        }
        rod(s, [P(-0.118), P(-0.104)], 0.0142, tone(brass, 0.2), { sides: 8, caps: true });
        rod(s, [P(0.1392), P(0.1398)], 0.0172, 0xbfe0ea, { sides: 8, caps: true });
        s.surface(SURFACE.plain);
      },
      () => {
        s.surface(SURFACE.timber);
        farBox(s, -0.2, 0.08, -0.062, 0.2, 0.121, 0.062, wood);
        for (const x of [-0.128, 0.122])
          farBox(s, x - 0.03, 0, -0.046, x + 0.03, 0.08, 0.05, 0xbfb5a4, 'b t');
        farBox(s, -0.194, 0.187, 0.052, 0.194, 0.242, 0.072, tone(wood, 0.05), '');
        farCylinder(s, eye[0], eye[2], 0.05, 0.01, 0, 0.31, palette.darkWood, 3, 0.4, false);
        s.surface(SURFACE.zinc);
        const [a, b] = [off(eye, aim, -0.11), off(eye, aim, 0.138)];
        rod(s, [a, b], 0.016, brass, { sides: 4, taper: 1.2, caps: true });
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};
