// The cattle. A cow is a wedge hung on bones: the hooks and pins of her hips, a level back, a deep
// barrel, an udder; a long head with a broad poll, wet nose, ears out level under short horns; a dewlap and a
// bell. A herd is of one breed: the red pied, patched like a map; the black pied; and the fawn, dark
// at her ends with a pale ring round the nose. Three maps to a pied breed, so no two that graze
// together are alike. Calves in spring. Tile units, facing +z on y 0.
import type { V3 } from '../geometry';
import { quadLeg, type QuadLegs } from '../quadGait';
import { grazeAngle, type AnimalArt, type AnimalLevel } from './animals';
import { add, blots, bump, Hide, step, tone, type Mark, type Paint, type Ring } from './coat';
import { paintedLimbs } from './limbs';

interface Breed {
  base: number;
  /** The islands on it, or the dark of a self-colored cow's ends. */
  patch: number;
  /** The base in shade: what turns to the ground. */
  under: number;
  face: number;
  blaze: number;
  nose: number;
  leg: number;
  /** What the leg is from the knee down. */
  shin: number;
  switch: number;
  hoof: number;
  pied: boolean;
}

const BREEDS: readonly Breed[] = [
  {
    base: 0xf7f0e2,
    patch: 0xa9562f,
    under: 0xd9c6b8,
    face: 0xa9562f,
    blaze: 0xf7f0e2,
    nose: 0xe2a99d,
    leg: 0xf1e8d8,
    shin: 0xf1e8d8,
    switch: 0xf3ebdc,
    hoof: 0x5a463a,
    pied: true,
  },
  {
    base: 0xf5f1ea,
    patch: 0x37313a,
    under: 0xd2c6c6,
    face: 0x37313a,
    blaze: 0xf5f1ea,
    nose: 0xb98f92,
    leg: 0xeee8df,
    shin: 0xeee8df,
    switch: 0xf5f1ea,
    hoof: 0x3b3336,
    pied: true,
  },
  {
    base: 0xd39a5c,
    patch: 0x8a5836,
    under: 0xe9c896,
    face: 0xb27a45,
    blaze: 0xf0dcb8,
    nose: 0x3a302f,
    leg: 0xc88f56,
    shin: 0x6b4a36,
    switch: 0x4a342b,
    hoof: 0x3a302b,
    pied: false,
  },
];

/** How many breeds of cattle there are, and how many maps a pied one wears. */
export const COW_BREEDS = BREEDS.length;
export const COW_MAPS = 3;

/** The islands of a map: where each lies (x, y, z), and how far it reaches along, up and round. */
type Island = [x: number, y: number, z: number, rx: number, ry: number, rz: number];
const MAPS: readonly (readonly Island[])[] = [
  [
    [0.1, 0.46, -0.07, 0.17, 0.14, 0.13],
    [-0.14, 0.36, 0.06, 0.13, 0.12, 0.1],
    [-0.1, 0.44, -0.24, 0.12, 0.12, 0.085],
    [0.06, 0.36, 0.22, 0.13, 0.14, 0.075],
    [0.13, 0.33, -0.27, 0.07, 0.07, 0.05],
  ],
  [
    [0, 0.47, 0.13, 0.2, 0.19, 0.13],
    [0.12, 0.38, -0.2, 0.12, 0.13, 0.1],
    [-0.13, 0.4, -0.12, 0.1, 0.1, 0.13],
    [0, 0.46, -0.32, 0.1, 0.08, 0.06],
    [0.14, 0.3, -0.02, 0.06, 0.055, 0.06],
  ],
  [
    [-0.08, 0.47, -0.16, 0.17, 0.15, 0.17],
    [0.13, 0.35, 0.08, 0.12, 0.13, 0.12],
    [-0.12, 0.34, 0.17, 0.1, 0.1, 0.08],
    [0.1, 0.44, -0.3, 0.08, 0.09, 0.06],
  ],
];

