// The small wild ones that keep to themselves: the badger, a low gray barrel behind a striped face, on
// jointed legs; and three that are a shape apiece for each thing they do, drawn whole in one piece and moved by the
// layer: the hedgehog (about its business, or a ball), the squirrel (sitting up with a nut, or at full
// stretch) and the otter (swimming, its back and rudder showing, or on its back with a fish). Tile
// units, facing +z; standing on y 0, or for the otter with the water's face at y 0.
import type { BufferGeometry } from 'three';
import type { V3 } from '../geometry';
import { quadLeg, type QuadLegs } from '../quadGait';
import type { AnimalArt, AnimalLevel } from './animals';
import { add, Hide, step, tone, type Mark, type Paint, type Ring } from './coat';
import { paintedLimbs } from './limbs';

const BADGER_LEGS: QuadLegs = [
  quadLeg({ x: 0.036, z: 0.072, upper: 0.044, lower: 0.04, bend: 1, rest: [0.2, -0.12] }),
  quadLeg({ x: -0.036, z: 0.072, upper: 0.044, lower: 0.04, bend: 1, rest: [0.2, -0.12] }),
  quadLeg({ x: 0.04, z: -0.085, upper: 0.05, lower: 0.04, bend: -1, rest: [-0.4, 0.24] }),
  quadLeg({ x: -0.04, z: -0.085, upper: 0.05, lower: 0.04, bend: -1, rest: [-0.4, 0.24] }),
];

