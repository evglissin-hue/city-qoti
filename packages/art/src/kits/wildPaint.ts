// The wild ones' bodies, painted with the brushes of coat.ts on the skeletons of wildlife.ts: the roe in her red
// summer coat and her gray winter one, the fox, the rabbit and the hare, the heron. Only
// masses and paint here: every measure a pose reads (necks, hips, the ear's root) is wildlife.ts's, and where a
// part is shared between kinds (the stick, the ear) it stays shared. Tile units, facing +z on y 0.
import type { BufferGeometry } from 'three';
import type { V3 } from '../geometry';
import type { QuadLegs } from '../quadGait';
import type { AnimalLevel } from './animals';
import { add, bump, Hide, step, tone, type Mark, type Paint, type Ring } from './coat';
import { paintedLimbs, type QuadLimbs } from './limbs';

/** The roe's two coats: she changes in October and again in May. */
export type DeerCoat = 'summer' | 'winter';

export const DEER_COATS = {
  summer: {
    fur: 0xbd6a3a,
    under: 0xe9c9a0,
    deep: 0x8b4a34,
    rump: 0xf6ead6,
    throat: 0xe4b98c,
    shin: 0x9a5836,
    inner: 0xf0d8c0,
    tip: 0x3a2620,
  },
  winter: {
    fur: 0x94826f,
    under: 0xcabda9,
    deep: 0x625654,
    rump: 0xfcf7ea,
    throat: 0xf2e9d8,
    shin: 0x6f6158,
    inner: 0xe9dfd2,
    tip: 0x3a3230,
  },
} as const;

/** The barrel, rump to breast: the rump a little higher than the withers, the chest deep, the belly tucked. */
const DEER_RINGS: Ring[] = [
  { p: [0, 0.408, -0.216], rx: 0, ry: 0 },
  { p: [0, 0.408, -0.202], rx: 0.036, ry: 0.044 },
  { p: [0, 0.4, -0.17], rx: 0.054, ry: 0.068 },
  { p: [0, 0.394, -0.115], rx: 0.056, ry: 0.066 },
  { p: [0, 0.383, -0.03], rx: 0.055, ry: 0.072 },
  { p: [0, 0.37, 0.055], rx: 0.056, ry: 0.087 },
  { p: [0, 0.372, 0.122], rx: 0.048, ry: 0.08 },
  { p: [0, 0.384, 0.163], rx: 0.034, ry: 0.06 },
  { p: [0, 0.394, 0.186], rx: 0, ry: 0 },
];