/** Above zero on an island; its coast wanders. */
function mapOf(coat: number): (p: V3) => number {
  const isles = MAPS[coat % MAPS.length]!;
  const coast = blots(coat * 3 + 5, 34);
  return (p) => {
    let f = -9;
    for (const [x, y, z, rx, ry, rz] of isles) {
      const [a, b, c] = [(p[0] - x) / rx, (p[1] - y) / ry, (p[2] - z) / rz];
      f = Math.max(f, 1 - Math.sqrt(a * a + b * b + c * c));
    }
    return f + 0.16 * coast(p);
  };
}

/** The barrel, tail head to breast: a level back over a deep belly. */
const BARREL: Ring[] = [
  { p: [0, 0.43, -0.336], rx: 0, ry: 0 },
  { p: [0, 0.418, -0.322], rx: 0.058, ry: 0.062 },
  { p: [0, 0.392, -0.275], rx: 0.1, ry: 0.096 },
  { p: [0, 0.376, -0.21], rx: 0.119, ry: 0.112 },
  { p: [0, 0.363, -0.135], rx: 0.128, ry: 0.121 },
  { p: [0, 0.35, -0.04], rx: 0.146, ry: 0.133 },
  { p: [0, 0.35, 0.05], rx: 0.143, ry: 0.132 },
  { p: [0, 0.358, 0.13], rx: 0.121, ry: 0.124 },
  { p: [0, 0.366, 0.19], rx: 0.092, ry: 0.108 },
  { p: [0, 0.368, 0.235], rx: 0.055, ry: 0.07 },
  { p: [0, 0.366, 0.252], rx: 0, ry: 0 },
];

/** Her bones: hooks and pins standing out of the hips, a hollow before them, the shoulder's blade, the belly's sag. */
function bones(p: V3): V3 {
  const [x, y, z] = p;
  const side = Math.sign(x);
  const ax = Math.abs(x);
  const hook = bump(z, -0.212, 0.06) * step(0.41, 0.45, y) * step(0.02, 0.06, ax);
  const pin = bump(z, -0.315, 0.05) * step(0.4, 0.44, y) * step(0.01, 0.03, ax);
  const hollow = bump(z, -0.14, 0.07) * bump(y, 0.41, 0.08) * step(0.05, 0.1, ax);
  const blade = bump(z, 0.14, 0.08) * bump(y, 0.36, 0.12) * step(0.04, 0.09, ax);
  const sag = bump(z, -0.02, 0.16) * step(0.28, 0.2, y);
  const spine = step(0.035, 0, ax) * step(0.44, 0.47, y);
  return [
    x + side * (0.03 * hook + 0.014 * pin - 0.024 * hollow + 0.012 * blade),
    y +
      0.02 * hook +
      0.012 * pin -
      0.012 * sag +
      0.008 * spine -
      0.01 * bump(z, -0.05, 0.14) * step(0.42, 0.47, y),
    z,
  ];
}

const HEAD: Ring[] = [
  { p: [0, 0.46, 0.296], rx: 0, ry: 0 },
  { p: [0, 0.453, 0.313], rx: 0.051, ry: 0.044 },
  { p: [0, 0.434, 0.35], rx: 0.057, ry: 0.057 },
  { p: [0, 0.406, 0.392], rx: 0.045, ry: 0.053 },
  { p: [0, 0.381, 0.43], rx: 0.0385, ry: 0.046 },
  { p: [0, 0.36, 0.462], rx: 0.0475, ry: 0.044 },
  { p: [0, 0.347, 0.482], rx: 0.0425, ry: 0.034 },
  { p: [0, 0.342, 0.493], rx: 0, ry: 0 },
];

/** Along the face from the poll (0) to the lip (1). */
const along = (p: V3): number => ((p[2] - 0.296) * 0.86 - (p[1] - 0.46) * 0.51) / 0.23;

