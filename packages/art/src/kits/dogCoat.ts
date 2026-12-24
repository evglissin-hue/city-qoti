// The coats of the village's dogs and of the wolf, painted with kits/coat.ts on the skeleton and the
// measures of kits/dogs.ts: flat colors with a clean edge between them, and the hair where a breed has
// it as locks that break the outline.
//
//   terrier  a wire coat: tufts all along the back and flanks, brows, a beard, breeches
//   collie   a white ruff in two rows, a cape over the shoulders, fringes, a full brush with a white tip
//   spaniel  liver patches like a map on white, or gold; curls on long ears, skirts, a flag of a tail
//   hound    smooth, a saddle with a clean edge, a white bib and socks, a leather collar with a brass tag
//   wolf     lean: a dark cape with ragged ends, hackles, a pale throat and cheeks, a brush that hangs
import type { BufferGeometry } from 'three';
import type { V3 } from '../geometry';
import type { QuadLegs } from '../quadGait';
import type { AnimalLevel } from './animals';
import {
  add,
  blots,
  bump,
  Hide,
  lerp3,
  norm,
  step,
  tone,
  type LockOptions,
  type Mark,
  type Paint,
  type Ring,
} from './coat';
import type { CanineFrame } from './dogs';
import { paintedLimbs, type QuadLimbs } from './limbs';

const NOSE = 0x2a211d;
const MOUTH = 0x3a2a24;
const LEATHER = 0x8a4a2c;
const BRASS = 0xd9a93f;
const TONGUE = 0xc9807a;

const WOLF = 4;

/** The barrel's rows: z (body lengths), top and floor (withers' heights), half width (ribs' half widths). */
function rowsOf(fr: CanineFrame): [number, number, number, number][] {
  const { deep, tuck } = fr.br;
  const lean = fr.breed === WOLF ? 0.02 : 0;
  return [
    [-0.5, 0.88, 0.63, 0.62],
    [-0.38, 0.92, 0.57 + lean, 0.86],
    [-0.2, 0.93 - lean, tuck + 0.02 + lean, 0.72],
    [-0.02, 0.945 - lean, (tuck + deep) / 2 + lean, 0.86],
    [0.14, 0.98, deep - 0.01, 1],
    [0.3, 1, deep, 0.98],
    [0.42, 0.96, deep + 0.04, 0.88],
    [0.52, 0.86, deep + 0.13, 0.66],
  ];
}

/** A place on the barrel: `z` along it (body lengths), `a` round it from the back's ridge; and which way is out. */
function onBarrel(fr: CanineFrame, z: number, a: number, lift = 0): { p: V3; n: V3 } {
  const { H, L, W } = fr.br;
  const rows = rowsOf(fr);
  let i = 0;
  while (i < rows.length - 2 && rows[i + 1]![0] < z) i++;
  const [r, q] = [rows[i]!, rows[i + 1]!];
  const t = Math.min(1, Math.max(0, (z - r[0]) / (q[0] - r[0])));
  const [top, floor, w] = [1, 2, 3].map((k) => r[k]! + (q[k]! - r[k]!) * t) as [number, number, number];
  const [ry, rx] = [((top - floor) / 2) * H, w * W];
  const n = norm([Math.sin(a) / rx, Math.cos(a) / ry, 0]);
  const p: V3 = [Math.sin(a) * rx, ((top + floor) / 2) * H + Math.cos(a) * ry, z * L];
  return { p: add(p, n, lift), n };
}

/** The colors of a coat: the main one, the light, the dark, and the main one a shade down (what lies under a tuft). */
interface Coat {
  main: number;
  light: number;
  dark: number;
  under: number;
}
const coatOf = (fr: CanineFrame): Coat => {
  const [main, light, dark] = fr.br.coats[fr.coat]!;
  return { main, light, dark, under: tone(main, dark, 0.34) };
};

/** Where the barrel's markings run, each with an edge drawn by hand. */
function barrelMarks(fr: CanineFrame, c: Coat): Mark[] {
  const { H, L, W } = fr.br;
  const edge = blots(fr.breed * 7 + fr.coat + 3, 16 / L);
  const fine = blots(fr.breed * 5 + 11, 34 / L);
  const y = (p: V3): number => p[1] / H;
  const z = (p: V3): number => p[2] / L;
  const belly = (at: number): Mark => ({
    at: (p) => at + 0.03 * edge(p) - y(p) + 0.1 * bump(z(p), 0.5, 0.24),
    paint: c.light,
  });
  const saddle = (low: number, from: number, to: number, paint: number): Mark => ({
    at: (p) =>
      Math.min(
        y(p) - low - 0.05 * edge(p),
        (z(p) - from) * 1.4 + 0.05 * fine(p),
        (to - z(p)) * 1.4 + 0.05 * fine(p),
      ),
    paint,
  });
  switch (fr.breed) {
    case 0:
      return [belly(0.55), saddle(0.79, -0.44, 0.34, c.dark)];
    case 1:
      return [belly(0.6), { at: (p) => z(p) - 0.36 - 0.05 * fine(p) + (0.72 - y(p)) * 0.5, paint: c.light }];
    case 2: {
      if (fr.coat === 1) return [belly(0.56)];
      const map = blots(23, 11 / L);
      return [
        {
          at: (p) =>
            // A saddle, a patch on the rump, one on a shoulder; white between and below.
            Math.max(
              1 - ((z(p) + 0.08) / 0.2) ** 2 - ((y(p) - 0.98) / 0.27) ** 2,
              1 - ((z(p) + 0.5) / 0.16) ** 2 - ((y(p) - 0.94) / 0.24) ** 2,
              p[0] > 0 ? 1 - ((z(p) - 0.33) / 0.11) ** 2 - ((y(p) - 0.9) / 0.16) ** 2 : -1,
            ) +
            0.4 * map(p),
          paint: c.main,
        },
        { at: (p) => Math.min(0.62 - y(p), 1), paint: c.light },
      ];
    }
    case 3:
      return fr.coat === 1
        ? [belly(0.62), saddle(0.72, -0.42, 0.26, c.dark)]
        : [belly(0.62), { at: (p) => z(p) - 0.42 - 0.04 * fine(p) + (0.7 - y(p)) * 0.5, paint: c.light }];
    default:
      return [
        { at: (p) => 0.6 + 0.04 * edge(p) - y(p) + 0.1 * bump(z(p), 0.5, 0.2), paint: c.light },
        // The cape: down over the shoulders and back in a point to the tail.
        {
          at: (p) =>
            y(p) - (0.86 - 0.13 * bump(z(p), 0.3, 0.3)) - 0.045 * fine(p) - Math.abs(p[0] / W) * 0.02,
          paint: c.dark,
        },
      ];
  }
}