export function deerParts(
  level: AnimalLevel,
  coat: DeerCoat,
  legs: QuadLegs,
): { body: BufferGeometry; head: BufferGeometry; limbs: QuadLimbs } {
  const c = DEER_COATS[coat];
  const near = level === 'near';
  const winter = coat === 'winter';
  const thick = winter ? 1.07 : 1;
  const body = new Hide(0.5);
  const head = new Hide(0.5);
  const paint: Paint = (_p, n) =>
    tone(tone(c.fur, c.deep, 0.4 * step(0.35, 0.95, n[1])), c.under, step(-0.35, -0.85, n[1]));
  // The target: a white patch round the tail with a clean edge, heart-shaped in a doe, that a herd follows through a wood.
  const target: Mark = {
    at: (p) => {
      const [x, y, z] = [p[0] / 0.052, (p[1] - 0.392) / 0.05, (p[2] + 0.216) / (winter ? 0.05 : 0.04)];
      return 1 - Math.sqrt(x * x + y * y + z * z) - (y > 0.6 ? 0.12 * Math.abs(x) : 0);
    },
    paint: c.rump,
  };
  body.skin({
    rings: near ? DEER_RINGS : [0, 1, 3, 5, 7, 8].map((i) => DEER_RINGS[i]!),
    seg: near ? 11 : 6,
    shape: () => thick,
    // The flank tucked up behind the ribs; the haunch and the shoulder swelling the sides over the legs.
    warp: (p) => {
      const s = Math.sign(p[0]);
      const haunch = bump(p[2], -0.135, 0.07) * bump(p[1], 0.36, 0.09);
      const blade = bump(p[2], 0.105, 0.06) * bump(p[1], 0.36, 0.09);
      const tuck = bump(p[2], -0.08, 0.09) * step(0.36, 0.31, p[1]);
      return [p[0] + s * (0.009 * haunch + 0.007 * blade), p[1] + 0.022 * tuck, p[2]];
    },
    paint,
    marks: near ? [target] : undefined,
    band: near ? undefined : (i) => (i === 0 ? c.rump : undefined),
  });
  if (near)
    for (const s of [-1, 1]) {
      // Thigh and shoulder drawn down over the legs' tops.
      body.skin({
        rings: [
          { p: [s * 0.03, 0.42, -0.138], rx: 0, ry: 0 },
          { p: [s * 0.036, 0.37, -0.142], rx: 0.025, ry: 0.052 },
          { p: [s * 0.0375, 0.31, -0.136], rx: 0.023, ry: 0.045 },
          { p: [s * 0.036, 0.258, -0.146], rx: 0, ry: 0 },
        ],
        seg: 6,
        up: [0, 0, 1],
        paint: c.fur,
        marks: [target],
      });
      body.skin({
        rings: [
          { p: [s * 0.028, 0.41, 0.085], rx: 0, ry: 0 },
          { p: [s * 0.0345, 0.35, 0.1], rx: 0.0225, ry: 0.036 },
          { p: [s * 0.034, 0.285, 0.112], rx: 0, ry: 0 },
        ],
        seg: 6,
        up: [0, 0, 1],
        paint: c.fur,
      });
    }
  // The scut.
  body.lock({
    from: [0, 0.432, -0.205],
    to: [0, 0.392, -0.224],
    out: [0, 0.35, -1],
    w: 0.013,
    belly: 0.008,
    root: 0.7,
    paint: c.rump,
  });

  const neck: Ring[] = [
    { p: [0, 0.345, 0.07], rx: 0.049, ry: 0.092 },
    { p: [0, 0.395, 0.13], rx: 0.04, ry: 0.066 },
    { p: [0, 0.442, 0.17], rx: 0.0315, ry: 0.047 },
    { p: [0, 0.484, 0.197], rx: 0.0265, ry: 0.036 },
    { p: [0, 0.53, 0.214], rx: 0.0245, ry: 0.031 },
  ];
  head.skin({
    rings: near ? neck : [neck[0]!, neck[2]!, neck[4]!],
    seg: near ? 8 : 5,
    shape: () => (winter ? 1.12 : 1),
    paint: (_p, n) =>
      tone(
        tone(c.fur, c.deep, 0.3 * step(0.3, 0.95, n[1])),
        c.under,
        0.45 * step(0.3, 0.9, n[2] - n[1] * 0.5),
      ),
    // Two pale patches on the winter throat.
    marks:
      near && winter
        ? [
            { at: (p, n) => 0.017 - Math.hypot(p[0], p[1] - 0.485) - (n[2] < 0.2 ? 1 : 0), paint: c.throat },
            {
              at: (p, n) => 0.02 - Math.hypot(p[0] * 0.9, (p[1] - 0.415) * 0.8) - (n[2] < 0.2 ? 1 : 0),
              paint: c.throat,
            },
          ]
        : undefined,
  });
  const face: Ring[] = [
    { p: [0, 0.557, 0.195], rx: 0, ry: 0 },
    { p: [0, 0.554, 0.207], rx: 0.0235, ry: 0.0245 },
    { p: [0, 0.545, 0.236], rx: 0.029, ry: 0.031 },
    { p: [0, 0.529, 0.27], rx: 0.0195, ry: 0.022 },
    { p: [0, 0.515, 0.297], rx: 0.0132, ry: 0.0148 },
    { p: [0, 0.509, 0.312], rx: 0.0102, ry: 0.0102 },
    { p: [0, 0.508, 0.319], rx: 0, ry: 0 },
  ];
  head.skin({
    rings: near ? face : [face[0]!, face[2]!, face[4]!, face[6]!],
    seg: near ? 9 : 5,
    turn: near ? 0 : 0.5,
    paint: (_p, n) => tone(c.fur, c.deep, 0.3 * step(0.4, 1, n[1])),
    marks: near
      ? [
          // White chin and lip, a black band behind the nose, the nose itself.
          { at: (p, n) => Math.min(p[2] - 0.272, -n[1] - 0.15), paint: 0xf6eee0 },
          { at: (p) => 0.0055 - Math.abs(p[2] - 0.2985 + (p[1] - 0.515) * 0.35), paint: 0x3a2b26 },
          { at: (p) => p[2] - 0.3085 + (0.509 - p[1]) * 0.5, paint: 0x261d1c },
        ]
      : [{ at: (p) => p[2] - 0.3, paint: 0x261d1c }],
  });
  for (const s of [-1, 1]) {
    if (!near) {
      // Far, the ears are the head's own.
      const [root, tip]: [V3, V3] = [
        [s * 0.018, 0.553, 0.226],
        [s * 0.083, 0.598, 0.214],
      ];
      for (const z of [1, -1])
        head.lock({
          from: root,
          to: tip,
          out: [0, -0.3 * z, z],
          w: 0.0215,
          belly: 0.004,
          root: 0.4,
          paint: z > 0 ? c.inner : c.fur,
          tip: c.tip,
        });
      continue;
    }
    // Eyes too big for her: black, a pale rim, a glint.
    head.eye({
      at: [s * 0.0262, 0.5445, 0.2515],
      out: [s * 0.9, 0.22, 0.36],
      r: 0.0088,
      iris: 0x1c1413,
      ring: tone(c.fur, c.under, 0.8),
      lid: 0.18,
      lidPaint: 0x2a1d1a,
    });
  }
  const shin: Mark[] = [{ at: (p) => -p[1] - 0.03, paint: c.shin }];
  const fore = paintedLimbs(level, legs, {
    top: 0.0215,
    depth: 1.3,
    joint: 0.0098,
    shank: 0.0061,
    foot: 'cloven',
    footR: 0.0086,
    upper: c.fur,
    lower: c.fur,
    marks: near ? shin : undefined,
    hoof: 0x2a2220,
  });
  const hind = paintedLimbs(level, legs, {
    top: 0.0275,
    depth: 1.6,
    joint: 0.0108,
    shank: 0.0061,
    foot: 'cloven',
    footR: 0.0086,
    upper: c.fur,
    lower: c.fur,
    hoof: 0x2a2220,
  });
  return {
    body: body.build(),
    head: head.build(),
    // (Far, one upper serves all four, a draw fewer.)
    limbs: near
      ? { ...fore, upperHind: hind.upperFore, built: { ...fore.built, upperHind: hind.built.upperFore } }
      : fore,
  };
}