/** The badger. */
export function badgerArt(level: AnimalLevel): AnimalArt {
  const near = level === 'near';
  const GRAY = 0xa39c98;
  const DARK = 0x3a3436;
  const SILVER = 0xd3cdc6;
  const WHITE = 0xf8f3e8;
  const body = new Hide(0.2);
  const head = new Hide(0.2);
  const tail = new Hide(0.2);
  const rings: Ring[] = [
    { p: [0, 0.112, -0.148], rx: 0, ry: 0 },
    { p: [0, 0.112, -0.136], rx: 0.036, ry: 0.034 },
    { p: [0, 0.108, -0.09], rx: 0.063, ry: 0.057 },
    { p: [0, 0.104, -0.02], rx: 0.066, ry: 0.058 },
    { p: [0, 0.103, 0.045], rx: 0.055, ry: 0.05 },
    { p: [0, 0.104, 0.092], rx: 0.038, ry: 0.038 },
    { p: [0, 0.104, 0.116], rx: 0, ry: 0 },
  ];
  body.skin({
    rings: near ? rings : rings.filter((_, i) => i !== 1 && i !== 5),
    seg: near ? 11 : 6,
    paint: (p, n) => tone(tone(GRAY, SILVER, 0.6 * step(0.3, 0.9, n[1])), DARK, 0.3 * step(0.02, 0.09, p[2])),
    marks: [{ at: (_p, n) => -n[1] - 0.34, paint: DARK }],
  });
  if (near)
    // A coarse coat, combed back in rows, that hangs over the legs like a skirt.
    for (const s of [-1, 1])
      for (const [i, [z, y]] of (
        [
          [0.06, 0.098],
          [0.02, 0.094],
          [-0.02, 0.092],
          [-0.06, 0.092],
          [-0.1, 0.096],
        ] as const
      ).entries()) {
        const up = i > 4;
        const w = up ? 0.047 : 0.062 - 0.35 * Math.max(0, z);
        body.lock({
          from: [s * w * 0.97, y, z],
          to: [s * (w + 0.002), y - (up ? 0.02 : 0.034), z - 0.042],
          out: [s, up ? 0.9 : 0.1, 0],
          w: 0.0175,
          belly: 0.0065,
          root: 0.7,
          paint: i % 2 ? GRAY : tone(GRAY, SILVER, 0.5),
          tip: SILVER,
        });
      }
  head.skin({
    rings: [
      { p: [0, 0.104, 0.075], rx: 0.036, ry: 0.036 },
      { p: [0, 0.105, 0.11], rx: 0.031, ry: 0.0315 },
      { p: [0, 0.103, 0.138], rx: 0.0245, ry: 0.026 },
    ].filter((_, i) => near || i !== 1) as Ring[],
    seg: near ? 8 : 5,
    paint: (_p, n) => tone(GRAY, DARK, step(0.1, -0.4, n[1])),
  });
  const face: Ring[] = [
    { p: [0, 0.108, 0.118], rx: 0, ry: 0 },
    { p: [0, 0.108, 0.127], rx: 0.0265, ry: 0.0255 },
    { p: [0, 0.103, 0.152], rx: 0.0265, ry: 0.0255 },
    { p: [0, 0.094, 0.184], rx: 0.0168, ry: 0.0172 },
    { p: [0, 0.087, 0.208], rx: 0.0112, ry: 0.0112 },
    { p: [0, 0.085, 0.217], rx: 0, ry: 0 },
  ];
  // White, with a black band from the ear through the eye to the lip each side.
  const band: Mark = {
    at: (p) =>
      0.0046 +
      0.0016 * step(0.19, 0.14, p[2]) -
      Math.abs(Math.abs(p[0]) - (0.0068 + 0.0115 * step(0.205, 0.15, p[2]))) -
      (p[2] > 0.2 ? 1 : 0),
    paint: DARK,
  };
  head.skin({
    rings: near ? face : [face[0]!, face[2]!, face[4]!, face[5]!],
    seg: near ? 12 : 7,
    paint: WHITE,
    marks: [
      band,
      { at: (p) => p[2] - 0.2095, paint: 0x2a2020 },
      { at: (p, n) => -n[1] - 0.72 + (p[2] > 0.19 ? -1 : 0), paint: DARK },
    ],
  });
  for (const s of [-1, 1]) {
    if (!near) continue;
    head.ball([s * 0.0245, 0.1225, 0.131], [0.0072, 0.0085, 0.005], 5, 3, DARK);
    head.dab([s * 0.0248, 0.1275, 0.1365], [s * 0.3, 0.3, 1], 0.0048, 5, WHITE);
    head.eye({ at: [s * 0.0192, 0.1085, 0.1625], out: [s * 0.78, 0.4, 0.5], r: 0.0034, iris: 0x14100f });
  }
  for (const s of near ? [-1, 0, 1] : [0])
    (near ? tail : body).lock({
      from: [s * 0.008, 0.118, -0.138],
      to: [s * 0.012, 0.1, -0.196],
      out: [s, 0.6, -0.2],
      w: 0.0115,
      belly: 0.005,
      root: 0.6,
      paint: SILVER,
      both: true,
    });
  const limbs = paintedLimbs(level, BADGER_LEGS, {
    top: 0.0225,
    depth: 1.2,
    joint: 0.0138,
    shank: 0.0108,
    foot: 'paw',
    footR: 0.0135,
    upper: DARK,
    lower: DARK,
    hoof: 0x2a2526,
  });
  return {
    body: body.build(),
    head: head.build(),
    leg: limbs.whole,
    hips: BADGER_LEGS.map((l) => [...l.pivot] as V3),
    neck: [0, 0.105, 0.085],
    stride: 0.12,
    pace: 0.17,
    shadow: 0.16,
    quad: { legs: BADGER_LEGS, limbs },
    tail: near ? tail.build() : undefined,
    tailRoot: [0, 0.118, -0.138],
    graze: 0.5,
  };
}

