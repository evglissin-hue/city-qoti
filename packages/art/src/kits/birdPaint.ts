// The birds of the air and of the water, on the brushes of kits/birdForm.ts: a swallow, a gray goose, a crow, a
// kestrel, a barn owl, a robin, the white stork, and the waterfowl (a drake and his duck, a swan, and their young).
//
// A bird in the air faces +z about its own shoulders and is one piece, body and both wings, the wings out along x: they
// beat by bending (flex.ts `setWings`), so a big bird rows with them and no hinge shows. A bird on its feet is what the
// yard's are (kits/fowl.ts `FowlArt`), and goes as they do.
import type { BufferGeometry } from 'three';
import type { V3 } from '../geometry';
import { finish, Makings, type Making, type Steps } from '../making';
import type { AnimalLevel } from './animals';
import {
  bead,
  bill,
  birdLeg,
  birdRows,
  foldedWings,
  legForm,
  neckRows,
  plume,
  spreadWings,
  tailFan,
  UP,
  type SpreadWing,
} from './birdForm';
import { blots, Hide, norm, step, tone, type Mark, type Paint } from './coat';
import { peckOf, type FowlArt } from './fowl';
import { onForm, Pelt, washed } from './pelt';

export interface FlierArt {
  /** In the air: body, head, tail and both wings. */
  body: BufferGeometry;
  /** Where the wings leave the body (how far to the side, how high) and how long they are from there. */
  wing: { x: number; y: number; length: number };
  /** The bird on its feet, wings folded, on y 0. */
  perch?: FowlArt;
}

/** The parts of a flier that all of them have, drawn from their own numbers. */
interface Air {
  size: number;
  rows: Parameters<typeof birdRows>[0];
  paint: Paint;
  marks?: readonly Mark[];
  wing: SpreadWing;
  seg?: number;
}

function* air(near: boolean, o: Air, rest: (h: Pelt) => void): Steps<FlierArt> {
  const h = new Pelt(o.size, o.size);
  const drawn = { ground: o.paint, marks: [...(o.marks ?? [])] };
  const coat = near ? drawn : washed(drawn);
  h.wear('feather');
  yield* h.forming(birdRows(o.rows), {
    rings: near ? Math.min(10, o.rows.length + 2) : Math.min(5, o.rows.length),
    seg: near ? (o.seg ?? 10) : 6,
    ends: [o.rows[0]![4] * 0.7, o.rows[o.rows.length - 1]![4] * 0.7],
    bands: 1,
    plumb: UP,
    paint: coat.ground,
    marks: coat.marks,
  });
  yield;
  h.wear('feather');
  yield* spreadWings(h, near, o.wing);
  yield;
  rest(h);
  yield;
  return {
    body: h.build(),
    wing: { x: o.wing.root[0], y: o.wing.root[1], length: o.wing.tip[0] },
  };
}

function swallow(near: boolean): Steps<FlierArt> {
  const blue = 0x27365f;
  const deep = 0x1b2542;
  const cream = 0xf4ead9;
  const rust = 0xb5532f;
  return air(
    near,
    {
      size: 0.05,
      seg: 9,
      rows: [
        [-0.056, 0.0055, -0.0035, 0.001, 0.006],
        [-0.034, 0.0105, -0.0095, 0, 0.0125],
        [-0.006, 0.0142, -0.0135, 0, 0.0162],
        [0.018, 0.0138, -0.0118, 0.001, 0.0145],
        [0.033, 0.0136, -0.0084, 0.0025, 0.0122],
        [0.045, 0.0092, -0.0052, 0.002, 0.0076],
      ],
      paint: blue,
      marks: [
        { at: (p) => -0.0008 - p[1] - 0.06 * Math.max(0, p[2] - 0.012), paint: cream },
        { at: (p) => Math.min(p[2] - 0.026, 0.0015 - p[1]), paint: rust },
        { at: (p) => 0.003 - Math.abs(p[2] - 0.0235) - Math.max(0, p[1]) * 2, paint: deep },
      ],
      wing: {
        root: [0.009, 0.005],
        arm: [
          [0, 0.017, -0.022, 0],
          [0.022, 0.0215, -0.0215, 0.003],
          [0.046, 0.022, -0.02, 0.005],
          [0.078, 0.009, -0.022, 0.006],
          [0.108, -0.012, -0.034, 0.006],
        ],
        wrist: 2,
        tip: [0.156, -0.064],
        feathers: [4, 6],
        fingers: 0,
        thick: 0.0035,
        paint: { coverts: blue, flight: deep, under: tone(cream, 0x8b8a90, 0.35), underFlight: 0x4a4c58 },
      },
    },
    (h) => {
      bill(
        h,
        near,
        [
          [0, 0.0012, 0.049],
          [0, -0.0004, 0.0568],
        ],
        [0.0022, 0.0004],
        [0.0036, 0.0004],
        0x15151a,
      );
      // The fork: a short web with white windows, a long wire at each side.
      h.wear('feather');
      for (const s of [-1, 1]) {
        plume(
          h,
          [
            [s * 0.002, 0.001, -0.054],
            [s * 0.0058, 0.001, -0.07],
            [s * 0.0085, 0.001, -0.09],
          ],
          0.0052,
          UP,
          blue,
          cream,
          { cuts: near ? 2 : 1, root: 0.8, tip: 0.4 },
        );
        plume(
          h,
          [
            [s * 0.0045, 0.0014, -0.056],
            [s * 0.0125, 0.0012, -0.095],
            [s * 0.025, 0, -0.146],
          ],
          0.0036,
          UP,
          deep,
          deep,
          { cuts: near ? 3 : 1, root: 0.9, tip: 0.15 },
        );
        if (near) bead(h, [s * 0.0096, 0.0056, 0.0365], [s, 0.3, 0.4], 0.0022);
      }
    },
  );
}

