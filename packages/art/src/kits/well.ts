// The village well: a ring of field stones on a worn step, coped with rounded slabs, mossy where it is
// always wet, and over it what the seed gives (`WellHead`). Most often two crooked posts under a steep
// little roof; or four posts and a tent of one; or no roof at all but a sweep, a long pole in the fork of a
// tree with a stone at its foot. A village has a dozen wells, dug by a dozen people.
import { mixHex, seeded, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { along, bar, block, cobble, lathe, off, rod, tone, unit, wedge } from './handwork';
import { finial } from './massing';
import { kitBuilder } from './parts';
import { roofPart } from './roofs';
import type { Kit } from './types';

const TAU = Math.PI * 2;
const ROPE = 0xcdb27c;
const MOSS = palette.roofMoss;
const endGrain = (hex: number): number => mixHex(hex, 0xf2d3a0, 0.45);

type WellHead = 'gable' | 'tent' | 'sweep';

/** Each well keeps its own head by its seed. */
function wellHeadOf(seed: number): WellHead {
  const roll = seeded(seed * 31 + 7)();
  return roll < 0.45 ? 'gable' : roll < 0.8 ? 'tent' : 'sweep';
}

/** A coopered bucket, 0.09 to its rim: staves, two hoops, an iron bail that stands up, water in it. */
export function bucket(s: ShapeBuilder, x: number, y: number, z: number, rnd: () => number, bail = 1): void {
  const wood = vary(palette.wood, rnd, 0.6);
  s.levels(
    () => {
      const n = 10;
      const [r0, r1, h] = [0.05, 0.064, 0.09];
      const at = (a: number, r: number, v: number): V3 => [x + Math.cos(a) * r, y + v, z + Math.sin(a) * r];
      s.surface(SURFACE.woodGrain);
      for (let i = 0; i < n; i++) {
        const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
        const m = (a + b) / 2;
        const out: V3 = [Math.cos(m), -0.16, Math.sin(m)];
        const own = vary(wood, rnd, 1.3);
        s.quad(at(a, r0, 0), at(b, r0, 0), at(b, r1, h), at(a, r1, h), own, out);
        s.quad(
          at(a, r1, h),
          at(b, r1, h),
          at(b, r1 - 0.008, h),
          at(a, r1 - 0.008, h),
          tone(own, 0.4),
          [0, 1, 0],
        );
        s.quad(
          at(a, r1 - 0.008, h),
          at(b, r1 - 0.008, h),
          at(b, r1 - 0.009, h * 0.86),
          at(a, r1 - 0.009, h * 0.86),
          tone(own, -0.3),
          [-out[0], 0, -out[2]],
        );
      }
      s.surface(SURFACE.wroughtIron);
      for (const [v, w] of [
        [0.016, 0.012],
        [0.06, 0.012],
      ] as const) {
        const r = (t: number): number => r0 + (r1 - r0) * (t / h) + 0.0022;
        lathe(
          s,
          [
            [r(v), y + v, 0x6f7078],
            [r(v + w), y + v + w, 0x8b8c93],
          ],
          n,
          { x, z },
        );
      }
      s.surface(SURFACE.water);
      lathe(
        s,
        [
          [r1 - 0.009, y + h * 0.87, palette.waterDeep],
          [0, y + h * 0.87, palette.waterDeep],
        ],
        n,
        { x, z },
      );
      s.surface(SURFACE.wroughtIron);
      const arc = Array.from({ length: 7 }, (_, i): V3 => {
        const a = Math.PI * (i / 6);
        const lift = Math.sin(a) * 0.058;
        return [x + Math.cos(a) * 0.064, y + h * 0.93 + lift * bail, z + Math.sin(a) * 0.066 * (1 - bail)];
      });
      rod(s, arc, 0.0038, 0x6f7078, { sides: 4 });
      for (const k of [-1, 1])
        s.box(
          x + k * 0.063 - 0.005,
          y + h * 0.78,
          z - 0.009,
          x + k * 0.063 + 0.005,
          y + h,
          z + 0.009,
          0x6f7078,
          'b',
        );
      s.surface(SURFACE.plain);
    },
    () => farCylinder(s, x, z, 0.05, 0.064, y, y + 0.09, wood, 5),
  );
}

/**
 * The windlass between x0 and x1: a barrel of a log with the rope wound on it, turn beside turn, an iron
 * crank at its right end with a handle worn pale, and the bucket up under it.
 */
function windlass(s: ShapeBuilder, x0: number, x1: number, rnd: () => number): void {
  const [Y, Z] = [0.66, 0.5];
  const log = vary(palette.wood, rnd, 0.6);
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      rod(
        s,
        [
          [x0 + 0.03, Y, Z],
          [x1 - 0.03, Y, Z],
        ],
        0.034,
        log,
        { sides: 9, caps: true },
      );
      s.surface(SURFACE.wroughtIron);
      for (const x of [x0 + 0.055, x1 - 0.055])
        rod(
          s,
          [
            [x - 0.008, Y, Z],
            [x + 0.008, Y, Z],
          ],
          0.0365,
          0x6f7078,
          { sides: 9 },
        );
      rod(
        s,
        [
          [x0 - 0.02, Y, Z],
          [x0 + 0.03, Y, Z],
        ],
        0.011,
        0x6f7078,
        { sides: 5, caps: true },
      );
      const c = x1 + 0.1;
      rod(
        s,
        [
          [x1 - 0.03, Y, Z],
          [c - 0.01, Y, Z],
          [c, Y - 0.012, Z],
          [c + 0.004, Y - 0.092, Z],
          [c + 0.014, Y - 0.105, Z],
        ],
        0.0095,
        0x6f7078,
        { sides: 5 },
      );
      s.surface(SURFACE.woodGrain);
      lathe2(s, [c + 0.012, Y - 0.105, Z], [c + 0.082, Y - 0.105, Z], endGrain(palette.wood));
      s.surface(SURFACE.plain);
      // The rope: a flat coil of turns, and a second layer begun over them.
      const turns = 7;
      for (let i = 0; i < turns; i++) {
        const x = 0.432 + i * 0.0205;
        const hex = i % 2 ? tone(ROPE, -0.1) : tone(ROPE, 0.08);
        rod(
          s,
          [
            [x - 0.0098, Y, Z],
            [x, Y, Z],
            [x + 0.0098, Y, Z],
          ],
          0.0438 + (i === 3 || i === 4 ? 0.006 : 0),
          hex,
          { sides: 9 },
        );
      }
      rod(
        s,
        [
          [0.5, Y - 0.03, Z + 0.044],
          [0.5, Y - 0.08, Z + 0.02],
          [0.5, 0.552, Z],
        ],
        0.0052,
        ROPE,
        { sides: 4 },
      );
      s.surface(SURFACE.wroughtIron);
      rod(
        s,
        [
          [0.5, 0.556, Z],
          [0.5, 0.538, Z],
        ],
        0.0075,
        0x6f7078,
        { sides: 5 },
      );
      s.surface(SURFACE.plain);
    },
    () => {
      rod(
        s,
        [
          [x0, Y, Z],
          [x1 + 0.1, Y, Z],
        ],
        0.036,
        log,
        { sides: 4 },
      );
      s.quad([0.494, 0.5, Z], [0.506, 0.5, Z], [0.506, Y, Z], [0.494, Y, Z], ROPE, [0, 0, 1]);
      s.quad([0.494, 0.5, Z], [0.506, 0.5, Z], [0.506, Y, Z], [0.494, Y, Z], ROPE, [0, 0, -1]);
    },
  );
  bucket(s, 0.5, 0.4, Z, rnd);
}

