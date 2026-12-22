// The pieces a square or a garden is built round: the fountain, the gazebo, the duck pond, the
// wishing well and the clipped trees. A town has one or two of each and everybody walks past them, so
// they carry more work than a bench does (`CENTERPIECE_BUDGET`): turned stone, falling water, an ogee
// roof, roses that climb, a duck with her ducklings in line. Each is centered on the origin and keeps
// inside its tile; the far level is the same shape in a few turned rings.
import { ico, leafRamp, lumpRadius } from '../crown';
import { brushDabs } from '../dabs';
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam, cylX, panel } from '../shapes';
import { SURFACE } from '../surface';
import { climber, flowerDrifts, posyOf, type Drift } from './blooms';
import { farBox } from './decorFar';
import { restOf } from './lamplight';
import type { Kit } from './types';

/** Triangles a centerpiece may take, near and far (a bench has 400: there are dozens of benches). */
export const CENTERPIECE_BUDGET = { near: 1300, far: 340 } as const;

/** The kits held to it (`kits.test.ts`). */
export const CENTERPIECES: readonly string[] = [
  'duck-pond',
  'fountain',
  'gazebo',
  'ornamental-tree',
  'topiary',
  'wishing-well',
];

const TAU = Math.PI * 2;

function unit(x: number, y: number, z: number): V3 {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/** A point of a turned profile: its radius, its height and its color. */
type Turn = readonly [r: number, y: number, hex: number];

interface TurnedOptions {
  /** The axis (the origin's by default) and the first side's angle. */
  x?: number;
  z?: number;
  turn?: number;
  /** Flutes: every other side stands out and the next in by this share of the radius. */
  flute?: number;
  /** Flat sides with an edge between them (a post, a plinth) rather than a round one. */
  flat?: boolean;
}

/**
 * A turned shape: `points` from its foot to its last point swept round `sides` sides, the color
 * running from point to point. Going up is an outside, going down again an inside (a basin's wall is
 * up the outside, over the rim and down the inside), and a level run is a floor or a rim.
 */
function turned(s: ShapeBuilder, points: readonly Turn[], sides: number, o: TurnedOptions = {}): void {
  const { x = 0, z = 0, turn = 0, flute = 0, flat = false } = o;
  // From afar every other point of a long profile is plenty.
  if (s.low && points.length > 3) points = points.filter((_, k) => k % 2 === 0 || k === points.length - 1);
  const profile = points;
  const angle = (j: number): number => turn + (j / sides) * TAU;
  const at = (j: number, r: number, y: number): V3 => {
    const k = r * (1 + (j % 2 ? -flute : flute));
    return [x + Math.cos(angle(j)) * k, y, z + Math.sin(angle(j)) * k];
  };
  for (let k = 0; k + 1 < profile.length; k++) {
    const [r0, y0, h0] = profile[k]!;
    const [r1, y1, h1] = profile[k + 1]!;
    const out = y1 - y0;
    const up = r0 - r1;
    const facing = (a: number): V3 => unit(Math.cos(a) * out, up, Math.sin(a) * out);
    for (let j = 0; j < sides; j++) {
      const mid = facing((angle(j) + angle(j + 1)) / 2);
      const na = flat ? mid : facing(angle(j));
      const nb = flat ? mid : facing(angle(j + 1));
      const a0 = at(j, r0, y0);
      const b0 = at((j + 1) % sides, r0, y0);
      const a1 = at(j, r1, y1);
      const b1 = at((j + 1) % sides, r1, y1);
      if (r0 > 0) s.triNv(a0, b0, r1 > 0 ? b1 : a1, na, nb, r1 > 0 ? nb : mid, h0, h0, h1, mid);
      if (r1 > 0) s.triNv(a0, b1, a1, r0 > 0 ? na : mid, nb, na, h0, h1, h1, mid);
    }
  }
}

/** The colors water has here: clear at the rim, deep in the middle, white where it falls. */
const WATER = { rim: 0x8fd0d2, body: palette.water, deep: palette.waterDeep, foam: palette.foam } as const;

/** A ribbon of falling water from a to b, bowed out by `bow` on the way, seen from both sides. */
function fall(s: ShapeBuilder, a: V3, b: V3, bow: number, wide: number): void {
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const l = Math.hypot(dx, dz) || 1;
  const n = 3;
  const at = (t: number): V3 => [
    a[0] + dx * (t + bow * t * (1 - t)),
    a[1] + (b[1] - a[1]) * t * t,
    a[2] + dz * (t + bow * t * (1 - t)),
  ];
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [i / n, (i + 1) / n];
    const [p, q] = [at(t0), at(t1)];
    const [w0, w1] = [wide * (0.6 + 0.5 * t0), wide * (0.6 + 0.5 * t1)];
    const side = (c: V3, w: number): V3 => [c[0] - (dz / l) * w, c[1], c[2] + (dx / l) * w];
    panel(
      s,
      side(p, -w0),
      side(p, w0),
      side(q, w1),
      side(q, -w1),
      mixHex(WATER.rim, WATER.foam, 0.35 + 0.6 * t1),
      mixHex(WATER.body, WATER.foam, 0.35 + 0.4 * t1),
    );
  }
}

/** A basin with no water in it: pale stone, a stain where the water stood, a few blown leaves. */
function dryFloor(s: ShapeBuilder, r: number, y: number, rnd: () => number, leaves: number): void {
  const pale = vary(palette.basinDry, rnd, 0.5);
  s.surface(SURFACE.stone);
  turned(
    s,
    [
      [r, y, palette.basinStain],
      [r * 0.72, y, pale],
      [0, y, mixHex(pale, palette.basinStain, 0.3)],
    ],
    12,
  );
  s.surface(SURFACE.plain);
  s.nearOnly(() => {
    for (let i = 0; i < leaves; i++) {
      const a = rnd() * TAU;
      const d = r * (0.25 + rnd() * 0.45);
      s.blob(Math.cos(a) * d, y + 0.004, Math.sin(a) * d, 0.022, 0.006, 0.016, vary(0xa8703a, rnd, 0.8), 0);
    }
  });
}

