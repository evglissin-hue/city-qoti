// A farmyard's pig and its goats. The pig is a barrel on four short pegs, all back and jowl, with
// a flat wet snout, ears that flop over the eyes and a tail wound once round; pink, or pink with a black
// saddle, or ginger with black dabs. The goat is all angles: a square beard, horns swept back, a narrow
// deep body in long hair to the elbow, a tail that stands up, and a look. Tile units, facing +z on y 0.
import type { V3 } from '../geometry';
import { quadLeg, type QuadLegs } from '../quadGait';
import { grazeAngle, type AnimalArt, type AnimalLevel } from './animals';
import { add, blots, bump, Hide, norm, step, tone, type Mark, type Paint, type Ring } from './coat';
import { paintedLimbs } from './limbs';

interface PigCoat {
  skin: number;
  under: number;
  snout: number;
  /** Its marking: a band over the shoulders, or dabs all over. */
  dark?: number;
  marks?: 'saddle' | 'dabs';
}

const PIGS: readonly PigCoat[] = [
  { skin: 0xf0b9a6, under: 0xd9938a, snout: 0xe59a90 },
  { skin: 0xefb6a4, under: 0xd48e86, snout: 0xdc958c, dark: 0x3f3539, marks: 'saddle' },
  { skin: 0xcf8248, under: 0xa9634a, snout: 0xb97a68, dark: 0x3f3032, marks: 'dabs' },
];
export const PIG_COATS = PIGS.length;

const PIG_LEGS: QuadLegs = [
  quadLeg({ x: 0.05, z: 0.088, upper: 0.055, lower: 0.052, bend: 1, rest: [0.16, -0.12] }),
  quadLeg({ x: -0.05, z: 0.088, upper: 0.055, lower: 0.052, bend: 1, rest: [0.16, -0.12] }),
  quadLeg({ x: 0.052, z: -0.108, upper: 0.063, lower: 0.05, bend: -1, rest: [-0.34, 0.2] }),
  quadLeg({ x: -0.052, z: -0.108, upper: 0.063, lower: 0.05, bend: -1, rest: [-0.34, 0.2] }),
];

const PIG: Ring[] = [
  { p: [0, 0.157, -0.178], rx: 0, ry: 0 },
  { p: [0, 0.156, -0.165], rx: 0.043, ry: 0.044 },
  { p: [0, 0.148, -0.125], rx: 0.074, ry: 0.073 },
  { p: [0, 0.14, -0.06], rx: 0.084, ry: 0.081 },
  { p: [0, 0.136, 0.015], rx: 0.086, ry: 0.083 },
  { p: [0, 0.14, 0.08], rx: 0.077, ry: 0.079 },
  { p: [0, 0.148, 0.13], rx: 0.058, ry: 0.064 },
  { p: [0, 0.152, 0.16], rx: 0, ry: 0 },
];