/** A turned handle from a to b, fat in the middle. */
function lathe2(s: ShapeBuilder, a: V3, b: V3, hex: number): void {
  const p = (t: number): V3 => along(a, b, t);
  rod(s, [p(0), p(0.5)], 0.0095, hex, { sides: 6, taper: 1.5, tip: tone(hex, 0.2), caps: true });
  rod(s, [p(0.5), p(1)], 0.0143, tone(hex, 0.2), { sides: 6, taper: 0.62, caps: true });
}

/** A post let into a stone: four edges taken off it, a hair of a lean, and its foot packed round. */
function post(s: ShapeBuilder, a: V3, b: V3, oak: number, w: number): void {
  s.levels(
    () => {
      s.surface(SURFACE.timber);
      bar(s, a, b, oak, {
        w,
        h: w,
        up: [0, 0, 1],
        edges: 'all',
        soft: 0.42,
        wear: 0.2,
        taper: 0.9,
        open: 'ab',
      });
    },
    () => bar(s, a, b, oak, { w, h: w, up: [0, 0, 1], soft: 0, open: 'ab' }),
  );
}

/** A brace grown to its bend, from low on a post out to the plate it holds. */
function brace(s: ShapeBuilder, a: V3, b: V3, hex: number, r = 0.0135): void {
  s.nearOnly(() => {
    const m = along(a, b, 0.5);
    m[1] += 0.022;
    rod(s, [a, m, b], r, tone(hex, 0.07), { sides: 5 });
  });
}