// ---------------------------------------------------------------- the fox

const RED = 0xd06a2c;
const RUST = 0xa84c26;
const CREAM = 0xfaf1e2;
const SOOT = 0x2f2524;

/** The fox: `headBack` is how far its head's shapes were moved back when the body was shortened. */
export function foxParts(
  level: AnimalLevel,
  headBack: number,
): { body: BufferGeometry; head: BufferGeometry; brush: BufferGeometry } {
  const near = level === 'near';
  const body = new Hide(0.24);
  const head = new Hide(0.24);
  const brush = new Hide(0.24, 0.15);
  const paint: Paint = (_p, n) => tone(RED, RUST, 0.55 * step(0.4, 1, n[1]) + 0.3 * step(-0.3, -0.9, n[1]));
  const rings: Ring[] = [
    { p: [0, 0.156, -0.108], rx: 0, ry: 0 },
    { p: [0, 0.156, -0.098], rx: 0.023, ry: 0.027 },
    { p: [0, 0.155, -0.075], rx: 0.033, ry: 0.039 },
    { p: [0, 0.158, -0.043], rx: 0.0285, ry: 0.034 },
    { p: [0, 0.153, -0.008], rx: 0.0295, ry: 0.042 },
    { p: [0, 0.148, 0.028], rx: 0.0325, ry: 0.052 },
    { p: [0, 0.153, 0.06], rx: 0.031, ry: 0.049 },
    { p: [0, 0.168, 0.085], rx: 0.0245, ry: 0.037 },
    { p: [0, 0.186, 0.106], rx: 0, ry: 0 },
  ];
  body.skin({
    rings: near ? rings : [0, 2, 4, 6, 8].map((i) => rings[i]!),
    seg: near ? 10 : 6,
    warp: (p) => {
      const s = Math.sign(p[0]);
      return [
        p[0] + s * 0.005 * (bump(p[2], -0.066, 0.045) + bump(p[2], 0.062, 0.04)) * bump(p[1], 0.14, 0.05),
        p[1],
        p[2],
      ];
    },
    paint,
    // The bib, down the breast and between the forelegs.
    marks: [
      {
        at: (p, n) =>
          Math.min(
            p[2] - 0.022 - 1.6 * Math.max(0, p[1] - 0.12),
            0.024 - Math.abs(p[0]) + (n[2] > 0.5 ? 0.01 : 0),
            0.18 - p[1],
          ),
        paint: CREAM,
      },
    ],
  });
  if (near)
    // Fur at the breast, hanging in points.
    for (const [x, y, z] of [
      [0, 0.15, 0.104],
      [-0.013, 0.14, 0.095],
      [0.013, 0.14, 0.095],
    ] as const)
      body.lock({
        from: [x, y + 0.02, z - 0.004],
        to: [x * 1.1, y - 0.024, z - 0.012],
        out: [x * 20, 0, 1],
        w: 0.0115,
        belly: 0.005,
        root: 0.7,
        paint: CREAM,
        tip: 0xe6d8c6,
      });
  head.within(1, [0, 0, headBack], [0, 0, 0], () => {
    head.skin({
      rings: [
        { p: [0, 0.158, 0.098], rx: 0.03, ry: 0.038 },
        { p: [0, 0.18, 0.122], rx: 0.0315, ry: 0.035 },
        { p: [0, 0.2, 0.15], rx: 0.0235, ry: 0.0255 },
        ...(near ? [{ p: [0, 0.208, 0.166] as V3, rx: 0.018, ry: 0.019 }] : []),
      ],
      seg: near ? 8 : 5,
      paint,
      marks: [{ at: (p, n) => -n[1] - 0.12 + (p[2] - 0.12) * 1.2, paint: CREAM }],
    });
    const face: Ring[] = [
      { p: [0, 0.215, 0.127], rx: 0, ry: 0 },
      { p: [0, 0.2155, 0.136], rx: 0.027, ry: 0.0255 },
      { p: [0, 0.212, 0.159], rx: 0.0345, ry: 0.031 },
      { p: [0, 0.2045, 0.187], rx: 0.0265, ry: 0.0245 },
      { p: [0, 0.197, 0.213], rx: 0.0148, ry: 0.0148 },
      { p: [0, 0.193, 0.24], rx: 0.0092, ry: 0.0092 },
      { p: [0, 0.192, 0.25], rx: 0, ry: 0 },
    ];
    head.skin({
      rings: near ? face : [face[0]!, face[2]!, face[4]!, face[6]!],
      seg: near ? 10 : 6,
      paint: (_p, n) => tone(RED, RUST, 0.35 * step(0.5, 1, n[1])),
      marks: [
        // The white of the cheeks runs up beside the muzzle to a point under the eye.
        {
          at: (p) =>
            Math.min(p[2] - 0.158, 0.2035 - p[1] + (p[2] - 0.185) * -0.18 + 0.12 * (Math.abs(p[0]) - 0.02)),
          paint: CREAM,
        },
        { at: (p) => p[2] - 0.2415, paint: SOOT },
      ],
    });
    for (const s of [-1, 1]) {
      const root: V3 = [s * 0.0205, 0.228, 0.149];
      const tip: V3 = [s * 0.0285, near ? 0.286 : 0.282, 0.142];
      if (near) {
        // Black velvet behind, pale within; a ruff of cheek fur.
        head.lock({
          from: root,
          to: tip,
          out: [s * 0.35, 0, -1],
          w: 0.0158,
          belly: 0.005,
          root: 0.95,
          paint: SOOT,
        });
        head.lock({
          from: root,
          to: tip,
          out: [s * 0.25, 0, 1],
          w: 0.0112,
          belly: 0.0016,
          root: 0.9,
          paint: 0xe3bfa2,
          tip: SOOT,
        });
        for (const [y, len] of [
          [0.203, 0.03],
          [0.19, 0.026],
        ] as const)
          head.lock({
            from: [s * 0.03, y, 0.166],
            to: [s * 0.0395, y - 0.012, 0.166 - len],
            out: [s, 0.1, 0.2],
            w: 0.0085,
            belly: 0.0025,
            root: 0.7,
            paint: CREAM,
          });
        head.eye({
          at: [s * 0.0222, 0.2178, 0.1868],
          out: [s * 0.72, 0.42, 0.56],
          r: 0.0074,
          iris: 0xe0a03c,
          pupil: 0x17100e,
          ring: SOOT,
          lid: 0.08,
          lidPaint: SOOT,
        });
      } else
        for (const z of [1, -1])
          head.tri3(
            add(root, [s, 0, 0], 0.012),
            [0, 0.2, z],
            add(root, [-s, 0, 0], 0.012),
            [0, 0.2, z],
            tip,
            [0, 0.2, z],
            z > 0 ? RUST : SOOT,
          );
    }
  });
  // The brush: a spindle of fur, a white tag with a ragged edge.
  const spine: Ring[] = [
    { p: [0, 0.002, 0.006], rx: 0.009, ry: 0.009 },
    { p: [0, -0.004, -0.028], rx: 0.0205, ry: 0.0215 },
    { p: [0, -0.013, -0.08], rx: 0.0325, ry: 0.0335 },
    { p: [0, -0.024, -0.134], rx: 0.0305, ry: 0.031 },
    { p: [0, -0.034, -0.172], rx: 0.0165, ry: 0.0165 },
    { p: [0, -0.04, -0.2], rx: 0, ry: 0 },
  ];
  brush.skin({
    rings: near ? spine : [spine[0]!, spine[2]!, spine[3]!, spine[5]!],
    seg: near ? 8 : 5,
    shape: near ? (u, a) => 1 + 0.07 * Math.cos(a * 4 + u * 9) : undefined,
    paint: (p, n) => tone(tone(RED, RUST, 0.4 * step(0.3, 1, n[1])), SOOT, 0.35 * step(-0.09, -0.14, p[2])),
    marks: [{ at: (p) => -0.147 - p[2] + 0.009 * Math.sin(Math.atan2(p[0], p[1] + 0.03) * 4), paint: CREAM }],
  });
  if (near)
    for (const [i, a] of [0.5, 1.7, 2.9, 4.1, 5.4].entries()) {
      const d: V3 = [Math.sin(a), Math.cos(a), 0];
      const z = -0.055 - 0.024 * (i % 3);
      brush.lock({
        from: add([0, -0.01 + (z + 0.05) * 0.2, z], d, 0.026),
        to: add([0, -0.018 + (z + 0.05) * 0.2, z - 0.056], d, 0.0385),
        out: d,
        w: 0.0135,
        belly: 0.004,
        root: 0.6,
        paint: tone(RED, RUST, 0.3),
      });
    }
  return { body: body.build(), head: head.build(), brush: brush.build() };
}