/** The barrel's ground color: a spaniel of the liver kind is white with patches laid on it. */
const groundOf = (fr: CanineFrame, c: Coat): number => (fr.breed === 2 && fr.coat === 0 ? c.light : c.main);

/**
 * A tuft on the barrel: from `z`, `a`, falling back and (by `fall`, 0 to 1) down. Its tip lies on the barrel too,
 * `lift` off it, whatever the back does under it; one that `hangs` drops free of the belly.
 */
function tuft(
  h: Hide,
  fr: CanineFrame,
  z: number,
  a: number,
  o: { len: number; w: number; fall?: number; paint: Paint; tip?: number; lift?: number; hangs?: boolean },
): void {
  const { H, L } = fr.br;
  const { p, n } = onBarrel(fr, z, a, -0.001);
  const down = o.fall ?? 0.5;
  const s = Math.sign(Math.sin(a)) || 1;
  const paint = typeof o.paint === 'number' ? o.paint : o.paint(p, n);
  const run = norm([n[0] * 0.12, -down, -1 + down * 0.45]);
  const to = o.hangs
    ? add(add(p, run, o.len), n, o.lift ?? 0)
    : onBarrel(fr, z - ((1 - down * 0.5) * o.len) / L, a + (s * down * o.len) / (0.24 * H), o.lift ?? 0.002)
        .p;
  fur(h, { from: p, to, out: n, w: o.w, paint, tip: o.tip ?? paint, belly: o.len * 0.06, root: 0.7 });
}

/** A lock of a dog's hair: softer than a mane's, and lying close. */
const fur = (h: Hide, o: LockOptions): Hide => h.lock({ round: 0.38, ...o });

/** What the barrel is painted at a place, its markings read in turn (a tuft takes the color it grows from). */
const painted = (marks: readonly Mark[], ground: number): ((p: V3, n: V3) => number) => {
  return (p, n) => {
    let c = ground;
    for (const m of marks) if (m.at(p, n) > 0) c = typeof m.paint === 'number' ? m.paint : m.paint(p, n);
    return c;
  };
};

export function canineBody(fr: CanineFrame, level: AnimalLevel): BufferGeometry {
  const br = fr.br;
  const { H, L, W } = br;
  const near = level === 'near';
  const c = coatOf(fr);
  const h = new Hide(H * 1.3);
  const rows = rowsOf(fr);
  // The far make has its fringes in its outline: a feathered dog's belly hangs that much lower.
  const fringe = br.feather === 1 ? 0.125 : 0;
  const use = near
    ? rows
    : [rows[0]!, rows[2]!, rows[4]!, rows[6]!].map(([z, t, f, w], i): (typeof rows)[number] => [
        z,
        t,
        f - (i ? fringe : 0),
        w,
      ]);
  const marks = barrelMarks(fr, c);
  const ground = groundOf(fr, c);
  const rings: Ring[] = use.map(([z, t, f, w]) => ({
    p: [0, ((t + f) / 2) * H, z * L],
    rx: w * W,
    ry: ((t - f) / 2) * H,
  }));
  h.skin({
    rings: [
      { p: [0, 0.76 * H, -0.56 * L], rx: 0, ry: 0 },
      ...rings,
      { p: [0, 0.75 * H, 0.575 * L], rx: 0, ry: 0 },
    ],
    seg: near ? 9 : 5,
    side: [1, 0, 0],
    // The shoulder blade and the haunch stand out a little, the flank between is hollow.
    warp: near
      ? (p) => {
          const z = p[2] / L;
          const y = p[1] / H;
          const k =
            1 +
            0.13 * bump(z, 0.28, 0.16) * bump(y, 0.8, 0.24) +
            0.12 * bump(z, -0.36, 0.16) * bump(y, 0.76, 0.22) -
            0.1 * bump(z, -0.14, 0.16) * bump(y, 0.68, 0.16);
          return [p[0] * k, p[1], p[2]];
        }
      : undefined,
    paint: ground,
    marks,
  });
  if (!near) return h.build();
  const at = painted(marks, ground);
  const edged = (p: V3, n: V3): number => tone(at(p, n), c.dark, 0.16);
  switch (fr.breed) {
    case 0:
      // Wire: fine tufts, none of them lined up with the next, and hardly off the skin.
      for (let i = 0; i < 7; i++)
        tuft(h, fr, 0.4 - i * 0.13, (i % 2 ? 1 : -1) * 0.16, {
          len: 0.022,
          w: 0.006,
          fall: 0.1,
          paint: c.dark,
          lift: 0.0028,
        });
      for (const s of [-1, 1])
        for (let i = 0; i < 5; i++) {
          tuft(h, fr, 0.38 - i * 0.17, s * (0.95 + (i % 2) * 0.16), {
            len: 0.024,
            w: 0.0062,
            fall: 0.6,
            paint: edged,
            lift: 0.0022,
          });
          tuft(h, fr, 0.44 - i * 0.18, s * (1.85 + (i % 2) * 0.18), {
            len: 0.022,
            w: 0.006,
            fall: 0.95,
            paint: edged,
            lift: 0.003,
          });
        }
      for (let i = 0; i < 3; i++)
        tuft(h, fr, 0.46 - i * 0.1, Math.PI, { len: 0.02, w: 0.007, fall: 0.6, paint: c.light, lift: 0.003 });
      break;
    case 1:
      // The cape over the shoulders, a bib on the chest, fringes under the belly.
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++)
          tuft(h, fr, 0.33 - i * 0.13, s * (0.75 + i * 0.12), {
            len: 0.045,
            w: 0.0135,
            fall: 0.6,
            paint: c.main,
            tip: c.under,
            lift: 0.005,
          });
        for (let i = 0; i < 3; i++)
          tuft(h, fr, 0.24 - i * 0.17, s * 2.35, {
            len: 0.036,
            w: 0.0105,
            fall: 0.9,
            hangs: true,
            paint: c.light,
            tip: tone(c.light, c.dark, 0.14),
            lift: 0.002,
          });
      }
      for (let i = 0; i < 4; i++) {
        const a = Math.PI + (i - 1.5) * 0.62;
        const { p, n } = onBarrel(fr, 0.47, a);
        fur(h, {
          from: add(p, [0, 0.012, 0.004]),
          to: add(p, [n[0] * 0.006, -0.03, 0.002]),
          out: norm([n[0] * 0.7, -0.2, 1]),
          w: 0.0115,
          paint: c.light,
          tip: tone(c.light, c.dark, 0.14),
          belly: 0.005,
        });
      }
      break;
    case 2:
      // A fringe on the chest and skirts along the belly.
      for (const s of [-1, 1])
        for (let i = 0; i < 4; i++)
          tuft(h, fr, 0.34 - i * 0.17, s * (2.4 + (i % 2) * 0.1), {
            len: 0.03,
            w: 0.0105,
            fall: 1.25,
            hangs: true,
            paint: c.light,
            tip: tone(c.light, c.dark, 0.16),
            lift: 0,
          });
      for (let i = 0; i < 3; i++) {
        const { p, n } = onBarrel(fr, 0.48, Math.PI + (i - 1) * 0.7);
        fur(h, {
          from: add(p, [0, 0.012, 0.003]),
          to: add(p, [n[0] * 0.005, -0.022, 0.001]),
          out: norm([n[0] * 0.7, -0.2, 1]),
          w: 0.011,
          paint: c.light,
          tip: tone(c.light, c.dark, 0.16),
          belly: 0.004,
        });
      }
      break;
    case 3:
      break;
    default:
      // Hackles laid along the shoulders, and the cape's ragged ends down the ribs.
      for (let i = 0; i < 5; i++)
        tuft(h, fr, 0.44 - i * 0.14, (i % 2 ? 1 : -1) * 0.2, {
          len: 0.05,
          w: 0.0095,
          fall: 0.05,
          paint: c.dark,
          lift: 0.0035,
        });
      for (const s of [-1, 1]) {
        for (let i = 0; i < 5; i++)
          tuft(h, fr, 0.42 - i * 0.13, s * (0.92 + (i % 2) * 0.2), {
            len: 0.046,
            w: 0.0088,
            fall: 0.62,
            paint: c.dark,
            tip: tone(c.dark, c.main, 0.3),
            lift: 0.0012,
          });
        for (let i = 0; i < 2; i++)
          tuft(h, fr, 0.44 - i * 0.12, s * 2.3, {
            len: 0.036,
            w: 0.009,
            fall: 0.8,
            paint: c.light,
            tip: tone(c.light, c.main, 0.4),
            lift: 0.001,
          });
      }
  }
  return h.build();
}