/** Four posts and a tent of a roof with a finial on its point. */
function tentHead(s: ShapeBuilder, oak: number, tint: number, rnd: () => number): void {
  const plate = 0.88;
  for (const x of [0.14, 0.86])
    for (const z of [0.16, 0.84]) {
      const top: V3 = [x + (0.5 - x) * 0.05, plate, z + (0.5 - z) * 0.05];
      post(s, [x, 0.01, z], top, vary(oak, rnd, 0.7), 0.052);
      s.nearOnly(() => {
        s.surface(SURFACE.stone);
        block(s, [x, 0.024, z], [0.05, 0.024, 0.05], vary(palette.stone, rnd, 1.2), rnd, {
          soft: 0.012,
          rough: 0.004,
          turn: rnd() * 0.3,
        });
        s.surface(SURFACE.timber);
      });
      brace(s, [top[0], 0.72, top[2]], [top[0] + (0.5 - x) * 0.42, plate - 0.004, top[2]], oak);
    }
  s.surface(SURFACE.timber);
  const plateBar = (a: V3, b: V3): void => {
    s.levels(
      () => bar(s, a, b, oak, { w: 0.036, h: 0.04, edges: 'all', wear: 0.24, end: endGrain(oak) }),
      () => bar(s, a, b, oak, { w: 0.036, h: 0.04, soft: 0, open: 'ab' }),
    );
  };
  for (const z of [0.18, 0.82]) plateBar([0.09, plate, z], [0.91, plate, z]);
  for (const x of [0.16, 0.84]) plateBar([x, plate - 0.004, 0.11], [x, plate - 0.004, 0.89]);
  // Two rails carry the windlass from post to post.
  for (const x of [0.15, 0.85]) plateBar([x, 0.64, 0.16], [x, 0.64, 0.84]);
  windlass(s, 0.15, 0.85, rnd);
  s.surface(SURFACE.timber);
  roofPart(s, {
    shape: 'hip',
    material: 'shingle',
    x0: 0.02,
    z0: 0.02,
    x1: 0.98,
    z1: 0.98,
    y0: 0.84,
    y1: 1.42,
    color: tint,
    trim: oak,
    ridgeAlongX: true,
    rnd,
    bell: 0.06,
  });
  finial(s, [0.5, 1.41, 0.5], oak);
}

