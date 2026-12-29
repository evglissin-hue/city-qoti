// The smallest of the valley's company, each batch one geometry for all its kinds: the flyers (butterflies, a
// bee, a songbird, a dragonfly, a moth, a bat, a point of light) and the swimmers (the waterfowl, a rising
// fish and the ring it leaves). An instance shows the kind it is and folds the others away, so a meadow
// full of them is one draw. The critters layer's shaders fly, flutter and paddle them.
//
// Attributes beside the usual three: `who` is the kind a vertex belongs to; `hinge` says how it moves:
//   flyers    x the wing it is on (-1 left, 1 right, 0 the body), y the panel (0 fore, 1 hind)
//   swimmers  x and y the joint the neck turns about (y, z), z what it is (0 body, 1 head, 2 ring, 3 fish, 4 wake)
import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { V3 } from '../geometry';
import { Making, type Steps } from '../making';
import { songWing, WATERFOWL, waterfowl } from './birdPaint';
import { Hide, tone } from './coat';

/** The flyers, by `who`. */
export const FLYERS = ['butterfly', 'bee', 'light', 'songbird', 'dragonfly', 'bat'] as const;
/** The swimmers: the waterfowl, and a fish that rises. */
export const SWIMMERS = [...WATERFOWL, 'fish'] as const;

interface Batch {
  position: number[];
  normal: number[];
  color: number[];
  uv: number[];
  who: number[];
  hinge: number[];
}
const batch = (): Batch => ({ position: [], normal: [], color: [], uv: [], who: [], hinge: [] });

function take(b: Batch, g: BufferGeometry, who: number, hinge: V3, mirror = false, at: V3 = [0, 0, 0]): void {
  const [p, n, c] = ['position', 'normal', 'color'].map((k) => g.getAttribute(k));
  const count = p!.count;
  for (let i = 0; i < count; i++) {
    // A mirrored wing winds the other way round.
    const j = mirror ? i - (i % 3) + (2 - (i % 3)) : i;
    const s = mirror ? -1 : 1;
    b.position.push(s * p!.getX(j) + at[0], p!.getY(j) + at[1], p!.getZ(j) + at[2]);
    b.normal.push(s * n!.getX(j), n!.getY(j), n!.getZ(j));
    b.color.push(c!.getX(j), c!.getY(j), c!.getZ(j));
    b.uv.push(0, 0);
    b.who.push(who);
    b.hinge.push(...hinge);
  }
}

/** A flat panel of a wing: a fan over its outline, each corner with its place on the wing (u from the body out, v from the back edge to the front). */
function panel(
  b: Batch,
  who: number,
  side: number,
  which: number,
  outline: readonly [x: number, z: number, u: number, v: number][],
  color: V3 = [1, 1, 1],
): void {
  for (let i = 1; i < outline.length - 1; i++)
    for (const [x, z, u, v] of [outline[0]!, outline[i]!, outline[i + 1]!]) {
      b.position.push(side * x, 0, z);
      b.normal.push(0, 1, 0);
      b.color.push(...color);
      b.uv.push(u, v);
      b.who.push(who);
      b.hinge.push(side, which, 0);
    }
}

function built(b: Batch): BufferGeometry {
  const g = new BufferGeometry();
  for (const [name, size] of [
    ['position', 3],
    ['normal', 3],
    ['color', 3],
    ['uv', 2],
    ['who', 1],
    ['hinge', 3],
  ] as const)
    g.setAttribute(name, new Float32BufferAttribute(b[name], size));
  return g;
}

