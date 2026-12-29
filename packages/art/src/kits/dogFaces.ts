// The necks, the heads and the ears of the village's dogs and of the wolf (kits/dogs.ts has their measures, kits/dogCoat.ts
// their coats): a skull, a stop and a muzzle in one form, the bone over the eye raised out of it, an eye with a lid
// that makes it kind, a nose square at the front, a mouth that turns up at its corner, and the hair each breed wears
// round its face. A face's own markings are read in its own measures (head lengths: along, up, out).
import type { BufferGeometry } from 'three';
import type { V3 } from '../geometry';
import type { Steps } from '../making';
import type { AnimalLevel } from './animals';
import { add, blots, bump, norm, step, sub, tone, type Mark, type Paint } from './coat';
import { COLLIE, coatOf, HOUND, SPANIEL, strew, TERRIER, WOLF, type Coat } from './dogCoat';
import type { CanineFrame } from './dogs';
import { chance, onForm, painted, Pelt, through, washed, type Place, type Section } from './pelt';

const NOSE = 0x2a211d;
const MOUTH = 0x3a2a24;
const LEATHER = 0x8a4a2c;
const BRASS = 0xd9a93f;
const TONGUE = 0xc9807a;
const PINK = 0xb98a7c;
const TAU = Math.PI * 2;

/** A point of the head from its own measures: along it from the occiput, up, and to the side (head lengths). */
export const headPoint = (fr: CanineFrame, s: number, up: number, x = 0): V3 => {
  const { o, f, u, hl } = fr;
  return [x * hl, o[1] + (f[1] * s + u[1] * up) * hl, o[2] + (f[2] * s + u[2] * up) * hl];
};

/** The head's rows as sections in the body's frame (tiles). */
const faceForm = (fr: CanineFrame): Section[] =>
  fr.br.face.map(([s, top, low, mid, w, square]) => {
    const p = headPoint(fr, s, mid);
    return { y: p[1], z: p[2], w: w * fr.hl, up: (top - mid) * fr.hl, down: (mid - low) * fr.hl, square };
  });

/** The neck and the head, with whatever hair a breed wears round its face (and its ears, at the far make). */
export function* canineHead(fr: CanineFrame, level: AnimalLevel, withEars: boolean): Steps<BufferGeometry> {
  const { br, breed, hl } = fr;
  const near = level === 'near';
  const c = coatOf(fr);
  const h = new Pelt(br.H * 1.3);
  yield* neck(h, fr, c, near);
  const face = (p: V3): V3 => {
    const q = sub(p, fr.o);
    return [
      (q[1] * fr.f[1] + q[2] * fr.f[2]) / hl,
      (q[1] * fr.u[1] + q[2] * fr.u[2]) / hl,
      Math.abs(q[0]) / hl,
    ];
  };
  h.wear(breed === TERRIER ? 'fur' : 'hide');
  yield;
  yield* h.forming(faceForm(fr), {
    // (Far off, cut only where its line turns: the occiput, the crown, the brow, the stop, the bridge, the lip.)
    rings: near ? 12 : [0, 1.7, 3.2, 4.9, br.face.length - 1],
    seg: near ? 14 : 7,
    ends: [0.05 * hl, 0.045 * hl],
    bands: near ? 2 : 1,
    plumb: fr.u,
    paint: c.main,
    marks: faceMarks(fr, c, face).slice(0, near ? 3 : 2),
    warp: near ? (p) => brow(fr, p, face(p)) : undefined,
  });
  yield;
  yield* muzzle(h, fr, near);
  yield;
  eyes(h, fr, near, c);
  yield;
  if (near) yield* whiskers(h, fr, c);
  yield;
  if (withEars) yield* ears(h, fr, near);
  yield;
  return blunt(h.build(), fr);
}

/**
 * A dog's muzzle, for a dog no bigger than a hand: drawn in toward the stop, and a little deeper and broader for it. (At
 * its length in life a long face is a wedge from a few steps off, and more an anteater's than a sheepdog's.) By breed, how
 * much of its length it keeps past the stop.
 */