/** Two crooked posts leaning to each other for a hundred years, under a steep little gable. */
function gableHead(s: ShapeBuilder, oak: number, tint: number, thatch: boolean, rnd: () => number): void {
  const lean = 0.03 + rnd() * 0.02;
  const plate = 0.9;
  for (const [x, k, dz] of [
    [0.12, 1, 0.01],
    [0.88, -1, -0.01],
  ] as const) {
    const top: V3 = [x + k * lean, plate, 0.5 + dz];
    const bend: V3 = [x + k * lean * 0.2, 0.46, 0.5 - dz * 0.6];
    s.levels(
      () => {
        s.surface(SURFACE.timber);
        const o = {
          w: 0.062,
          h: 0.066,
          up: [0, 0, 1] as V3,
          edges: 'all',
          soft: 0.46,
          wear: 0.2,
          open: 'ab',
        } as const;
        const own = vary(oak, rnd, 0.8);
        bar(s, [x, 0.01, 0.5 - dz], bend, own, o);
        bar(s, off(bend, unit([k * lean, 0.44, dz]), -0.004), top, own, { ...o, taper: 0.9 });
        // Stones wedged round the foot.
        s.surface(SURFACE.stone);
        for (let i = 0; i < 5; i++) {
          const a = i * 1.25 + rnd() * 0.5;
          cobble(
            s,
            x + Math.cos(a) * 0.058,
            0.5 + Math.sin(a) * 0.062,
            0.026 + rnd() * 0.008,
            0.036 + rnd() * 0.018,
            vary(palette.stone, rnd, 1.4),
            rnd,
          );
        }
        // The strap that holds the barrel's axle.
        s.surface(SURFACE.wroughtIron);
        const at: V3 = [x + k * lean * 0.62, 0.66, 0.5];
        rod(s, [off(at, [0, 1, 0], -0.026), off(at, [0, 1, 0], 0.026)], 0.0465, 0x6f7078, { sides: 8 });
        s.surface(SURFACE.timber);
      },
      () => {
        s.surface(SURFACE.timber);
        bar(s, [x, 0, 0.5], top, oak, { w: 0.062, h: 0.066, up: [0, 0, 1], soft: 0, open: 'ab' });
      },
    );
    for (const z of [-1, 1])
      brace(
        s,
        [x + k * lean * 0.75, 0.68, 0.5 + z * 0.02],
        [x + k * lean, plate + 0.012, 0.5 + z * 0.215],
        oak,
      );
  }
  s.levels(
    () =>
      bar(s, [0.03, plate, 0.5], [0.97, plate, 0.5], oak, {
        w: 0.044,
        h: 0.046,
        edges: 'all',
        wear: 0.24,
        end: endGrain(oak),
        bow: -0.006,
      }),
    () => bar(s, [0.03, plate, 0.5], [0.97, plate, 0.5], oak, { w: 0.044, h: 0.046, soft: 0 }),
  );
  windlass(s, 0.17, 0.83, rnd);
  s.surface(SURFACE.timber);
  roofPart(s, {
    shape: 'gable',
    material: thatch ? 'thatch' : 'shingle',
    x0: 0.0,
    z0: 0.17,
    x1: 1.0,
    z1: 0.83,
    y0: 0.86,
    y1: 1.34,
    color: tint,
    trim: oak,
    ridgeAlongX: true,
    rnd,
    bell: 0.05,
    sag: 0.025,
  });
  finial(s, [0.02, 1.34, 0.5], oak);
  finial(s, [0.98, 1.34, 0.5], oak);
}

/**
 * A sweep: a long pole in the fork of a tree somebody left standing where the well was wanted, a stone
 * lashed to its foot so a child can lift a full bucket with one hand, and a trough hollowed from a log for
 * whoever comes on four feet.
 */