const dist = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The hedgehog: a dome of spines with a pointed face in front, 0.1 long, or rolled into a ball. */
export function hedgehogPiece(level: AnimalLevel, ball: boolean): BufferGeometry {
  const near = level === 'near';
  const h = new Hide(0.07);
  const SPINE = 0x7b6252;
  const TIP = 0xe6d6bd;
  const ROOT = 0x4a3a34;
  const FUR = 0xb9977a;
  const c: V3 = ball ? [0, 0.031, 0] : [0, 0.03, -0.006];
  const r: V3 = ball ? [0.036, 0.0315, 0.036] : [0.0335, 0.034, 0.0435];
  h.ball(c, r, near ? 9 : 6, near ? 6 : 4, (p, n) =>
    ball || n[1] > -0.35
      ? tone(SPINE, ROOT, 0.5 * step(0.5, -0.3, n[1]))
      : tone(FUR, ROOT, 0.2 * step(0.02, 0, p[1])),
  );
  // Spines, laid back in rings over the dome.
  const rows = near ? 7 : 4;
  for (let i = 0; i < rows; i++) {
    const a = ball ? (i / rows) * Math.PI * 0.92 + 0.12 : 0.28 + (i / (rows - 1)) * 2.3;
    const n = near ? 7 + Math.round(Math.sin(a) * 6) : 6;
    for (let j = 0; j < n; j++) {
      const span = ball ? Math.PI * 2 : 2.55;
      const b = ball
        ? ((j + (i % 2) * 0.5) / n) * span
        : ((j + 0.5 - (i % 2) * 0.25) / n - 0.5) * span * 1.12;
      // Along the back from the brow (a small) to the rump; round it by b from the top.
      const d: V3 = ball
        ? [Math.sin(a) * Math.sin(b), Math.cos(a), Math.sin(a) * Math.cos(b)]
        : [Math.sin(b) * Math.sin(a), Math.cos(b) * Math.sin(a), Math.cos(a)];
      const at: V3 = [c[0] + d[0] * r[0], c[1] + d[1] * r[1], c[2] + d[2] * r[2]];
      if (at[1] < 0.014) continue;
      const lean: V3 = ball ? [0, 0.25, 0] : [0, 0.15, -0.85];
      h.bar(
        [add(at, d, -0.003), add(add(at, d, near ? 0.0125 : 0.015), lean, 0.0095)],
        [near ? 0.0046 : 0.0075, 0],
        3,
        (p) => tone(tone(SPINE, ROOT, j % 2 ? 0.45 : 0.1), TIP, step(0.004, 0.012, dist(p, at))),
      );
    }
  }
  if (ball) return h.build();
  // The face, pale fur to a wet black nose; ears; four small feet.
  h.skin({
    rings: [
      { p: [0, 0.03, 0.022], rx: 0.0225, ry: 0.0215 },
      { p: [0, 0.0265, 0.041], rx: 0.0158, ry: 0.0148 },
      { p: [0, 0.022, 0.0565], rx: 0.0072, ry: 0.0068 },
      { p: [0, 0.0215, 0.063], rx: 0, ry: 0 },
    ],
    seg: near ? 8 : 5,
    paint: (_p, n) => tone(0xd9bd9a, FUR, 0.6 * step(0.2, 0.9, n[1])),
    marks: near ? [{ at: (p) => p[2] - 0.0575, paint: 0x1f1716 }] : undefined,
  });
  if (near)
    for (const s of [-1, 1]) {
      h.ball([s * 0.0162, 0.0405, 0.0335], [0.0055, 0.006, 0.003], 5, 2, 0x8a6a58);
      h.eye({ at: [s * 0.0112, 0.0305, 0.0458], out: [s * 0.8, 0.4, 0.5], r: 0.0026, iris: 0x15100f });
    }
  for (const [x, z] of [
    [0.017, 0.022],
    [-0.017, 0.022],
    [0.02, -0.026],
    [-0.02, -0.026],
  ] as const)
    h.bar(
      [
        [x, 0.014, z],
        [x, 0, z + 0.004],
      ],
      [0.0065, 0.0052],
      near ? 4 : 3,
      0x8a6a58,
    );
  return h.build();
}