// ---------------------------------------------------------------- the rabbit and the hare

export interface LagomorphCoat {
  fur: number;
  back: number;
  belly: number;
  nape: number;
  /** The inside of the ear, and its tip. */
  inner: number;
  tip: number;
}

export const LAGOMORPHS = {
  rabbit: { fur: 0xb79c7a, back: 0x8f785e, belly: 0xfaf4e8, nape: 0xc99a68, inner: 0xe9c9b4, tip: 0x5c4b40 },
  hare: { fur: 0xc48f56, back: 0x8a613c, belly: 0xfdf7ea, nape: 0xb98a5c, inner: 0xe6c49a, tip: 0x241c1b },
} as const satisfies Record<string, LagomorphCoat>;

/** A rabbit's (or, leaner, a hare's) body and head on the rabbit's skeleton (wildlife.ts `RABBIT`), white-tinted: the instance's tint is over it. */
export function rabbitParts(
  level: AnimalLevel,
  hare: boolean,
): { body: BufferGeometry; head: BufferGeometry } {
  const near = level === 'near';
  const c = hare ? LAGOMORPHS.hare : LAGOMORPHS.rabbit;
  const body = new Hide(0.14);
  const head = new Hide(0.14);
  // Rust at the nape, behind the ears.
  const paint: Paint = (p, n) =>
    tone(
      tone(tone(c.fur, c.back, 0.75 * step(0.15, 0.95, n[1])), c.belly, 0.25 * step(0, -0.4, n[1])),
      c.nape,
      0.9 * step(0.022, 0.046, p[2]) * step(-0.1, 0.5, n[1]),
    );
  const slim = hare ? 0.9 : 1;
  const rings: Ring[] = [
    { p: [0, 0.05, -0.079], rx: 0, ry: 0 },
    { p: [0, 0.051, -0.0735], rx: 0.02, ry: 0.025 },
    { p: [0, 0.0515, -0.06], rx: 0.031, ry: 0.038 },
    { p: [0, 0.051, -0.04], rx: 0.0345, ry: 0.043 },
    { p: [0, 0.05, -0.014], rx: 0.031, ry: 0.038 },
    { p: [0, 0.048, 0.013], rx: 0.0262, ry: 0.0325 },
    { p: [0, 0.05, 0.036], rx: 0.0205, ry: 0.0262 },
    { p: [0, 0.057, 0.052], rx: 0.0145, ry: 0.0185 },
    { p: [0, 0.062, 0.064], rx: 0, ry: 0 },
  ];
  body.skin({
    rings: near ? rings : [0, 1, 3, 5, 7, 8].map((i) => rings[i]!),
    seg: near ? 10 : 6,
    shape: () => slim,
    // The thighs, round in the haunch's lower sides.
    warp: (p) => {
      const s = Math.sign(p[0]);
      const thigh = bump(p[2], -0.036, 0.032) * bump(p[1], 0.036, 0.026);
      return [p[0] + s * 0.0055 * thigh, p[1], p[2]];
    },
    paint,
    marks: [{ at: (_p, n) => -n[1] - 0.62, paint: c.belly }],
  });
  // The skull along its line, a little nose-down; the hare's longer.
  const back: V3 = [0, 0.084, 0.045];
  const nose: V3 = [0, hare ? 0.0595 : 0.0615, hare ? 0.1055 : 0.101];
  const at = (u: number, dy = 0): V3 => [
    0,
    back[1] + (nose[1] - back[1]) * u + dy,
    back[2] + (nose[2] - back[2]) * u,
  ];
  const w = hare ? 0.88 : 1;
  const face: Ring[] = [
    { p: at(0), rx: 0, ry: 0 },
    { p: at(0.08), rx: 0.0118 * w, ry: 0.0125 },
    { p: at(0.3), rx: 0.0168 * w, ry: 0.0172 },
    { p: at(0.55, -0.001), rx: 0.0156 * w, ry: 0.0152 },
    { p: at(0.78, -0.0015), rx: 0.0118 * w, ry: 0.0118 },
    { p: at(0.93, -0.001), rx: 0.008 * w, ry: 0.0078 },
    { p: at(1, -0.0005), rx: 0, ry: 0 },
  ];
  head.skin({
    rings: near ? face : [face[0]!, face[2]!, face[4]!, face[6]!],
    seg: near ? 9 : 5,
    paint: (_p, n) => tone(c.fur, c.back, 0.5 * step(0.2, 0.95, n[1])),
    marks: [
      { at: (p, n) => Math.max(-n[1] - 0.45, 0.0665 - p[1] + (p[2] - 0.085) * 0.5 - 0.004), paint: c.belly },
    ],
  });
  for (const s of [-1, 1]) {
    if (!near) continue;
    head.ball([s * 0.0086 * w, 0.0685, 0.0725], [0.0085, 0.0092, 0.0125], 6, 3, tone(c.fur, c.belly, 0.45));
    // The eye high and to the side, a pale ring round it; an amber one in the hare.
    head.eye({
      at: [s * 0.0152 * w, 0.0782, 0.071],
      out: [s * 0.88, 0.32, 0.26],
      r: hare ? 0.0056 : 0.0054,
      iris: hare ? 0xb87a30 : 0x1e1614,
      pupil: hare ? 0x140e0c : undefined,
      ring: tone(c.fur, c.belly, 0.75),
    });
    // Whisker pads.
    head.ball([s * 0.0044, 0.0625, nose[2] - 0.0095], [0.0056, 0.0048, 0.006], 5, 2, c.belly);
  }
  head.ball([0, nose[1] + 0.0036, nose[2] - 0.0015], [0.0034, 0.0025, 0.0024], near ? 5 : 3, 2, 0x8b5a52);
  return { body: body.build(), head: head.build() };
}