const BLUNT = { from: 0.45, keeps: [0.94, 0.8, 0.8, 0.86, 1], fuller: 0.08 } as const;
function blunt(g: BufferGeometry, fr: CanineFrame): BufferGeometry {
  const keeps = BLUNT.keeps[fr.breed] ?? 1;
  if (keeps === 1) return g;
  const { o, f, u, hl } = fr;
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  for (let i = 0; i < pos.count; i++) {
    const [y, z] = [pos.getY(i) - o[1], pos.getZ(i) - o[2]];
    const s = (y * f[1] + z * f[2]) / hl;
    const up = (y * u[1] + z * u[2]) / hl;
    // (Not the ruff, which hangs under it.)
    if (s <= BLUNT.from || up < -0.42) continue;
    const t = step(BLUNT.from, BLUNT.from + 0.22, s) * BLUNT.fuller;
    const along = (s - BLUNT.from) * (keeps - 1) * hl;
    const lift = (up + 0.03) * t * hl;
    pos.setXYZ(
      i,
      pos.getX(i) * (1 + t),
      pos.getY(i) + f[1] * along + u[1] * lift,
      pos.getZ(i) + f[2] * along + u[2] * lift,
    );
    // (What is drawn in along a line leans that much more along it.)
    const [nx, ny, nz] = [nor.getX(i), nor.getY(i), nor.getZ(i)];
    const more = (ny * f[1] + nz * f[2]) * (1 / keeps - 1);
    const n = norm([nx, ny + f[1] * more, nz + f[2] * more]);
    nor.setXYZ(i, n[0], n[1], n[2]);
  }
  return g;
}