function goose(near: boolean): Steps<FlierArt> {
  const back = 0x85796b;
  const pale = 0xd4cabb;
  const dark = 0x4a433c;
  const orange = 0xe08a34;
  const edge = blots(3, 60);
  return air(
    near,
    {
      size: 0.1,
      seg: 11,
      rows: [
        [-0.136, 0.02, -0.006, 0.007, 0.019],
        [-0.1, 0.031, -0.028, 0.002, 0.036],
        [-0.04, 0.041, -0.047, -0.002, 0.051],
        [0.02, 0.042, -0.044, 0, 0.05],
        [0.07, 0.036, -0.025, 0.006, 0.034],
        [0.105, 0.03, -0.0075, 0.0115, 0.0212],
        [0.16, 0.0305, 0.0015, 0.016, 0.0148],
        [0.202, 0.036, 0.0085, 0.022, 0.0138],
        [0.226, 0.042, 0.0085, 0.0255, 0.0178],
        [0.25, 0.034, 0.01, 0.0225, 0.0135],
      ],
      paint: (p, n) =>
        n[1] > 0.1 && Math.sin(p[2] * 180) > 0.5 && p[2] < 0.06 ? tone(back, pale, 0.45) : back,
      marks: [
        { at: (p) => Math.min(-0.012 - p[1] + 0.004 * edge(p), 0.1 - p[2]), paint: pale },
        { at: (p) => -0.098 - p[2] + 0.006 * edge(p), paint: 0xf5f1e6 },
      ],
      wing: {
        root: [0.034, 0.018],
        arm: [
          [0, 0.05, -0.052, 0],
          [0.06, 0.061, -0.054, 0.006],
          [0.14, 0.068, -0.052, 0.012],
          [0.2, 0.05, -0.044, 0.016],
          [0.245, 0.022, -0.036, 0.019],
        ],
        wrist: 2,
        tip: [0.335, -0.044],
        feathers: [6, 7],
        fingers: 0.5,
        thick: 0.011,
        paint: { coverts: 0xb0a89d, flight: dark, under: 0xa79c90, underFlight: 0x6a625a },
      },
    },
    (h) => {
      bill(
        h,
        near,
        [
          [0, 0.022, 0.253],
          [0, 0.0195, 0.27],
          [0, 0.0155, 0.29],
        ],
        [0.0108, 0.0072, 0.0026],
        [0.0096, 0.0082, 0.005],
        orange,
        near ? 0xc87028 : undefined,
      );
      h.wear('feather');
      tailFan(h, near, {
        root: [0, 0.008, -0.128],
        way: [0, 0.03, -1],
        out: UP,
        long: 0.05,
        narrow: 0.013,
        wide: 0.036,
        round: 0.2,
        feathers: 5,
        paint: (p) => (p[2] < -0.164 ? 0xf5f1e6 : dark),
        under: 0xf5f1e6,
      });
      if (!near) return;
      h.wear('warm');
      for (const s of [-1, 1]) {
        bead(h, [s * 0.0152, 0.031, 0.233], [s, 0.3, 0.3], 0.0034, orange);
        // Its feet drawn up under the tail.
        h.bar(
          [
            [s * 0.012, -0.03, -0.082],
            [s * 0.012, -0.026, -0.127],
          ],
          [0.0036, 0.0036],
          4,
          orange,
        );
        h.tri(
          [s * 0.005, -0.025, -0.125],
          [s * 0.019, -0.025, -0.125],
          [s * 0.013, -0.02, -0.158],
          orange,
          [0, -1, 0],
        );
      }
    },
  );
}

const CROW = 0x26252e;
const CROW_SHEEN = 0x46435e;
const CROW_DEEP = 0x1a1920;
const CROW_EYE = 0x0b0a0e;
const CROW_BILL = 0x55524f;

/** The crow in the air: fingers at its wings' ends, a wedge of a tail. */
function crowFlying(near: boolean): Steps<FlierArt> {
  const gloss = blots(8, 90);
  return air(
    near,
    {
      size: 0.08,
      rows: [
        [-0.061, 0.014, -0.01, 0.002, 0.0155],
        [-0.036, 0.023, -0.023, 0, 0.027],
        [0.004, 0.029, -0.029, 0, 0.0335],
        [0.036, 0.0275, -0.019, 0.004, 0.0255],
        [0.056, 0.0292, -0.0125, 0.008, 0.0215],
        [0.074, 0.0218, -0.0072, 0.007, 0.0158],
      ],
      paint: (p, n) => tone(CROW, CROW_SHEEN, Math.min(1, Math.max(0, (n[1] - 0.35) * 2 + 0.4 * gloss(p)))),
      wing: {
        root: [0.02, 0.012],
        arm: [
          [0, 0.034, -0.042, 0],
          [0.042, 0.046, -0.045, 0.004],
          [0.084, 0.05, -0.044, 0.008],
          [0.118, 0.036, -0.038, 0.012],
          [0.146, 0.018, -0.03, 0.015],
        ],
        wrist: 2,
        tip: [0.206, -0.022],
        feathers: [5, 7],
        fingers: 0.85,
        thick: 0.008,
        paint: { coverts: CROW, flight: CROW_DEEP, under: 0x34333d, underFlight: 0x2a2932 },
      },
    },
    (h) => {
      bill(
        h,
        near,
        [
          [0, 0.007, 0.077],
          [0, 0.004, 0.094],
          [0, -0.004, 0.11],
        ],
        [0.0074, 0.0056, 0.0008],
        [0.0062, 0.0042, 0.0006],
        CROW_BILL,
      );
      h.wear('feather');
      tailFan(h, near, {
        root: [0, 0.003, -0.056],
        way: [0, 0, -1],
        out: UP,
        long: 0.068,
        narrow: 0.012,
        wide: 0.036,
        round: 0.32,
        feathers: 6,
        paint: CROW_DEEP,
      });
      if (near)
        for (const s of [-1, 1])
          bead(h, [s * 0.0172, 0.0135, 0.0655], [s, 0.3, 0.4], 0.003, undefined, CROW_EYE);
    },
  );
}

/** The crow on its feet: a flat back that slopes to the tail, shaggy trousers, a heavy bill. */
function* crowStanding(near: boolean): Steps<FowlArt> {
  const h = new Pelt(0.12);
  const gloss = blots(4, 80);
  const body = birdRows([
    [-0.058, 0.0635, 0.045, 0.055, 0.0135],
    [-0.042, 0.0705, 0.0395, 0.056, 0.0225],
    [-0.018, 0.0795, 0.0345, 0.058, 0.0305],
    [0.007, 0.0875, 0.035, 0.062, 0.0325],
    [0.029, 0.0925, 0.044, 0.0685, 0.0275],
    [0.044, 0.0915, 0.0575, 0.075, 0.0185],
  ]);
  h.wear('feather');
  yield* h.forming(body, {
    rings: near ? 7 : 4,
    seg: near ? 10 : 6,
    ends: [0.007, 0.009],
    bands: 1,
    plumb: UP,
    // (The gloss on its back.)
    paint: (q, n) => tone(CROW, CROW_SHEEN, Math.min(1, Math.max(0, (n[1] - 0.35) * 2.4 + 0.5 * gloss(q)))),
  });
  yield;
  yield* foldedWings(h, body, near, {
    from: 4.3,
    to: 0.5,
    top: [0.9, 0.55, 0.36, 0.26, 0.3],
    low: [1.3, 1.68, 1.72, 1.55, 0.95],
    lift: 0.0062,
    plumb: UP,
    paint: (p) => tone(CROW, CROW_DEEP, step(0.005, -0.03, p[2])),
    tips: { long: 0.036, w: 0.0078, n: near ? 3 : 1, paint: CROW_DEEP },
  });
  h.wear('feather');
  yield;
  tailFan(h, near, {
    root: [0, 0.057, -0.05],
    way: [0, -0.24, -0.97],
    out: [0, 0.97, -0.24],
    long: 0.054,
    narrow: 0.01,
    wide: 0.016,
    round: 0.2,
    droop: 0.3,
    feathers: 4,
    paint: CROW_DEEP,
  });
  const neck = neckRows([
    [0.069, 0.022, 0.0262, 0.024, 0.026],
    [0.086, 0.0345, 0.0212, 0.0195, 0.0215],
    [0.102, 0.0445, 0.0178, 0.0165, 0.0182],
  ]);
  yield;
  yield* h.forming(neck, {
    rings: near ? 4 : [0, 2],
    seg: near ? 9 : 5,
    ends: [0, 0.008],
    bands: 1,
    paint: CROW,
  });
  yield;
  h.ball([0, 0.1105, 0.0505], [0.0172, 0.0162, 0.0205], near ? 8 : 5, near ? 5 : 3, CROW);
  // The beard of its throat, a crow's when it calls.
  if (near)
    h.locks(
      [-0.5, 0, 0.5].map((x) => {
        const q = onForm(neck, 1.75, x);
        return { ...q, way: [-q.way[0], -q.way[1], -q.way[2]] as V3 };
      }),
      { long: 0.016, w: 0.0055, lift: 0.002, paint: CROW, salt: 4 },
    );
  yield;
  bill(
    h,
    near,
    [
      [0, 0.1105, 0.067],
      [0, 0.1095, 0.082],
      [0, 0.103, 0.0985],
    ],
    [0.0082, 0.0064, 0.0009],
    [0.0066, 0.0046, 0.0006],
    CROW_BILL,
    near ? 0x413f3d : undefined,
  );
  if (near)
    for (const s of [-1, 1])
      bead(h, [s * 0.0158, 0.1145, 0.0588], [s, 0.25, 0.4], 0.0031, undefined, CROW_EYE);
  const length = 0.046;
  const bones = birdLeg(length, 0.0255, 0.0085, 0.002);
  const leg = new Pelt(0.12, length);
  yield;
  legForm(leg, near, bones, {
    r: 0.0026,
    thigh: [0.0122, 0.013, 0.0205],
    feather: CROW,
    skin: 0x3a3835,
    toes: 0.021,
  });
  const at = { y: 0.08, z: 0.029 };
  const line = {
    ...at,
    length: Math.hypot(0.102 - at.y, 0.0445 - at.z),
    way: Math.atan2(0.102 - at.y, 0.0445 - at.z),
  };
  yield;
  return {
    body: h.build(),
    leg: leg.build(),
    neck: line,
    hip: [0.0135, length, -0.002],
    length,
    bones,
    stride: 0.082,
    pace: 0.12,
    peck: peckOf(line, [length, -0.002], [0, 0.103, 0.099], 0.6, 0.2, 0.2),
    thrust: 0.008,
    shadow: 0.07,
  };
}