function sweepHead(s: ShapeBuilder, oak: number, rnd: () => number): void {
  const Z = 0.5;
  const crotch: V3 = [0.868, 0.935, Z];
  const foot: V3 = [0.957, 0.77, Z];
  const tip: V3 = [0.44, 1.62, Z];
  const bark = mixHex(oak, 0x8a7258, 0.4);
  s.levels(
    () => {
      s.surface(SURFACE.timber);
      rod(
        s,
        [
          [0.915, 0, Z + 0.01],
          [0.9, 0.3, Z - 0.008],
          [0.888, 0.62, Z + 0.004],
          [0.872, 0.86, Z],
        ],
        0.046,
        bark,
        { sides: 8, taper: 0.78 },
      );
      for (const k of [-1, 1]) {
        rod(
          s,
          [
            [0.874, 0.84, Z + k * 0.008],
            [0.867, 0.95, Z + k * 0.056],
            [0.856, 1.085, Z + k * 0.078],
          ],
          0.0255,
          bark,
          { sides: 6, taper: 0.74 },
        );
        rod(
          s,
          [
            [0.856, 1.084, Z + k * 0.078],
            [0.8558, 1.0862, Z + k * 0.0783],
          ],
          0.019,
          endGrain(bark),
          { sides: 6, caps: true },
        );
      }
      // A branch cut off short, and the roots it still stands on.
      rod(
        s,
        [
          [0.892, 0.56, Z + 0.02],
          [0.91, 0.62, Z + 0.075],
        ],
        0.0165,
        bark,
        { sides: 5, taper: 0.8, caps: true, tip: endGrain(bark) },
      );
      for (const a of [0.3, 1.7, 2.9, 4.4, 5.5])
        rod(
          s,
          [
            [0.912 + Math.cos(a) * 0.03, 0.075, Z + Math.sin(a) * 0.03],
            [0.914 + Math.cos(a) * 0.07, 0.024, Z + Math.sin(a) * 0.07],
            [0.914 + Math.cos(a) * 0.1, 0, Z + Math.sin(a) * 0.1],
          ],
          0.021,
          tone(bark, -0.08),
          { sides: 5, taper: 0.4 },
        );
      s.surface(SURFACE.wroughtIron);
      rod(
        s,
        [
          [0.862, 0.972, Z - 0.078],
          [0.862, 0.972, Z + 0.078],
        ],
        0.0085,
        0x6f7078,
        { sides: 5, caps: true },
      );
      // The pole: thick at the foot, a whip at the tip.
      s.surface(SURFACE.timber);
      const pole = vary(palette.wood, rnd, 0.6);
      const over: V3 = [0.853, 0.985, Z];
      rod(s, [foot, over, along(over, tip, 0.5), tip], 0.0335, pole, {
        sides: 7,
        taper: 0.42,
        tip: tone(pole, 0.16),
      });
      // The stone in its net of rope.
      s.surface(SURFACE.stone);
      const w: V3 = [0.942, 0.762, Z];
      lathe(
        s,
        [
          [0.024, w[1] - 0.082, tone(palette.stone, -0.2)],
          [0.062, w[1] - 0.048, palette.stone],
          [0.07, w[1], tone(palette.stone, 0.06)],
          [0.05, w[1] + 0.05, tone(palette.stone, 0.16)],
          [0, w[1] + 0.07, tone(palette.stone, 0.16)],
        ],
        8,
        { x: w[0], z: w[2] },
      );
      s.surface(SURFACE.plain);
      for (const t of [0, 1]) {
        const c = Math.cos(t * 1.57 + 0.4);
        const d = Math.sin(t * 1.57 + 0.4);
        rod(
          s,
          [-1, -0.72, 0, 0.72, 1].map((v): V3 => {
            const r = 0.0725 * Math.cos(v * 1.3);
            return [w[0] + c * v * 0.074, w[1] - 0.012 - r * 1.1, w[2] + d * v * 0.074];
          }),
          0.0048,
          ROPE,
          { sides: 4 },
        );
        for (const v of [-1, 1])
          rod(
            s,
            [
              [w[0] + c * v * 0.074, w[1] - 0.032, w[2] + d * v * 0.074],
              [w[0] + c * v * 0.05, w[1] + 0.05, w[2] + d * v * 0.05],
              [w[0] - 0.004, w[1] + 0.076, w[2]],
            ],
            0.0048,
            ROPE,
            { sides: 4 },
          );
      }
      rod(
        s,
        [
          [tip[0] + 0.012, tip[1] - 0.02, Z],
          [0.462, 1.1, Z + 0.004],
          [0.5, 0.552, Z],
        ],
        0.0058,
        ROPE,
        { sides: 4 },
      );
      s.surface(SURFACE.wroughtIron);
      rod(
        s,
        [
          [0.5, 0.558, Z],
          [0.5, 0.538, Z],
        ],
        0.0075,
        0x6f7078,
        { sides: 5 },
      );
    },
    () => {
      s.surface(SURFACE.timber);
      rod(s, [[0.915, 0, Z], crotch], 0.046, bark, { sides: 4 });
      rod(s, [foot, tip], 0.032, palette.wood, { sides: 4, taper: 0.5 });
      farBox(s, 0.89, 0.69, Z - 0.055, 1.0, 0.83, Z + 0.055, palette.stone, '');
      s.quad(
        [tip[0] - 0.006, tip[1] - 0.02, Z],
        [tip[0] + 0.006, tip[1] - 0.02, Z],
        [0.506, 0.5, Z],
        [0.494, 0.5, Z],
        ROPE,
        [0, 0, 1],
      );
      s.quad(
        [tip[0] - 0.006, tip[1] - 0.02, Z],
        [tip[0] + 0.006, tip[1] - 0.02, Z],
        [0.506, 0.5, Z],
        [0.494, 0.5, Z],
        ROPE,
        [0, 0, -1],
      );
    },
  );
  s.surface(SURFACE.plain);
  bucket(s, 0.5, 0.4, Z, rnd);
  // The trough.
  const wood = vary(palette.wood, rnd, 0.8);
  const [zc, r] = [0.922, 0.07];
  s.levels(
    () => {
      s.surface(SURFACE.timber);
      const m = 6;
      const ring = (j: number): readonly [number, number] => {
        const a = Math.PI + (j / m) * Math.PI;
        return [0.185 + Math.sin(a) * r * 1.35, zc + Math.cos(a) * r];
      };
      for (let j = 0; j < m; j++) {
        const [[y0, z0], [y1, z1]] = [ring(j), ring(j + 1)];
        const a = Math.PI + ((j + 0.5) / m) * Math.PI;
        s.quad(
          [0.05, y0, z0],
          [0.53, y0, z0],
          [0.53, y1, z1],
          [0.05, y1, z1],
          j % 2 ? tone(wood, -0.24) : tone(wood, -0.14),
          [0, Math.sin(a), Math.cos(a)],
        );
        for (const [x, n] of [
          [0.05, -1],
          [0.53, 1],
        ] as const)
          s.tri([x, 0.185, zc], [x, y0, z0], [x, y1, z1], endGrain(wood), [n, 0, 0]);
      }
      // Its lip, worn by chins.
      for (const k of [-1, 1])
        bar(s, [0.05, 0.183, zc + k * 0.061], [0.53, 0.183, zc + k * 0.061], tone(wood, 0.1), {
          w: 0.019,
          h: 0.012,
          wear: 0.5,
        });
      for (const x of [0.061, 0.519])
        bar(s, [x, 0.183, zc - 0.05], [x, 0.183, zc + 0.05], tone(wood, 0.1), {
          w: 0.023,
          h: 0.012,
          wear: 0.5,
          open: 'ab',
        });
      for (const x of [0.13, 0.45])
        for (const k of [-1, 1])
          rod(
            s,
            [
              [x, 0.13, zc + k * 0.03],
              [x + (x < 0.3 ? -0.02 : 0.02), 0, zc + k * 0.068],
            ],
            0.0125,
            oak,
            { sides: 5, taper: 0.85 },
          );
      s.surface(SURFACE.water);
      s.quad(
        [0.07, 0.176, zc - 0.053],
        [0.51, 0.176, zc - 0.053],
        [0.51, 0.176, zc + 0.053],
        [0.07, 0.176, zc + 0.053],
        palette.waterShallow,
        [0, 1, 0],
      );
    },
    () => {
      s.surface(SURFACE.timber);
      farBox(s, 0.05, 0.08, zc - r, 0.53, 0.187, zc + r, wood, 'b');
      s.surface(SURFACE.water);
      s.quad(
        [0.075, 0.189, zc - 0.045],
        [0.505, 0.189, zc - 0.045],
        [0.505, 0.189, zc + 0.045],
        [0.075, 0.189, zc + 0.045],
        palette.waterShallow,
        [0, 1, 0],
      );
    },
  );
  s.surface(SURFACE.plain);
}