/** The neck from inside the chest to the skull, and on it a collar, or a ruff of long hair. */
function* neck(h: Pelt, fr: CanineFrame, c: Coat, near: boolean): Steps<void> {
  const { br, breed, coat, neckBase, neckTop, hl } = fr;
  const { H } = br;
  const run = norm(sub(neckTop, neckBase));
  const len = Math.hypot(neckTop[1] - neckBase[1], neckTop[2] - neckBase[2]);
  /** Out from the neck on its crest's side. */
  const crest: V3 = [0, run[2], -run[1]];
  const along = (p: V3): number => ((p[1] - neckBase[1]) * run[1] + (p[2] - neckBase[2]) * run[2]) / len;
  const under = (p: V3): number => -((p[1] - neckBase[1]) * crest[1] + (p[2] - neckBase[2]) * crest[2]) / H;
  const edge = blots(breed * 3 + 5, 1.5 / hl);
  const paint: Paint = breed === COLLIE ? c.light : c.main;
  const marks: Mark[] = [];
  if (breed === TERRIER)
    marks.push(
      { at: (p) => under(p) - 0.06 + 0.025 * edge(p), paint: c.light },
      { at: (p) => -under(p) - 0.045 + 0.02 * edge(p), paint: c.dark },
    );
  // (A collie's white collar gives way to black behind the ears.)
  if (breed === COLLIE)
    marks.push({ at: (p) => along(p) - 0.8 - 0.05 * edge(p) - 0.9 * under(p), paint: c.main });
  if (breed === SPANIEL && coat === 0)
    marks.push({ at: (p) => 0.6 + 0.08 * edge(p) - along(p) + 0.7 * under(p), paint: c.light });
  if (breed === HOUND) {
    marks.push({
      at: (p) => under(p) - (near ? 0.05 : 0.1) + 0.02 * edge(p) - 0.08 * step(0.45, 1, along(p)),
      paint: c.light,
    });
    if (coat === 1)
      marks.push({ at: (p) => -under(p) - 0.04 - 0.05 * along(p) + 0.015 * edge(p), paint: c.dark });
  }
  if (breed === WOLF)
    marks.push(
      // (Its throat only, from cheek to cheek: the side of its neck is the gray of the shoulder it lies on.)
      { at: (p) => under(p) - 0.13 + 0.13 * step(0.35, 1, along(p)) + 0.02 * edge(p), paint: c.light },
      { at: (p) => -under(p) - 0.07 + 0.02 * edge(p), paint: c.dark },
    );
  const form: Section[] = br.collar.map(([k, w, up, down]) => {
    const p = add(neckBase, run, k * len);
    return { y: p[1], z: p[2], w: w * H, up: up * H, down: down * H };
  });
  h.wear(breed === HOUND ? 'hair' : 'fur');
  const worn = near ? { ground: paint, marks } : washed({ ground: paint, marks });
  yield* h.forming(form, {
    rings: near ? 7 : 3,
    seg: near ? 14 : 7,
    ends: [0, 0.03 * H],
    bands: 1,
    paint: worn.ground,
    marks: worn.marks,
  });
  if (near && (breed === TERRIER || breed === HOUND)) {
    // A leather collar with a brass tag, where the neck is narrow.
    const at = 2;
    const band = through(form, [at - 0.17, at - 0.15, at + 0.15, at + 0.17]).map((s, i) => {
      const k = i === 1 || i === 2 ? 1.07 : 0.95;
      return { ...s, w: s.w * k, up: s.up * k, down: s.down * k };
    });
    h.wear('warm');
    h.form(band, { rings: [0, 1, 2, 3], seg: 14, paint: LEATHER });
    const s = through(form, [at - 0.05])[0]!;
    const tag = add([0, s.y, s.z], crest, -s.down * 1.07);
    h.spot(add(tag, [0, -0.03 * H, 0.012 * H]), norm([0, -0.2, 1]), 0.034 * H, 0.01 * H, 8, BRASS);
  }
  if (!near || (breed !== COLLIE && breed !== WOLF)) return;
  // The ruff: rows of long hair round it, each over the roots of the next, down over the shoulders and the breast.
  const own = painted({ ground: paint, marks });
  const last = form.length - 1;
  const rows: readonly (readonly [number, number, number])[] =
    breed === COLLIE
      ? [
          [0.3, 10, 0.17],
          [0.62, 9, 0.15],
        ]
      : [
          [0.04, 13, 0.17],
          [0.34, 11, 0.16],
          [0.64, 9, 0.14],
        ];
  rows.forEach(([at, n, long], k) => {
    h.locks(
      strew(n, 6 * k + 1, (u, slip): Place => {
        const a = (u + 0.13 * k) * TAU;
        const low = 0.5 - 0.5 * Math.cos(a);
        const q = onForm(form, (at + 0.05 * slip) * last, a);
        // Down the neck, and at the throat straight down.
        return { ...q, way: norm([-q.way[0], -q.way[1] - 0.7 * low, -q.way[2] * (1 - 0.35 * low)]) };
      }),
      {
        long: long * H,
        w: 0.05 * H,
        lift: 0.014 * H,
        paint: own,
        // (A wolf's melt into the gray they lie on.)
        tip: breed === WOLF ? (q) => tone(q, c.main, 0.55) : undefined,
        salt: 51 + 6 * k,
      },
    );
  });
}

/** The brow bone over each eye, and the hollow under it. */
function brow(fr: CanineFrame, p: V3, [s, up, x]: V3): V3 {
  const [es, eu, ex] = fr.br.eye;
  const { hl } = fr;
  const over = bump(s, es + 0.02, 0.1) * bump(up, eu + 0.055, 0.075) * bump(x, ex * 0.8, 0.11);
  const under = bump(s, es + 0.03, 0.1) * bump(up, eu - 0.04, 0.07) * step(ex * 0.35, ex * 0.8, x);
  return add(add(p, fr.u, 0.018 * hl * over), [Math.sign(p[0]), 0, 0], (0.012 * over - 0.014 * under) * hl);
}