/**
 * A stone fountain: a round basin with a rolled rim on a stepped plinth, a turned stem, a fluted bowl
 * whose water spills over its lip, and an urn on top with a plume out of it. Resting `dry` (no well in
 * reach) the basins hold a stain and a few blown leaves.
 */
export const fountain: Kit = {
  id: 'fountain',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 23;
    const rnd = seeded(seed);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const dry = restOf(opts) === 'dry';
    // The dry look draws from its own stream, so the stone keeps its tint whether wet or dry.
    const dust = seeded(seed * 7 + 1);
    const stone = vary(mixHex(palette.stone, palette.plasterCream, 0.12), rnd, 0.5);
    const pale = mixHex(stone, palette.plasterCream, 0.5);
    const deep = mixHex(stone, palette.foundation, 0.75);
    const round = s.low ? 8 : 16;
    s.surface(SURFACE.stone);
    turned(
      s,
      [
        [0.43, 0, deep],
        [0.43, 0.03, stone],
        [0.345, 0.036, pale],
      ],
      8,
      { flat: true, turn: Math.PI / 8 },
    );
    turned(
      s,
      [
        [0.35, 0.03, deep],
        [0.325, 0.07, stone],
        [0.35, 0.125, stone],
        [0.375, 0.14, pale],
        [0.375, 0.158, pale],
        [0.325, 0.165, pale],
        [0.315, 0.12, deep],
      ],
      round,
    );
    // The stem, and the bowl in flutes like a shell.
    turned(
      s,
      [
        [0.115, 0.115, deep],
        [0.09, 0.165, stone],
        [0.045, 0.2, stone],
        [0.038, 0.29, pale],
        [0.066, 0.325, pale],
        [0.05, 0.35, deep],
      ],
      8,
    );
    turned(
      s,
      [
        [0.05, 0.34, deep],
        [0.13, 0.362, stone],
        [0.195, 0.405, stone],
        [0.212, 0.428, pale],
        [0.186, 0.436, pale],
        [0.176, 0.415, deep],
      ],
      round,
      { flute: 0.05 },
    );
    turned(
      s,
      [
        [0.034, 0.415, deep],
        [0.022, 0.5, stone],
        [0.056, 0.54, stone],
        [0.066, 0.556, pale],
        [0.04, 0.562, deep],
      ],
      8,
    );
    // A stone bud in the urn, which the plume climbs round (and which is all there is when it is dry).
    turned(
      s,
      [
        [0.018, 0.555, stone],
        [0.028, 0.605, pale],
        [0.014, 0.65, pale],
        [0, 0.675, pale],
      ],
      6,
    );
    if (dry) {
      dryFloor(s, 0.317, 0.122, dust, 4);
      dryFloor(s, 0.178, 0.417, dust, 1);
      return s.build();
    }
    s.surface(SURFACE.water);
    turned(
      s,
      [
        [0.32, 0.142, WATER.rim],
        [0.27, 0.143, mixHex(WATER.body, WATER.foam, 0.4)],
        [0.2, 0.142, WATER.body],
        [0.1, 0.142, WATER.deep],
      ],
      round,
    );
    turned(
      s,
      [
        [0.18, 0.428, WATER.rim],
        [0.03, 0.43, mixHex(WATER.body, WATER.foam, 0.3)],
      ],
      round,
      { flute: 0.05 },
    );
    s.surface(SURFACE.plain);
    // Over the bowl's lip at every other flute, and up out of the urn in a plume.
    s.nearOnly(() => {
      const spills = 8;
      for (let i = 0; i < spills; i++) {
        const a = (i / spills) * TAU;
        const [ca, sa] = [Math.cos(a), Math.sin(a)];
        fall(s, [ca * 0.214, 0.43, sa * 0.214], [ca * 0.27, 0.144, sa * 0.27], 0.5, 0.017);
        // Where it lands, a ring of white.
        const w = 0.034;
        s.quad(
          [ca * 0.27 - w, 0.147, sa * 0.27],
          [ca * 0.27, 0.147, sa * 0.27 - w],
          [ca * 0.27 + w, 0.147, sa * 0.27],
          [ca * 0.27, 0.147, sa * 0.27 + w],
          WATER.foam,
          [0, 1, 0],
        );
      }
      for (let i = 0; i < 6; i++) {
        const a = ((i + 0.5) / 6) * TAU;
        const [ca, sa] = [Math.cos(a), Math.sin(a)];
        const top: V3 = [ca * 0.055, 0.66, sa * 0.055];
        beam(s, [ca * 0.03, 0.556, sa * 0.03], top, 0.007, mixHex(WATER.rim, WATER.foam, 0.7));
        fall(s, top, [ca * 0.135, 0.434, sa * 0.135], 0.4, 0.012);
      }
    });
    s.levels(
      () => {},
      () =>
        turned(
          s,
          [
            [0.05, 0.555, WATER.foam],
            [0.065, 0.63, WATER.foam],
            [0, 0.675, WATER.foam],
          ],
          5,
        ),
    );
    // What grows in the joints of the step.
    const posy = posyOf(seed);
    flowerDrifts(
      s,
      [0.7, 2.6, 4.4].map((a, i): Drift => {
        const t = a + rnd() * 0.6;
        return { x: Math.cos(t) * 0.43, z: Math.sin(t) * 0.43, r: 0.05, h: 0.07, hex: posy[i]! };
      }),
      seed,
      { y: 0.008, leaves: 9, petals: 8, blooms: 1, far: false },
    );
    return s.build();
  },
};

/**
 * An octagonal gazebo: a boarded floor on a stone plinth, white posts with a balustrade between them
 * and scalloped fretwork under the eaves, a copper-green roof that sweeps up in an ogee to a little
 * lantern of its own, and roses up two of its posts. The bay facing +z is open, with steps.
 */