function kestrel(near: boolean): Steps<FlierArt> {
  const chestnut = 0xb8683a;
  const gray = 0x93a0ab;
  const cream = 0xf0e0c0;
  const dark = 0x33292a;
  const spots = blots(17, 210);
  return air(
    near,
    {
      size: 0.08,
      rows: [
        [-0.056, 0.011, -0.007, 0.002, 0.011],
        [-0.031, 0.017, -0.017, 0, 0.0198],
        [0.004, 0.0225, -0.0245, -0.001, 0.0268],
        [0.03, 0.022, -0.018, 0.002, 0.0215],
        [0.044, 0.0225, -0.0125, 0.005, 0.0188],
        [0.057, 0.016, -0.008, 0.004, 0.0126],
      ],
      paint: (p, n) => (n[1] > 0.3 && spots(p) > 0.55 ? dark : chestnut),
      marks: [
        {
          at: (p) => -0.004 - p[1] - Math.max(0, p[2] - 0.024) * 0.3,
          paint: (p) => (spots(p) > 0.6 && p[2] < 0.024 ? dark : cream),
        },
        { at: (p) => Math.min(p[2] - 0.03, p[1] + 0.004), paint: gray },
      ],
      wing: {
        root: [0.015, 0.01],
        arm: [
          [0, 0.025, -0.032, 0],
          [0.034, 0.034, -0.033, 0.006],
          [0.072, 0.037, -0.033, 0.012],
          [0.108, 0.022, -0.032, 0.013],
          [0.138, 0, -0.034, 0.012],
        ],
        wrist: 2,
        tip: [0.2, -0.045],
        feathers: [5, 7],
        fingers: 0.2,
        thick: 0.006,
        paint: {
          coverts: (p) => (spots(p) > 0.5 ? dark : chestnut),
          flight: dark,
          under: tone(cream, 0xb89f86, 0.3),
          underFlight: 0x9c8b7c,
        },
      },
    },
    (h) => {
      bill(
        h,
        near,
        [
          [0, 0.004, 0.06],
          [0, 0.0022, 0.068],
          [0, -0.004, 0.0712],
        ],
        [0.0048, 0.0036, 0.0005],
        [0.004, 0.0028, 0.0004],
        0x4b4a50,
      );
      h.wear('feather');
      tailFan(h, near, {
        root: [0, 0.002, -0.052],
        way: [0, 0, -1],
        out: UP,
        long: 0.096,
        narrow: 0.009,
        wide: 0.042,
        round: 0.2,
        feathers: 7,
        cuts: 5,
        paint: (p) => {
          const d = Math.hypot(p[0], p[2] + 0.052);
          return d > 0.088 ? 0xf4f0e6 : d > 0.066 ? dark : gray;
        },
        under: tone(gray, cream, 0.4),
      });
      if (!near) return;
      for (const s of [-1, 1]) {
        bead(h, [s * 0.0146, 0.0095, 0.0485], [s, 0.25, 0.5], 0.0031, 0xe4b53c);
        // The moustache.
        h.stroke([s * 0.0144, 0.004, 0.0535], [s * 0.015, -0.009, 0.0475], [s, -0.2, 0.4], 0.0042, 0, dark);
        h.bar(
          [
            [s * 0.007, -0.016, -0.026],
            [s * 0.007, -0.02, -0.042],
          ],
          [0.0024, 0.0018],
          3,
          0xe4b53c,
        );
      }
    },
  );
}

const OWL_GOLD = 0xd19a52;
const OWL_DEEP = 0xa9773c;
const OWL_WHITE = 0xf8f3e8;

/** The edge of the heart far off, from the notch over the bill round by one cheek to the chin and back. */
const OWL_HEART = [
  [0, 0.0135],
  [0.0115, 0.0195],
  [0.0225, 0.009],
  [0.0175, -0.0095],
  [0, -0.0225],
  [-0.0175, -0.0095],
  [-0.0225, 0.009],
  [-0.0115, 0.0195],
] as const;

/** The heart of a barn owl's face, on a head whose middle is at `c`, looking along +z. */
function owlHead(h: Pelt, near: boolean, c: V3): void {
  h.wear('feather');
  if (near)
    h.ball(c, [0.0305, 0.0285, 0.0265], 10, 7, OWL_GOLD, {
      marks: [
        {
          // A heart: two lobes over the eyes, a point under the bill.
          at: (p) => {
            const [x, y] = [Math.abs(p[0] - c[0]) / 0.0255, (p[1] - c[1]) / 0.0245];
            const lobe = 1 - ((x - 0.42) / 0.62) ** 2 - ((y - 0.16) / 0.66) ** 2;
            const point = Math.min(1 - Math.abs(x) * 1.25 - Math.max(0, -y) * 0.95, 0.5 - y);
            return p[2] - c[2] > 0.002 ? Math.max(lobe, point) : -1;
          },
          paint: OWL_WHITE,
        },
      ],
    });
  else {
    // Far off the heart is a leaf of its own on the front of a rounder head: a cut edge would cost more than the head.
    h.ball(c, [0.0305, 0.0285, 0.0265], 6, 4, OWL_GOLD);
    const rim = OWL_HEART.map(([x, y]): V3 => [
      c[0] + x,
      c[1] + y,
      c[2] + 0.0265 * Math.sqrt(Math.max(0, 1 - (x / 0.0305) ** 2 - (y / 0.0285) ** 2)) + 0.003,
    ]);
    const mid: V3 = [c[0], c[1] + 0.001, c[2] + 0.0285];
    rim.forEach((p, i) => {
      const q = rim[(i + 1) % rim.length]!;
      const face = (r: V3): V3 => [(r[0] - c[0]) * 12, (r[1] - c[1]) * 12, 1];
      h.tri3(mid, [0, 0, 1], p, face(p), q, face(q), OWL_WHITE);
    });
  }
  for (const s of [-1, 1]) {
    if (near)
      bead(h, [c[0] + s * 0.0107, c[1] + 0.0032, c[2] + 0.025], [s * 0.35, 0.05, 1], 0.0047, 0xe9ddc6);
    else h.dab([c[0] + s * 0.0107, c[1] + 0.0032, c[2] + 0.0262], [s * 0.35, 0.05, 1], 0.0055, 5, 0x17130f);
    if (near)
      h.stroke(
        [c[0] + s * 0.002, c[1] + 0.0232, c[2] + 0.0162],
        [c[0] + s * 0.027, c[1] + 0.004, c[2] + 0.0106],
        [s * 0.3, 0.3, 1],
        0.0022,
        -s * 0.006,
        0x9a6a38,
      );
  }
  h.wear('warm');
  h.lock({
    from: [c[0], c[1] + 0.0035, c[2] + 0.0268],
    to: [c[0], c[1] - 0.009, c[2] + 0.0272],
    out: [0, 0.2, 1],
    w: 0.0034,
    paint: 0xe6cfa8,
    tip: 0xb89a78,
    belly: 0.004,
  });
}