/** The markings of each face: a blaze, a pale muzzle, a mask. */
function faceMarks(fr: CanineFrame, c: Coat, face: (p: V3) => V3): Mark[] {
  const { breed, coat, hl } = fr;
  const { light } = c;
  const edge = blots(breed * 3 + 5, 1.5 / hl);
  const blaze = (narrow: number, wide: number): Mark => ({
    at: (p) => {
      const [s, up, x] = face(p);
      const w = narrow + wide * step(0.46, 0.74, s) + 0.012 * edge(p);
      return Math.min(w - x, s - 0.06, up + 0.04) * 4;
    },
    paint: light,
  });
  /** The muzzle, its edge running back from the bridge down to the lip. */
  const snout = (from: number, lean: number): Mark => ({
    at: (p) => {
      const [s, up] = face(p);
      return (s - from + lean * (up + 0.1) + 0.025 * edge(p)) * 4;
    },
    paint: light,
  });
  const chin: Mark = {
    at: (p) => {
      const [s, up] = face(p);
      return -0.07 - 0.05 * step(0.5, 0.2, s) + 0.018 * edge(p) - up;
    },
    paint: light,
  };
  switch (breed) {
    case TERRIER:
      return [snout(0.54, -0.3)];
    case COLLIE:
      return [blaze(0.028, 0.09), snout(0.72, 0.5), chin];
    case SPANIEL:
      return coat === 0
        ? [blaze(0.03, 0.12), snout(0.6, 0.3)]
        : [
            { ...chin, paint: tone(c.main, light, 0.45) },
            { ...snout(0.74, -0.9), paint: tone(c.main, light, 0.35) },
          ];
    case HOUND:
      return [blaze(0.022, 0.12), snout(0.66, 0.4)];
    default:
      return [
        chin,
        {
          // The wolf's pale cheek, up behind the eye, and the pale sides of its muzzle.
          at: (p) => {
            const [s, up, x] = face(p);
            const cheek = Math.min(0.56 - s, s - 0.05, 0.06 - 0.05 * step(0.3, 0.42, s) - up, x - 0.1) * 4;
            const side = Math.min(s - 0.5, 0.035 - up, 0.95 - s) * 4;
            return Math.max(cheek, side) + 0.06 * edge(p);
          },
          paint: light,
        },
        {
          // Its forehead grizzled, the dark run down the bridge of its nose.
          at: (p) => {
            const [s, up, x] = face(p);
            return (
              Math.max(Math.min(up - 0.14, 0.4 - s), Math.min(up - 0.055, 0.045 - x)) * 4 + 0.03 * edge(p)
            );
          },
          paint: tone(c.main, c.dark, 0.5),
        },
      ];
  }
}

/** The nose leather, square at the front, and the mouth's line with its corner turned up. */
function* muzzle(h: Pelt, fr: CanineFrame, near: boolean): Steps<void> {
  const { br, breed, hl } = fr;
  const P = (s: number, up: number, x = 0): V3 => headPoint(fr, s, up, x);
  const [s1, top, low, , w] = br.face[br.face.length - 1]!;
  h.wear('warm');
  if (!near) {
    h.ball(P(s1 + 0.022, top - 0.026), [w * 0.6 * hl, 0.036 * hl, 0.036 * hl], 5, 2, NOSE);
    return;
  }
  const k = Math.max(0.9, w / 0.07) * hl;
  yield* h.forming(
    (
      [
        [-0.028, 0.032, 0.016, 0.03],
        [0.006, 0.043, 0.022, 0.036],
        [0.026, 0.035, 0.014, 0.034],
      ] as const
    ).map(([s, half, up, down]) => {
      const p = P(s1 + 0.02 + s, top - 0.018);
      return { y: p[1], z: p[2], w: half * k, up: up * k, down: down * k, square: 0.6 };
    }),
    { rings: [0, 1, 2], seg: 8, ends: [0.01 * hl, 0.013 * hl], bands: 1, plumb: fr.u, paint: NOSE },
  );
  for (const s of [-1, 1]) {
    h.dab(P(s1 + 0.052, top - 0.03, s * 0.02), norm([s * 0.5, 0.1, 1]), 0.0095 * hl, 5, 0x0e0a09);
    h.dab(P(s1 + 0.036, top - 0.001, s * 0.012), norm([s * 0.2, 0.9, 0.5]), 0.0085 * hl, 4, 0x857670, 1.5);
  }
  // The mouth: from under the nose, back along the lip where the muzzle turns under, up at its corner (a terrier's is lost in its beard).
  const form = faceForm(fr);
  const tip = form.length - 1;
  for (const s of breed === TERRIER ? [] : [-1, 1]) {
    const line = [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1].map((q): Place => {
      const round = 2.12 + 0.12 * Math.sin(q * 5) - 0.32 * step(0.62, 1, q);
      return onForm(form, tip - 0.15 - (breed === WOLF ? 3.9 : 3.4) * q, s * round, 0.003 * hl, fr.u);
    });
    h.wisp(
      line.map((l) => l.p),
      0.008 * hl,
      line[3]!.n,
      MOUTH,
      MOUTH,
      false,
      [0.5, 0.8, 1, 1, 0.9, 0.7],
    );
  }
  h.stroke(P(s1 + 0.045, top - 0.055), P(s1 + 0.025, low * 0.66), [0, -0.1, 1], 0.012 * hl, 0, MOUTH);
  if (breed === COLLIE || breed === SPANIEL)
    h.spot(P(s1 - 0.05, low + 0.012), norm([0, -0.9, 0.5]), 0.034 * hl, 0.012 * hl, 6, TONGUE, 1.1);
}