/** The red squirrel: sitting up with something in its paws, or running flat with its tail behind. 0.13 long. */
export function squirrelPiece(level: AnimalLevel, run: boolean): BufferGeometry {
  const near = level === 'near';
  const h = new Hide(0.14);
  const RED = 0xc7602c;
  const DEEP = 0x93401f;
  const WHITE = 0xfbf3e4;
  const fur: Paint = (_p, n) => tone(RED, DEEP, 0.5 * step(0.3, 1, n[1]));
  const bib: Mark = {
    at: (p, n) => (run ? -n[1] - 0.5 : Math.min(n[2] * 1.1 - 0.42 - n[1] * 0.3, 0.018 - Math.abs(p[0]))),
    paint: WHITE,
  };
  const seg = near ? 8 : 5;
  if (run) {
    h.skin({
      rings: [
        { p: [0, 0.03, -0.052], rx: 0, ry: 0 },
        { p: [0, 0.0325, -0.036], rx: 0.0165, ry: 0.0175 },
        { p: [0, 0.033, -0.01], rx: 0.0158, ry: 0.0165 },
        { p: [0, 0.031, 0.02], rx: 0.0135, ry: 0.0145 },
        { p: [0, 0.034, 0.042], rx: 0, ry: 0 },
      ],
      seg,
      paint: fur,
      marks: [bib],
    });
  } else
    h.skin({
      rings: [
        { p: [0, 0.006, -0.006], rx: 0, ry: 0 },
        { p: [0, 0.012, -0.004], rx: 0.021, ry: 0.0235 },
        { p: [0, 0.034, -0.001], rx: 0.0195, ry: 0.021 },
        { p: [0, 0.056, 0.008], rx: 0.0125, ry: 0.0138 },
        { p: [0, 0.068, 0.012], rx: 0, ry: 0 },
      ],
      seg,
      up: [0, 0, 1],
      paint: fur,
      marks: [bib],
    });
  const hc: V3 = run ? [0, 0.041, 0.049] : [0, 0.0745, 0.0165];
  h.skin({
    rings: [
      { p: add(hc, [0, 0.002, -0.0145]), rx: 0, ry: 0 },
      { p: add(hc, [0, 0.0018, -0.004]), rx: 0.0122, ry: 0.012 },
      { p: add(hc, [0, -0.0015, 0.0075]), rx: 0.0085, ry: 0.0082 },
      { p: add(hc, [0, -0.0035, 0.0165]), rx: 0, ry: 0 },
    ],
    seg: near ? 8 : 5,
    paint: fur,
    marks: [{ at: (p, n) => -n[1] - 0.3 + (p[2] - hc[2]) * 20, paint: WHITE }],
  });
  for (const s of [-1, 1]) {
    // Tufted ears.
    const root = add(hc, [s * 0.0068, 0.009, -0.004]);
    const tip = add(hc, [s * 0.0105, 0.029, -0.0065]);
    h.lock({
      from: root,
      to: tip,
      out: [0, 0, 1],
      w: 0.0046,
      belly: 0.0005,
      root: 0.9,
      paint: RED,
      tip: DEEP,
    });
    h.lock({ from: root, to: tip, out: [0, 0, -1], w: 0.0046, belly: 0.0005, root: 0.9, paint: DEEP });
    if (near)
      h.eye({
        at: add(hc, [s * 0.0101, 0.0032, 0.0035]),
        out: [s, 0.25, 0.35],
        r: 0.0031,
        iris: 0x17100e,
        ring: 0xeac39a,
      });
    // The haunch, a long hind foot, a paw.
    if (run) {
      h.ball([s * 0.0135, 0.027, -0.03], [0.0072, 0.0135, 0.0155], near ? 6 : 4, 3, fur);
      h.bar(
        [
          [s * 0.014, 0.018, -0.04],
          [s * 0.014, 0.004, -0.066],
        ],
        [0.0052, 0.0028],
        3,
        RED,
      );
      h.bar(
        [
          [s * 0.009, 0.026, 0.03],
          [s * 0.009, 0.005, 0.055],
        ],
        [0.0048, 0.0026],
        3,
        RED,
      );
    } else {
      h.ball([s * 0.0165, 0.017, 0.001], [0.0088, 0.0165, 0.0175], near ? 6 : 4, 3, fur);
      h.bar(
        [
          [s * 0.0165, 0.0045, -0.004],
          [s * 0.0165, 0.0035, 0.026],
        ],
        [0.0052, 0.0032],
        3,
        RED,
      );
      h.bar(
        [
          [s * 0.0115, 0.052, 0.013],
          [s * 0.0125, 0.043, 0.0215],
          [s * 0.004, 0.0505, 0.0285],
        ],
        [0.0044, 0.0036, 0.0028],
        3,
        RED,
      );
    }
  }
  if (!run) h.ball([0, 0.0515, 0.031], [0.0052, 0.0055, 0.005], near ? 6 : 4, 3, 0x8a5a34);
  // The tail: as much squirrel as the rest of it. Up the back and over in an S, or streaming.
  const spine: V3[] = run
    ? [
        [0, 0.034, -0.046],
        [0, 0.044, -0.074],
        [0, 0.044, -0.108],
        [0, 0.036, -0.142],
        [0, 0.032, -0.16],
      ]
    : [
        [0, 0.012, -0.022],
        [0, 0.026, -0.047],
        [0, 0.064, -0.045],
        [0, 0.092, -0.029],
        [0, 0.104, -0.046],
        [0, 0.1, -0.062],
      ];
  const fat = run ? [0.007, 0.0155, 0.0175, 0.0125, 0] : [0.007, 0.0165, 0.0185, 0.0165, 0.0115, 0];
  h.skin({
    rings: spine.map((p, i) => ({ p, rx: fat[i]! * 0.92, ry: fat[i]! })),
    seg: near ? 7 : 4,
    shape: near ? (u, a) => 1 + 0.1 * Math.cos(a * 3 + u * 20) : undefined,
    paint: (_p, n) => tone(tone(RED, 0xe99a55, 0.3), DEEP, 0.4 * step(-0.2, 0.9, run ? n[1] : -n[2])),
  });
  return h.build();
}