/** The step and the ring. */
function shaft(s: ShapeBuilder, rnd: () => number): void {
  const base = { x: 0.5, z: 0.5 } as const;
  const stone = (k: number): number => vary(palette.stone, rnd, k);
  s.levels(
    () => {
      s.surface(SURFACE.plain);
      // The step: ten flags, no two of a width, one of them sunk.
      const cuts = Array.from({ length: 10 }, (_, i) => (i + (rnd() - 0.5) * 0.34) / 10);
      const sunk = Math.floor(rnd() * 10);
      cuts.forEach((c, i) => {
        const next = i === 9 ? cuts[0]! + 1 : cuts[i + 1]!;
        const y1 = 0.046 - (i === sunk ? 0.012 : rnd() * 0.005);
        const own = stone(1.5);
        const r1 = 0.418 + (rnd() - 0.5) * 0.024;
        wedge(s, { ...base, r0: 0.27, r1, y0: 0, y1 }, (c + 0.0028) * TAU, (next - 0.0028) * TAU, own, rnd, {
          soft: 0.012,
          top: tone(own, 0.12),
          rough: 0.003,
        });
      });
      const joint = tone(palette.stone, -0.52);
      lathe(
        s,
        [
          [0.4, 0.026, joint],
          [0.27, 0.026, joint],
        ],
        12,
        base,
      );
      // The dark between the stones, then the ring itself: three courses of field stones, no two of a width,
      // greener toward the foot, and the coping.
      lathe(
        s,
        [
          [0.296, 0.03, joint],
          [0.296, 0.36, joint],
        ],
        14,
        base,
      );
      let y = 0.04;
      for (const [row, [n, h]] of (
        [
          [10, 0.112],
          [12, 0.1],
          [11, 0.094],
        ] as const
      ).entries()) {
        const widths = Array.from({ length: n }, () => 0.62 + rnd() * 0.76);
        const sum = widths.reduce((a, b) => a + b, 0);
        let a = row * 0.31;
        for (const w of widths) {
          const b = a + (w / sum) * TAU;
          const own = stone(2.2);
          const mossy = rnd() < 0.5 - row * 0.16;
          const r1 = 0.312 + rnd() * 0.012;
          const [y0, y1] = [y + rnd() * 0.005, y + h - 0.002 - rnd() * 0.007];
          wedge(
            s,
            { ...base, r0: 0.24, r1, y0, y1 },
            a + 0.008,
            b - 0.008,
            mossy ? mixHex(own, MOSS, 0.4) : own,
            rnd,
            {
              soft: 0.017,
              lid: false,
              swell: 0.009 + rnd() * 0.008,
              rough: 0.006,
            },
          );
          a = b;
        }
        y += h;
      }
      const caps = 9;
      const dip = Math.floor(rnd() * caps);
      const slip = rnd();
      for (let i = 0; i < caps; i++) {
        const [a, b] = [((i + slip) / caps) * TAU, ((i + 1 + slip) / caps) * TAU];
        const own = stone(1.6);
        const green = rnd() < 0.45;
        const y1 = 0.402 + rnd() * 0.014 - (i === dip ? 0.012 : 0);
        wedge(
          s,
          { ...base, r0: 0.224, r1: 0.338 + rnd() * 0.012, y0: y, y1 },
          a + 0.005,
          b - 0.005,
          own,
          rnd,
          {
            soft: 0.02,
            inside: true,
            swell: 0.008,
            rough: 0.004,
            top: green ? mixHex(own, MOSS, 0.55) : tone(own, 0.2),
          },
        );
        // A pad of moss that has taken the corner of one.
        if (green && i % 2) {
          const m = a + 0.12 + rnd() * 0.3;
          s.surface(SURFACE.leaf);
          s.blob(
            0.5 + Math.cos(m) * 0.292,
            y1,
            0.5 + Math.sin(m) * 0.292,
            0.036,
            0.011,
            0.03,
            mixHex(MOSS, 0x9dbf62, 0.35),
            0,
          );
          s.surface(SURFACE.plain);
        }
      }
      // Down inside: wet stone, then the water.
      const wet = tone(palette.stone, -0.42);
      lathe(
        s,
        [
          [0.23, y + 0.01, wet],
          [0.23, 0.265, wet],
        ],
        12,
        base,
      );
      s.surface(SURFACE.water);
      lathe(
        s,
        [
          [0.23, 0.272, palette.waterDeep],
          [0, 0.272, palette.waterDeep],
        ],
        12,
        base,
      );
    },
    () => {
      s.surface(SURFACE.stone);
      farCylinder(s, 0.5, 0.5, 0.42, 0.41, 0, 0.045, palette.stone, 7, 0.2);
      farCylinder(s, 0.5, 0.5, 0.318, 0.325, 0.045, 0.4, tone(palette.stone, -0.06), 7, 0, false);
      lathe(
        s,
        [
          [0.332, 0.4, tone(palette.stone, 0.1)],
          [0.222, 0.4, tone(palette.stone, 0.1)],
        ],
        7,
        base,
      );
      s.surface(SURFACE.water);
      lathe(
        s,
        [
          [0.224, 0.385, palette.waterDeep],
          [0, 0.385, palette.waterDeep],
        ],
        7,
        base,
      );
    },
  );
}