export const gazebo: Kit = {
  id: 'gazebo',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 517;
    const rnd = seeded(seed);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const white = vary(palette.plasterCream, rnd, 0.15);
    const shade = mixHex(white, 0x8a86a8, 0.3);
    const roof = vary(palette.teal, rnd, 0.2);
    const pale = mixHex(roof, 0xe8f2dc, 0.4);
    const deep = mixHex(roof, 0x1f4a58, 0.35);
    const flat = { flat: true, turn: Math.PI / 8 } as const;
    const r = 0.41;
    s.surface(SURFACE.stone);
    turned(
      s,
      [
        [r + 0.035, 0, palette.foundation],
        [r + 0.035, 0.03, palette.stone],
        [r + 0.02, 0.034, palette.stone],
      ],
      8,
      flat,
    );
    s.surface(SURFACE.woodGrain);
    const floor = vary(palette.wood, rnd, 0.3);
    turned(
      s,
      [
        [r + 0.02, 0.03, mixHex(floor, palette.darkWood, 0.5)],
        [r + 0.02, 0.072, floor],
        [0, 0.074, mixHex(floor, palette.plasterCream, 0.2)],
      ],
      8,
      flat,
    );
    s.box(-0.11, 0, r - 0.03, 0.11, 0.05, r + 0.035, floor);
    s.box(-0.12, 0, r + 0.035, 0.12, 0.025, r + 0.085, mixHex(floor, palette.darkWood, 0.2));

    const post = (i: number): [number, number] => {
      const a = (i / 8) * TAU + Math.PI / 8;
      return [Math.cos(a) * r, Math.sin(a) * r];
    };
    s.surface(SURFACE.paintedWood);
    for (let i = 0; i < 8; i++) {
      const [x, z] = post(i);
      const [x2, z2] = post(i + 1);
      s.levels(
        () => {
          s.box(x - 0.024, 0.07, z - 0.024, x + 0.024, 0.13, z + 0.024, white, 'b');
          s.box(x - 0.014, 0.13, z - 0.014, x + 0.014, 0.52, z + 0.014, white, 'bt');
          s.box(x - 0.022, 0.5, z - 0.022, x + 0.022, 0.525, z + 0.022, white, 't');
        },
        () => farBox(s, x - 0.018, 0.07, z - 0.018, x + 0.018, 0.56, z + 0.018, white, 'bt'),
      );
      const along = (t: number, y: number, out = 1): V3 => [
        (x + (x2 - x) * t) * out,
        y,
        (z + (z2 - z) * t) * out,
      ];
      s.nearOnly(() => {
        // Fretwork: a frieze whose lower edge hangs in scallops, and a bracket at each post.
        panel(s, along(0, 0.54), along(1, 0.54), along(1, 0.575), along(0, 0.575), white, shade);
        for (let k = 0; k < 5; k++) {
          const [t0, t1] = [k / 5, (k + 1) / 5];
          const m = along((t0 + t1) / 2, 0.515);
          s.tri(along(t0, 0.54), along(t1, 0.54), m, white, [x + x2, 0, z + z2]);
          s.tri(along(t0, 0.54), along(t1, 0.54), m, shade, [-x - x2, 0, -z - z2]);
        }
        for (const [t0, t1] of [
          [0.04, 0.24],
          [0.96, 0.76],
        ] as const) {
          const corner = [along(t0, 0.54), along(t1, 0.54), along(t0, 0.44)] as const;
          s.tri(...corner, white, [x + x2, 0, z + z2]);
          s.tri(...corner, shade, [-x - x2, 0, -z - z2]);
        }
        // The balustrade; the front bay stays open for the steps.
        if (i === 1) return;
        for (const [y0, y1] of [
          [0.1, 0.118],
          [0.215, 0.24],
        ] as const) {
          panel(
            s,
            along(0, y0, 1.02),
            along(1, y0, 1.02),
            along(1, y1, 1.02),
            along(0, y1, 1.02),
            white,
            shade,
          );
          s.quad(
            along(0, y1, 1.02),
            along(1, y1, 1.02),
            along(1, y1, 0.96),
            along(0, y1, 0.96),
            white,
            [0, 1, 0],
          );
        }
        for (let k = 1; k <= 5; k++) {
          const t = k / 6;
          panel(
            s,
            along(t - 0.022, 0.118),
            along(t + 0.022, 0.118),
            along(t + 0.022, 0.215),
            along(t - 0.022, 0.215),
            white,
            shade,
          );
        }
      });
    }

    // The roof: a boarded soffit, then an ogee, steep to the lantern and flaring at the eaves.
    turned(
      s,
      [
        [r - 0.03, 0.57, shade],
        [r + 0.105, 0.57, white],
        [r + 0.11, 0.6, white],
      ].map(([a, b, c]): Turn => [a!, b!, c!]),
      8,
      flat,
    );
    s.surface(SURFACE.slate);
    turned(
      s,
      [
        [r + 0.115, 0.6, pale],
        [r + 0.02, 0.628, roof],
        [0.31, 0.672, roof],
        [0.2, 0.74, roof],
        [0.115, 0.83, deep],
        [0.085, 0.89, deep],
      ],
      8,
      flat,
    );
    s.surface(SURFACE.paintedWood);
    turned(
      s,
      [
        [0.07, 0.88, shade],
        [0.07, 0.96, white],
        [0.095, 0.965, white],
      ],
      8,
      flat,
    );
    s.surface(SURFACE.slate);
    turned(
      s,
      [
        [0.1, 0.965, pale],
        [0.055, 0.99, roof],
        [0.022, 1.04, deep],
        [0, 1.075, deep],
      ],
      8,
      flat,
    );
    s.surface(SURFACE.plain);
    s.nearOnly(() => {
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) / 8) * TAU + Math.PI / 8;
        const [ca, sa] = [Math.cos(a), Math.sin(a)];
        const q = (u: number, y: number): V3 => [ca * 0.0665 - sa * u, y, sa * 0.0665 + ca * u];
        s.quad(q(-0.014, 0.9), q(0.014, 0.9), q(0.014, 0.945), q(-0.014, 0.945), palette.windowDay, [
          ca,
          0,
          sa,
        ]);
      }
      beam(s, [0, 1.06, 0], [0, 1.12, 0], 0.005, palette.mustard);
      s.blob(0, 1.13, 0, 0.018, 0.018, 0.018, palette.mustard, 0);
      // A lantern hung over the floor.
      beam(s, [0, 0.52, 0], [0, 0.6, 0], 0.003, palette.metal);
      s.blob(0, 0.49, 0, 0.026, 0.034, 0.026, palette.lantern, 0);
    });
    const posy = posyOf(seed + 1);
    for (const i of [3, 6]) {
      const [x, z] = post(i);
      climber(
        s,
        [
          [x * 1.06, 0.05, z * 1.06],
          [x * 1.07, 0.22, z * 1.07],
          [x * 1.05, 0.42, z * 1.05],
          [x * 1.16, 0.6, z * 1.16],
        ],
        0.045,
        seed + i,
        { posy: [posy[i % 2]!, posy[(i % 2) + 1]!], leaves: 42, petals: 34, blooms: 9 },
      );
    }
    // Grown to the villagers' scale (they sit and stand at it).
    s.scale(1.2);
    return s.build();
  },
};

