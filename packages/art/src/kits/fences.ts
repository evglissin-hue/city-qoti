// The fences a village has, and the railings a town has. A fence is told as a run (runLook.ts): the
// whole of it is one kind, pales round a garden, cleft rails along a pasture, a woven hurdle where there
// was hazel to cut, posts and a rope by the water; the post two pieces share is set by one of them; a
// corner has a stouter one; and where a run stops the rails stick out past the last post, as rails do.
// Posts were driven by hand and lean a hair. Every piece is a tile long, x -0.5 to 0.5.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { bar, block, curl, cut, hang, lathe, off, rod, tone, type Turn } from './handwork';
import { builds, readRunLook, RunEnd, type RunLook } from './runLook';
import type { Kit } from './types';

/** The kinds of fence, in the order a run's kind counts them. The last is the waterside's own. */
export const FENCES = ['pale', 'paintedPale', 'cleft', 'hurdle', 'rope'] as const;
export const FENCE_ROPE = 4;
/** How many kinds each kit that stands in runs has. */
export const RUN_KINDS_OF: ReadonlyMap<string, number> = new Map([
  ['fence', FENCES.length],
  ['iron-railing', 3],
  ['low-wall', 3],
]);

/** The posts of a piece: one in the middle, and one at each end it builds. A gate has its own. */
function posts(look: RunLook): { x: number; corner: boolean }[] {
  const out = [{ x: 0, corner: false }];
  for (const [end, x] of [
    [look.left, -0.5],
    [look.right, 0.5],
  ] as const)
    if (builds(end) && end !== RunEnd.gate)
      out.push({ x: end === RunEnd.stop ? x * 0.95 : x, corner: end === RunEnd.corner });
  return out;
}

/** How far the rails run at each end: past the last post in the open, short of a gate's. */
function railEnds(look: RunLook): [number, number] {
  const at = (e: RunEnd): number => (e === RunEnd.stop ? 0.5 : e === RunEnd.gate ? 0.468 : 0.5);
  return [-at(look.left), at(look.right)];
}

/** A hair's lean, x and z, in tiles a tile of height. */
const lean = (rnd: () => number, k = 0.07): readonly [number, number] => [
  (rnd() - 0.5) * k,
  (rnd() - 0.5) * k,
];

// --- Pales -------------------------------------------------------------------------------------------

const LIME = [0xf4ead3, 0xf0e8d8] as const;
const PAINTS = [0x9dbfae, 0x9fb9c8, 0xd9b8a0] as const;
/** Pales a tile: their pitch carries on over the joint. */
const PALES = 8;

/** How high the pales stand at x: they dip between one post and the next. */
const paleTop = (x: number): number => {
  const t = (Math.abs(x) % 0.5) / 0.5;
  return 0.256 - 0.034 * Math.sin(Math.PI * t);
};

/** One pale at x, `h` high and `w` half across, its head cut to a soft point, hanging `loose` radians off true. */
export function pale(s: ShapeBuilder, x: number, h: number, w: number, loose: number, c: number): void {
  const u: V3 = [Math.cos(loose), Math.sin(loose), 0];
  const v: V3 = [-Math.sin(loose), Math.cos(loose), 0];
  cut(
    s,
    [
      [-w, 0],
      [w, 0],
      [w, h - 0.034],
      [w * 0.62, h - 0.012],
      [0, h],
      [-w * 0.62, h - 0.012],
      [-w, h - 0.034],
    ],
    [x, 0.014, 0.0085],
    u,
    v,
    0.011,
    c,
    { edge: tone(c, 0.2), back: tone(c, -0.1) },
  );
}