/** Whatever grows where it is always a little wet: ferns, and a few flowers that came by themselves. */
function wetFoot(s: ShapeBuilder, rnd: () => number): void {
  s.nearOnly(() => {
    s.surface(SURFACE.plain);
    for (let i = 0; i < 7; i++) {
      const a = 2.1 + i * 0.56 + rnd() * 0.36;
      const [x, z] = [0.5 + Math.cos(a) * 0.43, 0.5 + Math.sin(a) * 0.43];
      const n = 4 + Math.floor(rnd() * 3);
      for (let j = 0; j < n; j++) {
        const d = a + (j / (n - 1) - 0.5) * 2.4;
        const h = 0.06 + rnd() * 0.05;
        s.grassBlade(x, z, h, 0.016, h * 0.55, d, 0x4f7f42, i % 3 ? 0x8fb85c : 0x79a854, 2);
      }
      if (i % 3 === 1)
        for (let j = 0; j < 3; j++) {
          const d = a + (rnd() - 0.5) * 1.6;
          const [px, pz, h] = [x + Math.cos(d) * 0.026, z + Math.sin(d) * 0.026, 0.07 + rnd() * 0.035];
          s.grassBlade(px, pz, h, 0.005, 0.006, d, 0x5f8a48, 0x7fa85a, 1);
          s.surface(SURFACE.flowers);
          s.bloom(px, h, pz, 0.015, 0.012, i === 1 ? palette.flowerD : palette.flowerC);
          s.surface(SURFACE.plain);
        }
    }
  });
}