/** A point of the head from its own measures: along it from the occiput, up, and to the side (head lengths). */
export const headPoint = (fr: CanineFrame, s: number, up: number, x = 0): V3 => {
  const { o, f, u, hl } = fr;
  return [x * hl, o[1] + (f[1] * s + u[1] * up) * hl, o[2] + (f[2] * s + u[2] * up) * hl];
};

/** The neck and the head: skull, stop, muzzle, nose, mouth, eyes, and whatever hair a breed wears round its face. */
export function canineHead(fr: CanineFrame, level: AnimalLevel, withEars: boolean): BufferGeometry {
  const { br, breed, coat, hl, cyM, neckBase, neckTop } = fr;
  const near = level === 'near';
  const c = coatOf(fr);
  const { H, W } = br;
  const thick = br.neck[2];
  const [sw, sh] = br.skull;
  const [mw, md] = [br.muzzle[0] * 1.14, br.muzzle[1] * 1.18];
  const d: V3 = [0, neckTop[1] - neckBase[1], neckTop[2] - neckBase[2]];
  const len = Math.hypot(d[1], d[2]);
  const at = (k: number, lift = 0): V3 => [0, neckBase[1] + d[1] * k + lift, neckBase[2] + d[2] * k];
  const run = norm(d);
  const back: V3 = [0, run[2], -run[1]];
  const h = new Hide(H * 1.3);
  // (The far make carries the ruff in its outline.)
  const fat = breed === 1 || breed === WOLF ? (near ? 1.12 : 1.36) : 1;
  const along = (p: V3): number => ((p[1] - neckBase[1]) * run[1] + (p[2] - neckBase[2]) * run[2]) / len;
  const front = (p: V3): number =>
    -((p[1] - neckBase[1]) * back[1] + (p[2] - neckBase[2]) * back[2]) / (thick * W);
  const edge = blots(breed * 3 + 5, 1.6 / hl);
  const white = breed === 2 && coat === 0;
  const neckMarks: Mark[] =
    breed === 1
      ? [{ at: (p) => 0.78 + 0.07 * edge(p) - along(p) - 0.12 * -front(p), paint: c.light }]
      : breed === 0
        ? [
            { at: (p) => front(p) - 0.35 + 0.15 * edge(p), paint: c.light },
            { at: (p) => -front(p) - 0.42 + 0.15 * edge(p), paint: c.dark },
          ]
        : white
          ? [{ at: (p) => 0.62 + 0.1 * edge(p) - along(p) + 0.3 * front(p), paint: c.light }]
          : breed === 2
            ? []
            : breed === 3
              ? [
                  {
                    at: (p) => front(p) - 0.3 + 0.14 * edge(p) - 0.5 * step(0.5, 1.1, along(p)),
                    paint: c.light,
                  },
                  ...(coat === 1
                    ? [{ at: (p: V3) => -front(p) - 0.3 - along(p) * 0.5 + 0.1 * edge(p), paint: c.dark }]
                    : []),
                ]
              : [
                  { at: (p) => front(p) - 0.12 + 0.16 * edge(p), paint: c.light },
                  { at: (p) => -front(p) - 0.36 + 0.14 * edge(p), paint: c.dark },
                ];
  const collar = near && (breed === 0 || breed === 3);
  const neck: [number, number, number, number][] = near
    ? [
        [-0.18, 0, 0.8, 0.88],
        [0.24, 0, 0.78, 0.9],
        ...(collar
          ? ([
              [0.52, 0, 0.72, 0.82],
              [0.55, 0, 0.78, 0.88],
              [0.68, 0, 0.75, 0.85],
              [0.71, 0, 0.67, 0.77],
            ] as [number, number, number, number][])
          : ([[0.62, 0, 0.7, 0.8]] as [number, number, number, number][])),
      ]
    : [[breed === 1 || breed === WOLF ? -0.4 : -0.1, 0, 0.84, 0.92]];
  h.skin({
    rings: [
      ...neck.map(([k, l, rx, ry]) => ({ p: at(k, l), rx: thick * W * rx * fat, ry: thick * W * ry * fat })),
      { p: at(1.02, 0.03 * hl), rx: sw * hl * 0.84, ry: sh * hl * 0.84 },
      ...(near ? [{ p: at(1.35, 0.1 * hl), rx: 0, ry: 0 }] : []),
    ],
    seg: near ? 8 : 5,
    paint: c.main,
    marks: neckMarks,
    band: (i) => (collar && i >= 2 && i <= 4 ? LEATHER : undefined),
  });
  if (collar) {
    const tag = add(at(0.6), back, -thick * W * 0.9 * fat);
    h.spot(add(tag, [0, -0.004, 0.0015]), norm([0, -0.15, 1]), 0.0042, 0.0012, 7, BRASS);
  }
  // Skull, stop, muzzle; the markings of a face are read in its own measures.
  const P = (s: number, up: number, x = 0): V3 => headPoint(fr, s, up, x);
  const face = (p: V3): [number, number, number] => {
    const q: V3 = [p[0] - fr.o[0], p[1] - fr.o[1], p[2] - fr.o[2]];
    return [
      (q[1] * fr.f[1] + q[2] * fr.f[2]) / hl,
      (q[1] * fr.u[1] + q[2] * fr.u[2]) / hl,
      Math.abs(q[0]) / hl,
    ];
  };
  const cyS = (0.03 + cyM) / 2;
  const list: [number, number, number, number][] = near
    ? [
        [0.03, 0.03, sw * 0.7, sh * 0.72],
        [0.2, 0.045, sw, sh],
        [0.38, 0.03, sw * 0.95, sh * 0.96],
        [0.5, cyS, ((sw * 0.86 + mw) / 2) * 1.02, (sh * 0.86 + md) / 2],
        [0.6, cyM, mw * 1.02, md],
        [0.8, cyM - 0.004, mw * 0.94, md * 0.96],
        [0.94, cyM + 0.004, mw * 0.8, md * 0.8],
      ]
    : [
        [0.08, 0.035, sw * 0.86, sh * 0.88],
        [0.36, 0.03, sw * 0.95, sh * 0.96],
        [0.6, cyM, mw * 1.05, md],
      ];
  const blaze: Mark = {
    at: (p) => {
      const [s, up, x] = face(p);
      const w = 0.035 + 0.11 * step(0.5, 0.72, s) + 0.02 * edge(p);
      return Math.min(w - x, s - 0.1, up + 0.2) * 4;
    },
    paint: c.light,
  };
  const muzzle = (from: number, top: number): Mark => ({
    at: (p) => {
      const [s, up] = face(p);
      return Math.min(s - from + 0.03 * edge(p), top - up) * 4;
    },
    paint: c.light,
  });
  const chin: Mark = {
    at: (p) => {
      const [s, up] = face(p);
      return cyM - md * 0.3 + 0.03 * edge(p) - up - 0.25 * step(0.5, 0.2, s) * 0.2;
    },
    paint: c.light,
  };
  const faceMarks: Mark[] =
    breed === 0
      ? [muzzle(0.56, 1)]
      : breed === 1
        ? [blaze, muzzle(0.6, cyM + md * 0.5), chin]
        : breed === 2
          ? white
            ? [blaze, muzzle(0.56, 1)]
            : [chin]
          : breed === 3
            ? [blaze, muzzle(0.62, 1)]
            : [
                chin,
                {
                  // The wolf's pale cheek, up behind the eye.
                  at: (p) => {
                    const [s, up, x] = face(p);
                    return Math.min(0.5 - s, s - 0.02, 0.05 - up, x - sw * 0.45) * 4 + 0.05 * edge(p);
                  },
                  paint: c.light,
                },
                {
                  at: (p) => (face(p)[1] - 0.12 - 0.5 * step(0.4, 0.62, face(p)[0])) * 4,
                  paint: tone(c.main, c.dark, 0.5),
                },
              ];
  h.skin({
    rings: [
      { p: P(-0.03, 0.02), rx: 0, ry: 0 },
      ...list.map(([s, up, rx, ry]) => ({ p: P(s, up), rx: rx * hl, ry: ry * hl })),
      { p: P(1.0, cyM + md * 0.12), rx: 0, ry: 0 },
    ],
    seg: near ? 8 : 5,
    side: [1, 0, 0],
    paint: c.main,
    marks: faceMarks,
  });
  // The nose leather, square at the front, and the mouth's line with its corner turned up.
  const nose = P(0.975, cyM + md * 0.46);
  if (near) {
    h.ball(nose, [mw * 0.56 * hl, md * 0.44 * hl, 0.055 * hl], 6, 3, NOSE);
    h.spot(
      add(nose, [mw * 0.1 * hl, md * 0.3 * hl, 0.028 * hl]),
      norm([0.1, 0.8, 0.6]),
      0.017 * hl,
      0.004 * hl,
      5,
      0x8a7a72,
    );
    for (const s of [-1, 1]) {
      h.stroke(
        P(0.96, cyM - md * 0.5, s * mw * 0.3),
        P(0.6, cyM - md * 0.34, s * mw * 1.03),
        [s, -0.25, 0.1],
        0.02 * hl,
        s * 0.02 * hl,
        MOUTH,
      );
    }
    h.stroke(P(1.0, cyM + md * 0.1), P(0.965, cyM - md * 0.52), [0, -0.1, 1], 0.016 * hl, 0, MOUTH);
    if (breed === 1 || breed === 2)
      h.spot(P(0.9, cyM - md * 0.86), norm([0, -0.9, 0.4]), 0.035 * hl, 0.012 * hl, 5, TONGUE, 1.1);
  } else h.ball(nose, [mw * 0.6 * hl, md * 0.5 * hl, 0.06 * hl], 3, 2, NOSE);
  // The eyes under their brows; a dog's are round and brown, a wolf's narrow and amber.
  const wolf = breed === WOLF;
  const e = (s: number): V3 => P(0.45, 0.03 + 0.34 * sh, s * sw * 0.76);
  for (const s of [-1, 1]) {
    if (!near) {
      h.tri(
        add(e(s), [s * 0.02 * hl, 0.05 * hl, 0]),
        add(e(s), [s * 0.02 * hl, -0.03 * hl, 0.035 * hl]),
        add(e(s), [s * 0.02 * hl, -0.035 * hl, -0.03 * hl]),
        0x1c1512,
        [s, 0.2, 0.4],
      );
      continue;
    }
    const dark = breed === 1 || (breed === 3 && coat === 1) ? c.dark : tone(c.main, c.dark, 0.55);
    h.eye({
      at: add(e(s), [s * 0.012 * hl, 0, 0.004 * hl]),
      out: [s * 0.78, 0.16, 0.6],
      r: (wolf ? 0.046 : 0.058) * hl,
      iris: wolf ? 0xd2a13c : 0x5a3420,
      lid: wolf ? 0.42 : 0.2,
      lidPaint: wolf ? c.dark : dark,
      ring: wolf ? c.light : breed === 1 ? 0x100d0c : dark,
    });
  }
  const furry = { root: 0.75 };
  switch (near ? breed : -1) {
    case 0: {
      // Brows that hang over the eyes, whiskers swept back, a beard.
      const pale = tone(c.main, c.light, 0.75);
      for (const s of [-1, 1]) {
        fur(h, {
          ...furry,
          from: P(0.42, sh * 0.72, s * sw * 0.4),
          to: P(0.6, sh * 0.5, s * sw * 0.86),
          out: P(0.1, 0.9, s * 0.3),
          w: 0.05 * hl,
          paint: pale,
          belly: 0.035 * hl,
        });
        fur(h, {
          ...furry,
          from: P(0.4, sh * 0.72, s * sw * 0.65),
          to: P(0.5, sh * 0.4, s * sw * 1.3),
          out: [s, 0.7, 0.2],
          w: 0.045 * hl,
          paint: pale,
          belly: 0.03 * hl,
        });
        fur(h, {
          ...furry,
          from: P(0.9, cyM + md * 0.15, s * mw * 0.7),
          to: P(0.62, cyM - md * 0.7, s * mw * 1.7),
          out: [s, 0, 0.3],
          w: 0.08 * hl,
          paint: c.light,
          belly: 0.03 * hl,
        });
        fur(h, {
          ...furry,
          from: P(0.9, cyM - md * 0.2, s * mw * 0.5),
          to: P(0.74, cyM - md * 1.75, s * mw * 0.8),
          out: [s * 0.8, -0.3, 0.4],
          w: 0.08 * hl,
          paint: c.light,
          tip: tone(c.light, c.main, 0.35),
          belly: 0.03 * hl,
        });
        fur(h, {
          ...furry,
          from: P(0.2, -0.02, s * sw * 0.9),
          to: P(0.06, -sh * 1.25, s * sw * 1.05),
          out: [s, 0, 0],
          w: 0.07 * hl,
          paint: c.main,
          tip: c.under,
        });
      }
      fur(h, {
        ...furry,
        from: P(0.96, cyM - md * 0.4),
        to: P(0.88, cyM - md * 2),
        out: [0, -0.1, 1],
        w: 0.075 * hl,
        paint: c.light,
        tip: tone(c.light, c.main, 0.35),
        belly: 0.02 * hl,
      });
      fur(h, {
        ...furry,
        from: P(0.34, sh * 0.95),
        to: P(0.05, sh * 1.12),
        out: [0, 1, 0.2],
        w: 0.06 * hl,
        paint: c.under,
        belly: 0.03 * hl,
      });
      break;
    }
    case 1:
    case WOLF: {
      // The ruff: two rows of locks round the neck, the front ones longest, laid over one another.
      const n = breed === 1 ? 9 : 8;
      for (const [row, k0, l] of [
        [0, 0.34, 1],
        [1, 0.74, 0.78],
      ] as const)
        for (let i = 0; i < n - row; i++) {
          const a = ((i + 0.5 * row + 0.5) / n) * Math.PI * 2;
          const r = thick * W * fat * (row ? 0.74 : 0.84);
          const out = norm(add([Math.sin(a), 0, 0], back, Math.cos(a)));
          const root = add(at(k0), out, r);
          const under = 0.5 - 0.5 * Math.cos(a);
          const reach = (0.6 + (breed === 1 ? 0.42 : 0.34) * under) * len * l * 0.8;
          const fall = add([out[0] * 0.34, -0.5 * under, 0], run, -1);
          const light = breed === 1 ? true : under > 0.42;
          const paint = light ? c.light : c.dark;
          fur(h, {
            from: add(root, out, -0.002),
            to: add(root, norm(fall), reach),
            out,
            w: r * (breed === 1 ? 0.5 : 0.4),
            paint,
            tip: light ? tone(c.light, c.dark, breed === 1 ? 0.12 : 0.2) : paint,
            belly: r * (breed === 1 ? 0.12 : 0.05),
            root: 0.7,
          });
        }
      // Tufts at the cheeks.
      for (const s of [-1, 1])
        for (const [k, up] of [
          [0.24, -0.02],
          [0.2, -0.13],
        ] as const)
          fur(h, {
            from: P(k, up, s * sw * 0.86),
            to: P(k - 0.26, up - 0.14, s * sw * 1.24),
            out: [s, 0, 0.3],
            w: 0.06 * hl,
            paint: breed === 1 ? c.main : c.light,
            tip: breed === 1 ? c.main : tone(c.light, c.main, 0.3),
          });
      break;
    }
    case 2:
      if (white)
        for (const [s, up, x] of [
          [0.72, 0.02, 0.9],
          [0.8, -0.035, 0.95],
          [0.68, -0.04, 1.0],
        ] as const)
          for (const k of [-1, 1])
            h.dab(P(s + 0.02 * k, cyM + up, k * mw * x), [k, 0.1, 0], 0.013 * hl, 4, c.main);
      // A topknot.
      fur(h, {
        from: P(0.32, sh * 0.95),
        to: P(0.02, sh * 1.02),
        out: [0, 1, 0.2],
        w: 0.06 * hl,
        paint: c.main,
        tip: c.under,
        belly: 0.03 * hl,
      });
      break;
    case 3:
      // The loose skin under a hound's jaw.
      h.skin({
        rings: [
          { p: P(0.62, cyM - md * 0.7), rx: 0, ry: 0 },
          { p: P(0.36, cyM - md * 1.15), rx: 0.035 * hl, ry: 0.07 * hl },
          { p: P(0.1, -sh * 1.05), rx: 0.03 * hl, ry: 0.07 * hl },
          { p: P(-0.12, -sh * 1.7), rx: 0, ry: 0 },
        ],
        seg: 5,
        paint: c.light,
      });
  }
  if (withEars) earsOn(h, fr, near);
  return h.build();
}