function paleFence(s: ShapeBuilder, look: RunLook, painted: boolean, rnd: () => number): void {
  const [x0, x1] = railEnds(look);
  const coat = painted ? PAINTS[look.hand % PAINTS.length]! : LIME[0];
  // A run is one tin of paint, whoever's hand each tile is from.
  const paint = painted ? PAINTS[0]! : coat;
  const wood = tone(palette.timber, 0.14);
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      for (const [y, z] of [
        [0.078, -0.007],
        [0.19, -0.006],
      ] as const) {
        const c = vary(palette.wood, rnd, 0.9);
        bar(s, [x0, y, z], [x1, y + (rnd() - 0.5) * 0.004, z], c, {
          w: 0.018,
          h: 0.028,
          wear: 0.28,
          end: tone(c, 0.3),
        });
      }
      for (const { x, corner } of posts(look)) {
        const k = corner ? 1.25 : 1;
        const [lx, lz] = lean(rnd);
        const h = 0.268 * (corner ? 1.05 : 1);
        const at = (y: number): V3 => [x + lx * y, y, -0.03 * k + lz * y];
        bar(s, at(0), at(h), wood, {
          w: 0.05 * k,
          h: 0.046 * k,
          up: [0, 0, 1],
          edges: 'all',
          open: 'ab',
          wear: 0.24,
        });
        const cap = at(h);
        lathe(
          s,
          (
            [
              [0.031, h - 0.004, tone(wood, -0.2)],
              [0.036, h + 0.004, tone(wood, 0.26)],
              [0.034, h + 0.012, tone(wood, 0.1)],
              [0, h + 0.04, tone(wood, 0.2)],
            ] as Turn[]
          ).map(([r, y, c]): Turn => [r * k * Math.SQRT2 * 0.82, y, c]),
          4,
          { x: cap[0], z: cap[2], turn: Math.PI / 4, flat: true },
        );
      }
      s.surface(SURFACE.paintedWood);
      const odd = look.hand ? Math.floor(rnd() * PALES) : -1;
      for (let i = 0; i < PALES; i++) {
        const x = -0.5 + (i + 0.5) / PALES;
        if (x < x0 + 0.01 || x > x1 - 0.01) continue;
        const h = paleTop(x) + (rnd() - 0.5) * 0.008;
        const w = 0.021 + rnd() * 0.002;
        // One in a while hangs from a single nail, or is a new one nobody has painted.
        const loose = i === odd && look.hand === 2 ? 0.09 : (rnd() - 0.5) * 0.02;
        const fresh = i === odd && look.hand === 1;
        const c = fresh ? 0xd8b98a : vary(paint, rnd, 0.6);
        pale(s, x, h, w, loose, c);
      }
    },
    () => {
      s.surface(SURFACE.woodGrain);
      for (const { x, corner } of posts(look)) {
        const k = corner ? 0.032 : 0.026;
        farBox(s, x - k, 0, -0.055, x + k, 0.285, -0.008, tone(wood, 0.05));
      }
      for (const y of [0.066, 0.178])
        for (const z of [-1, 1])
          s.quad(
            [x0, y, -0.012],
            [x1, y, -0.012],
            [x1, y + 0.026, -0.012],
            [x0, y + 0.026, -0.012],
            palette.wood,
            [0, 0, z],
          );
      s.surface(SURFACE.paintedWood);
      for (let i = 0; i < PALES; i++) {
        const x = -0.5 + (i + 0.5) / PALES;
        if (x < x0 + 0.01 || x > x1 - 0.01) continue;
        const h = paleTop(x) + 0.012;
        for (const z of [-1, 1]) {
          s.quad(
            [x - 0.024, 0.014, 0.008],
            [x + 0.024, 0.014, 0.008],
            [x + 0.024, h - 0.02, 0.008],
            [x - 0.024, h - 0.02, 0.008],
            paint,
            [0, 0, z],
          );
          s.tri([x - 0.024, h - 0.02, 0.008], [x + 0.024, h - 0.02, 0.008], [x, h, 0.008], paint, [0, 0, z]);
        }
      }
    },
  );
}

// --- Cleft rails -------------------------------------------------------------------------------------