/** Every flyer in one geometry. A wing's length is 1 for the insects; the birds and the bat are in tiles. */
function* flying(): Steps<BufferGeometry> {
  const b = batch();
  const [butterfly, bee, light, songbird, dragonfly, bat] = [0, 1, 2, 3, 4, 5];
  // The butterfly: a fore wing with a blunt corner, a round hind wing, a dark body with two feelers.
  for (const s of [-1, 1]) {
    panel(b, butterfly, s, 0, [
      [0.03, 0.08, 0, 0.3],
      [0.05, 0.24, 0.03, 0.62],
      [0.62, 0.78, 0.6, 1],
      [0.98, 0.76, 1, 0.94],
      [1, 0.52, 1, 0.55],
      [0.72, 0.12, 0.72, 0.16],
      [0.4, 0, 0.36, 0],
    ]);
    panel(b, butterfly, s, 1, [
      [0.03, 0.1, 0, 0.8],
      [0.42, 0.04, 0.5, 1],
      [0.72, -0.12, 0.9, 0.72],
      [0.74, -0.42, 1, 0.42],
      [0.5, -0.66, 0.74, 0.08],
      [0.22, -0.6, 0.36, 0],
    ]);
  }
  const body = new Hide(1, 1);
  body.bar(
    [
      [0, 0.01, -0.42],
      [0, 0.03, -0.1],
      [0, 0.04, 0.2],
      [0, 0.03, 0.34],
    ],
    [0.012, 0.05, 0.062, 0.03],
    4,
    0x2c2522,
  );
  for (const s of [-1, 1])
    body.tri([s * 0.02, 0.05, 0.32], [s * 0.05, 0.05, 0.32], [s * 0.2, 0.12, 0.66], 0x2c2522, [0, 1, 0]);
  take(b, body.build(), butterfly, [0, 0, 0]);
  yield;
  // The bee: round and banded, two pairs of clear wings.
  const amber = 0xe0a02c;
  const brown = 0x3a2a1c;
  const bh = new Hide(1, 1);
  bh.skin({
    rings: [
      { p: [0, 0, -0.62], rx: 0, ry: 0 },
      { p: [0, 0.02, -0.46], rx: 0.2, ry: 0.19 },
      { p: [0, 0.03, -0.3], rx: 0.28, ry: 0.27 },
      { p: [0, 0.04, -0.12], rx: 0.29, ry: 0.28 },
      { p: [0, 0.04, 0.02], rx: 0.2, ry: 0.2 },
      { p: [0, 0.05, 0.2], rx: 0.27, ry: 0.27 },
      { p: [0, 0.03, 0.4], rx: 0.18, ry: 0.18 },
      { p: [0, 0, 0.52], rx: 0, ry: 0 },
    ],
    seg: 6,
    paint: amber,
    band: (i) =>
      i === 0 || i === 2 || i === 6 ? brown : i === 4 || i === 5 ? tone(amber, brown, 0.25) : undefined,
  });
  take(b, bh.build(), bee, [0, 0, 0]);
  yield;
  for (const s of [-1, 1]) {
    panel(
      b,
      bee,
      s,
      0,
      [
        [0.1, 0.2, 0, 1],
        [0.62, 0.34, 0.6, 1],
        [0.95, 0.16, 1, 0.6],
        [0.7, -0.04, 0.7, 0],
        [0.12, 0.06, 0, 0],
      ],
      [0.86, 0.92, 0.95],
    );
  }
  // A point of light (a firefly's, a glow worm's): one square, turned to the eye.
  for (const [x, y] of [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ] as const) {
    b.position.push(x, y, 0);
    b.normal.push(0, 1, 0);
    b.color.push(1, 1, 1);
    b.uv.push(x + 0.5, y + 0.5);
    b.who.push(light);
    b.hinge.push(0, 0, 0);
  }
  // A songbird on the wing. Its paints are places to mix a kind's own colors by (red the back, green the breast, blue the dark).
  const bird = new Hide(0.05, 0.05);
  const [back, breast, dark] = [0xff0000, 0x00ff00, 0x0000ff];
  bird.skin({
    rings: [
      { p: [0, 0.002, -0.032], rx: 0, ry: 0 },
      { p: [0, 0.001, -0.022], rx: 0.0098, ry: 0.0088 },
      { p: [0, 0, -0.002], rx: 0.0178, ry: 0.0165 },
      { p: [0, 0.002, 0.018], rx: 0.0158, ry: 0.0152 },
      { p: [0, 0.006, 0.031], rx: 0.0122, ry: 0.0118 },
      { p: [0, 0.005, 0.044], rx: 0, ry: 0 },
    ],
    seg: 6,
    paint: back,
    marks: [
      { at: (p) => -0.0015 - p[1] + Math.max(0, p[2] - 0.026) * 0.3, paint: breast },
      { at: (p) => Math.min(p[1] - 0.0115, p[2] - 0.022), paint: dark },
    ],
  });
  bird.bar(
    [
      [0, 0.004, 0.041],
      [0, 0.0025, 0.051],
    ],
    [0.0032, 0],
    3,
    dark,
  );
  for (const s of [-1, 1])
    bird.tri([0, 0.002, -0.026], [s * 0.0045, 0.002, -0.026], [s * 0.013, 0.002, -0.062], dark, [0, 1, 0]);
  take(b, bird.build(), songbird, [0, 0, 0]);
  yield;
  const w = yield* songWing();
  for (const s of [-1, 1]) {
    const first = b.color.length;
    take(b, w, songbird, [s, 0, 0], s < 0);
    // Its coverts are the back's color, its flight feathers the dark one's.
    for (let i = first; i < b.color.length; i += 3) {
      const r = b.color[i]!;
      const isBack = r > 0.12 && r < 0.4;
      b.color[i] = isBack ? 1 : 0;
      b.color[i + 1] = r >= 0.4 ? 1 : 0;
      b.color[i + 2] = !isBack && r < 0.4 ? 1 : 0;
    }
  }
  yield;
  // The dragonfly: a jointed needle, big eyes, four long wings held flat.
  const d = new Hide(1, 1);
  d.bar(
    [
      [0, 0, -1.15],
      [0, 0.01, -0.5],
      [0, 0.03, -0.12],
    ],
    [0.032, 0.03, 0.05],
    4,
    0xffffff,
  );
  d.ball([0, 0.03, 0.06], [0.105, 0.1, 0.19], 5, 3, 0xb8c8c0);
  for (const s of [-1, 1]) d.ball([s * 0.075, 0.05, 0.29], [0.075, 0.075, 0.08], 5, 3, 0x46605a);
  take(b, d.build(), dragonfly, [0, 0, 0]);
  yield;
  for (const s of [-1, 1])
    for (const [which, z0, z1] of [
      [0, 0.16, 0.26],
      [1, 0.02, -0.12],
    ] as const)
      panel(
        b,
        dragonfly,
        s,
        which,
        [
          [0.04, z0 + 0.03, 0, 1],
          [0.6, z1 + 0.13, 0.6, 1],
          [1, z1 + 0.08, 1, 0.8],
          [0.96, z1 - 0.04, 1, 0.2],
          [0.5, z1 - 0.1, 0.5, 0],
          [0.04, z0 - 0.04, 0, 0],
        ],
        [0.82, 0.9, 0.92],
      );
  // The bat: a mouse of a body with ears, a wing of skin in three scallops on long fingers.
  const fur = 0x3b322f;
  const skin = 0x4a3f3b;
  const m = new Hide(0.05, 0.05);
  m.ball([0, 0, 0], [0.013, 0.012, 0.024], 5, 4, fur);
  m.ball([0, 0.004, 0.026], [0.0095, 0.009, 0.011], 5, 3, fur);
  for (const s of [-1, 1])
    m.tri([s * 0.002, 0.01, 0.026], [s * 0.0085, 0.008, 0.024], [s * 0.0085, 0.023, 0.027], skin, [0, 0, 1]);
  take(b, m.build(), bat, [0, 0, 0]);
  yield;
  const v = new Hide(0.05, 0.05);
  const wrist: V3 = [0.044, 0, 0.032];
  const tips: V3[] = [
    [0.118, 0, 0.004],
    [0.088, 0, -0.03],
    [0.052, 0, -0.036],
    [0, 0, -0.026],
  ];
  const up: V3 = [0, 1, 0];
  v.tri3([0, 0, 0.014], up, wrist, up, tips[3]!, up, skin);
  for (let i = 0; i < 3; i++) {
    const [a, c] = [tips[i]!, tips[i + 1]!];
    // The skin draws in between two fingers.
    const mid: V3 = [
      (a[0] + c[0]) * 0.5 * 0.86 + wrist[0] * 0.14,
      0,
      (a[2] + c[2]) * 0.5 * 0.7 + wrist[2] * 0.3,
    ];
    v.tri3(wrist, up, a, up, mid, up, i % 2 ? skin : tone(skin, fur, 0.5));
    v.tri3(wrist, up, mid, up, c, up, i % 2 ? skin : tone(skin, fur, 0.5));
  }
  const vg = v.build();
  for (const s of [-1, 1]) take(b, vg, bat, [s, 0, 0], s < 0);
  return built(b);
}