/** The otter in the river, the water's face at y 0: swimming, or on its back with a fish on its chest. 0.36 long. */
export function otterPiece(level: AnimalLevel, float: boolean): BufferGeometry {
  const near = level === 'near';
  const h = new Hide(0.1, 0.1);
  const BROWN = 0x6f4d38;
  const WET = 0x4d352b;
  const CREAM = 0xdcc4a4;
  const seg = near ? 9 : 6;
  if (!float) {
    // Low in the water: a flat wet back, the head up and a rudder behind.
    h.skin({
      rings: [
        { p: [0, -0.012, -0.19], rx: 0, ry: 0 },
        { p: [0, -0.008, -0.13], rx: 0.012, ry: 0.012 },
        { p: [0, -0.012, -0.075], rx: 0.0265, ry: 0.0235 },
        { p: [0, -0.014, 0.0], rx: 0.0325, ry: 0.0275 },
        { p: [0, -0.01, 0.06], rx: 0.0265, ry: 0.0255 },
        { p: [0, 0.006, 0.098], rx: 0, ry: 0 },
      ],
      seg,
      paint: (_p, n) => tone(BROWN, WET, 0.7 * step(0.2, 0.9, n[1])),
    });
    otterHead(h, [0, 0.016, 0.1], near, BROWN, WET, CREAM, 0);
    return h.build();
  }
  h.skin({
    rings: [
      { p: [0, 0.008, -0.205], rx: 0, ry: 0 },
      { p: [0, 0.0, -0.145], rx: 0.0125, ry: 0.0115 },
      { p: [0, -0.006, -0.085], rx: 0.0275, ry: 0.023 },
      { p: [0, -0.005, -0.01], rx: 0.0345, ry: 0.0285 },
      { p: [0, -0.002, 0.055], rx: 0.028, ry: 0.0255 },
      { p: [0, 0.008, 0.095], rx: 0, ry: 0 },
    ],
    seg,
    paint: (_p, n) => tone(BROWN, WET, 0.4 * step(0, -0.8, n[1])),
    // Belly up: the pale of it.
    marks: [{ at: (p, n) => n[1] - 0.55 - (p[2] < -0.1 ? 0.5 : 0), paint: CREAM }],
  });
  otterHead(h, [0, 0.022, 0.104], near, BROWN, WET, CREAM, -0.55);
  // Four paws in the air, the fore ones round a fish.
  for (const s of [-1, 1]) {
    h.bar(
      [
        [s * 0.022, 0.014, 0.045],
        [s * 0.021, 0.036, 0.04],
        [s * 0.011, 0.04, 0.038],
      ],
      [0.0085, 0.0068, 0.0055],
      near ? 4 : 3,
      BROWN,
    );
    h.bar(
      [
        [s * 0.019, 0.01, -0.082],
        [s * 0.024, 0.027, -0.098],
      ],
      [0.0092, 0.0075],
      near ? 4 : 3,
      BROWN,
    );
    h.dab([s * 0.0245, 0.0285, -0.0995], [s * 0.2, 1, -0.3], 0.0115, 5, WET);
  }
  const FISH = 0x9fb6bd;
  h.skin({
    rings: [
      { p: [-0.041, 0.043, 0.038], rx: 0, ry: 0 },
      { p: [-0.02, 0.0435, 0.038], rx: 0.0062, ry: 0.0098 },
      { p: [0.006, 0.043, 0.038], rx: 0.0066, ry: 0.0105 },
      { p: [0.032, 0.043, 0.038], rx: 0.0026, ry: 0.0036 },
    ],
    seg: near ? 6 : 4,
    side: [0, 0, 1],
    paint: (_p, n) => tone(0xe9eee9, FISH, step(-0.3, 0.6, n[1])),
  });
  for (const z of [1, -1])
    h.tri3(
      [0.03, 0.043, 0.038],
      [0, 0.4, z],
      [0.05, 0.0545, 0.038],
      [0, 0.4, z],
      [0.048, 0.032, 0.038],
      [0, 0.4, z],
      FISH,
    );
  return h.build();
}