function face(h: Hide, br: Breed, near: boolean, young: boolean): void {
  const pale = tone(br.blaze, br.under, 0.25);
  const nose: Mark = { at: (p) => along(p) - 0.8 + 0.5 * Math.abs(p[0]), paint: br.nose };
  const marks: Mark[] = br.pied
    ? [
        // A blaze, widening over the nose, and a white star of a brow.
        {
          at: (p, n) =>
            0.013 +
            0.02 * step(0.45, 0.8, along(p)) +
            0.012 * bump(along(p), 0.2, 0.16) -
            Math.abs(p[0]) -
            (n[1] + n[2] * 0.4 < 0.1 && along(p) < 0.7 ? 1 : 0),
          paint: br.blaze,
        },
        nose,
      ]
    : [{ at: (p) => along(p) - 0.7 + 0.4 * Math.abs(p[0]), paint: pale }, nose];
  h.skin({
    rings: near ? HEAD : [HEAD[0]!, HEAD[2]!, HEAD[5]!, HEAD[7]!],
    seg: near ? 9 : 5,
    turn: near ? 0 : 0.5,
    band: near ? undefined : (i) => (i === 2 ? br.nose : undefined),
    // A broad flat brow, the face dished under the eyes, the cheek's round.
    shape: (u, a) =>
      1 -
      0.08 * Math.max(0, Math.cos(a)) ** 4 * bump(u, 0.32, 0.25) -
      0.06 * Math.sin(a) ** 2 * bump(u, 0.58, 0.14) +
      0.1 * Math.max(0, -Math.cos(a)) * bump(u, 0.4, 0.2),
    paint: (_p, n) => tone(br.face, 0x7f6f86, 0.18 * step(0, -0.9, n[1])),
    marks: near ? marks : undefined,
  });
  for (const s of [-1, 1]) {
    const root: V3 = [s * 0.046, 0.441, 0.32];
    const tip: V3 = [s * (young ? 0.142 : 0.132), young ? 0.416 : 0.424, 0.306];
    if (near) {
      const inner = 0xe0aa9c;
      h.lock({ from: root, to: tip, out: [0, 0.3, 1], w: 0.0255, belly: 0.004, root: 0.45, paint: inner });
      h.lock({
        from: root,
        to: tip,
        out: [0, 0.35, -1],
        w: 0.0275,
        belly: 0.008,
        root: 0.45,
        paint: br.face,
      });
      h.eye({
        at: [s * 0.0525, 0.4305, 0.36],
        out: [s * 0.95, 0.24, 0.26],
        r: young ? 0.0125 : 0.0105,
        iris: 0x2a1d18,
        ring: br.pied ? undefined : 0x6b4a36,
        lid: young ? 0.35 : 0.6,
        lidPaint: 0x1f1615,
      });
      h.spot([s * 0.019, 0.355, 0.4855], [s * 0.5, 0.35, 1], 0.0072, 0.0008, 5, 0x5b3a3a, 1.35);
    } else {
      const [up, low]: [V3, V3] = [
        [s * 0.03, 0.458, 0.32],
        [s * 0.03, 0.42, 0.32],
      ];
      for (const z of [1, -1]) h.tri3(up, [0, 0.5, z], low, [0, 0.1, z], tip, [0, 0.3, z], br.face);
    }
    if (young) continue;
    // Short horns: out, up and a little forward, dark at the tips.
    const pts: V3[] = [
      [s * 0.03, 0.449, 0.314],
      [s * 0.066, 0.464, 0.317],
      [s * 0.086, 0.49, 0.328],
      [s * 0.08, 0.517, 0.345],
    ];
    h.bar(
      near ? pts : [pts[0]!, pts[3]!],
      near ? [0.0135, 0.0112, 0.0078, 0] : [0.015, 0],
      near ? 5 : 3,
      (p) => tone(0xeadfc6, 0x5c4c42, step(0.49, 0.515, p[1])),
    );
  }
  if (near) {
    // The lip's line, and a tuft fallen over the poll.
    for (const s of [-1, 1])
      h.stroke(
        [s * 0.044, 0.352, 0.454],
        [s * 0.004, 0.334, 0.486],
        [s * 0.8, -0.5, 0.4],
        0.0035,
        0.004 * s,
        0x6b4441,
      );
    const hair = br.pied ? br.blaze : tone(br.patch, br.face, 0.4);
    for (const [x, d] of [
      [-0.014, -0.012],
      [0.013, 0.006],
    ] as const)
      h.lock({
        from: [x, 0.459, 0.306],
        to: [x + d, 0.447, 0.355],
        out: [0, 0.8, 0.5],
        w: 0.016,
        belly: 0.012,
        paint: hair,
      });
  }
}