/** A pig in one of its coats; `young` a piglet, all head. */
export function pigArt(coat: number, level: AnimalLevel, young = false): AnimalArt {
  const c = PIGS[coat % PIGS.length]!;
  const near = level === 'near';
  const k = young ? 0.42 : 1;
  const o: V3 = [0, 0, 0];
  const body = new Hide(0.24 * k);
  const head = new Hide(0.24 * k);
  const tail = new Hide(0.24 * k);
  const spots = blots(coat * 7 + 2, 62);
  const paint: Paint = (_p, n) => tone(c.skin, c.under, 0.85 * step(0.1, -0.85, n[1]));
  const dark: Mark[] | undefined =
    c.marks === 'saddle'
      ? [{ at: (p) => 0.052 - Math.abs(p[2] - 0.062 + 0.14 * Math.abs(p[1] - 0.15)), paint: c.dark! }]
      : c.marks === 'dabs'
        ? [{ at: (p) => spots(p) - 0.42, paint: c.dark! }]
        : undefined;
  body.within(k, o, o, () => {
    body.skin({
      rings: near ? PIG : PIG.filter((_, i) => i !== 1 && i !== 4),
      seg: near ? 12 : 7,
      // Round hams, a back that bows up, the belly's hang.
      warp: (p) => {
        const side = Math.sign(p[0]);
        const ham = bump(p[2], -0.11, 0.07) * bump(p[1], 0.13, 0.07);
        const sag = bump(p[2], -0.02, 0.1) * step(0.09, 0.05, p[1]);
        return [
          p[0] + side * 0.009 * ham,
          p[1] - 0.012 * sag + 0.006 * bump(p[2], -0.03, 0.12) * step(0.17, 0.21, p[1]),
          p[2],
        ];
      },
      paint,
      marks: near || c.marks === 'saddle' ? dark : undefined,
    });
  });
  const place = (p: V3): V3 => [p[0] * k, p[1] * k, p[2] * k];
  const neckAt: V3 = [0, 0.15, 0.11];
  const big = young ? 0.56 : 1;
  head.within(big, neckAt, place(neckAt), () => {
    const brow: Paint = (_p, n) => tone(c.skin, c.under, 0.6 * step(0, -0.85, n[1]));
    head.skin({
      rings: near
        ? [
            { p: [0, 0.152, 0.09], rx: 0.06, ry: 0.064 },
            { p: [0, 0.157, 0.135], rx: 0.054, ry: 0.058 },
            { p: [0, 0.153, 0.18], rx: 0.044, ry: 0.048 },
            { p: [0, 0.14, 0.212], rx: 0.029, ry: 0.032 },
            { p: [0, 0.132, 0.238], rx: 0.0225, ry: 0.0225 },
          ]
        : [
            { p: [0, 0.152, 0.1], rx: 0.058, ry: 0.062 },
            { p: [0, 0.154, 0.17], rx: 0.047, ry: 0.051 },
            { p: [0, 0.133, 0.236], rx: 0.0225, ry: 0.0225 },
          ],
      seg: near ? 9 : 6,
      paint: brow,
      marks: c.marks === 'dabs' && near ? dark : undefined,
    });
    // The snout: a round plate, wet and pinker, with two holes in it.
    const fore = norm([0, -0.22, 1]);
    head.skin({
      rings: [
        { p: [0, 0.1325, 0.234], rx: 0.0245, ry: 0.0245 },
        { p: [0, 0.1305, 0.244], rx: 0.0255, ry: 0.0255 },
        { p: [0, 0.13, 0.2455], rx: 0, ry: 0 },
      ],
      seg: near ? 9 : 5,
      paint: c.snout,
    });
    for (const s of [-1, 1]) {
      const root: V3 = [s * 0.031, 0.199, 0.152];
      const tip: V3 = [s * 0.046, 0.163, 0.213];
      if (near) {
        head.dab(add([s * 0.0092, 0.1315, 0.2462], fore, 0.0006), fore, 0.0048, 5, 0x8a4f4c, 0.75);
        // An ear folded forward over the eye.
        const w = young ? 0.018 : 0.0225;
        head.lock({
          from: root,
          to: tip,
          out: [s * 0.35, 0.9, 0.35],
          w,
          belly: 0.014,
          root: 0.75,
          paint: c.marks === 'saddle' ? c.dark! : c.skin,
          tip: c.marks === 'saddle' ? c.dark! : c.under,
          both: true,
        });
        head.eye({
          at: [s * 0.0385, 0.166, 0.187],
          out: [s * 0.82, 0.25, 0.55],
          r: 0.0062,
          iris: 0x2b1d1c,
          lid: 0.4,
          lidPaint: c.under,
        });
      } else
        for (const y of [1, -1])
          head.tri3(
            add(root, [s, 0, 0], 0.014),
            [s * 0.3, y, 0],
            add(root, [-s, 0, 0], 0.016),
            [s * 0.3, y, 0],
            tip,
            [s * 0.3, y, 0.2],
            c.marks === 'saddle' ? c.dark! : c.under,
          );
    }
    if (near)
      for (const s of [-1, 1])
        head.stroke(
          [s * 0.026, 0.124, 0.21],
          [s * 0.012, 0.1115, 0.236],
          [s * 0.7, -0.5, 0.4],
          0.0028,
          0.003 * s,
          0xa8605a,
        );
  });
  const hang = near ? tail : body;
  hang.within(k, o, o, () => {
    // Once round, and a point.
    const pts: V3[] = [];
    const radii: number[] = [];
    const n = near ? 8 : 3;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = t * Math.PI * 2.6;
      pts.push([Math.sin(a) * 0.0125 * t, 0.182 + Math.cos(a) * 0.012 * t - 0.012 * t, -0.17 - 0.034 * t]);
      radii.push(i === n ? 0 : 0.0062 * (1 - 0.55 * t));
    }
    hang.bar(pts, radii, 3, tone(c.skin, c.under, 0.5));
  });
  const legs = young
    ? (PIG_LEGS.map((l) => ({
        ...l,
        pivot: [l.pivot[0] * k, l.pivot[1] * k, l.pivot[2] * k],
        upper: l.upper * k,
        lower: l.lower * k,
      })) as unknown as QuadLegs)
    : PIG_LEGS;
  const limbs = paintedLimbs(level, legs, {
    top: 0.032 * k,
    depth: 1.2,
    joint: 0.0165 * k,
    shank: 0.0118 * k,
    foot: 'cloven',
    footR: 0.0138 * k,
    upper: (_p, n) => tone(c.skin, c.under, 0.3 + 0.3 * step(0.2, -0.8, n[1])),
    lower: tone(c.skin, c.under, 0.35),
    hoof: 0x6a4a44,
  });
  const neck = place(neckAt);
  return {
    body: body.build(),
    head: head.build(),
    leg: limbs.whole,
    hips: legs.map((l) => [...l.pivot] as V3),
    neck,
    stride: 0.13 * k,
    pace: young ? 0.16 : 0.12,
    shadow: 0.2 * k,
    quad: { legs, limbs },
    tail: near ? tail.build() : undefined,
    tailRoot: place([0, 0.182, -0.17]),
    graze: grazeAngle(neck, [0, neck[1] + (0.113 - neckAt[1]) * big, neck[2] + (0.243 - neckAt[2]) * big]),
  };
}