function owlFlying(near: boolean): Steps<FlierArt> {
  return air(
    near,
    {
      size: 0.1,
      rows: [
        [-0.055, 0.017, -0.013, 0.002, 0.0205],
        [-0.024, 0.027, -0.027, 0, 0.0325],
        [0.016, 0.03, -0.03, 0, 0.0345],
        [0.045, 0.028, -0.022, 0.003, 0.0262],
      ],
      paint: OWL_GOLD,
      marks: [{ at: (p) => 0.002 - p[1], paint: OWL_WHITE }],
      wing: {
        root: [0.021, 0.012],
        arm: [
          [0, 0.042, -0.054, 0],
          [0.05, 0.053, -0.058, 0.005],
          [0.104, 0.056, -0.06, 0.01],
          [0.15, 0.046, -0.056, 0.016],
          [0.19, 0.026, -0.044, 0.021],
        ],
        wrist: 2,
        tip: [0.258, -0.026],
        feathers: [6, 7],
        fingers: 0.35,
        thick: 0.009,
        paint: {
          coverts: OWL_GOLD,
          flight: (p) =>
            Math.sin(Math.abs(p[0]) * 150) > 0.3
              ? tone(OWL_GOLD, OWL_DEEP, 0.55)
              : tone(OWL_GOLD, OWL_WHITE, 0.4),
          under: OWL_WHITE,
          ends: OWL_DEEP,
        },
      },
    },
    (h) => {
      owlHead(h, near, [0, 0.004, 0.061]);
      h.wear('feather');
      tailFan(h, near, {
        root: [0, 0.002, -0.052],
        way: [0, 0, -1],
        out: UP,
        long: 0.046,
        narrow: 0.015,
        wide: 0.034,
        round: 0.16,
        feathers: 5,
        paint: OWL_GOLD,
        under: OWL_WHITE,
      });
      if (near)
        for (const s of [-1, 1])
          h.bar(
            [
              [s * 0.011, -0.018, -0.035],
              [s * 0.011, -0.022, -0.08],
            ],
            [0.0046, 0.003],
            4,
            OWL_WHITE,
          );
    },
  );
}

/** The owl on a gable: a tall drop of a bird, the wings folded down its back, the legs together. */
function* owlSitting(near: boolean): Steps<FowlArt> {
  const h = new Pelt(0.17);
  const spots = blots(6, 200);

  // Upright: its sections lie level, up its height.
  const body = neckRows([
    [0.018, -0.011, 0.017, 0.016, 0.018],
    [0.034, -0.0065, 0.0268, 0.0255, 0.0265],
    [0.058, -0.002, 0.0338, 0.0315, 0.0305],
    [0.084, 0.0005, 0.0345, 0.0318, 0.0302],
    [0.106, 0.002, 0.0282, 0.0262, 0.025],
    [0.12, 0.003, 0.0195, 0.0195, 0.019],
  ]);
  h.wear('feather');
  const coat = {
    ground: OWL_GOLD,
    marks: [
      {
        at: (q: V3, n: V3) => Math.min(n[2] - 0.12 + 0.04 * spots(q), 0.0275 - Math.abs(q[0])) * 30,
        paint: OWL_WHITE,
      },
    ],
  };
  const worn = near ? coat : washed(coat);
  yield* h.forming(body, {
    rings: near ? 8 : 4,
    seg: near ? 11 : 7,
    ends: [0.007, 0.008],
    bands: 1,
    plumb: [0, 0, 1],
    paint: worn.ground,
    marks: worn.marks,
  });
  yield;
  yield* foldedWings(h, body, near, {
    from: 4.3,
    to: 0.35,
    top: [2.1, 2.3, 2.55, 2.75, 2.9],
    low: [1.55, 1.3, 1.38, 1.75, 2.35],
    lift: 0.0056,
    plumb: [0, 0, 1],
    paint: (p) =>
      spots([p[0], p[1] * 0.7, p[2]]) > 0.5
        ? OWL_DEEP
        : tone(OWL_GOLD, OWL_DEEP, 0.7 * step(0.055, 0.02, p[1])),
  });
  h.wear('feather');
  yield;
  tailFan(h, near, {
    root: [0, 0.03, -0.024],
    way: [0, -1, -0.24],
    out: [0, 0.24, -1],
    long: 0.052,
    narrow: 0.011,
    wide: 0.0145,
    round: 0.1,
    feathers: 3,
    paint: tone(OWL_GOLD, OWL_DEEP, 0.4),
  });
  owlHead(h, near, [0, 0.1385, 0.0075]);
  const length = 0.026;
  const bones = birdLeg(length, 0.013, 0.002, 0.001);
  const leg = new Pelt(0.17, length);
  yield;
  legForm(leg, near, bones, {
    r: 0.0042,
    thigh: [0.0075, 0.006, 0.013],
    feather: OWL_WHITE,
    skin: 0xb7a48a,
    toes: 0.0125,
  });
  yield;
  return {
    body: h.build(),
    leg: leg.build(),
    neck: { y: 0.114, z: 0.003, length: 0.013, way: Math.PI / 2 },
    hip: [0.0095, length, 0.001],
    length,
    bones,
    stride: 0.05,
    pace: 0.05,
    peck: [0.1, 0.5, 0.2, 0],
    thrust: 0,
    shadow: 0.06,
  };
}

const ROBIN = { olive: 0x8a7350, red: 0xdc6330, gray: 0xa9b0b2, white: 0xf3ebdc, wing: 0x6b5a40 };

/** A robin's breast on a body whose breast is at `y0`, `z0`: white below, the red over it to the brow, gray round the red. */
const robinMarks = (y0: number, z0: number): Mark[] => {
  const bib =
    (grow: number): ((p: V3) => number) =>
    (p) =>
      Math.min(
        p[2] - z0 + 0.0045 + grow,
        0.0142 + grow * 0.3 - Math.abs(p[0]) + Math.max(0, p[2] - z0 - 0.016) * 0.9,
        p[1] - y0 + 0.002 + grow * 0.25 + Math.max(0, p[2] - z0 - 0.004) * 0.5,
        // (Round its neck, but not over its back.)
        y0 + 0.0215 - p[1] + Math.max(0, p[2] - z0 - 0.006) * 2.5,
      ) * 20;
  return [
    { at: (p) => -p[1] + y0 + Math.max(0, p[2] - z0) * 0.7, paint: ROBIN.white },
    { at: bib(0.0085), paint: ROBIN.gray },
    { at: bib(0), paint: ROBIN.red },
  ];
};