/** A duck facing `turn` on the water at y: a boat of a body with its tail up, a neck, a head and a bill. */
function duck(
  s: ShapeBuilder,
  at: V3,
  turn: number,
  k: number,
  colors: { body: number; back: number; head: number; ring?: number },
): void {
  const [c, sn] = [Math.cos(turn), Math.sin(turn)];
  const p = (f: number, y: number, w: number): V3 => [
    at[0] + (c * f - sn * w) * k,
    at[1] + y * k,
    at[2] + (sn * f + c * w) * k,
  ];
  const { body, back, head, ring } = colors;
  // The hull: prow, two shoulders, two flanks and a cocked tail, a back above and the water below.
  const prow = p(0.055, 0.022, 0);
  const tail = p(-0.075, 0.05, 0);
  const crest = p(0.0, 0.056, 0);
  for (const w of [-1, 1]) {
    const shoulder = p(0.02, 0.028, w * 0.036);
    const flank = p(-0.035, 0.028, w * 0.032);
    const low = p(0, -0.004, w * 0.024);
    const side: V3 = [-sn * w, 0.6, c * w];
    const under: V3 = [-sn * w, -0.4, c * w];
    s.triNv(prow, shoulder, crest, [c, 0.6, sn], side, [0, 1, 0], body, body, back);
    s.triNv(shoulder, flank, crest, side, side, [0, 1, 0], body, back, back);
    s.triNv(flank, tail, crest, side, [-c, 0.6, -sn], [0, 1, 0], back, mixHex(back, 0xffffff, 0.3), back);
    s.triNv(prow, shoulder, low, [c, 0, sn], side, under, body, body, body, under);
    s.triNv(shoulder, flank, low, side, side, under, body, back, body, under);
    s.triNv(flank, tail, low, side, side, under, back, back, body, under);
  }
  const neck = p(0.042, 0.03, 0);
  const crown = p(0.056, 0.088, 0);
  beam(s, neck, [crown[0], crown[1] - 0.012 * k, crown[2]], 0.011 * k, ring ?? body);
  s.blob(crown[0], crown[1], crown[2], 0.021 * k, 0.02 * k, 0.021 * k, head, 0);
  const bill = p(0.086, 0.082, 0);
  for (const w of [-1, 1])
    s.tri(p(0.07, 0.088, 0), p(0.07, 0.08, w * 0.012), bill, palette.mustard, [
      -sn * w * 0.4,
      1,
      c * w * 0.4,
    ]);
}

/**
 * A duck pond: a hollow in the grass with a trodden, sandy lip, water going from clear to deep,
 * bulrushes and flag irises at one end, lily pads, a few old stones, a duck house on legs with its
 * ramp down, a mallard and his duck, and three ducklings behind her in a line.
 */