/** Every swimmer in one geometry, in tiles, y 0 the waterline. */
function* swimming(): Steps<BufferGeometry> {
  const b = batch();
  for (const [who, kind] of WATERFOWL.entries()) {
    yield;
    const a = yield* waterfowl(kind);
    const joint: V3 = [a.neck[1], a.neck[2], 0];
    take(b, a.body, who, joint);
    take(b, a.head, who, [joint[0], joint[1], 1]);
    // The wake: two strokes of light drawn back from the breast on either side.
    a.body.computeBoundingBox();
    const box = a.body.boundingBox!;
    for (const s of [-1, 1])
      for (const [z, len, w] of [
        [box.max.z * 0.7, 1, 1],
        [box.max.z * 0.1, 0.72, 0.7],
      ] as const) {
        const L = (box.max.z - box.min.z) * len;
        const x0 = box.max.x * 0.98;
        const pts: V3[] = [
          [s * x0, 0, z],
          [s * (x0 + L * 0.26), 0, z - L * 0.55],
          [s * (x0 + L * 0.3 + 0.006 * w), 0, z - L * 0.5],
          [s * (x0 + L * 0.46), 0, z - L * 1.05],
        ];
        for (const t of [
          [0, 1, 2],
          [1, 3, 2],
        ] as const)
          for (const i of s > 0 ? t : [t[0], t[2], t[1]]) {
            b.position.push(...pts[i]!);
            b.normal.push(0, 1, 0);
            b.color.push(0.8, 0.9, 0.92);
            b.uv.push(0, 0);
            b.who.push(who);
            b.hinge.push(joint[0], joint[1], 4);
          }
      }
  }
  yield;
  const fish = WATERFOWL.length;
  const h = new Hide(0.05, 0.05);
  h.skin({
    rings: [
      { p: [0, 0, -0.052], rx: 0.0024, ry: 0.0052 },
      { p: [0, 0.001, -0.03], rx: 0.0085, ry: 0.0128 },
      { p: [0, 0.001, 0.002], rx: 0.0128, ry: 0.0178 },
      { p: [0, 0, 0.032], rx: 0.0095, ry: 0.0125 },
      { p: [0, -0.001, 0.05], rx: 0, ry: 0 },
    ],
    seg: 6,
    paint: 0x5f6f55,
    marks: [{ at: (p) => 0.003 - p[1], paint: 0xe3e2d2 }],
  });
  const fin = 0x7d6a4a;
  for (const s of [-1, 1]) {
    h.tri([0, 0.003, -0.05], [0, 0.019, -0.082], [0, 0.001, -0.066], fin, [s, 0, 0]);
    h.tri([0, -0.002, -0.05], [0, -0.016, -0.08], [0, 0.001, -0.066], fin, [s, 0, 0]);
    h.tri([0, 0.016, 0.014], [0, 0.0145, -0.02], [0, 0.032, -0.012], fin, [s, 0, 0]);
  }
  take(b, h.build(), fish, [0, 0, 3]);
  // Two rings, one after the other: x and z the unit circle, y 0 the inner edge and 1 the outer.
  const n = 18;
  for (const ring of [0, 1])
    for (let i = 0; i < n; i++) {
      const [p, q] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      const at = (a: number, y: number): V3 => [Math.sin(a), y, Math.cos(a)];
      for (const v of [at(p, 0), at(p, 1), at(q, 1), at(p, 0), at(q, 1), at(q, 0)]) {
        b.position.push(...v);
        b.normal.push(0, 1, 0);
        b.color.push(0.84, 0.93, 0.94);
        b.uv.push(0, 0);
        b.who.push(fish);
        b.hinge.push(ring, 0, 2);
      }
    }
  return built(b);
}

/** Both of them, each made a step at a time and once (making.ts). */
export const flyerMaking = new Making('flyers', flying);
export const swimmerMaking = new Making('swimmers', swimming);
export const flyerParts = (): BufferGeometry => flyerMaking.get();
export const swimmerParts = (): BufferGeometry => swimmerMaking.get();