function robinFlying(near: boolean): Steps<FlierArt> {
  const { olive, white, wing } = ROBIN;
  return air(
    near,
    {
      size: 0.05,
      seg: 9,
      rows: [
        [-0.031, 0.0095, -0.006, 0.002, 0.009],
        [-0.015, 0.015, -0.015, 0, 0.0165],
        [0.003, 0.0178, -0.0178, 0, 0.0188],
        [0.02, 0.018, -0.011, 0.004, 0.015],
        [0.03, 0.013, -0.005, 0.004, 0.0095],
      ],
      paint: olive,
      marks: robinMarks(-0.007, 0.006),
      wing: ROBIN_WING(wing, white),
    },
    (h) => {
      bill(
        h,
        near,
        [
          [0, 0.004, 0.035],
          [0, 0.003, 0.0445],
        ],
        [0.0022, 0.0004],
        [0.002, 0.0003],
        0x3a3028,
      );
      h.wear('feather');
      tailFan(h, near, {
        root: [0, 0.003, -0.029],
        way: [0, 0.05, -1],
        out: UP,
        long: 0.034,
        narrow: 0.004,
        wide: 0.009,
        round: 0.05,
        feathers: 3,
        paint: wing,
      });
      if (near) for (const s of [-1, 1]) bead(h, [s * 0.0112, 0.009, 0.0225], [s, 0.35, 0.5], 0.0028);
    },
  );
}
const ROBIN_WING = (flight: number, under: number): SpreadWing => ({
  root: [0.01, 0.006],
  arm: [
    [0, 0.0165, -0.018, 0],
    [0.015, 0.0205, -0.0185, 0.001],
    [0.03, 0.0215, -0.019, 0.002],
    [0.046, 0.0125, -0.0175, 0.002],
  ],
  wrist: 2,
  tip: [0.075, -0.015],
  feathers: [4, 5],
  fingers: 0.1,
  thick: 0.0035,
  paint: { coverts: ROBIN.olive, flight, under },
});

/** One wing of a small bird, the right, flat from the shoulder at its origin toward +x (the critters' batch turns it itself). */
export function* songWing(): Steps<BufferGeometry> {
  const h = new Pelt(0.05, 0.05);
  const w = ROBIN_WING(ROBIN.wing, ROBIN.white);
  yield* spreadWings(h, false, { ...w, root: [0, 0] }, [1]);
  return h.build();
}

/** The robin on a spade's handle: round as a ball on two wires, its tail up. */
function* robinSitting(near: boolean): Steps<FowlArt> {
  const { olive, wing } = ROBIN;
  const h = new Pelt(0.07);
  const body = birdRows([
    [-0.0185, 0.0385, 0.022, 0.031, 0.0088],
    [-0.0105, 0.0455, 0.0145, 0.0315, 0.0172],
    [0.0015, 0.0515, 0.012, 0.0325, 0.0215],
    [0.0135, 0.0545, 0.0155, 0.036, 0.0198],
    [0.022, 0.0525, 0.0255, 0.0405, 0.0135],
  ]);
  h.wear('feather');
  const coat = { ground: olive, marks: robinMarks(0.0245, 0.0085) };
  const worn = near ? coat : washed(coat, 2);
  yield* h.forming(body, {
    rings: near ? 6 : 4,
    seg: near ? 10 : 6,
    ends: [0.005, 0.006],
    bands: 1,
    plumb: UP,
    paint: worn.ground,
    marks: worn.marks,
  });
  yield;
  h.ball([0, 0.056, 0.0205], [0.0135, 0.0125, 0.0142], near ? 9 : 5, near ? 5 : 3, olive, {
    marks: [
      {
        at: (p) =>
          Math.min(p[2] - 0.0205, 0.0105 - Math.abs(p[0]) + (p[1] - 0.056) * -0.3, 0.0625 - p[1]) * 20,
        paint: ROBIN.red,
      },
    ],
  });
  yield;
  yield* foldedWings(h, body, near, {
    from: 3.6,
    to: 0.5,
    top: [1.05, 0.78, 0.7, 0.75, 0.9],
    low: [1.35, 1.72, 1.78, 1.6, 1.15],
    lift: 0.0032,
    plumb: UP,
    paint: (p) => tone(olive, wing, step(0.004, -0.012, p[2])),
    tips: near ? { long: 0.013, w: 0.0034, n: 2, paint: wing } : undefined,
  });
  h.wear('feather');
  yield;
  tailFan(h, near, {
    root: [0, 0.035, -0.0165],
    way: [0, 0.42, -0.9],
    out: [0, 0.9, 0.42],
    long: 0.034,
    narrow: 0.0035,
    wide: 0.0062,
    round: 0.05,
    feathers: near ? 3 : 2,
    paint: wing,
  });
  yield;
  bill(
    h,
    near,
    [
      [0, 0.0565, 0.0335],
      [0, 0.0555, 0.0425],
    ],
    [0.0022, 0.0004],
    [0.002, 0.0003],
    0x3a3028,
  );
  yield;
  for (const s of [-1, 1])
    if (near) bead(h, [s * 0.0112, 0.0588, 0.0272], [s, 0.3, 0.5], 0.0031);
    else h.dab([s * 0.0112, 0.0588, 0.0268], [s, 0.3, 0.5], 0.0028, 6, 0x17130f);
  const length = 0.019;
  const bones = birdLeg(length, 0.0105, 0.0035);
  const leg = new Pelt(0.07, length);
  yield;
  legForm(leg, near, bones, {
    r: 0.0011,
    thigh: [0.0045, 0.005, 0.0075],
    feather: ROBIN.white,
    skin: 0x6a4a34,
    toes: 0.0095,
  });
  const line = { y: 0.045, z: 0.0125, length: 0.0135, way: 0.95 };
  yield;
  return {
    body: h.build(),
    leg: leg.build(),
    neck: line,
    hip: [0.0065, length, 0.0005],
    length,
    bones,
    stride: 0.032,
    pace: 0.1,
    peck: peckOf(line, [length, 0.0005], [0, 0.0555, 0.0427], 0.75, 0.25, 0.2),
    thrust: 0.0015,
    shadow: 0.035,
  };
}

export type FlierKind = 'goose' | 'kestrel' | 'owl' | 'robin' | 'rook' | 'swallow';
const FLYING: Record<FlierKind, (near: boolean) => Steps<FlierArt>> = {
  goose,
  kestrel,
  owl: owlFlying,
  robin: robinFlying,
  rook: crowFlying,
  swallow,
};
const STANDING: Partial<Record<FlierKind, (near: boolean) => Steps<FowlArt>>> = {
  owl: owlSitting,
  robin: robinSitting,
  rook: crowStanding,
};
const FLIERS = new Makings(
  (kind: FlierKind, level: AnimalLevel) => `${kind}:${level}`,
  function* (kind, level): Steps<FlierArt> {
    const near = level === 'near';
    const a = yield* FLYING[kind](near);
    yield;
    const stand = STANDING[kind];
    if (stand) a.perch = yield* stand(near);
    return a;
  },
);

/** The making of what `flierArt` gives, for whoever has a moment to spare for it. */
export const flierMaking = (kind: FlierKind, level: AnimalLevel = 'far'): Making<FlierArt> =>
  FLIERS.of(kind, level);

/** One of the birds the layer flies at a make, built once; the layer clones what it instances. */
export const flierArt = (kind: FlierKind, level: AnimalLevel = 'far'): FlierArt =>
  flierMaking(kind, level).get();

export interface StorkArt {
  /** On its nest: all of it but the legs, the neck curving from `neck` (flex.ts `setNape`). */
  body: BufferGeometry;
  /** Both legs, from the body to y 0. */
  legs: BufferGeometry;
  neck: { y: number; z: number; length: number; way: number };
  /** In the air, about its shoulders: the neck held out ahead, the legs trailing, the wings to beat or to soar on. */
  air: FlierArt;
}