export const duckPond: Kit = {
  id: 'duck-pond',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 511;
    const rnd = seeded(seed);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const [w1, w2] = [rnd() * TAU, rnd() * TAU];
    const shore = (a: number): number =>
      0.36 * (1 + 0.075 * Math.sin(2 * a + w1) + 0.05 * Math.sin(3 * a + w2));
    const sides = s.low ? 10 : 20;
    const ring = (k: number, y: number): V3[] =>
      Array.from({ length: sides }, (_, j): V3 => {
        const a = (j / sides) * TAU;
        return [Math.cos(a) * shore(a) * k, y, Math.sin(a) * shore(a) * k];
      });
    /** A band between two rings, its color running from the first to the second. */
    const band = (outer: V3[], inner: V3[], ho: number, hi: number, tip: number): void => {
      for (let j = 0; j < sides; j++) {
        const i = (j + 1) % sides;
        const a = ((j + 0.5) / sides) * TAU;
        const n = unit(Math.cos(a) * tip, 1, Math.sin(a) * tip);
        s.triNv(outer[j]!, outer[i]!, inner[i]!, n, n, n, ho, ho, hi, n);
        s.triNv(outer[j]!, inner[i]!, inner[j]!, n, n, n, ho, hi, hi, n);
      }
    };
    const sand = vary(mixHex(palette.sand, palette.path, 0.4), rnd, 0.3);
    const turf = mixHex(palette.grass, 0x86a94e, 0.4);
    s.surface(SURFACE.grass);
    band(ring(1.15, 0.001), ring(1.06, 0.022), palette.grass, turf, 0.7);
    s.surface(SURFACE.dirt);
    band(ring(1.06, 0.022), ring(0.95, 0.01), sand, mixHex(sand, palette.soil, 0.45), -0.5);
    s.surface(SURFACE.water);
    const [w, x, y] = [ring(0.99, 0.0165), ring(0.72, 0.0165), ring(0.38, 0.0165)];
    band(w, x, 0xa9d8cf, palette.water, 0);
    band(x, y, palette.water, palette.waterDeep, 0);
    const mid: V3 = [0, 0.0165, 0];
    for (let j = 0; j < sides; j++)
      s.triNv(
        y[j]!,
        y[(j + 1) % sides]!,
        mid,
        [0, 1, 0],
        [0, 1, 0],
        [0, 1, 0],
        palette.waterDeep,
        palette.waterDeep,
        mixHex(palette.waterDeep, 0x2b6f92, 0.5),
      );
    // Old stones along two stretches of the bank, never all the way round.
    s.surface(SURFACE.stone);
    for (const [from, n] of [
      [0.5, 3],
      [3.5, 4],
    ] as const)
      for (let i = 0; i < n; i++) {
        const a = from + i * 0.24 + rnd() * 0.08;
        const k = 0.035 + rnd() * 0.022;
        const d = shore(a) * 1.02;
        const moss = rnd() < 0.5 ? palette.roofMoss : undefined;
        s.blob(
          Math.cos(a) * d,
          k * 0.86,
          Math.sin(a) * d,
          k * 1.2,
          k * 0.75,
          k,
          vary(palette.stone, rnd, 0.5),
          0,
          rnd,
          0.2,
          moss,
        );
      }

    s.nearOnly(() => {
      const near = seeded(seed * 13 + 3);
      // Lily pads, each with its notch, and two of them in flower.
      s.surface(SURFACE.leaf);
      const pads: [number, number, number][] = [
        [-0.17, 0.1, 0.042],
        [-0.22, 0.02, 0.034],
        [-0.12, 0.17, 0.03],
        [0.07, -0.22, 0.036],
        [0.0, -0.25, 0.026],
      ];
      for (const [px, pz, r] of pads) {
        const notch = near() * TAU;
        const green = vary(0x7fae58, near, 0.7);
        for (let i = 0; i < 6; i++) {
          const a0 = notch + 0.35 + (i / 6) * (TAU - 0.5);
          const a1 = notch + 0.35 + ((i + 1) / 6) * (TAU - 0.5);
          s.tri(
            [px, 0.02, pz],
            [px + Math.cos(a0) * r, 0.022, pz + Math.sin(a0) * r],
            [px + Math.cos(a1) * r, 0.022, pz + Math.sin(a1) * r],
            i % 2 ? green : mixHex(green, 0xd9e27a, 0.16),
            [0, 1, 0],
          );
        }
      }
      s.surface(SURFACE.flowers);
      s.bloom(-0.17, 0.034, 0.1, 0.022, 0.02, 0xf7c9d6);
      s.bloom(0.07, 0.034, -0.22, 0.02, 0.02, 0xfbf3e6);
      // Bulrushes and flag irises crowd one end.
      s.surface(SURFACE.leaf);
      for (let i = 0; i < 15; i++) {
        const a = 0.55 + near() * 0.95;
        const d = shore(a) * (0.86 + near() * 0.24);
        const h = 0.13 + near() * 0.13;
        s.grassBlade(
          Math.cos(a) * d,
          Math.sin(a) * d,
          h,
          0.016,
          0.02 + near() * 0.05,
          near() * TAU,
          0x5d8a4e,
          0xb5c96c,
          2,
        );
      }
      for (let i = 0; i < 4; i++) {
        const a = 0.65 + (i / 4) * 0.8;
        const d = shore(a) * (0.94 + near() * 0.12);
        const [bx, bz] = [Math.cos(a) * d, Math.sin(a) * d];
        const h = 0.2 + near() * 0.07;
        s.surface(SURFACE.leaf);
        s.blade(bx, bz, h, 0.009, 0, near() * TAU, 0x7f9a52);
        s.surface(SURFACE.plain);
        s.cylinder(bx, bz, 0.011, 0.009, h - 0.055, h, 0x6b4a30, 4);
      }
      // The duck house, on legs over the edge, its door to the water.
      const hx = -0.25;
      const hz = -0.24;
      s.surface(SURFACE.woodGrain);
      const wood = vary(palette.wood, near, 0.4);
      for (const [lx, lz] of [
        [-0.055, -0.045],
        [0.055, -0.045],
        [-0.055, 0.045],
        [0.055, 0.045],
      ] as const)
        s.box(
          hx + lx - 0.006,
          0,
          hz + lz - 0.006,
          hx + lx + 0.006,
          0.06,
          hz + lz + 0.006,
          palette.darkWood,
          'bt',
        );
      s.box(hx - 0.075, 0.06, hz - 0.06, hx + 0.085, 0.07, hz + 0.06, palette.darkWood);
      s.surface(SURFACE.paintedWood);
      s.box(
        hx - 0.06,
        0.07,
        hz - 0.05,
        hx + 0.05,
        0.13,
        hz + 0.05,
        vary(palette.plasterSky, near, 0.3),
        'bt',
      );
      s.surface(SURFACE.tile);
      s.gable(
        hx - 0.075,
        hz - 0.068,
        hx + 0.066,
        hz + 0.068,
        0.128,
        0.19,
        vary(palette.roofTerracotta, near, 0.4),
        true,
      );
      s.surface(SURFACE.plain);
      s.box(hx + 0.049, 0.07, hz - 0.018, hx + 0.052, 0.112, hz + 0.018, palette.ink, 'lb');
      s.surface(SURFACE.woodGrain);
      panel(
        s,
        [hx + 0.08, 0.066, hz - 0.02],
        [hx + 0.08, 0.066, hz + 0.02],
        [hx + 0.17, 0.018, hz + 0.05],
        [hx + 0.17, 0.018, hz + 0.01],
        wood,
      );
      s.surface(SURFACE.plain);
      const water = 0.02;
      duck(s, [0.15, water, 0.05], 2.5, 1.05, {
        body: 0xb9b2a2,
        back: 0x8a7258,
        head: 0x2f7a58,
        ring: 0xf4efe2,
      });
      const mother = { body: palette.white, back: 0xf4efe2, head: palette.white };
      duck(s, [-0.005, water, 0.02], 0.25, 1.1, mother);
      const chick = { body: 0xf4d76a, back: 0xe6bf52, head: 0xf4d76a };
      for (let i = 0; i < 3; i++)
        duck(s, [-0.095 - i * 0.052, water, 0 - i * 0.014 + (i % 2) * 0.012], 0.25, 0.5, chick);
    });
    s.levels(
      () => {},
      () => {
        s.blob(0.0, 0.05, 0.02, 0.07, 0.035, 0.045, palette.white, 0);
        s.surface(SURFACE.leaf);
        s.blob(0.2, 0.09, 0.28, 0.1, 0.1, 0.07, 0x7f9a52, 0);
        s.surface(SURFACE.plain);
        s.gable(-0.325, -0.31, -0.18, -0.17, 0.07, 0.19, palette.roofTerracotta, true);
      },
    );
    const posy = [0xf3d35b, 0x6a7fd0, 0xf6f0e2];
    flowerDrifts(
      s,
      [2.1, 4.75, 5.6].map((a, i): Drift => {
        const t = a + rnd() * 0.3;
        const d = shore(t) * 1.1;
        return { x: Math.cos(t) * d, z: Math.sin(t) * d, r: 0.055 + rnd() * 0.02, h: 0.09, hex: posy[i]! };
      }),
      seed,
      { y: 0.028, leaves: 11, petals: 10, blooms: 2 },
    );
    // Grown to the villagers' scale.
    s.scale(1.2);
    return s.build();
  },
};