/** The ears, in the head's frame: half pricked, a button, hanging with curls, hanging and thin, or a wolf's. */
function earsOn(h: Hide, fr: CanineFrame, near: boolean): void {
  const { br, hl } = fr;
  const [sw, sh] = br.skull;
  const c = coatOf(fr);
  const P = (s: number, up: number, x = 0): V3 => headPoint(fr, s, up, x);
  const pink = 0xb98a7c;
  for (const s of [-1, 1]) {
    if (br.ears === 'wolf') {
      // Upright and cupped: a back, a lining, a tuft of hair out of it.
      const [a, b] = [P(0.06, sh * 0.72, s * sw * 0.98), P(0.26, sh * 0.86, s * sw * 0.44)];
      const base = P(0.02, sh * 0.8, s * sw * 0.5);
      const top = P(0.1, sh * 0.82 + 0.38, s * sw * 0.86);
      const outer: V3 = [s * 0.55, 0.35, -0.75];
      const inner: V3 = [s * 0.4, 0.2, 0.9];
      const rear = add(lerp3(a, base, 0.5), outer, 0.03 * hl);
      const mid = add(lerp3(rear, top, 0.5), outer, 0.035 * hl);
      h.tri3(a, norm([s, 0.2, 0]), mid, outer, top, outer, c.main);
      h.tri3(a, norm([s, 0.2, -0.4]), rear, outer, mid, outer, c.main);
      h.tri3(rear, outer, base, norm([-s * 0.4, 0.3, -1]), mid, outer, c.main);
      h.tri3(base, norm([-s * 0.6, 0.3, -0.8]), b, norm([-s, 0.3, 0]), mid, outer, c.main);
      h.tri3(b, norm([-s, 0.3, 0.2]), top, outer, mid, outer, c.dark);
      const deep = add(lerp3(lerp3(a, b, 0.5), top, 0.3), [0, 0, -0.03 * hl]);
      const lining = tone(c.light, pink, 0.35);
      h.tri3(a, inner, deep, inner, top, inner, lining);
      h.tri3(deep, inner, b, inner, top, inner, lining);
      h.tri3(a, inner, b, inner, deep, inner, lining);
      if (near)
        fur(h, {
          from: P(0.2, sh * 0.86, s * sw * 0.55),
          to: lerp3(deep, top, 0.35),
          out: inner,
          w: 0.03 * hl,
          paint: c.light,
        });
      continue;
    }
    if (br.ears === 'semi' || br.ears === 'button') {
      // Half pricked: it stands to a fold, and the tip tumbles forward over it. A button folds at once.
      const button = br.ears === 'button';
      const paint = button ? c.dark : c.main;
      const [a, b] = [P(0.05, sh * 0.7, s * sw * 1.0), P(0.25, sh * 0.9, s * sw * 0.46)];
      const tall = button ? 0.09 : 0.22;
      const e1 = P(0.08, sh * 0.8 + tall * 0.86, s * sw * 1.12);
      const e2 = P(0.2, sh * 0.88 + tall, s * sw * 0.66);
      const tip = button ? P(0.42, sh * 0.62, s * sw * 1.08) : P(0.34, sh * 0.86 + tall * 0.4, s * sw * 1.2);
      const rear: V3 = [s * 0.5, 0.3, -0.8];
      const bulge = add(lerp3(lerp3(a, b, 0.4), lerp3(e1, e2, 0.4), 0.45), rear, 0.05 * hl);
      const side = norm([s, 0.1, -0.1]);
      const near2 = norm([-s, 0.3, -0.2]);
      h.tri3(a, side, e1, side, bulge, rear, paint);
      h.tri3(e1, norm([s * 0.3, 0.9, -0.3]), e2, norm([0, 0.9, -0.3]), bulge, rear, paint);
      h.tri3(e2, near2, b, near2, bulge, rear, paint);
      h.tri3(a, rear, b, rear, bulge, rear, paint);
      const inner: V3 = [s * 0.35, 0.1, 0.9];
      h.tri3(a, inner, b, inner, e1, inner, button ? c.under : pink);
      h.tri3(b, inner, e2, inner, e1, inner, button ? c.under : pink);
      const over: V3 = [s * 0.4, 0.55, 0.7];
      const ridge: V3 = [s * 0.1, 1, 0.1];
      h.tri3(e1, ridge, e2, ridge, tip, over, paint);
      if (near) {
        const under: V3 = [-over[0], -over[1], -over[2]];
        h.tri3(e1, under, e2, under, tip, under, c.under);
      }
      continue;
    }
    // Hanging: a leaf from the skull's side past the jaw, its flat facing out.
    const hound = br.ears === 'hound';
    const len = hound ? 0.76 : 0.66;
    const w = (hound ? 0.16 : 0.19) * hl;
    const x = (k: number): number => s * sw * k;
    h.skin({
      rings: [
        { p: P(0.2, sh * (hound ? 0.42 : 0.62), x(0.86)), rx: w * 0.5, ry: 0.028 * hl },
        { p: P(0.23, sh * 0.2, x(1.16)), rx: w, ry: 0.036 * hl },
        ...(near
          ? [{ p: P(0.26, sh * 0.2 - len * 0.5, x(1.2)), rx: w * (hound ? 0.92 : 1.12), ry: 0.036 * hl }]
          : []),
        {
          p: P(0.28, sh * 0.2 - len * 0.82, x(hound ? 1.08 : 1.18)),
          rx: w * (hound ? 0.66 : 1),
          ry: 0.03 * hl,
        },
        { p: P(0.3, sh * 0.2 - len, x(1.02)), rx: 0, ry: 0 },
      ],
      seg: near ? 6 : 3,
      side: fr.f,
      paint: c.main,
      marks: near ? [{ at: (_p, n) => -n[0] * s - 0.45, paint: tone(c.main, c.dark, 0.45) }] : undefined,
    });
    if (near && !hound)
      for (const [k, up, r] of [
        [0.14, 0.44, 0.07],
        [0.34, 0.66, 0.072],
        [0.2, 0.86, 0.066],
      ] as const)
        h.curl({
          at: P(k + 0.02, sh * 0.2 - len * up, x(1.3)),
          out: [s, 0, 0],
          lie: [0, -1, -0.1],
          r: r * hl,
          h: 0.032 * hl,
          n: 5,
          crown: c.main,
          foot: c.under,
          spin: k * 9 + s,
        });
  }
}