const STORK_RED = 0xd9502f;
const STORK_BLACK = 0x2b2a30;
const STORK_WHITE = 0xf8f4ea;

/** The white stork: its black flight feathers folded over its back like a coat's tails, a ruff of long throat feathers. */
export function* storkOf(near: boolean): Steps<StorkArt> {
  const legs = new Pelt(0.5);
  for (const s of [-1, 1]) {
    const x = s * 0.022;
    legs.wear('feather');
    legs.form(
      [
        { y: 0.275, z: 0.004, w: 0.017, up: 0.024, down: 0.026 },
        { y: 0.245, z: 0.004, w: 0.014, up: 0.018, down: 0.02 },
        { y: 0.212, z: 0.005, w: 0.0082, up: 0.0085, down: 0.0085 },
      ].map((r) => ({ ...r, x })),
      {
        rings: near ? [0, 1, 2] : [0, 2],
        seg: near ? 6 : 3,
        ends: [0, 0.004],
        bands: 1,
        plumb: [0, 0, 1],
        paint: STORK_WHITE,
      },
    );
    legs.wear('warm');
    const foot: V3 = [x, 0.006, 0.004];
    if (!near) {
      // Far off: a red line to the ground and the spread of its toes.
      legs.bar([[x, 0.225, 0.003], foot], [0.0068, 0.0062], 3, STORK_RED);
      legs.tri([x, 0.005, -0.004], [x - 0.02, 0.003, 0.042], [x + 0.02, 0.003, 0.042], STORK_RED, UP);
      continue;
    }
    legs.bar(
      [[x, 0.225, 0.005], [x, 0.142, -0.006], [x, 0.13, -0.006], foot],
      [0.0068, 0.0066, 0.0082, 0.0056],
      4,
      STORK_RED,
    );
    for (const a of [-0.6, 0, 0.6, Math.PI])
      legs.bar(
        [foot, [x + Math.sin(a) * 0.04, 0.003, 0.004 + Math.cos(a) * (a > 3 ? 0.018 : 0.042)]],
        [0.0046, 0.002],
        3,
        STORK_RED,
      );
  }
  const h = new Pelt(0.5);
  const edge = blots(12, 34);
  const body = birdRows([
    [-0.15, 0.303, 0.27, 0.287, 0.021],
    [-0.108, 0.328, 0.252, 0.291, 0.044],
    [-0.04, 0.367, 0.243, 0.306, 0.0605],
    [0.028, 0.383, 0.264, 0.323, 0.0545],
    [0.07, 0.378, 0.298, 0.338, 0.036],
  ]);
  h.wear('feather');
  yield;
  yield* h.forming(body, {
    rings: near ? 8 : 4,
    seg: near ? 10 : 6,
    ends: [0.016, 0.018],
    bands: 1,
    plumb: UP,
    paint: STORK_WHITE,
  });
  // The wings: white at the shoulder, and from under that the black of the long feathers, down over the tail.
  const wing = {
    ground: STORK_WHITE,
    marks: [{ at: (p: V3) => -0.03 - p[2] + 0.016 * edge(p) - (p[1] - 0.325) * 0.9, paint: STORK_BLACK }],
  };
  const folded = near ? wing : washed(wing);
  yield;
  yield* foldedWings(h, body, near, {
    from: 3.7,
    to: 0.4,
    top: [0.95, 0.62, 0.42, 0.34, 0.38],
    low: [1.35, 1.75, 1.85, 1.72, 1.05],
    lift: 0.0095,
    plumb: UP,
    paint: folded.ground,
    marks: folded.marks,
    tips: { long: 0.058, w: 0.014, n: near ? 4 : 1, paint: STORK_BLACK, drop: 0.014 },
  });
  h.wear('feather');
  yield;
  tailFan(h, near, {
    root: [0, 0.287, -0.142],
    way: [0, -0.2, -0.98],
    out: [0, 0.98, -0.2],
    long: 0.052,
    narrow: 0.014,
    wide: 0.022,
    round: 0.15,
    droop: 0.3,
    feathers: 4,
    paint: STORK_WHITE,
  });
  const neck = neckRows([
    [0.322, 0.052, 0.0365, 0.034, 0.038],
    [0.352, 0.079, 0.0278, 0.0265, 0.029],
    [0.392, 0.0955, 0.0208, 0.0205, 0.0218],
    [0.446, 0.0955, 0.0165, 0.0165, 0.0168],
    [0.489, 0.0965, 0.018, 0.0175, 0.0182],
    [0.5145, 0.1115, 0.0222, 0.0175, 0.0212],
    [0.5135, 0.134, 0.0138, 0.0112, 0.0128],
  ]);
  yield;
  yield* h.forming(neck, {
    rings: near ? 9 : [0, 1.5, 3.2, 5, 6],
    seg: near ? 8 : 5,
    ends: [0, 0.008],
    bands: 1,
    paint: STORK_WHITE,
  });
  yield;
  bill(
    h,
    near,
    [
      [0, 0.5135, 0.134],
      [0, 0.505, 0.19],
      [0, 0.4925, 0.258],
    ],
    [0.0112, 0.007, 0.0008],
    [0.0092, 0.0056, 0.0006],
    STORK_RED,
    near ? 0xc0442a : undefined,
  );
  if (near) {
    h.wear('warm');
    for (const s of [-1, 1]) {
      h.dab([s * 0.0198, 0.519, 0.123], [s, 0.1, 0.45], 0.0082, 7, STORK_BLACK);
      bead(h, [s * 0.0204, 0.5195, 0.1235], [s, 0.15, 0.45], 0.0036);
    }
    // The ruff at the root of its neck.
    h.wear('feather');
    h.locks(
      [-0.9, -0.45, 0, 0.45, 0.9].map((x) => {
        const q = onForm(neck, 1.9, x);
        return { ...q, way: norm([-q.way[0], -q.way[1], -q.way[2] * 0.4]) as V3 };
      }),
      { long: 0.062, w: 0.0105, lift: 0.006, paint: STORK_WHITE, tip: () => 0xe2dccd, salt: 6 },
    );
  }
  const at = { y: 0.345, z: 0.07 };
  yield;
  return {
    body: h.build(),
    legs: legs.build(),
    neck: {
      ...at,
      length: Math.hypot(0.489 - at.y, 0.0965 - at.z),
      way: Math.atan2(0.489 - at.y, 0.0965 - at.z),
    },
    air: yield* air(
      near,
      {
        size: 0.5,
        rows: [
          [-0.165, 0.009, -0.024, -0.008, 0.021],
          [-0.12, 0.03, -0.04, -0.003, 0.044],
          [-0.05, 0.048, -0.056, 0, 0.0605],
          [0.02, 0.05, -0.05, 0.002, 0.0545],
          [0.07, 0.04, -0.03, 0.006, 0.036],
          [0.125, 0.026, -0.014, 0.006, 0.0215],
          [0.185, 0.018, -0.015, 0.001, 0.0165],
          [0.222, 0.018, -0.0205, -0.001, 0.0215],
          [0.246, 0.01, -0.016, -0.003, 0.0145],
        ],
        paint: STORK_WHITE,
        wing: {
          root: [0.05, 0.02],
          arm: [
            [0, 0.058, -0.074, 0],
            [0.075, 0.072, -0.08, 0.006],
            [0.185, 0.079, -0.084, 0.012],
            [0.262, 0.058, -0.074, 0.02],
            [0.322, 0.028, -0.054, 0.028],
          ],
          wrist: 2,
          tip: [0.435, -0.034],
          feathers: [8, 8],
          fingers: 0.85,
          thick: 0.014,
          coverts: 0.5,
          paint: { coverts: STORK_WHITE, flight: STORK_BLACK, under: STORK_WHITE, underFlight: STORK_BLACK },
        },
      },
      (g) => {
        bill(
          g,
          near,
          [
            [0, -0.003, 0.248],
            [0, -0.008, 0.304],
            [0, -0.015, 0.372],
          ],
          [0.0112, 0.007, 0.0008],
          [0.0092, 0.0056, 0.0006],
          STORK_RED,
        );
        g.wear('feather');
        tailFan(g, near, {
          root: [0, -0.008, -0.155],
          way: [0, 0, -1],
          out: UP,
          long: 0.07,
          narrow: 0.016,
          wide: 0.044,
          round: 0.2,
          feathers: 5,
          paint: STORK_WHITE,
        });
        g.wear('warm');
        // The legs trail out behind, together.
        for (const s of [-1, 1]) {
          g.bar(
            [
              [s * 0.017, -0.036, -0.09],
              [s * 0.014, -0.038, -0.25],
              [s * 0.012, -0.034, -0.4],
            ],
            [0.0085, 0.0066, 0.005],
            near ? 5 : 3,
            STORK_RED,
          );
          g.tri(
            [s * 0.004, -0.034, -0.395],
            [s * 0.02, -0.034, -0.395],
            [s * 0.012, -0.03, -0.452],
            STORK_RED,
            UP,
          );
          g.tri(
            [s * 0.004, -0.034, -0.395],
            [s * 0.02, -0.034, -0.395],
            [s * 0.012, -0.03, -0.452],
            STORK_RED,
            [0, -1, 0],
          );
          if (near) {
            g.dab([s * 0.0192, 0.004, 0.236], [s, 0.1, 0.3], 0.0082, 7, STORK_BLACK);
            bead(g, [s * 0.02, 0.0045, 0.2365], [s, 0.15, 0.3], 0.0036);
          }
        }
      },
    ),
  };
}