/**
 * A wishing well: a ring of laid stones under a worn coping, dark water a long way down, two braced
 * posts with a windlass, its crank and a bucket on the rope, and a little shingled roof that has begun
 * to sag, with ferns and flowers in the damp at its foot.
 */
export const wishingWell: Kit = {
  id: 'wishing-well',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 505;
    const rnd = seeded(seed);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const stone = vary(palette.stone, rnd, 0.3);
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        // Three courses of stones, each its own size and color, breaking joint with the one below.
        const lay = seeded(seed * 3 + 1);
        const n = 11;
        for (let row = 0; row < 3; row++) {
          const [y0, y1] = [row * 0.058, (row + 1) * 0.058];
          for (let i = 0; i < n; i++) {
            const a0 = ((i + row * 0.5 + 0.04) / n) * TAU;
            const a1 = ((i + row * 0.5 + 0.96) / n) * TAU;
            const r = 0.186 - row * 0.004 + lay() * 0.012;
            const hex = mixHex(
              vary(stone, lay, 0.9),
              row === 0 ? palette.roofMoss : stone,
              row === 0 ? 0.3 : 0,
            );
            const p = (a: number, d: number, y: number): V3 => [Math.cos(a) * d, y, Math.sin(a) * d];
            const am = (a0 + a1) / 2;
            const out: V3 = [Math.cos(am), 0.15, Math.sin(am)];
            s.quad(p(a0, r, y0), p(a1, r, y0), p(a1, r, y1 - 0.004), p(a0, r, y1 - 0.004), hex, out);
            s.quad(
              p(a0, r, y1 - 0.004),
              p(a1, r, y1 - 0.004),
              p(a1, r - 0.03, y1),
              p(a0, r - 0.03, y1),
              mixHex(hex, palette.plasterCream, 0.2),
              [out[0] * 0.5, 1, out[2] * 0.5],
            );
          }
        }
        turned(
          s,
          [
            [0.176, 0, palette.foundation],
            [0.172, 0.17, palette.foundation],
          ],
          n,
        );
      },
      () =>
        turned(
          s,
          [
            [0.19, 0, mixHex(stone, palette.foundation, 0.4)],
            [0.185, 0.17, stone],
          ],
          7,
        ),
    );
    const coping = mixHex(stone, palette.plasterCream, 0.35);
    turned(
      s,
      [
        [0.18, 0.168, stone],
        [0.206, 0.176, coping],
        [0.204, 0.198, coping],
        [0.15, 0.204, coping],
        [0.144, 0.1, palette.foundation],
      ],
      s.low ? 7 : 12,
    );
    s.surface(SURFACE.water);
    turned(
      s,
      [
        [0.146, 0.115, 0x2c6278],
        [0, 0.115, 0x3a7f95],
      ],
      s.low ? 7 : 12,
    );

    s.surface(SURFACE.woodGrain);
    const wood = vary(palette.wood, rnd, 0.4);
    const old = mixHex(wood, palette.darkWood, 0.45);
    for (const x of [-0.19, 0.19]) {
      s.box(x - 0.017, 0.17, -0.02, x + 0.017, 0.5, 0.02, wood);
      s.nearOnly(() => {
        for (const z of [-1, 1]) beam(s, [x, 0.38, 0], [x, 0.49, z * 0.1], 0.009, old);
      });
    }
    s.nearOnly(() => {
      cylX(s, -0.175, 0.175, 0.39, 0, 0.02, old, 7, wood);
      // The crank, the turns of rope on the barrel, and the bucket on its line.
      beam(s, [0.19, 0.39, 0], [0.235, 0.39, 0], 0.006, palette.metal);
      beam(s, [0.235, 0.39, 0], [0.235, 0.335, 0.035], 0.006, palette.metal);
      beam(s, [0.235, 0.335, 0.035], [0.27, 0.335, 0.035], 0.007, old);
      cylX(s, -0.035, 0.03, 0.39, 0, 0.026, 0xc9b083, 7);
      beam(s, [0, 0.37, 0], [0, 0.315, 0], 0.003, 0xbfa27a);
      turned(
        s,
        [
          [0.03, 0.232, old],
          [0.036, 0.256, wood],
          [0.0375, 0.26, palette.metal],
          [0.0375, 0.27, palette.metal],
          [0.042, 0.295, wood],
          [0.034, 0.292, palette.ink],
        ],
        8,
      );
      for (const x of [-1, 1]) beam(s, [x * 0.038, 0.292, 0], [0, 0.32, 0], 0.003, palette.metal);
    });

    // The roof: shingles laid in courses down each slope, the ridge a hand low in the middle.
    const tile = vary(palette.roofTerracotta, rnd, 0.4);
    s.surface(SURFACE.tile);
    s.levels(
      () => {
        const lay = seeded(seed * 5 + 2);
        const cols = 5;
        const rows = 4;
        const halfX = 0.26;
        const ridge = (x: number): number => 0.645 - 0.022 * (1 - (x / halfX) ** 2);
        for (const side of [-1, 1]) {
          const out: V3 = [0, 0.75, side * 0.66];
          const at = (u: number, v: number, lift: number): V3 => {
            const x = -halfX + u * 2 * halfX;
            return [x, ridge(x) - 0.15 * v - 0.012 * v * v + lift, side * (0.005 + 0.165 * v)];
          };
          for (let k = 0; k < rows; k++)
            for (let i = 0; i < cols; i++) {
              const shift = k % 2 ? 0.5 / cols : 0;
              const u0 = Math.max(0, i / cols - shift);
              const u1 = i === cols - 1 ? 1 : (i + 1) / cols - shift;
              const hang = lay() * 0.03;
              const hex = mixHex(vary(tile, lay, 1.1), palette.roofMoss, k === 3 && lay() < 0.5 ? 0.4 : 0);
              s.quad(
                at(u0, k / rows - 0.02, 0),
                at(u1, k / rows - 0.02, 0),
                at(u1, (k + 1) / rows + hang, 0.008),
                at(u0, (k + 1) / rows + hang, 0.008),
                hex,
                out,
              );
            }
        }
        s.surface(SURFACE.woodGrain);
        for (const x of [-1, 1]) {
          s.tri([x * 0.245, 0.5, -0.15], [x * 0.245, 0.5, 0.15], [x * 0.245, 0.635, 0], wood, [x, 0, 0]);
          for (const z of [-1, 1]) beam(s, [x * 0.262, 0.49, z * 0.178], [x * 0.262, 0.652, 0], 0.008, old);
        }
        // The underside of the slopes, for anyone looking up from the path.
        for (const z of [-1, 1])
          s.quad(
            [-0.26, 0.485, z * 0.17],
            [0.26, 0.485, z * 0.17],
            [0.26, 0.625, 0],
            [-0.26, 0.625, 0],
            old,
            [0, -1, -z],
          );
        beam(s, [-0.27, 0.65, 0], [0, 0.628, 0], 0.011, old);
        beam(s, [0, 0.628, 0], [0.27, 0.65, 0], 0.011, old);
      },
      () => s.gable(-0.26, -0.17, 0.26, 0.17, 0.49, 0.645, tile, true),
    );
    s.surface(SURFACE.plain);
    const posy = posyOf(seed);
    flowerDrifts(
      s,
      [0.5, 1.35, 3.3, 4.6].map((a, i): Drift => {
        const t = a + rnd() * 0.5;
        return {
          x: Math.cos(t) * 0.225,
          z: Math.sin(t) * 0.225,
          r: 0.05,
          h: 0.075 + rnd() * 0.03,
          hex: posy[i % 4]!,
        };
      }),
      seed,
      { leaves: 10, petals: 9, blooms: 1, far: false },
    );
    s.nearOnly(() => {
      const near = seeded(seed * 11 + 5);
      s.surface(SURFACE.leaf);
      for (const a of [2.4, 5.7])
        for (let i = 0; i < 6; i++) {
          const dir = (i / 6) * TAU + near() * 0.6;
          s.grassBlade(
            Math.cos(a) * 0.215,
            Math.sin(a) * 0.215,
            0.07 + near() * 0.04,
            0.026,
            0.06,
            dir,
            0x4f8a55,
            0xa6c96a,
            2,
          );
        }
      s.surface(SURFACE.plain);
    });
    return s.build();
  },
};