/** A rail split out of a log: three-sided or four, thick in the middle, shaved thin at its ends. */
function cleft(s: ShapeBuilder, a: V3, b: V3, r: number, hex: number, rnd: () => number): void {
  const turn = rnd() * 6;
  const bow = (rnd() - 0.5) * 0.016;
  const side = (rnd() - 0.5) * 0.01;
  const ks = [0.5, 1, 0.94, 0.52];
  const ts = [0, 0.22, 0.8, 1];
  const sides = 5;
  const shape = Array.from({ length: sides }, () => 0.78 + rnd() * 0.44);
  const at = (i: number, j: number): V3 => {
    const t = ts[i]!;
    const an = turn + ((j % sides) / sides) * Math.PI * 2;
    const k = r * ks[i]! * shape[j % sides]!;
    const w = 4 * t * (1 - t);
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t + bow * w + Math.sin(an) * k * 1.12,
      a[2] + (b[2] - a[2]) * t + side * w + Math.cos(an) * k * 0.86,
    ];
  };
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < sides; j++) {
      const an = turn + ((j + 0.5) / sides) * Math.PI * 2;
      const n: V3 = [0, Math.sin(an), Math.cos(an)];
      // Weathered silver on top, darker where the rain never dries it.
      s.quad(
        at(i, j),
        at(i + 1, j),
        at(i + 1, j + 1),
        at(i, j + 1),
        tone(hex, 0.16 * n[1] + (j % 2 ? 0.04 : -0.04)),
        n,
      );
    }
  for (const [i, d] of [
    [0, -1],
    [3, 1],
  ] as const)
    for (let j = 1; j + 1 < sides; j++) s.tri(at(i, 0), at(i, j), at(i, j + 1), tone(hex, 0.3), [d, 0, 0]);
}

const OAK_GRAY = 0xa99d8b;

function cleftFence(s: ShapeBuilder, look: RunLook, rnd: () => number): void {
  const [x0, x1] = railEnds(look);
  const rows = [0.066, 0.142, 0.217];
  s.surface(SURFACE.woodGrain);
  s.levels(
    () => {
      for (const { x, corner } of posts(look)) {
        const [lx, lz] = lean(rnd, 0.1);
        const h = 0.268 + rnd() * 0.02 + (corner ? 0.02 : 0);
        const c = vary(tone(OAK_GRAY, -0.14), rnd, 1);
        const k = corner ? 1.3 : 1;
        // Cleft from a trunk: five sides, none alike, its top sawn at a slant.
        const n = 5;
        const shape = Array.from({ length: n }, () => (0.024 + rnd() * 0.008) * k);
        const t0 = rnd() * 6;
        const slant = (rnd() - 0.5) * 0.5;
        const p = (j: number, y: number, g: number): V3 => {
          const a = t0 + ((j % n) / n) * Math.PI * 2;
          const r = shape[j % n]! * g;
          const [px, pz] = [Math.cos(a) * r, Math.sin(a) * r];
          return [x + lx * y + px, y + (y > 0.1 ? px * slant : 0), lz * y + pz];
        };
        for (let j = 0; j < n; j++) {
          const a = t0 + ((j + 0.5) / n) * Math.PI * 2;
          s.quad(
            p(j, 0, 1.12),
            p(j + 1, 0, 1.12),
            p(j + 1, h, 0.9),
            p(j, h, 0.9),
            tone(c, (rnd() - 0.4) * 0.2),
            [Math.cos(a), 0, Math.sin(a)],
          );
          s.tri([x + lx * h, h, lz * h], p(j, h, 0.9), p(j + 1, h, 0.9), tone(c, 0.34), [0, 1, 0]);
        }
      }
      // Two rails to a tile, their thin ends side by side in the posts.
      for (const [i, y] of rows.entries())
        for (const [a, b] of [
          [x0 - (look.left === RunEnd.stop ? 0.03 : 0.012), 0.018],
          [-0.018, x1 + (look.right === RunEnd.stop ? 0.03 : 0.012)],
        ] as const) {
          const z = (a < -0.1 ? 0.006 : -0.006) + (rnd() - 0.5) * 0.004;
          const dy = (rnd() - 0.5) * 0.016;
          const c = vary(OAK_GRAY, rnd, 1.5);
          cleft(
            s,
            [a, y + dy, z],
            [b, y - dy * 0.6, z],
            0.0165 - i * 0.0008,
            i === 2 && look.hand === 1 ? mixHex(c, 0x8a9a5c, 0.3) : c,
            rnd,
          );
        }
    },
    () => {
      for (const { x, corner } of posts(look))
        farCylinder(
          s,
          x,
          0,
          corner ? 0.036 : 0.028,
          corner ? 0.032 : 0.024,
          0,
          0.282,
          tone(OAK_GRAY, -0.1),
          4,
          0.4,
        );
      for (const y of rows)
        rod(
          s,
          [
            [x0 - 0.01, y, 0],
            [x1 + 0.01, y, 0],
          ],
          0.0155,
          OAK_GRAY,
          { sides: 3 },
        );
    },
  );
}