/** The waterfowl, by who they are: the critters layer draws them all in one batch and shows each its own. */
export const WATERFOWL = ['drake', 'duck', 'duckling', 'swan', 'cygnet'] as const;
export type Waterfowl = (typeof WATERFOWL)[number];

/** One of the waterfowl on the water (y 0 the waterline, a little of it below), facing +z. The head and neck are apart: they turn about `neck` when the bird dabbles. */
export interface WaterfowlArt {
  body: BufferGeometry;
  head: BufferGeometry;
  neck: V3;
}

export function* waterfowl(kind: Waterfowl): Steps<WaterfowlArt> {
  if (kind === 'swan' || kind === 'cygnet') return yield* swan(kind === 'cygnet');
  const drake = kind === 'drake';
  const young = kind === 'duckling';
  const [back, side, breast] = drake
    ? [0x8f8a80, 0xcdc8bc, 0x6b3c2a]
    : young
      ? [0x7a6234, 0xe9c95e, 0xe9c95e]
      : [0x8a6c48, 0xb08e62, 0xa17c50];
  const h = new Pelt(0.07, 0.01);
  const edge = blots(5, 90);
  const body = birdRows([
    [-0.08, 0.0415, 0.0275, 0.035, 0.0085],
    [-0.064, 0.0425, 0.013, 0.0285, 0.019],
    [-0.034, 0.043, -0.0035, 0.0185, 0.0328],
    [0.001, 0.0435, -0.009, 0.0165, 0.0372],
    [0.032, 0.043, -0.005, 0.019, 0.0298],
    [0.051, 0.037, 0.008, 0.0235, 0.0165],
  ]);
  h.wear('feather');
  yield* h.forming(body, {
    rings: 6,
    seg: 10,
    ends: [0.005, 0.009],
    bands: 1,
    plumb: UP,
    // (Its flanks run into its back; its breast has an edge.)
    paint: (p) =>
      tone(side, drake && p[2] < -0.05 ? 0x26262a : back, step(0.02, 0.034, p[1] + 0.003 * edge(p))),
    marks: [{ at: (p) => p[2] - 0.0245 + 0.002 * edge(p), paint: breast }],
  });
  if (!young) {
    const dark = tone(back, 0x3a2f26, 0.45);
    yield* foldedWings(h, body, false, {
      from: 4.1,
      to: 0.6,
      top: [0.95, 0.55, 0.42, 0.4],
      low: [1.25, 1.5, 1.42, 0.95],
      lift: 0.0048,
      plumb: UP,
      paint: (p) => tone(back, dark, step(0, -0.05, p[2])),
      tips: { long: 0.018, w: 0.0062, n: 1, paint: dark },
    });
    // The flash on the wing: blue between two white lines.
    for (const s of [-1, 1])
      for (const [z0, z1, r0, r1, off, hex] of [
        [2.56, 2.08, 1.14, 1.36, 0.0062, 0xe6e0d2],
        [2.5, 2.15, 1.14, 1.36, 0.0068, 0x46608f],
      ] as const) {
        const at = (z: number, a: number): V3 => onForm(body, z, s * a, off, UP).p;
        const [n, m] = [onForm(body, z0, s * r0, 0, UP).n, onForm(body, z1, s * r1, 0, UP).n];
        h.tri3(at(z0, r0), n, at(z1, r0 - 0.06), n, at(z1, r1 - 0.06), m, hex);
        h.tri3(at(z0, r0), n, at(z1, r1 - 0.06), m, at(z0, r1), m, hex);
      }
  }
  tailFan(h, false, {
    root: [0, 0.0355, -0.074],
    way: [0, 0.34, -0.94],
    out: [0, 0.94, 0.34],
    long: young ? 0.014 : 0.026,
    narrow: 0.006,
    wide: 0.0115,
    round: 0.3,
    feathers: 3,
    paint: drake ? 0xf3efe4 : back,
  });
  if (drake)
    // The curl over a drake's tail.
    plume(
      h,
      [
        [0, 0.04, -0.07],
        [0, 0.05, -0.08],
        [0, 0.0565, -0.075],
        [0, 0.0545, -0.067],
      ],
      0.0042,
      [1, 0, 0],
      0x26262a,
      0x26262a,
      { cuts: 3, root: 1, tip: 0.5 },
    );
  const green = 0x2f6b4a;
  const cap = drake ? green : young ? 0x7a6234 : 0x7f6140;
  const n = new Pelt(0.1, 0.01);
  n.wear('feather');
  yield* n.forming(
    neckRows([
      [0.0245, 0.033, 0.016, 0.015, 0.0165],
      [0.0375, 0.0455, 0.0118, 0.0115, 0.0128],
      [0.0505, 0.0505, 0.0102, 0.0102, 0.011],
      [0.0625, 0.054, 0.0134, 0.0138, 0.0142],
      [0.0705, 0.0635, 0.0146, 0.0124, 0.0138],
      [0.0675, 0.077, 0.0092, 0.0066, 0.0082],
    ]),
    {
      rings: drake ? [0, 1, 1.75, 2.1, 3, 4, 5] : [0, 1, 2, 3, 4, 5],
      seg: 7,
      ends: [0, 0.005],
      bands: 1,
      paint: drake ? green : tone(breast, side, 0.3),
      band: (i) => (i <= (drake ? 1 : 0) ? breast : i === 2 && drake ? 0xf3efe4 : undefined),
      marks: drake
        ? undefined
        : [{ at: (p) => p[1] - 0.0702 - (p[2] - 0.063) * 0.2 + (young ? 0.004 : 0), paint: cap }],
    },
  );
  bill(
    n,
    true,
    [
      [0, 0.0655, 0.0785],
      [0, 0.0615, 0.09],
      [0, 0.06, 0.102],
    ],
    [0.0056, 0.0028, 0.0016],
    [0.0064, 0.0062, 0.0058],
    drake ? 0xe0b93c : young ? 0x6a5a48 : 0xd08a3c,
  );
  for (const s of [-1, 1]) {
    n.wear('warm');
    if (!drake)
      n.stroke([s * 0.0088, 0.0688, 0.0785], [s * 0.0144, 0.0715, 0.056], [s, 0.1, 0.1], 0.0032, 0, 0x4a3726);
    n.dab([s * 0.0134, 0.0732, 0.0685], [s, 0.25, 0.4], 0.0028, 5, 0x17130f);
  }
  return { body: h.build(), head: n.build(), neck: [0, 0.03, 0.036] };
}