/**
 * Clipped box: an ellipsoid of leaves cut close, round-shaded and lit from above, with a nap of short
 * strokes over it so its edge is leaf and not plastic. `near` strokes scale with its size.
 */
function clipped(s: ShapeBuilder, c: V3, r: V3, leaf: number, seed: number, strokes: number): void {
  const mesh = ico(s.low ? 0 : 1);
  const at = mesh.verts.map((d): V3 => {
    const k = lumpRadius(d, seed, 0.035);
    return [c[0] + d[0] * r[0] * k, c[1] + d[1] * r[1] * k, c[2] + d[2] * r[2] * k];
  });
  const n = mesh.verts.map((d) => unit(d[0] / r[0], d[1] / r[1], d[2] / r[2]));
  const lit = n.map((d) => leafRamp(leaf, 0.14 + 0.62 * (d[1] * 0.5 + 0.5)));
  s.surface(SURFACE.leaf);
  for (const [a, b, d] of mesh.faces)
    s.triNv(at[a]!, at[b]!, at[d]!, n[a]!, n[b]!, n[d]!, lit[a]!, lit[b]!, lit[d]!);
  s.nearOnly(() =>
    brushDabs(
      s,
      [{ center: c, radii: [r[0] * 1.01, r[1] * 1.01, r[2] * 1.01], color: leafRamp(leaf, 0.56) }],
      {
        count: strokes,
        size: 0.036,
        tintSpread: 0.3,
        skyLighten: 1,
        gaps: 0,
        thin: 1,
        seed,
        lift: 0,
        stretch: 1,
      },
    ),
  );
  s.surface(SURFACE.plain);
}

/** A stone urn on a foot, soil in it, its lip at y 0.15. */
function urn(s: ShapeBuilder, stone: number, sides: number): void {
  const pale = mixHex(stone, palette.plasterCream, 0.4);
  const deep = mixHex(stone, palette.foundation, 0.6);
  s.surface(SURFACE.stone);
  turned(
    s,
    [
      [0.11, 0, deep],
      [0.11, 0.02, stone],
      [0.075, 0.034, deep],
      [0.115, 0.07, stone],
      [0.142, 0.118, stone],
      [0.16, 0.13, pale],
      [0.158, 0.148, pale],
      [0.128, 0.15, pale],
    ],
    sides,
  );
  s.surface(SURFACE.dirt);
  turned(
    s,
    [
      [0.13, 0.146, palette.soil],
      [0, 0.152, mixHex(palette.soil, palette.ink, 0.2)],
    ],
    sides,
  );
  s.surface(SURFACE.plain);
}