// --- The woven hurdle --------------------------------------------------------------------------------

const HAZEL = [0xa9855a, 0x8d6c49, 0xb99a6b, 0x7c5f45] as const;

function hurdle(s: ShapeBuilder, look: RunLook, rnd: () => number): void {
  const [x0, x1] = railEnds(look);
  const stakes = 7;
  const xs = Array.from({ length: stakes }, (_, i) => x0 + 0.03 + ((x1 - x0 - 0.06) * i) / (stakes - 1));
  const belly = 0.012 + rnd() * 0.012;
  const out = (x: number, y: number): number =>
    belly * Math.sin(Math.PI * (x + 0.5)) * Math.sin((Math.PI * y) / 0.3);
  s.surface(SURFACE.woodGrain);
  s.levels(
    () => {
      for (const { x, corner } of posts(look)) {
        if (x === 0) continue;
        const [lx, lz] = lean(rnd, 0.12);
        const h = 0.3 + rnd() * 0.02;
        lathe(
          s,
          [
            [0.021, 0, tone(HAZEL[1], -0.1)],
            [0.0185, h, HAZEL[1]],
            [0, h + 0.012, tone(HAZEL[2], 0.3)],
          ].map(([r, y, c]): Turn => [r! * (corner ? 1.4 : 1), y!, c!]),
          6,
          { x, z: -0.012, lean: [lx, lz] },
        );
      }
      for (const [i, x] of xs.entries()) {
        const h = 0.262 + rnd() * 0.026;
        rod(
          s,
          [
            [x, 0, 0],
            [x, 0.14, out(x, 0.14)],
            [x + (rnd() - 0.5) * 0.008, h, out(x, h)],
          ],
          0.0092,
          HAZEL[(i + look.hand) % 4]!,
          {
            sides: 4,
            taper: 0.86,
          },
        );
        const top: V3 = [x, h, out(x, h)];
        s.tri(
          off(top, [1, 0, 0], 0.007),
          off(top, [-0.6, 0, 1], 0.007),
          off(top, [-0.6, 0, -1], 0.007),
          0xe2c99a,
          [0, 1, 0],
        );
      }
      // The weave: each wand in front of one stake and behind the next, the next row the other way.
      const rows = 9;
      for (let r = 0; r < rows; r++) {
        const y = 0.026 + r * 0.0252;
        const path: V3[] = xs.map((x, i) => {
          const z = ((i + r) % 2 ? 1 : -1) * 0.0125;
          return [x, y + (rnd() - 0.5) * 0.006, out(x, y) + z];
        });
        const jut = 0.016 + rnd() * 0.014;
        path.unshift([xs[0]! - jut, y + (rnd() - 0.5) * 0.008, out(xs[0]!, y)]);
        path.push([xs[stakes - 1]! + jut, y + (rnd() - 0.5) * 0.008, out(xs[stakes - 1]!, y)]);
        const flip = r % 2 === 1;
        rod(s, flip ? path.reverse() : path, 0.0135, vary(HAZEL[(r * 3 + look.hand) % 4]!, rnd, 1.2), {
          sides: 3,
          taper: 0.72,
        });
      }
    },
    () => {
      for (const { x } of posts(look))
        if (x !== 0) farCylinder(s, x, -0.01, 0.022, 0.018, 0, 0.31, HAZEL[1], 4, 0.3);
      const z = belly * 0.7;
      for (const d of [-1, 1])
        for (let b = 0; b < 3; b++) {
          const [y0, y1] = [0.012 + b * 0.08, 0.092 + b * 0.08];
          s.quad(
            [x0, y0, z + d * 0.012],
            [x1, y0, z + d * 0.012],
            [x1, y1, z + d * 0.012],
            [x0, y1, z + d * 0.012],
            HAZEL[b]!,
            [0, 0, d],
          );
        }
      s.quad(
        [x0, 0.252, z - 0.012],
        [x1, 0.252, z - 0.012],
        [x1, 0.252, z + 0.012],
        [x0, 0.252, z + 0.012],
        HAZEL[2],
        [0, 1, 0],
      );
      for (let i = 0; i < stakes; i += 2)
        farBox(s, xs[i]! - 0.009, 0.25, z - 0.009, xs[i]! + 0.009, 0.282, z + 0.009, HAZEL[2]);
    },
  );
}