/** The eyes under their brows: a dog's round, dark and brown; a wolf's narrow and amber. */
function eyes(h: Pelt, fr: CanineFrame, near: boolean, c: Coat): void {
  const { br, breed, hl } = fr;
  const [s0, up, x, size, ahead] = br.eye;
  const wolf = breed === WOLF;
  const r = wolf ? size : size * 1.18;
  // On a black face an eye needs an edge, or there is none.
  const black = [16, 8, 0].every((k) => ((c.main >> k) & 255) < 0x48);
  const rim = black ? tone(c.main, c.light, 0.34) : 0x15100e;
  h.wear('warm');
  for (const s of [-1, 1]) {
    const out = norm([s * (1 - ahead * 0.72), 0.12, ahead]);
    const at = headPoint(fr, s0, up, s * x);
    if (!near) {
      if (black) h.spot(add(at, out, 0.006 * hl), out, r * 1.7 * hl, 0.004 * hl, 5, rim, 1.15);
      h.spot(add(at, out, 0.01 * hl), out, r * 1.12 * hl, 0.006 * hl, 5, wolf ? 0x6b4c1e : 0x140f0d, 1.15);
      continue;
    }
    const R = r * hl;
    // (Its outer corner a little up.)
    const lean = s * 0.22;
    h.spot(add(at, out, -0.004 * hl), out, R * (black ? 1.34 : 1.22), R * 0.34, 9, rim, 1.24, lean);
    h.spot(add(at, out, R * 0.12), out, R * 0.96, R * 0.34, 9, wolf ? 0xc9962f : 0x4a2a18, 1.1, lean);
    h.spot(add(at, out, R * 0.36), out, R * (wolf ? 0.42 : 0.68), R * 0.13, 8, 0x0b0807);
    h.spot(
      add(add(add(at, out, R * 0.5), fr.u, R * 0.34), fr.f, R * 0.26),
      out,
      R * 0.23,
      R * 0.06,
      5,
      0xfdfaf2,
    );
    // The upper lid, laid over the top of it and down at the back: what makes it kind.
    const lid = breed === COLLIE ? tone(c.dark, c.light, 0.1) : tone(c.main, c.dark, 0.45);
    const on = (f: number, u: number, off: number): V3 =>
      add(add(add(at, fr.f, R * f), fr.u, R * u), out, R * off);
    const k = wolf ? 0.72 : 1;
    h.wisp(
      [on(-1.6, 0.05, 0), on(-0.7, 0.72 * k, 0.32), on(0.35, 0.8 * k, 0.4), on(1.4, 0.1, 0.05)],
      R * 0.36,
      out,
      lid,
    );
  }
}