interface GoatCoat {
  coat: number;
  under: number;
  /** The stripe down the back, the face's bands, the legs. */
  dark: number;
  beard: number;
}

const GOATS: readonly GoatCoat[] = [
  { coat: 0xf4ecdd, under: 0xd3c4b8, dark: 0xe6dac8, beard: 0xfaf4e8 },
  { coat: 0xb98a5e, under: 0x7d5a48, dark: 0x3b2f2d, beard: 0x6b4c3a },
  { coat: 0x7b7274, under: 0x595159, dark: 0xf0e9df, beard: 0xd8d0c8 },
];
export const GOAT_COATS = GOATS.length;

const GOAT_LEGS: QuadLegs = [
  quadLeg({ x: 0.044, z: 0.098, upper: 0.098, lower: 0.088, bend: 1, rest: [0.12, -0.08] }),
  quadLeg({ x: -0.044, z: 0.098, upper: 0.098, lower: 0.088, bend: 1, rest: [0.12, -0.08] }),
  quadLeg({ x: 0.045, z: -0.118, upper: 0.112, lower: 0.084, bend: -1, rest: [-0.38, 0.2] }),
  quadLeg({ x: -0.045, z: -0.118, upper: 0.112, lower: 0.084, bend: -1, rest: [-0.38, 0.2] }),
];

const GOAT: Ring[] = [
  { p: [0, 0.262, -0.178], rx: 0, ry: 0 },
  { p: [0, 0.262, -0.165], rx: 0.036, ry: 0.043 },
  { p: [0, 0.252, -0.118], rx: 0.058, ry: 0.066 },
  { p: [0, 0.241, -0.045], rx: 0.066, ry: 0.074 },
  { p: [0, 0.238, 0.03], rx: 0.063, ry: 0.077 },
  { p: [0, 0.246, 0.095], rx: 0.051, ry: 0.071 },
  { p: [0, 0.256, 0.138], rx: 0.034, ry: 0.052 },
  { p: [0, 0.262, 0.156], rx: 0, ry: 0 },
];