// --- Posts and a rope ----------------------------------------------------------------------------------

const HEMP = 0xd2b98f;

/** A laid rope from a to b, sagging: two tones by turns, as the strands go round. */
function ropeRun(s: ShapeBuilder, a: V3, b: V3, sag: number, r: number, steps: number): void {
  const path = hang(a, b, sag, steps);
  for (let i = 0; i < steps; i++)
    rod(s, [path[i]!, path[i + 1]!], r, i % 2 ? HEMP : tone(HEMP, -0.24), { sides: 3 });
}

function ropeFence(s: ShapeBuilder, look: RunLook, rnd: () => number): void {
  const wood = 0x8c7a66;
  const at = posts(look);
  const [x0, x1] = railEnds(look);
  const ys = [0.2, 0.108];
  s.levels(
    () => {
      for (const { x, corner } of at) {
        s.surface(SURFACE.woodGrain);
        const [lx, lz] = lean(rnd, 0.1);
        const k = corner ? 1.24 : 1;
        const h = 0.236 + (corner ? 0.02 : 0);
        lathe(
          s,
          [
            [0.03 * k, 0, tone(wood, -0.3)],
            [0.0275 * k, 0.05, tone(wood, -0.06)],
            [0.0255 * k, h - 0.034, wood],
            [0.0262 * k, h - 0.033, palette.white],
            [0.0245 * k, h - 0.006, palette.white],
            [0.014 * k, h + 0.006, tone(palette.white, 0.2)],
            [0, h + 0.009, palette.white],
          ],
          7,
          { x, lean: [lx, lz] },
        );
        // The rope takes a turn round each post.
        s.surface(SURFACE.cloth);
        for (const y of ys)
          lathe(
            s,
            [
              [0.026 * k, y - 0.011, tone(HEMP, -0.3)],
              [0.033 * k, y - 0.004, HEMP],
              [0.033 * k, y + 0.006, HEMP],
              [0.026 * k, y + 0.013, tone(HEMP, 0.2)],
            ],
            7,
            { x: x + lx * y * 0, z: 0, lean: [lx, lz] },
          );
      }
      s.surface(SURFACE.cloth);
      for (const [i, y] of ys.entries())
        for (const [a, b] of [
          [x0, 0],
          [0, x1],
        ] as const)
          ropeRun(s, [a, y, 0.004], [b, y, 0.004], 0.026 + rnd() * 0.014 - i * 0.004, 0.0074, 7);
      // An end left hanging where the run stops.
      for (const [end, x] of [
        [look.left, -0.475],
        [look.right, 0.475],
      ] as const)
        if (end === RunEnd.stop)
          ropeRun(s, [x + 0.004, 0.196, 0.03], [x + 0.012, 0.086, 0.034], -0.004, 0.0068, 4);
      if (look.hand === 1) {
        // A cork float somebody hung to dry.
        s.surface(SURFACE.plain);
        const c = 0xc9764f;
        lathe(
          s,
          [
            [0, 0.112, c],
            [0.017, 0.12, c],
            [0.0185, 0.142, palette.white],
            [0.017, 0.162, c],
            [0, 0.17, c],
          ],
          6,
          { x: 0.05, z: 0.036 },
        );
      }
    },
    () => {
      s.surface(SURFACE.woodGrain);
      for (const { x, corner } of at) {
        const k = corner ? 1.24 : 1;
        farCylinder(s, x, 0, 0.03 * k, 0.026 * k, 0, 0.2, wood, 5, 0, false);
        farCylinder(s, x, 0, 0.026 * k, 0.02 * k, 0.2, 0.242, palette.white, 5);
      }
      s.surface(SURFACE.cloth);
      for (const y of ys)
        for (const [a, b] of [
          [x0, 0],
          [0, x1],
        ] as const)
          rod(s, hang([a, y, 0], [b, y, 0], 0.03, 2), 0.009, HEMP, { sides: 3 });
    },
  );
}