function otterHead(
  h: Hide,
  at: V3,
  near: boolean,
  brown: number,
  wet: number,
  cream: number,
  tip: number,
): void {
  // A broad flat skull, a blunt whiskered muzzle. `tip` lifts the chin (lying on its back it looks at its toes).
  const up = (z: number): number => -z * tip * 0.35;
  const face: Ring[] = [
    { p: add(at, [0, up(-0.024), -0.024]), rx: 0, ry: 0 },
    { p: add(at, [0, up(-0.012), -0.012]), rx: 0.0225, ry: 0.0175 },
    { p: add(at, [0, up(0.008), 0.008]), rx: 0.0225, ry: 0.0175 },
    { p: add(at, [0, -0.002 + up(0.026), 0.026]), rx: 0.0168, ry: 0.0122 },
    { p: add(at, [0, -0.002 + up(0.036), 0.036]), rx: 0, ry: 0 },
  ];
  h.skin({
    rings: near ? face : [face[0]!, face[2]!, face[4]!],
    seg: near ? 9 : 5,
    paint: (_p, n) => tone(brown, wet, 0.5 * step(0.2, 0.95, n[1])),
    marks: [{ at: (p, n) => -n[1] - 0.05 + (p[2] - at[2]) * 14, paint: cream }],
  });
  if (!near) return;
  h.ball(add(at, [0, 0.004 + up(0.036), 0.0355]), [0.0052, 0.0036, 0.0032], 5, 2, 0x241a18);
  for (const s of [-1, 1]) {
    h.ball(add(at, [s * 0.0205, 0.0085, -0.008]), [0.0042, 0.0045, 0.0032], 5, 2, wet);
    h.eye({
      at: add(at, [s * 0.0135, 0.0105 + up(0.018), 0.0165]),
      out: [s * 0.65, 0.65, 0.5],
      r: 0.0032,
      iris: 0x15100e,
    });
    for (const k of [0, 1])
      h.stroke(
        add(at, [s * 0.011, -0.003 - k * 0.002 + up(0.03), 0.029]),
        add(at, [s * 0.033, -0.004 - k * 0.006 + up(0.03), 0.031]),
        [0, 0.6, 1],
        0.0011,
        0.001,
        0xe9dfd0,
      );
  }
}