export function canineEars(fr: CanineFrame): BufferGeometry {
  const h = new Hide(fr.br.H * 1.3);
  earsOn(h, fr, true);
  return h.build();
}

/** The tail from its root at the origin: a brush, a carrot, a flag, a sabre, a wolf's brush. */
export function canineTail(fr: CanineFrame, level: AnimalLevel): BufferGeometry {
  const { br, breed } = fr;
  const near = level === 'near';
  const T = br.tailLen * br.H;
  const c = coatOf(fr);
  const h = new Hide(br.H * 1.3, br.H * 0.8);
  // The spine in tail lengths: z back, y up, and its half width and depth.
  const spines: Record<typeof br.tail, [number, number, number, number][]> = {
    brush: [
      [0.04, 0.02, 0.06, 0.07],
      [-0.2, -0.22, 0.085, 0.1],
      [-0.33, -0.5, 0.1, 0.12],
      [-0.3, -0.78, 0.085, 0.095],
      [-0.14, -0.98, 0, 0],
    ],
    carrot: [
      [0.04, -0.06, 0.12, 0.12],
      [-0.1, 0.32, 0.1, 0.1],
      [-0.13, 0.7, 0.075, 0.075],
      [-0.1, 1.02, 0, 0],
    ],
    feather: [
      [0.04, 0, 0.06, 0.07],
      [-0.4, 0.04, 0.05, 0.055],
      [-0.75, 0.05, 0.035, 0.04],
      [-1, 0.02, 0, 0],
    ],
    sabre: [
      [0.04, -0.03, 0.065, 0.065],
      [-0.32, 0.2, 0.052, 0.052],
      [-0.58, 0.46, 0.043, 0.043],
      [-0.7, 0.72, 0.034, 0.034],
      [-0.67, 0.9, 0, 0],
    ],
    wolf: [
      [0.04, 0.02, 0.06, 0.07],
      [-0.22, -0.3, 0.095, 0.11],
      [-0.3, -0.62, 0.105, 0.12],
      [-0.29, -0.86, 0.08, 0.09],
      [-0.25, -1.04, 0, 0],
    ],
  };
  const spine = spines[br.tail];
  const last = spine.length - 1;
  // (Far off, the flag's long hair is in its outline.)
  const flag: [number, number, number, number] = [-0.55, -0.13, 0.05, 0.17];
  const use = near
    ? spine
    : br.tail === 'feather'
      ? [spine[0]!, flag, [-1.14, 0, 0, 0] as [number, number, number, number]]
      : [spine[0]!, spine[Math.ceil(last / 2)]!, spine[last]!];
  const along = (p: V3): number => Math.hypot(p[1], p[2]) / T;
  const edge = blots(breed + 31, 5 / T);
  const tipped = breed === 1 || breed === 3 ? c.light : breed === WOLF ? c.dark : 0;
  const ground = breed === 0 ? tone(c.main, c.dark, 0.4) : breed === 3 && fr.coat === 1 ? c.dark : c.main;
  const marks: Mark[] = tipped ? [{ at: (p) => along(p) - 0.78 + 0.05 * edge(p), paint: tipped }] : [];
  h.skin({
    rings: use.map(([z, y, w, hh]) => ({ p: [0, y * T, z * T] as V3, rx: w * T, ry: hh * T })),
    seg: near ? 6 : 3,
    paint: ground,
    marks,
  });
  if (!near) return h.build();
  const at = (t: number): V3 => {
    const k = t * last;
    const i = Math.min(last - 1, Math.floor(k));
    const [a, b] = [spine[i]!, spine[i + 1]!];
    return [0, (a[1] + (b[1] - a[1]) * (k - i)) * T, (a[0] + (b[0] - a[0]) * (k - i)) * T];
  };
  const paintAt = (p: V3): number => (marks.length && marks[0]!.at(p, [0, 1, 0]) > 0 ? tipped : ground);
  if (br.tail === 'brush' || br.tail === 'wolf')
    for (let i = 0; i < 9; i++) {
      // Locks laid down it in turn on the back, left and right, each over the root of the next.
      const t = 0.16 + i * 0.082;
      const p = at(t);
      const q = at(Math.min(1, t + 0.3));
      const run = norm(add(q, p, -1));
      const side = [0, 1, -1][i % 3]!;
      const rear: V3 = [0, run[2], -run[1]];
      const out = norm(add([side, 0, 0], rear, side ? (i % 2 ? 0.5 : -0.4) : 1));
      const r = 0.1 * T;
      const from = add(p, out, r * 0.72);
      const to = add(add(p, run, 0.3 * T), out, r * 1.25);
      const [m, tip] = [paintAt(add(p, run, 0.1 * T)), paintAt(to)];
      fur(h, {
        from,
        to,
        out,
        w: 0.075 * T,
        paint: m,
        tip: tip === ground ? tone(ground, c.dark, 0.25) : tip,
        belly: 0.02 * T,
        root: 0.7,
      });
    }
  if (br.tail === 'feather')
    for (let i = 0; i < 6; i++) {
      const t = 0.14 + i * 0.13;
      const p = at(t);
      const long = 0.34 - Math.abs(i - 2) * 0.035;
      fur(h, {
        from: add(p, [0, 0.02 * T, 0]),
        to: add(p, [0, -long * T, -(0.2 + 0.03 * i) * T]),
        out: [i % 2 ? 1 : -1, 0, 0],
        w: 0.095 * T,
        paint: i > 3 || fr.coat === 0 ? tone(c.main, c.light, fr.coat === 0 ? 0.75 : 0.4) : c.main,
        tip: tone(c.main, c.light, fr.coat === 0 ? 0.95 : 0.55),
        belly: 0.02 * T,
        both: true,
      });
    }
  if (br.tail === 'carrot')
    for (let i = 0; i < 5; i++) {
      const p = at(0.18 + i * 0.15);
      const s = i % 2 ? 1 : -1;
      fur(h, {
        from: add(p, [s * 0.05 * T, 0, -0.03 * T]),
        to: add(p, [s * 0.17 * T, 0.24 * T, -0.12 * T]),
        out: [s, 0, -0.7],
        w: 0.09 * T,
        paint: ground,
        tip: tone(c.main, c.light, 0.3),
      });
    }
  return h.build();
}