// ---------------------------------------------------------------- the heron

export function heronParts(level: AnimalLevel): { body: BufferGeometry; head: BufferGeometry } {
  const near = level === 'near';
  const GRAY = 0xa9b0b8;
  const SLATE = 0x6d7583;
  const PALE = 0xf4f1ea;
  const BLACK = 0x2c2c33;
  const body = new Hide(0.55);
  const head = new Hide(0.55, 0.49);
  const rings: Ring[] = [
    { p: [0, 0.262, -0.205], rx: 0, ry: 0 },
    { p: [0, 0.27, -0.178], rx: 0.022, ry: 0.016 },
    { p: [0, 0.283, -0.12], rx: 0.042, ry: 0.035 },
    { p: [0, 0.301, -0.045], rx: 0.053, ry: 0.055 },
    { p: [0, 0.319, 0.02], rx: 0.048, ry: 0.057 },
    { p: [0, 0.336, 0.06], rx: 0.033, ry: 0.043 },
    { p: [0, 0.346, 0.082], rx: 0, ry: 0 },
  ];
  body.skin({
    rings: near ? rings : rings.filter((_, i) => i !== 1 && i !== 5),
    seg: near ? 10 : 6,
    paint: (_p, n) => tone(GRAY, PALE, 0.75 * step(0.1, -0.7, n[1])),
    marks: near
      ? [{ at: (p, n) => Math.min(p[2] - 0.018, 0.022 - Math.abs(p[0]), 0.3 - n[1]), paint: PALE }]
      : undefined,
  });
  for (const s of [-1, 1]) {
    // The folded wing: the gray mantle in long feathers over the slate flights, a black patch at the wrist.
    body.skin({
      rings: [
        { p: [s * 0.036, 0.34, 0.05], rx: 0, ry: 0 },
        { p: [s * 0.0475, 0.328, 0.012], rx: 0.0125, ry: 0.032 },
        ...(near ? [{ p: [s * 0.046, 0.308, -0.07] as V3, rx: 0.0125, ry: 0.032 }] : []),
        { p: [s * 0.014, 0.264, -0.222], rx: 0, ry: 0 },
      ],
      seg: near ? 6 : 4,
      paint: (p) => tone(tone(GRAY, 0xffffff, 0.12), SLATE, step(-0.06, -0.15, p[2])),
      marks: near ? [{ at: (p) => 0.018 - Math.hypot(p[1] - 0.331, p[2] - 0.036), paint: BLACK }] : undefined,
    });
    if (!near) continue;
    for (const [y, z, len, hex] of [
      [0.318, -0.045, 0.1, tone(GRAY, 0xffffff, 0.3)],
      [0.303, -0.075, 0.115, SLATE],
      [0.29, -0.1, 0.11, BLACK],
    ] as const)
      body.lock({
        from: [s * 0.052, y, z],
        to: [s * 0.022, y - 0.028, z - len],
        out: [s, 0.2, 0],
        w: 0.0125,
        belly: 0.009,
        root: 0.6,
        paint: hex,
      });
  }
  if (near)
    // The breast's hanging plumes.
    for (const [i, x] of [-0.011, 0, 0.011].entries())
      body.lock({
        from: [x, 0.328, 0.062],
        to: [x * 1.3, 0.254 + 0.008 * (i % 2), 0.05],
        out: [x * 20, 0, 1],
        w: 0.0085,
        belly: 0.009,
        root: 0.6,
        paint: PALE,
        tip: 0xd9d6d0,
      });
  // The head, looking +z from the neck's top at the origin: white, a black stripe over the eye into a long plume; a dagger.
  head.skin({
    rings: (
      [
        { p: [0, -0.012, -0.006], rx: 0.0125, ry: 0.012 },
        { p: [0, 0.003, 0.002], rx: 0.0136, ry: 0.0138 },
        { p: [0, 0.0085, 0.016], rx: 0.0142, ry: 0.0138 },
        { p: [0, 0.007, 0.033], rx: 0.0098, ry: 0.0102 },
        { p: [0, 0.0055, 0.044], rx: 0.0062, ry: 0.0066 },
      ] as Ring[]
    ).filter((_, i) => near || i !== 1),
    seg: near ? 8 : 5,
    paint: PALE,
    marks: [
      {
        at: (p) =>
          Math.min(p[1] - 0.0115 - 0.12 * Math.abs(p[2] - 0.01), Math.abs(p[0]) - 0.0045, 0.034 - p[2]),
        paint: BLACK,
      },
    ],
  });
  head.bar(
    [
      [0, 0.0052, 0.04],
      [0, 0.0035, 0.075],
      [0, -0.001, 0.12],
    ],
    [0.0066, 0.0046, 0],
    near ? 5 : 3,
    (p) => tone(0xe8b23c, 0xc98434, step(0.07, 0.115, p[2])),
  );
  for (const s of near ? [-1, 1] : [0])
    head.lock({
      from: [s * 0.008, 0.0165, 0.004],
      to: [s * 0.006, -0.004, -0.066],
      out: [s * 0.8, 1, 0],
      w: near ? 0.0042 : 0.008,
      belly: 0.008,
      root: 0.8,
      paint: BLACK,
      both: true,
    });
  if (near)
    for (const s of [-1, 1])
      head.eye({
        at: [s * 0.0125, 0.0092, 0.0265],
        out: [s * 0.95, 0.12, 0.3],
        r: 0.0036,
        iris: 0xe9c23f,
        pupil: 0x191417,
      });
  return { body: body.build(), head: head.build() };
}