/** The hair of a face: a terrier's brows and beard, a collie's and a wolf's cheeks, a spaniel's topknot and freckles, the skin under a hound's jaw. */
function* whiskers(h: Pelt, fr: CanineFrame, c: Coat): Steps<void> {
  const { breed, coat, hl, br } = fr;
  const P = (s: number, up: number, x = 0): V3 => headPoint(fr, s, up, x);
  /** Which way hair lies on the head: along it, up, and out (head lengths). */
  const D = (s: number, up: number, x: number): V3 =>
    norm([x, fr.f[1] * s + fr.u[1] * up, fr.f[2] * s + fr.u[2] * up]);
  const eu = br.eye[1];
  h.wear('fur');
  if (breed === TERRIER) {
    const pale = tone(c.main, c.light, 0.45);
    for (const s of [-1, 1]) {
      // Brows that hang over the eyes.
      h.locks(
        [0.05, 0.09, 0.13].map((x) => ({
          p: P(0.36 - 0.3 * (x - 0.05), eu + 0.075, s * x),
          n: D(0.3, 1, s * 0.4),
          way: D(0.85, -0.35, s * 0.25),
        })),
        {
          long: 0.18 * hl,
          w: 0.038 * hl,
          lift: 0.03 * hl,
          paint: pale,
          tip: () => c.light,
          both: true,
          salt: 3 + s,
        },
      );
      // The beard: the muzzle is square with it, and only its edge is hair.
      for (const [up, x, long, n, k] of [
        [-0.07, 0.146, 0.2, 5, 1],
        [-0.18, 0.12, 0.15, 5, 2],
      ] as const)
        h.locks(
          strew(n, 5 * k + s, (u) => {
            const at = 0.82 - 0.36 * u;
            return {
              p: P(at, up, s * x * (at > 0.76 ? 0.84 : 1)),
              n: D(0.1, 0.15, s),
              way: D(-0.3, -1, s * 0.06),
            };
          }),
          { long: long * hl, w: 0.045 * hl, lift: 0.012 * hl, paint: c.light, both: k > 1, salt: 9 * k + s },
        );
      h.locks(
        strew(4, 23 + s, (u) => ({
          p: P(0.34 - 0.2 * u, -0.13 + 0.15 * u, s * 0.155),
          n: D(0, -0.2, s),
          way: D(-0.7, -0.6, s * 0.1),
        })),
        { long: 0.16 * hl, w: 0.042 * hl, lift: 0.018 * hl, paint: c.main, both: true, salt: 27 + s },
      );
    }
    h.locks(
      strew(4, 29, (u) => ({
        p: P(0.825, -0.1, 0.18 * (u - 0.5)),
        n: D(1, 0.1, u - 0.5),
        way: D(-0.05, -1, 0),
      })),
      { long: 0.15 * hl, w: 0.042 * hl, lift: 0.01 * hl, paint: c.light, both: true, salt: 33 },
    );
    return;
  }
  if (breed === COLLIE || breed === WOLF) {
    const own = breed === COLLIE ? c.main : c.light;
    for (const s of [-1, 1])
      h.locks(
        strew(5, 3 + s, (u, slip) => ({
          p: P(0.24 + 0.05 * slip, 0.09 - 0.22 * u, s * (0.185 - 0.05 * u * u)),
          n: D(0, -0.4 * u, s),
          way: D(-1, -0.25 - 0.4 * u, s * 0.22),
        })),
        { long: 0.22 * hl, w: 0.045 * hl, lift: 0.014 * hl, paint: own, both: true, salt: 61 + s },
      );
    return;
  }
  if (breed === SPANIEL) {
    if (coat === 0) {
      h.wear('warm');
      for (let i = 0; i < 8; i++) {
        const s = i % 2 ? 1 : -1;
        const at = 0.64 + 0.26 * chance(i, 3);
        const r = (0.006 + 0.005 * chance(i, 7)) * hl;
        h.dab(P(at, -0.03 + 0.05 * (chance(i, 5) - 0.5), s * 0.11), [s, 0.1, 0.05], r, 5, c.main);
      }
      h.wear('fur');
    }
    // A topknot, laid back over the crown.
    h.locks(
      strew(3, 8, (u) => ({
        p: P(0.31, 0.235 - 0.12 * (u - 0.5) ** 2, 0.16 * (u - 0.5)),
        n: D(0, 1, u - 0.5),
        way: D(-1, 0.05, (u - 0.5) * 0.6),
      })),
      { long: 0.24 * hl, w: 0.042 * hl, lift: 0.016 * hl, paint: c.main, salt: 71 },
    );
    return;
  }
  // The loose skin under a hound's jaw.
  h.wear('hair');
  yield* h.forming(
    (
      [
        [0.6, -0.13, 0.018, 0.02],
        [0.36, -0.17, 0.034, 0.05],
        [0.1, -0.2, 0.036, 0.075],
        [-0.14, -0.27, 0.02, 0.05],
      ] as const
    ).map(([s, up, w, d]) => {
      const p = P(s, up);
      return { y: p[1], z: p[2], w: w * hl, up: d * hl, down: d * hl };
    }),
    { rings: 5, seg: 7, ends: [0.04 * hl, 0.05 * hl], bands: 1, paint: c.light },
  );
}