/** The legs, on the joints they have. */
export function canineLimbs(
  fr: CanineFrame,
  level: AnimalLevel,
  legs: QuadLegs,
  m: { joint: number; shank: number; footR: number },
): QuadLimbs {
  const { br, breed, coat } = fr;
  const { H } = br;
  const near = level === 'near';
  const c = coatOf(fr);
  const sock = breed === 1 || breed === 3 || (breed === 2 && coat === 0) ? 0.95 : breed === WOLF ? 0.62 : 0;
  const L = legs[0].lower;
  const edge = blots(breed + 41, 9 / L);
  // The sock's top, up the lower leg from the sole: most of it for the white-legged, half for the wolf.
  const marks: Mark[] =
    sock && near ? [{ at: (p) => sock * 0.82 * L - (p[1] + L) + 0.07 * L * edge(p), paint: c.light }] : [];
  const limbs = paintedLimbs(level, legs, {
    top: 0.075 * H,
    joint: m.joint,
    shank: m.shank,
    foot: 'paw',
    footR: m.footR,
    upper: c.main,
    lower: near || !sock ? c.main : breed === WOLF ? tone(c.main, c.light, 0.5) : c.light,
    hoof: sock ? c.light : c.main,
    marks,
    dress:
      breed === 0
        ? (h) => {
            for (const s of [-1, 1])
              fur(h, {
                from: [s * m.shank * 0.6, -L * 0.1, -m.shank * 0.6],
                to: [s * m.shank * 1.5, -L * 0.62, -m.shank * 1.7],
                out: [s, 0, -0.8],
                w: m.shank * 0.95,
                paint: c.main,
                tip: c.under,
              });
          }
        : undefined,
  });
  const pale =
    breed === 1
      ? c.light
      : breed === 2
        ? tone(c.main, c.light, coat === 0 ? 1 : 0.4)
        : tone(c.main, c.light, 0.45);
  if (near && br.feather) {
    // The fringe behind the forearm: its own geometry added to the upper's.
    const h = new Hide(H * 1.3, legs[0].pivot[1]);
    h.take(limbs.upperFore);
    for (let i = 0; i < 3; i++)
      fur(h, {
        from: [0, (-0.02 - i * 0.075) * H, -0.045 * H],
        to: [0, (-0.14 - i * 0.08) * H, -0.1 * H],
        out: [i % 2 ? 1 : -1, 0, -0.3],
        w: 0.032 * H,
        paint: pale,
        both: true,
      });
    limbs.upperFore = h.build();
  }
  if (near) {
    // The haunch: broad from the hip, the stifle forward, narrowing back to the hock.
    const U = legs[2].upper;
    const j = m.joint;
    const h = new Hide(H * 1.3, legs[2].pivot[1]);
    h.skin({
      rings: [
        { p: [0, 0.15 * H, -0.03 * H], rx: 0, ry: 0 },
        { p: [0, 0.07 * H, -0.015 * H], rx: 0.066 * H, ry: 0.13 * H },
        { p: [0, -0.08 * H, 0.02 * H], rx: 0.07 * H, ry: 0.13 * H },
        { p: [0, -0.21 * H, 0.055 * H], rx: 0.054 * H, ry: 0.078 * H },
        { p: [0, -0.31 * H, 0.035 * H], rx: 0.043 * H, ry: 0.05 * H },
        { p: [0, -U, 0], rx: j, ry: j * 1.05 },
        { p: [0, -U - j * 0.9, 0], rx: 0, ry: 0 },
      ],
      seg: 7,
      up: [0, 0, 1],
      paint: c.main,
    });
    if (br.feather || br.wire)
      for (let i = 0; i < 3; i++)
        fur(h, {
          from: [0, (0.02 - i * 0.09) * H, (-0.11 + i * 0.03) * H],
          to: [0, (-0.16 - i * 0.085) * H, (-0.19 + i * 0.035) * H],
          out: [i % 2 ? 1 : -1, 0, -0.5],
          w: 0.05 * H,
          paint: br.wire ? c.main : pale,
          tip: br.wire ? c.under : tone(pale, c.dark, 0.14),
          both: true,
        });
    limbs.upperHind = h.build();
  }
  return limbs;
}