export const waterfowlArt = (kind: Waterfowl): WaterfowlArt => finish(waterfowl(kind));

/** A swan with her wings a little lifted, like sails; a cygnet, gray and round. */
function* swan(young: boolean): Steps<WaterfowlArt> {
  const white = young ? 0xb7ada0 : 0xfaf7ee;
  const shade = young ? 0x9b9186 : 0xe4dfd2;
  const h = new Pelt(0.14, 0.02);
  const body = birdRows([
    [-0.122, 0.0645, 0.039, 0.053, 0.0135],
    [-0.098, 0.066, 0.017, 0.042, 0.0285],
    [-0.056, 0.0665, -0.006, 0.0305, 0.05],
    [-0.004, 0.0685, -0.0145, 0.027, 0.0588],
    [0.044, 0.066, -0.0085, 0.0285, 0.0465],
    [0.078, 0.057, 0.008, 0.032, 0.0255],
  ]);
  h.wear('feather');
  yield* h.forming(body, { rings: 7, seg: 10, ends: [0.009, 0.014], bands: 1, plumb: UP, paint: white });
  if (!young)
    for (const s of [-1, 1])
      // Three rows of feathers a side, each over the next, their ends lifted off the back.
      for (let i = 0; i < 3; i++) {
        const root = onForm(body, 4.1 - 0.35 * i, s * (0.75 + 0.3 * i), 0.004, UP).p;
        plume(
          h,
          [
            root,
            [s * (0.054 - 0.002 * i), 0.082 - 0.014 * i, -0.02 - 0.012 * i],
            [s * (0.036 + 0.004 * i), 0.098 - 0.017 * i, -0.088 - 0.004 * i],
            [s * (0.018 + 0.004 * i), 0.1 - 0.018 * i, -0.128 + 0.006 * i],
          ],
          0.0275 - 0.003 * i,
          norm([s, 0.62, 0]),
          (p) => tone(white, shade, 0.7 * step(-0.04, -0.12, p[2])),
          shade,
          { cuts: 4, root: 0.75, tip: 0.5 },
        );
      }
  tailFan(h, false, {
    root: [0, 0.055, -0.112],
    way: [0, 0.3, -0.95],
    out: [0, 0.95, 0.3],
    long: 0.034,
    narrow: 0.01,
    wide: 0.016,
    round: 0.3,
    feathers: 3,
    paint: white,
  });
  const n = new Pelt(0.2, 0.02);
  n.wear('feather');
  const line: [number, number, number][] = young
    ? [
        [0.034, 0.058, 0.02],
        [0.062, 0.0775, 0.0142],
        [0.09, 0.081, 0.012],
        [0.107, 0.089, 0.0148],
        [0.108, 0.107, 0.0112],
      ]
    : [
        [0.036, 0.056, 0.023],
        [0.07, 0.0885, 0.0155],
        [0.112, 0.0965, 0.0118],
        [0.152, 0.0815, 0.0112],
        [0.178, 0.0885, 0.0126],
        [0.1765, 0.1105, 0.0134],
        [0.166, 0.1285, 0.0092],
      ];
  yield* n.forming(neckRows(line.map(([y, z, r]) => [y, z, r, r, r] as const)), {
    rings: young ? 6 : 9,
    seg: 8,
    ends: [0, 0.006],
    bands: 1,
    paint: white,
  });
  const [by, bz] = young ? [0.106, 0.116] : [0.164, 0.134];
  bill(
    n,
    true,
    [
      [0, by, bz - 0.002],
      [0, by - 0.006, bz + 0.015],
      [0, by - 0.0135, bz + 0.03],
    ],
    [0.0084, 0.0056, 0.0026],
    [0.0078, 0.0066, 0.0046],
    young ? 0x57524e : 0xe28337,
  );
  n.wear('warm');
  if (!young) n.ball([0, by + 0.0085, bz + 0.001], [0.0052, 0.005, 0.0062], 5, 3, 0x24201e);
  for (const s of [-1, 1]) {
    if (!young)
      n.stroke(
        [s * 0.0088, by + 0.004, bz - 0.001],
        [s * 0.0108, by + 0.0065, bz - 0.016],
        [s, 0.2, 0.2],
        0.0044,
        0,
        0x24201e,
      );
    n.dab([s * 0.0116, by + 0.0068, bz - 0.0165], [s, 0.25, 0.4], 0.003, 5, 0x17130f);
  }
  return { body: h.build(), head: n.build(), neck: [0, 0.036, 0.062] };
}

/** How high the handle of the spade below stands: a robin's seat. */
export const SPADE_TOP = 0.268;

let spadeGeo: BufferGeometry | null = null;

/** A spade left standing in a bed, a crust of earth on its blade, its foot at the origin: the robin's place in winter. */
export function spadeArt(): BufferGeometry {
  if (spadeGeo) return spadeGeo;
  const h = new Hide(0.3);
  const ash = 0xb98d5c;
  h.bar(
    [
      [0, 0.07, 0],
      [0.004, 0.17, 0.003],
      [0.002, 0.25, 0],
    ],
    [0.0062, 0.0052, 0.0058],
    5,
    ash,
  );
  h.bar(
    [
      [-0.032, 0.262, 0],
      [0.036, 0.262, 0],
    ],
    [0.0058, 0.0058],
    5,
    0x9a7144,
  );
  for (const s of [-1, 1])
    h.bar(
      [
        [0.002, 0.236, 0],
        [s * 0.024 + 0.002, 0.26, 0],
      ],
      [0.0045, 0.004],
      4,
      ash,
    );
  const steel = 0x8d9298;
  for (const s of [1, -1]) {
    h.tri([-0.032, 0.088, 0], [0.032, 0.088, 0], [0.03, -0.01, 0.004], steel, [0, 0, s]);
    h.tri([-0.032, 0.088, 0], [0.03, -0.01, 0.004], [-0.03, -0.01, 0.004], steel, [0, 0, s]);
  }
  h.bar(
    [
      [-0.032, 0.089, 0],
      [0.032, 0.089, 0],
    ],
    [0.0036, 0.0036],
    4,
    0x6f757c,
  );
  // The clod it stands in, a little earth thrown up either side.
  const earth = 0x6b4e36;
  h.ball([0.002, 0, 0.004], [0.052, 0.019, 0.036], 7, 4, earth);
  h.ball([0.05, 0, -0.022], [0.026, 0.013, 0.022], 6, 3, tone(earth, 0x2c1f16, 0.2));
  spadeGeo = h.build(true);
  return spadeGeo;
}