/**
 * A tree a gardener has shaped, in a stone urn with something flowering at its foot: by its seed two
 * rounds and a ball on a clean stem, a cone with a spiral cut round it, or one great round. Box, an
 * evergreen, so it stays this green all year (unlike the ornamental cherry, `cherry-tree`, whose crown
 * follows the calendar through `params.leaf`).
 */
export const ornamentalTree: Kit = {
  id: 'ornamental-tree',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 34;
    const rnd = seeded(seed);
    const leaf = vary(0x5f9548, rnd, 0.5);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    urn(s, vary(palette.stone, rnd, 0.3), s.low ? 6 : 10);
    const form = Math.abs(Math.floor(seed)) % 3;
    const stem = mixHex(palette.bark, palette.wood, 0.3);
    s.surface(SURFACE.timber);
    s.cylinder(0, 0, 0.02, 0.016, 0.15, form === 1 ? 0.25 : 0.62, stem, s.low ? 3 : 6);
    if (form === 0) {
      clipped(s, [0, 0.34, 0], [0.165, 0.13, 0.165], mixHex(leaf, 0x2e4a24, 0.12), seed + 1, 130);
      clipped(s, [0, 0.58, 0], [0.115, 0.1, 0.115], leaf, seed + 2, 70);
      s.surface(SURFACE.leaf);
      s.blob(0, 0.735, 0, 0.05, 0.052, 0.05, leafRamp(leaf, 0.66), 0);
    } else if (form === 1) {
      // The spiral: a cone in tiers, each turned on from the last, a lit shelf over a deep cut.
      s.surface(SURFACE.leaf);
      const tiers = s.low ? 4 : 8;
      const sides = s.low ? 6 : 10;
      for (let k = 0; k < tiers; k++) {
        const t = k / tiers;
        const h = 0.6 / tiers;
        const y = 0.2 + t * 0.6;
        const r = 0.155 * (1 - t * 0.88);
        turned(
          s,
          [
            [r * 0.62, y, leafRamp(leaf, 0.12)],
            [r, y + h * 0.3, leafRamp(leaf, 0.4)],
            [r * 0.92, y + h * 0.7, leafRamp(leaf, 0.72)],
            [r * 0.5, y + h * 1.02, leafRamp(leaf, 0.62)],
          ],
          sides,
          { turn: k * 0.5, flute: 0.03, x: Math.cos(k * 1.1) * 0.012, z: Math.sin(k * 1.1) * 0.012 },
        );
      }
      s.blob(0, 0.815, 0, 0.026, 0.034, 0.026, leafRamp(leaf, 0.72), 0);
    } else {
      clipped(s, [0, 0.6, 0], [0.18, 0.17, 0.18], leaf, seed + 1, 190);
    }
    s.surface(SURFACE.plain);
    const posy = posyOf(seed);
    flowerDrifts(
      s,
      [0.3, 1.9, 3.3, 4.9].map((a, i): Drift => ({
        x: Math.cos(a) * 0.1,
        z: Math.sin(a) * 0.1,
        r: 0.05,
        h: 0.06,
        hex: posy[i % 2]!,
      })),
      seed,
      { y: 0.14, leaves: 8, petals: 8, blooms: 1, far: false },
    );
    return s.build();
  },
};

/**
 * A box hedge clipped into a sitting hare, ears up, on a square clipped plinth of its own, in a
 * terracotta-edged bed with lavender at the corners. Somebody has a steady hand and a great deal of
 * patience.
 */
export const topiary: Kit = {
  id: 'topiary',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 537;
    const rnd = seeded(seed);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const leaf = vary(mixHex(palette.leaf, palette.pine, 0.28), rnd, 0.3);
    s.surface(SURFACE.terracotta);
    s.box(-0.19, 0, -0.19, 0.19, 0.035, 0.19, vary(palette.roofTerracotta, rnd, 0.3), 'b');
    s.surface(SURFACE.dirt);
    s.quad(
      [-0.17, 0.037, -0.17],
      [0.17, 0.037, -0.17],
      [0.17, 0.037, 0.17],
      [-0.17, 0.037, 0.17],
      palette.soil,
      [0, 1, 0],
    );
    // The plinth, clipped square with its edges just off true.
    s.surface(SURFACE.leaf);
    const [foot, lip] = [leafRamp(leaf, 0.18), leafRamp(leaf, 0.5)];
    turned(
      s,
      [
        [0.175, 0.036, foot],
        [0.18, 0.12, lip],
        [0.165, 0.14, leafRamp(leaf, 0.72)],
        [0, 0.145, leafRamp(leaf, 0.6)],
      ],
      4,
      { flat: true, turn: Math.PI / 4 },
    );
    const part = (c: V3, r: V3, k: number, strokes: number): void =>
      clipped(s, c, r, leaf, seed + k, strokes);
    // Haunches, back, chest, head, two ears and a scut, the hare looking along +x.
    part([-0.045, 0.225, 0], [0.1, 0.09, 0.085], 1, 80);
    part([0.035, 0.27, 0], [0.064, 0.1, 0.06], 2, 46);
    part([0.075, 0.385, 0], [0.062, 0.054, 0.05], 3, 36);
    s.surface(SURFACE.leaf);
    const ear = leafRamp(leaf, 0.72);
    s.blob(0.128, 0.375, 0, 0.026, 0.024, 0.024, leafRamp(leaf, 0.6), 0);
    for (const z of [-1, 1]) {
      s.blob(0.045, 0.488, z * 0.036, 0.022, 0.078, 0.02, ear, s.low ? 0 : 1);
      s.blob(0.085, 0.165, z * 0.042, 0.04, 0.024, 0.022, leafRamp(leaf, 0.5), 0);
    }
    s.blob(-0.14, 0.2, 0, 0.032, 0.032, 0.032, leafRamp(leaf, 0.8), 0);
    s.surface(SURFACE.plain);
    flowerDrifts(
      s,
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([x, z]): Drift => ({ x: x! * 0.15, z: z! * 0.15, r: 0.036, h: 0.1, hex: 0x9a86cf })),
      seed,
      { y: 0.03, leaves: 8, petals: 8, blooms: 1, far: false },
    );
    return s.build();
  },
};