export const well: Kit = {
  id: 'well',
  kind: 'building',
  build: (opts) => {
    const seed = opts?.seed ?? 1;
    const rnd = seeded(seed);
    const s = kitBuilder(opts);
    shaft(s, rnd);
    const head = wellHeadOf(seed);
    const oak = vary(palette.timber, rnd, 0.8);
    const thatch = seed % 3 === 0;
    const tint = thatch
      ? vary(palette.roofThatch, rnd, 0.8)
      : vary(mixHex(palette.roofTerracotta, 0xa58a72, 0.3), rnd);
    if (head === 'tent') tentHead(s, oak, seed % 2 ? vary(palette.roofSlate, rnd, 0.8) : tint, rnd);
    else if (head === 'sweep') sweepHead(s, oak, rnd);
    else gableHead(s, oak, tint, thatch, rnd);
    // A bucket waiting on the step, its bail down, and a dipper on a nail for anybody passing.
    bucket(s, 0.79, 0.046, 0.83, rnd, 0.15);
    if (head !== 'sweep')
      s.nearOnly(() => {
        const x = 0.835;
        const z = head === 'tent' ? 0.79 : 0.535;
        s.surface(SURFACE.wroughtIron);
        rod(
          s,
          [
            [x, 0.565, z],
            [x, 0.565, z + 0.02],
            [x, 0.572, z + 0.025],
          ],
          0.0035,
          0x6f7078,
          { sides: 4 },
        );
        rod(
          s,
          [
            [x, 0.57, z + 0.02],
            [x, 0.455, z + 0.018],
          ],
          0.0042,
          0xa8733f,
          { sides: 4 },
        );
        lathe(
          s,
          [
            [0.012, 0.424, 0x9a6638],
            [0.02, 0.436, 0xb87d46],
            [0.02, 0.458, 0xd6a06a],
            [0.017, 0.458, 0x8a5a34],
            [0, 0.436, 0x8a5a34],
          ],
          7,
          { x, z: z + 0.018 },
        );
        s.surface(SURFACE.plain);
      });
    wetFoot(s, rnd);
    return s.build();
  },
};