/** The neck out of the shoulders, the fold of skin under it, a strap and a bell. */
function neckOf(h: Hide, br: Breed, near: boolean, young: boolean, patch: (p: V3) => number): void {
  const paint: Paint = (_p, n) => tone(br.pied ? br.base : br.face, br.under, 0.7 * step(0, -0.8, n[1]));
  h.skin({
    rings: [
      { p: [0, 0.352, 0.1], rx: 0.094, ry: 0.112 },
      { p: [0, 0.376, 0.18], rx: 0.074, ry: 0.092 },
      { p: [0, 0.401, 0.255], rx: 0.055, ry: 0.07 },
      { p: [0, 0.42, 0.312], rx: 0.045, ry: 0.052 },
    ].filter((_, i) => near || i === 0 || i === 3) as Ring[],
    seg: near ? 8 : 5,
    paint: near || !br.pied ? paint : br.patch,
    marks:
      br.pied && near
        ? [
            {
              at: (p) => Math.max(patch(p), (p[2] - 0.24) * 14 + 0.18 * Math.sin(p[1] * 70)),
              paint: br.patch,
            },
          ]
        : undefined,
  });
  if (young) return;
  // The dewlap: a thin fold that hangs from the throat to the brisket in waves.
  const low = tone(br.pied ? br.base : br.face, br.under, 0.45);
  if (!near) {
    for (const s of [-1, 1])
      h.tri3([0, 0.36, 0.305], [s, 0, 0], [0, 0.32, 0.1], [s, 0, 0], [0, 0.238, 0.195], [s, -0.3, 0], low);
    return;
  }
  h.skin({
    rings: [
      { p: [0, 0.352, 0.305], rx: 0, ry: 0 },
      { p: [0, 0.322, 0.272], rx: 0.011, ry: 0.03 },
      { p: [0, 0.29, 0.222], rx: 0.013, ry: 0.043 },
      { p: [0, 0.27, 0.168], rx: 0.02, ry: 0.036 },
      { p: [0, 0.272, 0.12], rx: 0, ry: 0 },
    ],
    seg: 5,
    shape: (u, a) => 1 + 0.16 * Math.cos(u * 25) * Math.max(0, -Math.cos(a)),
    paint: low,
  });
  // The strap lies in the neck's third ring, the bell under it clear of the fold.
  const strap = 0x7b4a2d;
  h.skin({
    rings: [
      { p: [0, 0.3995, 0.244], rx: 0.0615, ry: 0.079 },
      { p: [0, 0.405, 0.2605], rx: 0.0585, ry: 0.075 },
    ],
    seg: 8,
    paint: strap,
  });
  const at: V3 = [0, 0.309, 0.296];
  const bell = (y: number, r: number): Ring => ({ p: [at[0], at[1] + y, at[2]], rx: r, ry: r });
  h.skin({
    rings: [bell(0.02, 0.006), bell(0.012, 0.0145), bell(-0.02, 0.022), bell(-0.014, 0)],
    seg: 6,
    up: [0, 0, 1],
    paint: (p) => tone(0xe3b04b, 0x9c6a2c, 0.75 * step(at[1] + 0.012, at[1] - 0.02, p[1])),
  });
}