/** A goat in one of its coats; `young` a kid, without horns or beard. */
export function goatArt(coat: number, level: AnimalLevel, young = false): AnimalArt {
  const c = GOATS[coat % GOATS.length]!;
  const near = level === 'near';
  const k = young ? 0.56 : 1;
  const o: V3 = [0, 0, 0];
  const body = new Hide(0.36 * k);
  const head = new Hide(0.36 * k);
  const tail = new Hide(0.36 * k);
  const paint: Paint = (_p, n) => tone(c.coat, c.under, 0.8 * step(0.15, -0.8, n[1]));
  body.within(k, o, o, () => {
    body.skin({
      rings: near ? GOAT : [0, 2, 4, 5, 7].map((i) => GOAT[i]!),
      seg: near ? 10 : 6,
      // Sharp withers and hips, a hollow flank.
      warp: (p) => {
        const side = Math.sign(p[0]);
        const hip = bump(p[2], -0.115, 0.045) * step(0.27, 0.3, p[1]);
        const hollow = bump(p[2], -0.07, 0.05) * bump(p[1], 0.275, 0.04);
        return [p[0] + side * (0.009 * hip - 0.012 * hollow), p[1] + 0.007 * hip, p[2]];
      },
      paint,
      // An eel stripe from the withers to the tail.
      marks: near
        ? [{ at: (p, n) => 0.0085 - Math.abs(p[0]) - (n[1] < 0.3 ? 1 : 0), paint: c.dark }]
        : undefined,
    });
    if (near && !young)
      // Long hair: a skirt of locks down the flanks, longest behind the elbow.
      for (const s of [-1, 1])
        for (const [z, y, len, i] of [
          [0.072, 0.242, 0.082, 0],
          [0.03, 0.236, 0.09, 1],
          [-0.012, 0.234, 0.084, 2],
          [-0.054, 0.238, 0.076, 3],
          [-0.125, 0.244, 0.094, 4],
          [-0.15, 0.25, 0.078, 5],
        ] as const)
          body.lock({
            from: [s * 0.0565 * (z < -0.1 ? 0.9 : 1), y + 0.01, z],
            to: [s * 0.055, y - len, z - 0.012],
            out: [s, 0.05, 0],
            w: 0.0245,
            belly: 0.0135,
            root: 0.7,
            sweep: (i % 2 ? 1 : -1) * 0.004,
            paint: i % 2 ? c.coat : tone(c.coat, c.under, 0.35),
            tip: tone(c.coat, c.under, 0.85),
          });
  });
  const place = (p: V3): V3 => [p[0] * k, p[1] * k, p[2] * k];
  const neckAt: V3 = [0, 0.262, 0.1];
  const big = young ? 0.68 : 1;
  head.within(big, neckAt, place(neckAt), () => {
    head.skin({
      rings: [
        { p: [0, 0.262, 0.08], rx: 0.04, ry: 0.058 },
        { p: [0, 0.312, 0.128], rx: 0.029, ry: 0.041 },
        { p: [0, 0.36, 0.158], rx: 0.0235, ry: 0.031 },
      ],
      seg: near ? 7 : 5,
      paint,
    });
    const face: Ring[] = [
      { p: [0, 0.396, 0.138], rx: 0, ry: 0 },
      { p: [0, 0.392, 0.15], rx: 0.0255, ry: 0.0255 },
      { p: [0, 0.38, 0.177], rx: 0.0285, ry: 0.032 },
      { p: [0, 0.358, 0.212], rx: 0.0205, ry: 0.0245 },
      { p: [0, 0.341, 0.238], rx: 0.0172, ry: 0.0195 },
      { p: [0, 0.333, 0.25], rx: 0, ry: 0 },
    ];
    head.skin({
      rings: near ? face : [face[0]!, face[2]!, face[4]!, face[5]!],
      seg: near ? 8 : 5,
      turn: near ? 0 : 0.5,
      shape: (u, a) => 1 - 0.08 * Math.max(0, Math.cos(a)) ** 3 * bump(u, 0.55, 0.3),
      paint,
      marks: near
        ? [
            // A band from the eye to the lip each side.
            {
              at: (p) =>
                0.0085 - Math.abs(Math.abs(p[0]) - 0.0165 + (0.385 - p[1]) * 0.12) - (p[1] > 0.387 ? 1 : 0),
              paint: c.dark,
            },
            { at: (p) => p[2] - 0.243, paint: tone(c.under, 0xd9a89c, 0.45) },
          ]
        : undefined,
    });
    for (const s of [-1, 1]) {
      const root: V3 = [s * 0.021, 0.392, 0.156];
      const tip: V3 = [s * 0.068, 0.379, 0.166];
      if (near) {
        head.lock({
          from: root,
          to: tip,
          out: [0, 0.5, 1],
          w: 0.0115,
          belly: 0.004,
          root: 0.5,
          paint: 0xd9a89c,
        });
        head.lock({
          from: root,
          to: tip,
          out: [0, 0.5, -1],
          w: 0.0125,
          belly: 0.005,
          root: 0.5,
          paint: c.coat,
        });
        // The yellow eye, its pupil lying across it.
        head.eye({
          at: [s * 0.0272, 0.383, 0.183],
          out: [s * 0.93, 0.25, 0.3],
          r: 0.0076,
          iris: 0xd9b04e,
          pupil: 0x1c1512,
          slit: true,
          lid: 0.45,
          lidPaint: tone(c.coat, 0x1c1512, 0.45),
        });
        head.spot([s * 0.0072, 0.3425, 0.2465], [s * 0.5, 0.2, 1], 0.003, 0.0005, 4, 0x2a1d1c, 1.3);
      } else
        for (const z of [1, -1])
          head.tri3(
            add(root, [0, 1, 0], 0.01),
            [0, 0.4, z],
            add(root, [0, -1, 0], 0.01),
            [0, 0.2, z],
            tip,
            [0, 0.3, z],
            c.coat,
          );
      if (young) continue;
      // Horns back in a sweep, ringed.
      const pts: V3[] = [
        [s * 0.011, 0.398, 0.156],
        [s * 0.018, 0.44, 0.148],
        [s * 0.028, 0.47, 0.116],
        [s * 0.04, 0.48, 0.076],
      ];
      head.bar(
        near ? pts : [pts[0]!, pts[2]!, pts[3]!],
        near ? [0.0092, 0.008, 0.0058, 0] : [0.009, 0.0065, 0],
        near ? 4 : 3,
        (p) => tone(0x8d7f70, 0x5a4e49, 0.5 + 0.4 * Math.sin(p[2] * 300)),
      );
    }
    if (!young)
      // The beard.
      for (const x of near ? [-0.004, 0.005] : [0])
        head.lock({
          from: [x, 0.334, 0.226],
          to: [x * 1.6, 0.268, 0.214],
          out: [x * 60, 0.1, 1],
          w: 0.0095,
          belly: 0.004,
          root: 0.8,
          paint: c.beard,
          tip: tone(c.beard, c.under, 0.4),
          both: true,
        });
  });
  const hang = near ? tail : body;
  hang.within(k, o, o, () => {
    for (const s of [1, -1])
      hang.lock({
        from: [0, 0.294, -0.168],
        to: [0, 0.335, -0.193],
        out: [0, s * 0.4, -s],
        w: 0.0135,
        belly: 0.004,
        root: 0.7,
        paint: c.dark,
        tip: c.coat,
      });
  });
  const legs = young
    ? (GOAT_LEGS.map((l) => ({
        ...l,
        pivot: [l.pivot[0] * k, l.pivot[1] * k, l.pivot[2] * k],
        upper: l.upper * k,
        lower: l.lower * k,
      })) as unknown as QuadLegs)
    : GOAT_LEGS;
  const limbs = paintedLimbs(level, legs, {
    top: 0.0235 * k,
    depth: 1.25,
    joint: 0.0125 * k,
    shank: 0.0078 * k,
    foot: 'cloven',
    footR: 0.0112 * k,
    upper: paint,
    lower: c.coat,
    marks: near ? [{ at: (p) => -p[1] - 0.02 * k, paint: c.dark }] : undefined,
    hoof: 0x3a2f2c,
  });
  const neck = place(neckAt);
  return {
    body: body.build(),
    head: head.build(),
    leg: limbs.whole,
    hips: legs.map((l) => [...l.pivot] as V3),
    neck,
    stride: 0.21 * k,
    pace: young ? 0.22 : 0.19,
    shadow: 0.2 * k,
    quad: { legs, limbs },
    tail: near ? tail.build() : undefined,
    tailRoot: place([0, 0.294, -0.168]),
    graze: grazeAngle(neck, [0, neck[1] + (0.333 - neckAt[1]) * big, neck[2] + (0.25 - neckAt[2]) * big]),
  };
}