/** What a gate's wings are made of when the run it stands in is not a fence: dry stone. */
export const GATE_IN_WALL = FENCES.length;

/**
 * A short length of a run's own fence from `a` to `b` (both on one side of the middle, `b` at the joint):
 * what closes the gap between a gate's post and the piece beside it.
 */
export function wing(s: ShapeBuilder, kind: number, a: number, b: number, rnd: () => number): void {
  const [x0, x1] = [Math.min(a, b), Math.max(a, b)];
  const name = FENCES[kind];
  s.surface(SURFACE.woodGrain);
  if (name === 'pale' || name === 'paintedPale') {
    const paint = name === 'pale' ? LIME[0] : PAINTS[0];
    s.levels(
      () => {
        for (const y of [0.078, 0.19])
          bar(s, [x0, y, -0.007], [x1, y, -0.007], palette.wood, {
            w: 0.018,
            h: 0.028,
            wear: 0.28,
            open: 'ab',
          });
        s.surface(SURFACE.paintedWood);
        for (let i = 0; i < PALES; i++) {
          const x = -0.5 + (i + 0.5) / PALES;
          if (x > x0 + 0.01 && x < x1 - 0.01) pale(s, x, paleTop(x), 0.021, 0, vary(paint, rnd, 0.6));
        }
      },
      () => {
        s.surface(SURFACE.paintedWood);
        for (const d of [-1, 1])
          s.quad([x0, 0.04, 0], [x1, 0.04, 0], [x1, 0.225, 0], [x0, 0.225, 0], tone(paint, -0.1), [0, 0, d]);
      },
    );
  } else if (name === 'cleft') {
    s.levels(
      () => {
        for (const y of [0.066, 0.142, 0.217])
          cleft(
            s,
            [x0 - 0.01, y, 0],
            [x1 + 0.01, y + (rnd() - 0.5) * 0.01, 0],
            0.0155,
            vary(OAK_GRAY, rnd, 1.4),
            rnd,
          );
      },
      () => {
        for (const y of [0.066, 0.142, 0.217])
          rod(
            s,
            [
              [x0, y, 0],
              [x1, y, 0],
            ],
            0.0155,
            OAK_GRAY,
            { sides: 3 },
          );
      },
    );
  } else if (name === 'hurdle') {
    const xs = [x0 + 0.02, (x0 + x1) / 2, x1 - 0.02];
    s.levels(
      () => {
        for (const x of xs)
          rod(
            s,
            [
              [x, 0, 0],
              [x, 0.262 + rnd() * 0.02, 0],
            ],
            0.0092,
            HAZEL[1],
            { sides: 4, taper: 0.86 },
          );
        for (let r = 0; r < 9; r++) {
          const y = 0.026 + r * 0.0252;
          const z = (i: number): number => ((i + r) % 2 ? 1 : -1) * 0.0125;
          rod(
            s,
            [[x0 - 0.008, y, 0], ...xs.map((x, i): V3 => [x, y, z(i)]), [x1 + 0.004, y, 0]],
            0.0135,
            vary(HAZEL[(r * 3) % 4]!, rnd, 1.2),
            { sides: 3 },
          );
        }
      },
      () => farBox(s, x0, 0.012, -0.012, x1, 0.252, 0.012, HAZEL[0], 'b'),
    );
  } else if (name === 'rope') {
    s.surface(SURFACE.cloth);
    for (const y of [0.2, 0.108])
      s.levels(
        () => ropeRun(s, [a, y, 0.004], [b, y, 0.004], 0.008, 0.0074, 4),
        () =>
          rod(
            s,
            [
              [a, y, 0],
              [b, y, 0],
            ],
            0.009,
            HEMP,
            { sides: 3 },
          ),
      );
  } else {
    s.surface(SURFACE.stone);
    const stone = palette.stone;
    s.levels(
      () => {
        const m = (x0 + x1) / 2;
        const l = (x1 - x0) / 2;
        for (let c = 0; c < 3; c++) {
          const y = 0.026 + c * 0.047;
          const w = 0.082 - c * 0.008;
          if (c % 2)
            for (const k of [-1, 1])
              block(s, [m + (k * l) / 2, y, 0], [l / 2 - 0.002, 0.0225, w], vary(stone, rnd, 1.4), rnd, {
                soft: 0.01,
                rough: 0.003,
              });
          else
            block(s, [m, y, 0], [l - 0.001, 0.0225, w], vary(stone, rnd, 1.4), rnd, {
              soft: 0.01,
              rough: 0.003,
            });
        }
        block(s, [m, 0.166, 0], [l, 0.022, 0.082], vary(stone, rnd, 1), rnd, { soft: 0.012, wear: 0.24 });
      },
      () => farBox(s, x0, 0, -0.08, x1, 0.188, 0.08, stone),
    );
  }
}