/** A calf is a cow at five eighths, on legs that are nearly hers already: the body rides high on them, and is slighter. */
const CALF = { k: 0.6, from: [0, 0.29, 0] as V3, to: [0, 0.215, 0] as V3 };
const calfLeg = (x: number, z: number, hind: boolean): QuadLegs[number] =>
  hind
    ? quadLeg({ x, z, upper: 0.132, lower: 0.09, bend: -1, rest: [-0.38, 0.2] })
    : quadLeg({ x, z, upper: 0.118, lower: 0.096, bend: 1, rest: [0.16, -0.1] });
const CALF_LEGS: QuadLegs = [
  calfLeg(0.05, 0.1, false),
  calfLeg(-0.05, 0.1, false),
  calfLeg(0.05, -0.128, true),
  calfLeg(-0.05, -0.128, true),
];

const LEGS: QuadLegs = [
  quadLeg({ x: 0.088, z: 0.165, upper: 0.17, lower: 0.122, bend: 1, rest: [0.18, -0.12] }),
  quadLeg({ x: -0.088, z: 0.165, upper: 0.17, lower: 0.122, bend: 1, rest: [0.18, -0.12] }),
  quadLeg({ x: 0.088, z: -0.215, upper: 0.19, lower: 0.115, bend: -1, rest: [-0.4, 0.22] }),
  quadLeg({ x: -0.088, z: -0.215, upper: 0.19, lower: 0.115, bend: -1, rest: [-0.4, 0.22] }),
];