/** How deep an ear that stands is, along it: a cup at its root, broad from wherever one looks, and flat at its tip. It opens ahead and a little to its own side. */
const CUP = [1.25, 1.05, 0.7, 0.35, 0.15] as const;

/** The ears, in the head's frame: tipped, a button, hanging in waves, hanging and thin, or a wolf's. */
function* ears(h: Pelt, fr: CanineFrame, near: boolean): Steps<void> {
  const { br, breed, coat, hl } = fr;
  const c = coatOf(fr);
  const P = (s: number, up: number, x = 0): V3 => headPoint(fr, s, up, x);
  const k = (list: readonly number[]): number[] => list.map((v) => v * hl);
  for (const s of [-1, 1]) {
    yield;
    const line = (list: readonly (readonly [number, number, number])[]): V3[] =>
      list.map(([a, b, d]) => P(a, b, s * d));
    h.wear(breed === HOUND ? 'hair' : 'fur');
    if (br.ears === 'wolf') {
      const base = P(0.14, 0.13)[1];
      h.leaf({
        line: line([
          [0.1, 0.09, 0.118],
          [0.085, 0.215, 0.135],
          [0.085, 0.345, 0.147],
          [0.105, 0.465, 0.145],
        ]),
        wide: k([0.098, 0.1, 0.068, 0.005]),
        // (The outer corner of its root is lower, down the side of the skull.)
        side: [norm([s * 0.72, -0.5, -0.42]), norm([s * 0.85, 0.05, -0.5])],
        out: [norm([-s * 0.45, 0.12, -0.85]), norm([-s * 0.5, 0.15, -0.85])],
        cup: CUP,
        thick: 0.022 * hl,
        cuts: near ? [4, 6] : [2, 2],
        outer: near
          ? (p) => tone(c.main, c.dark, step(0.4, 0.95, (p[1] - base) / (0.38 * hl)) * 0.8)
          : c.main,
        inner: tone(c.light, PINK, 0.3),
      });
      if (near)
        h.locks(
          [0.1, 0.135].map((x) => ({
            p: P(0.2, 0.15, s * x),
            n: [s * 0.4, 0.2, 0.9] as V3,
            way: norm([s * 0.15, 1, -0.2]),
          })),
          { long: 0.2 * hl, w: 0.024 * hl, paint: c.light, both: true, salt: 77 + s },
        );
      continue;
    }
    if (br.ears === 'semi') {
      // It stands to a fold, and the tip tumbles forward over it.
      h.leaf({
        line: line([
          [0.1, 0.08, 0.122],
          [0.085, 0.21, 0.145],
          [0.095, 0.32, 0.162],
          [0.16, 0.365, 0.172],
          [0.235, 0.29, 0.18],
        ]),
        wide: k([0.1, 0.108, 0.094, 0.074, 0.006]),
        side: [norm([s * 0.72, -0.5, -0.42]), norm([s * 0.95, 0.05, -0.3])],
        out: [norm([-s * 0.45, 0.12, -0.85]), norm([s * 0.2, 0.75, 0.6])],
        cup: CUP,
        thick: 0.016 * hl,
        cuts: near ? [4, 7] : [2, 3],
        outer: c.main,
        inner: tone(PINK, c.main, 0.45),
      });
      if (near)
        h.locks(
          [0.1, 0.14].map((x) => ({
            p: P(0.18, 0.2, s * x),
            n: [s * 0.4, 0.2, 0.9] as V3,
            way: norm([s * 0.25, 1, -0.1]),
          })),
          { long: 0.12 * hl, w: 0.02 * hl, paint: tone(c.main, c.light, 0.2), both: true, salt: 79 + s },
        );
      continue;
    }
    if (br.ears === 'button') {
      // It folds at once, a little over the skull, and hangs beside it in a V to the eye's corner.
      h.leaf({
        line: line([
          [0.17, 0.12, 0.12],
          [0.165, 0.205, 0.145],
          [0.2, 0.238, 0.175],
          [0.255, 0.155, 0.21],
          [0.32, 0.0, 0.2],
        ]),
        wide: k([0.09, 0.112, 0.118, 0.09, 0.008]),
        side: [norm([-s * 0.45, 0, 0.9]), norm([-s * 0.1, 0.15, 1])],
        out: [norm([-s * 0.8, 0.45, -0.4]), norm([s, 0.3, 0.1])],
        cup: [0.7, 0.3, 0.12, 0.1],
        thick: 0.018 * hl,
        cuts: near ? [4, 8] : [2, 3],
        outer: c.dark,
        inner: tone(c.dark, PINK, 0.35),
      });
      continue;
    }
    const hound = br.ears === 'hound';
    h.leaf({
      line: line(
        hound
          ? [
              [0.17, 0.1, 0.13],
              [0.185, 0.06, 0.185],
              [0.215, -0.13, 0.215],
              [0.25, -0.34, 0.21],
              [0.29, -0.52, 0.185],
            ]
          : [
              [0.22, 0.11, 0.15],
              [0.215, 0.07, 0.2],
              [0.215, -0.13, 0.225],
              [0.225, -0.34, 0.222],
              [0.25, -0.5, 0.2],
            ],
      ),
      // (A spaniel's edges run in waves.)
      wide: k(
        hound
          ? [0.06, 0.095, 0.125, 0.116, 0.034]
          : [0.065, 0.105, 0.112, 0.138, 0.116, 0.146, 0.118, 0.12, 0.05],
      ),
      side: norm([0, 0.12, 1]),
      out: [norm([s * 0.6, 0.8, 0]), norm([s, 0.05, hound ? 0.12 : 0])],
      cup: hound ? 0.16 : 0.1,
      thick: (hound ? 0.012 : 0.024) * hl,
      cuts: near ? [4, hound ? 7 : 11] : [2, 3],
      // (A hound's is a shade darker than the neck it hangs against, or from the side it has none; so is a golden spaniel's.)
      outer: hound ? tone(c.main, c.dark, 0.34) : coat === 1 ? tone(c.main, c.dark, 0.4) : c.main,
      inner: tone(c.main, c.dark, 0.5),
    });
    if (!near || hound) continue;
    // Its long hair hangs past its end.
    h.locks(
      strew(5, 40 + s, (u, slip) => ({
        p: P(0.12 + 0.24 * u, -0.4 - 0.05 * Math.sin(Math.PI * u) + 0.04 * slip, s * 0.214),
        n: norm([s, 0.05, 0]),
        way: norm([-s * 0.05, -1, 0.3 * (u - 0.5)]),
      })),
      {
        long: 0.2 * hl,
        w: 0.042 * hl,
        lift: 0.006 * hl,
        curl: 0.7,
        paint: c.main,
        tip: (q) => tone(q, c.light, coat === 1 ? 0.2 : 0.03),
        both: true,
        salt: 83 + s,
      },
    );
  }
}

export function* canineEars(fr: CanineFrame): Steps<BufferGeometry> {
  const h = new Pelt(fr.br.H * 1.3);
  yield* ears(h, fr, true);
  return h.build();
}