export const fence: Kit = {
  id: 'fence',
  kind: 'decor',
  build: (opts) => {
    const look = readRunLook(opts);
    const rnd = seeded(
      (opts?.seed ?? 14) + look.hand * 53 + look.left * 5 + look.right * 11 + look.kind * 101,
    );
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const kind = FENCES[look.kind % FENCES.length]!;
    if (kind === 'cleft') cleftFence(s, look, rnd);
    else if (kind === 'hurdle') hurdle(s, look, rnd);
    else if (kind === 'rope') ropeFence(s, look, rnd);
    else paleFence(s, look, kind === 'paintedPale', rnd);
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- Railings ------------------------------------------------------------------------------------------

/** Uprights a tile: their pitch carries on over the joint. */
const UPRIGHTS = 10;

/**
 * Cast iron railings on a stone curb, a tile long: standards at the joints with a turned knob, a stay
 * behind the middle one, two rails, and uprights whose heads are the run's kind: spears, hoops that bow
 * from one to the next but one, or spears tall and short by turns with rings between the rails.
 */
export const ironRailing: Kit = {
  id: 'iron-railing',
  kind: 'decor',
  build: (opts) => {
    const look = readRunLook(opts);
    const rnd = seeded((opts?.seed ?? 43) + look.hand * 31 + look.left * 3 + look.right * 7);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const iron = palette.metal;
    const lit = tone(iron, 0.26);
    const stone = vary(palette.foundation, rnd, 0.4);
    const [x0, x1] = railEnds(look);
    const kind = look.kind % 3;
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        // The curb in two stones that never meet at the joint.
        const j = -0.14 + look.hand * 0.13;
        for (const [a, b] of [
          [x0, j],
          [j, x1],
        ] as const)
          block(
            s,
            [(a + b) / 2, 0.021, 0],
            [(b - a) / 2 - 0.0012, 0.021, 0.036],
            vary(stone, rnd, 0.8),
            rnd,
            { soft: 0.008, wear: 0.2 },
          );
      },
      () => farBox(s, x0, 0, -0.034, x1, 0.042, 0.034, tone(stone, 0.06)),
    );
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        for (const y of [0.088, 0.246])
          bar(s, [x0, y, 0], [x1, y, 0], iron, {
            w: 0.013,
            h: 0.013,
            soft: 0.5,
            wear: 0.24,
            open: 'ab',
            noBase: true,
          });
        for (let i = 0; i < UPRIGHTS; i++) {
          const x = -0.45 + i * 0.1;
          const tall = kind === 2 && i % 2 ? 0.258 : kind === 1 ? 0.27 : 0.284;
          rod(
            s,
            [
              [x, 0.04, 0],
              [x, tall, 0],
            ],
            0.0066,
            iron,
            { sides: 4 },
          );
          if (kind !== 1)
            lathe(
              s,
              [
                [0.0062, tall - 0.004, iron],
                [0.0135, tall + 0.008, lit],
                [0.0105, tall + 0.018, iron],
                [0, tall + 0.042, lit],
              ],
              4,
              { x },
            );
          else if (i % 2 === 0)
            rod(s, curl([x + 0.05, 0.27, 0], [1, 0, 0], [0, 1, 0], 0.05, 0.05, Math.PI, 0, 6), 0.0066, iron, {
              sides: 4,
            });
          if (kind === 2 && i % 2 === 0)
            rod(
              s,
              curl([x + 0.05, 0.206, 0], [1, 0, 0], [0, 1, 0], 0.026, 0.026, 0, Math.PI * 2, 8),
              0.0042,
              iron,
              { sides: 3 },
            );
        }
        for (const { x, corner } of posts(look)) {
          const k = corner ? 1.3 : 1;
          bar(s, [x, 0.036, 0], [x, 0.296, 0], iron, {
            w: 0.036 * k,
            h: 0.036 * k,
            up: [0, 0, 1],
            edges: 'all',
            wear: 0.22,
            open: 'ab',
          });
          lathe(
            s,
            [
              [0.032 * k, 0.292, iron],
              [0.032 * k, 0.304, lit],
              [0.012 * k, 0.31, iron],
              [0.024 * k, 0.326, iron],
              [0.02 * k, 0.344, lit],
              [0, 0.354, iron],
            ],
            7,
            { x },
          );
          if (x === 0)
            rod(
              s,
              [
                [0, 0.24, -0.012],
                [0, 0.16, -0.046],
                [0, 0.03, -0.066],
              ],
              0.0068,
              iron,
              { sides: 4 },
            );
        }
      },
      () => {
        for (const { x, corner } of posts(look)) {
          const k = corner ? 0.026 : 0.02;
          farBox(s, x - k, 0.04, -k, x + k, 0.35, k, iron);
        }
        for (const y of [0.082, 0.24]) farBox(s, x0, y, -0.008, x1, y + 0.018, 0.008, iron, 'bkrl');
        for (let i = 0; i < UPRIGHTS; i++) {
          const x = -0.45 + i * 0.1;
          const h = kind === 2 && i % 2 ? 0.286 : kind === 1 ? 0.3 : 0.32;
          s.quad(
            [x - 0.009, 0.04, 0],
            [x + 0.009, 0.04, 0],
            [x + 0.009, h, 0],
            [x - 0.009, h, 0],
            iron,
            [0, 0, 1],
          );
          s.quad(
            [x - 0.009, 0.04, 0],
            [x + 0.009, 0.04, 0],
            [x + 0.009, h, 0],
            [x - 0.009, h, 0],
            iron,
            [0, 0, -1],
          );
        }
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

/** For the gate, which stands between two runs: the paint a run of pales wears. */
export const PALE_PAINT = LIME[0];