/** A cow of a breed in one of its maps at a make, or her calf. */
export function cowArt(breed: number, level: AnimalLevel, coat = 0, young = false): AnimalArt {
  const br = BREEDS[breed % BREEDS.length]!;
  const near = level === 'near';
  const patch = mapOf(coat);
  const body = new Hide(0.5).wear('hair');
  const head = new Hide(0.5).wear('hair');
  const tail = new Hide(0.5).wear('hide');
  const paint: Paint = (p, n) => {
    const low = 0.75 * step(0.1, -0.85, n[1]);
    if (br.pied) return tone(br.base, br.under, low);
    // The fawn: smoky at the shoulder and the hips, cream beneath.
    const ends = 0.55 * bump(p[2], 0.2, 0.14) + 0.5 * bump(p[2], -0.33, 0.1);
    return tone(tone(br.base, br.patch, ends), br.under, low);
  };
  const map: Mark[] | undefined = br.pied
    ? [{ at: patch, paint: (_p, n) => tone(br.patch, 0x7f6f86, 0.16 * step(0, -0.9, n[1])) }]
    : undefined;
  const legs = young ? CALF_LEGS : LEGS;
  const k = young ? CALF.k : 1;
  const [from, to] = young ? [CALF.from, CALF.to] : [CALF.from, CALF.from];
  const place = (p: V3): V3 => [0, to[1] + (p[1] - from[1]) * k, p[2] * k];
  body.within(k, from, to, () => {
    body.skin({
      rings: near ? BARREL : [0, 1, 3, 5, 7, 8, 10].map((i) => BARREL[i]!),
      seg: near ? 11 : 6,
      warp: bones,
      paint,
      marks: map,
    });
    // The haunch and the shoulder over the legs' tops, the map running down over them.
    for (const s of near ? [-1, 1] : []) {
      body.skin({
        rings: [
          { p: [s * 0.078, 0.452, -0.228], rx: 0, ry: 0 },
          { p: [s * 0.083, 0.418, -0.232], rx: 0.03, ry: 0.058 },
          { p: [s * 0.088, 0.345, -0.226], rx: 0.045, ry: 0.082 },
          { p: [s * 0.088, 0.268, -0.216], rx: 0.04, ry: 0.062 },
          { p: [s * 0.088, 0.212, -0.23], rx: 0, ry: 0 },
        ],
        seg: 6,
        up: [0, 0, 1],
        paint,
        marks: map,
      });
      body.skin({
        rings: [
          { p: [s * 0.07, 0.43, 0.13], rx: 0, ry: 0 },
          { p: [s * 0.083, 0.36, 0.146], rx: 0.037, ry: 0.053 },
          { p: [s * 0.088, 0.29, 0.162], rx: 0.036, ry: 0.047 },
          { p: [s * 0.088, 0.225, 0.172], rx: 0, ry: 0 },
        ],
        seg: 6,
        up: [0, 0, 1],
        paint,
        marks: map,
      });
    }
    if (!young) {
      // The udder, pink, forward of the thighs, and its teats up close.
      body.ball(
        [0, 0.232, -0.165],
        [0.054, 0.045, 0.068],
        near ? 6 : 3,
        near ? 3 : 2,
        tone(br.nose, 0xf2c4b4, br.pied ? 0.55 : 0.9),
      );
      if (near)
        for (const [x, z] of [
          [0.025, -0.138],
          [-0.025, -0.138],
          [0.024, -0.192],
          [-0.024, -0.192],
        ] as const)
          body.bar(
            [
              [x, 0.203, z],
              [x * 1.08, 0.172, z],
            ],
            [0.0082, 0.004],
            3,
            0xe0a094,
          );
    }
  });
  // A calf's head is large for it.
  const neckAt: V3 = [0, 0.3, 0.15];
  const headK = young ? 0.7 : 1;
  head.within(headK, neckAt, place(neckAt), () => {
    neckOf(head, br, near, young, patch);
    face(head, br, near, young);
  });
  // The tail: a rope from between the pins to a switch at the hocks.
  const hang = near ? tail : body;
  hang.within(k, from, to, () => {
    hang.bar(
      near
        ? [
            [0, 0.462, -0.318],
            [0, 0.44, -0.348],
            [0, 0.34, -0.352],
            [0, 0.235, -0.346],
          ]
        : [
            [0, 0.455, -0.33],
            [0, 0.235, -0.346],
          ],
      near ? [0.016, 0.0125, 0.0085, 0.007] : [0.014, 0.008],
      3,
      br.pied ? tone(br.base, br.under, 0.3) : br.base,
    );
    if (near)
      for (const [i, a] of [0.4, 2.5, 4.6].entries()) {
        const d: V3 = [Math.sin(a), 0, Math.cos(a)];
        hang.lock({
          from: add([0, 0.25, -0.346], d, 0.003),
          to: [d[0] * 0.012 * (i - 1), 0.128 + i * 0.008, -0.34],
          out: d,
          w: 0.0155,
          belly: 0.011,
          root: 0.3,
          paint: br.switch,
          tip: tone(br.switch, br.under, 0.6),
        });
      }
    else
      hang.bar(
        [
          [0, 0.205, -0.345],
          [0, 0.12, -0.34],
        ],
        [0.017, 0],
        3,
        br.switch,
      );
  });
  const slim = young ? 0.7 : 1;
  const limbs = paintedLimbs(level, legs, {
    top: 0.036 * (young ? 0.62 : 1),
    depth: 1.3,
    joint: 0.0225 * slim,
    shank: 0.0145 * slim,
    foot: 'cloven',
    footR: 0.0215 * slim,
    upper: (_p, n) => tone(br.leg, br.under, 0.3 * step(0.2, -0.8, n[1])),
    lower: br.leg,
    marks: br.shin === br.leg ? undefined : [{ at: (p) => -p[1] - 0.012, paint: br.shin }],
    hoof: br.hoof,
  });
  const neck = place(neckAt);
  const muzzle: V3 = [0, neck[1] + (0.342 - neckAt[1]) * headK, neck[2] + (0.493 - neckAt[2]) * headK];
  return {
    body: body.build(),
    head: head.build(),
    leg: limbs.whole,
    hips: legs.map((l) => [...l.pivot] as V3),
    neck,
    stride: young ? 0.17 : 0.22,
    pace: young ? 0.2 : 0.15,
    shadow: young ? 0.21 : 0.34,
    quad: { legs, limbs },
    tail: near ? tail.build() : undefined,
    tailRoot: place([0, 0.455, -0.318]),
    graze: grazeAngle(neck, muzzle),
  };
}
