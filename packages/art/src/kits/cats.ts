// The yard cat, and the cats that lie along a warm wall, on the brushes of kits/pelt.ts. Three ways a cat keeps a yard,
// by the seed: sitting up with its tail round its feet, loafed with its paws tucked under, or curled nose to
// tail. Four coats: a ginger tabby, a gray tabby, a black with a white bib and mittens, and a cream with a darker mask.
// Facing +z, on y 0, tiles. The dressing layer draws its pieces still and in one (`catNear`); the pets layer has the cat
// in two (`catArt`), so that it can turn its head and flick the end of its tail (flex.ts), and in its fur.
import { Uint8BufferAttribute, type BufferGeometry } from 'three';
import type { V3 } from '../geometry';
import { Makings, type Making, type Steps } from '../making';
import { neckRows } from './birdForm';
import { add, blots, norm, step, tone, type Mark, type Ring } from './coat';
import { join } from './dogs';
import { Pelt, through, type Section } from './pelt';
import { WARM_SURFACE } from '../surface';

export type CatPose = 'sit' | 'loaf' | 'curl';

interface CatCoat {
  fur: number;
  light: number;
  /** The stripes of a tabby, the mask of the cream. */
  dark: number;
  tabby: boolean;
  /** A white bib, belly and mittens. */
  bib: boolean;
  iris: number;
}

/** The coats: the fur, its light (the bib, the belly, the muzzle), its dark. */
const CAT_COATS: readonly CatCoat[] = [
  { fur: 0xd08a45, light: 0xf5e6c8, dark: 0x9a5426, tabby: true, bib: true, iris: 0xb9c25a },
  { fur: 0x9a958c, light: 0xe6e0d4, dark: 0x57524c, tabby: true, bib: false, iris: 0xc9b04a },
  { fur: 0x33302f, light: 0xf2ecdf, dark: 0x201d1c, tabby: false, bib: true, iris: 0xb9c25a },
  { fur: 0xe9d9b6, light: 0xf8f1e0, dark: 0x9a7a58, tabby: false, bib: false, iris: 0x7fa6b8 },
];
const NOSE = 0xc98a86;
const LID = 0x2a2220;
const INNER = 0xd9a8a0;

/** The pose by the seed, as the yard's far make chooses it. */
export function catPose(seed: number): CatPose {
  return (['sit', 'loaf', 'curl'] as const)[Math.floor(Math.abs(seed) / 4) % 3]!;
}

/** The coat by the seed (0 to 3). */
export function catCoat(seed: number): number {
  return Math.abs(seed) % 4;
}

/** How large a cat's head is over the measures its face is written in. */
const HEAD = 1.17;
/** A cat's head, its middle at `at` and turned by `turn`. */
const face = (h: Pelt, c: CatCoat, at: V3, turn: number, nod: number, asleep: boolean): Steps<void> =>
  h.placing(HEAD, at, at, features(h, c, at, turn, nod, asleep));

/** The head from the back of the skull to the muzzle's end: how far along, the height of its middle, half its width and half its height. */
const SKULL: readonly (readonly [z: number, y: number, rx: number, ry: number])[] = [
  [-0.0215, 0.0008, 0, 0],
  [-0.015, 0.0014, 0.0168, 0.0154],
  [-0.004, 0.0024, 0.0238, 0.0205],
  [0.0055, 0.0024, 0.0236, 0.0192],
  [0.0125, 0.0012, 0.019, 0.016],
  [0.0188, -0.0014, 0.0128, 0.0118],
  [0.0236, -0.0046, 0.0084, 0.0074],
  [0.0258, -0.0056, 0, 0],
];
const skullAt = (z: number): readonly [y: number, rx: number, ry: number] => {
  let i = 1;
  while (i < SKULL.length - 1 && SKULL[i]![0] < z) i++;
  const [p, q] = [SKULL[i - 1]!, SKULL[i]!];
  const t = Math.min(1, Math.max(0, (z - p[0]) / (q[0] - p[0])));
  return [p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, p[3] + (q[3] - p[3]) * t];
};
/** How far forward the face is at a place on it: what is drawn on a face lies on its skin, or half of it is lost inside. */
const faceAt = (x: number, y: number): number => {
  let [back, front] = [-0.004, SKULL[SKULL.length - 1]![0]];
  for (let i = 0; i < 18; i++) {
    const z = (back + front) / 2;
    const [cy, rx, ry] = skullAt(z);
    if ((x / rx) ** 2 + ((y - cy) / ry) ** 2 < 1) back = z;
    else front = z;
  }
  return back;
};

/** A face: broad cheeks, a short muzzle, ears, whiskers, eyes open or shut. */
function* features(h: Pelt, c: CatCoat, at: V3, turn: number, nod: number, asleep: boolean): Steps<void> {
  const [s, k] = [Math.sin(turn), Math.cos(turn)];
  const [sn, cn] = [Math.sin(nod), Math.cos(nod)];
  // The head's own frame: x to its side, y up, z the way it looks.
  const dir = (x: number, y: number, z: number): V3 => {
    const [yy, zz] = [y * cn - z * sn, y * sn + z * cn];
    return [x * k + zz * s, yy, -x * s + zz * k];
  };
  const P = (x: number, y: number, z: number): V3 => add(at, dir(x, y, z));
  const read = (p: V3): V3 => {
    const d: V3 = [p[0] - at[0], p[1] - at[1], p[2] - at[2]];
    const [x, zz] = [d[0] * k - d[2] * s, d[0] * s + d[2] * k];
    return [x, d[1] * cn + zz * sn, -d[1] * sn + zz * cn];
  };
  /** A place on the front of the face a hair (`off`) over its skin, and the way out of it there. */
  const on = (x: number, y: number, off = 0.0004): { p: V3; n: V3 } => {
    const e = 0.0006;
    const n = norm([
      (faceAt(x - e, y) - faceAt(x + e, y)) / (2 * e),
      (faceAt(x, y - e) - faceAt(x, y + e)) / (2 * e),
      1,
    ]);
    return { p: P(x + n[0] * off, y + n[1] * off, faceAt(x, y) + n[2] * off), n: dir(...n) };
  };
  /** The same on the crown over a place along the head, and on a cheek. */
  const crown = (x: number, z: number): V3 => {
    const [cy, rx, ry] = skullAt(z);
    return P(x, cy + ry * Math.sqrt(1 - (x / rx) ** 2) + 0.0004, z);
  };
  const cheek = (side: number, y: number, z: number): V3 => {
    const [cy, rx, ry] = skullAt(z);
    return P(side * (rx * Math.sqrt(1 - ((y - cy) / ry) ** 2) + 0.0004), y, z);
  };
  const edge = blots(17, 120);
  const muzzle: Mark = {
    at: (p) => {
      const q = read(p);
      const w = 0.0125 - 0.55 * Math.max(0, q[1] + 0.001) - Math.abs(q[0]) + 0.0012 * edge(p);
      return c.bib ? Math.min(w, q[2] - 0.004) : Math.min(-0.003 - q[1] + 0.0012 * edge(p), q[2] - 0.006);
    },
    paint: c.light,
  };
  const mask: Mark = {
    at: (p) => {
      const q = read(p);
      return 0.0155 - Math.hypot(q[0], q[1] + 0.001) + 0.0014 * edge(p) - (q[2] > 0 ? 0 : 1);
    },
    paint: tone(c.fur, c.dark, 0.72),
  };
  h.wear('hide');
  h.skin({
    rings: SKULL.map(([z, y, rx, ry]): Ring => ({ p: P(0, y, z), rx, ry })),
    seg: 11,
    side: dir(1, 0, 0),
    up: dir(0, 1, 0),
    paint: c.fur,
    marks: c.fur === CAT_COATS[3]!.fur ? [mask] : [muzzle],
  });
  yield;
  h.wear('warm');
  const nose = on(0, -0.0002, 0.0002);
  h.spot(nose.p, nose.n, 0.0028, 0.001, 5, NOSE, 1.35, Math.PI / 10);
  for (const x of [-1, 1]) {
    // The mouth, from under the nose out to a corner that turns up.
    h.wisp(
      [on(x * 0.0001, -0.0052).p, on(x * 0.0026, -0.0074).p, on(x * 0.0056, -0.0066).p],
      0.0008,
      dir(x * 0.2, -0.3, 1),
      LID,
      LID,
      false,
      [0.7, 1, 0.8],
    );
    // Ears: set wide, their outer corners down on the cheeks, cupped, open ahead and a little to the side.
    h.wear('hide');
    h.leaf({
      line: [
        P(x * 0.0118, 0.0118, -0.0035),
        P(x * 0.0148, 0.0208, -0.0035),
        P(x * 0.0172, 0.0284, -0.0028),
        P(x * 0.0188, 0.0342, -0.0018),
      ],
      wide: [0.0086, 0.0087, 0.0053, 0.0006],
      side: [dir(x * 0.86, -0.36, -0.34), dir(x * 0.92, 0.1, -0.36)],
      out: dir(-x * 0.36, 0.1, -0.92),
      cup: [1, 0.8, 0.5, 0.2],
      thick: 0.0022,
      cuts: [2, 3],
      outer: c.fur === CAT_COATS[3]!.fur ? tone(c.fur, c.dark, 0.72) : c.fur,
      inner: tone(INNER, c.fur, 0.2),
    });
    h.wear('warm');
    // Whiskers would be a hair wide: two pale strokes read as them.
    for (const y of [-0.004, -0.0075])
      h.stroke(
        on(x * 0.0078, y).p,
        P(x * 0.027, y - 0.001 + (y > -0.005 ? 0.003 : -0.002), 0.012),
        dir(x * 0.3, 0.3, 1),
        0.0007,
        0.0015 * x,
        0xf4efe4,
      );
    if (asleep)
      // Shut, in a curve that hangs: content, not cross.
      h.wisp(
        [on(x * 0.0058, 0.0056).p, on(x * 0.0112, 0.0026).p, on(x * 0.0166, 0.0046).p],
        0.0011,
        on(x * 0.0112, 0.003).n,
        LID,
        LID,
        false,
        [0.5, 1, 0.8],
      );
    else {
      // Lined in dark, a ring of its coat's iris round a wide pupil, a glint: a narrow pupil stares, and a lid looks cross.
      // It looks ahead more than its cheek does.
      const e = on(x * 0.0108, 0.0044, 0);
      const out = norm(add(e.n, dir(0, 0, 1), 0.7));
      for (const [r, up, off, paint, wide, n] of [
        [0.0057, 0, -0.0002, tone(c.fur, LID, 0.75), 1.08, 8],
        [0.0049, 0, 0.0005, c.iris, 1.08, 8],
        [0.0042, 0, 0.0012, 0x14100e, 0.84, 8],
        [0.0013, 0.0016, 0.0019, 0xfdfaf2, 1, 5],
      ] as const)
        h.spot(add(add(e.p, out, off), dir(0, 1, 0), up), out, r, r * 0.22, n, paint, wide);
    }
  }
  h.wear('hide');
  if (!c.tabby) return;
  // The M on a tabby's forehead (to either side of a blaze) and the lines back from its eyes.
  const brow = c.bib ? 0.0088 : 0.0052;
  for (const x of c.bib ? [-1, 1] : [-1, 0, 1])
    h.wisp(
      [on(x * brow, 0.0112).p, crown(x * (brow + 0.0012), 0.009), crown(x * (brow + 0.003), -0.001)],
      0.0016,
      dir(x * 0.2, 0.8, 0.5),
      c.dark,
    );
  for (const x of [-1, 1])
    for (const y of [0.0014, -0.0062])
      h.wisp(
        [cheek(x, y, 0.0135), cheek(x, y - 0.0018, 0.005), cheek(x, y - 0.0032, -0.004)],
        0.0013,
        dir(x, 0, 0.3),
        c.dark,
      );
}

/** The places along a body where its skin is cut: `n` even ones, and two more to either side of each stripe; and which bands are stripes. */
function striped(last: number, n: number, at: readonly number[]): { rings: number[]; dark: Set<number> } {
  const w = (i: number): number => (i % 2 ? 0.075 : 0.11);
  const edges = at.flatMap((v, i) => [v - w(i), v + w(i)]);
  const base = Array.from({ length: n }, (_, i) => (last * i) / (n - 1)).filter((v) =>
    at.every((e) => Math.abs(e - v) > 0.19),
  );
  const rings = [...base, ...edges].sort((a, b) => a - b);
  const dark = new Set(at.map((v, i) => rings.indexOf(v - w(i))));
  return { rings, dark };
}

/** A tail along points on the ground, banded on a tabby, its tip dark (or white with the bib). */
function tail(h: Pelt, c: CatCoat, points: readonly V3[], r: number): void {
  const keys: Section[] = points.map((p, i) => {
    const k = r * (1 - 0.22 * (i / (points.length - 1)));
    return { x: p[0], y: p[1], z: p[2], w: k, up: k, down: k };
  });
  // (It lies in a curve on the ground, so its rings are laid square to it here, not by the forms' own way up.)
  const last = keys.length - 1;
  const n = c.tabby ? 15 : 9;
  const list = through(keys, n);
  const seg = 6;
  const rows = list.map((q, i) => {
    const [a, b] = [list[Math.max(0, i - 1)]!, list[Math.min(n - 1, i + 1)]!];
    const [dx, dz] = [b.x! - a.x!, b.z - a.z];
    const l = Math.hypot(dx, dz) || 1;
    return Array.from({ length: seg }, (_, j): V3 => {
      const t = (j / seg) * Math.PI * 2;
      const [u, v] = [Math.cos(t) * q.up, Math.sin(t) * q.w];
      return [q.x! + (v * dz) / l, q.y + u, q.z - (v * dx) / l];
    });
  });
  const end = keys[last]!;
  const before = keys[last - 1]!;
  const [ex, ez] = [end.x! - before.x!, end.z - before.z];
  const el = Math.hypot(ex, ez) || 1;
  const cap: V3 = [end.x! + (ex / el) * r * 0.9, end.y, end.z + (ez / el) * r * 0.9];
  h.wear('fur');
  const tip = c.tabby ? c.dark : c === CAT_COATS[3] ? tone(c.fur, c.dark, 0.72) : c.light;
  h.net([...rows, Array.from({ length: seg }, () => cap)], {
    paint: c.fur,
    band: (i) => {
      if (c.tabby) return i % 3 === 1 || i >= n - 2 ? c.dark : undefined;
      return i >= (c === CAT_COATS[3] ? 3 : n - 3) ? tip : undefined;
    },
  });
}

/** A cat's body and head, its tail, and where its head turns and its tail flicks. */
interface Drawn {
  body: Pelt;
  tail: Pelt;
  neck: CatArt['neck'];
  flick: CatArt['flick'];
}
const paws = (c: CatCoat): number => (c.bib ? c.light : tone(c.fur, c.light, 0.35));

function* sit(c: CatCoat): Steps<Drawn> {
  const h = new Pelt(0.16);
  // One line from the rump up the back to the neck: the spine leans, the haunch is part of it.
  const edge = blots(5, 70);
  const bib: Mark = {
    at: (p, n) => Math.min(0.02 - Math.abs(p[0]) + 0.004 * edge(p), n[2] - 0.1, p[1] - 0.012) * 40,
    paint: c.light,
  };
  const line = neckRows([
    [0.007, -0.013, 0.0345, 0.031, 0.036],
    [0.024, -0.0175, 0.038, 0.0335, 0.0385],
    [0.045, -0.0135, 0.034, 0.0315, 0.0345],
    [0.065, -0.005, 0.0282, 0.0285, 0.0288],
    [0.083, 0.0035, 0.0242, 0.0248, 0.0248],
    [0.099, 0.0085, 0.0212, 0.021, 0.0222],
    [0.115, 0.012, 0.0188, 0.0165, 0.0195],
  ]);
  const { rings, dark } = c.tabby
    ? striped(6, 8, [1.35, 1.95, 2.6, 3.2, 3.8, 4.4])
    : { rings: Array.from({ length: 9 }, (_, i) => i * 0.75), dark: new Set<number>() };
  h.wear('fur');
  yield* h.forming(line, {
    rings,
    seg: 11,
    ends: [0.006, 0.01],
    bands: 1,
    plumb: [0, 0, 1],
    // The stripes sag to the sides, as a tabby's do.
    warp: (p) => [p[0], p[1] + (p[1] > 0.02 ? 0.0032 * Math.sin(p[0] * 210 + p[2] * 90) : 0), p[2]],
    paint: c.fur,
    band: (i) => (dark.has(i) ? c.dark : undefined),
    marks: c.bib ? [bib] : undefined,
  });
  yield;
  for (const x of [-1, 1]) {
    // The haunches either side, folded, with the hind paws out in front of them.
    h.wear('fur');
    h.ball([x * 0.0255, 0.0245, -0.007], [0.0172, 0.0238, 0.0285], 10, 6, c.fur);
    h.wear('hide');
    h.ball([x * 0.032, 0.0058, 0.0195], [0.0088, 0.006, 0.015], 8, 4, paws(c));
    // The forelegs, straight down from the chest, a mitten at the end.
    const cuff: Mark = { at: (p) => 0.022 + 0.003 * edge(p) - p[1], paint: c.light };
    h.form(
      neckRows([
        [0.072, 0.0165, 0.0068, 0.0066, 0.0066],
        [0.055, 0.0205, 0.0098, 0.0094, 0.0098],
        [0.028, 0.0262, 0.0074, 0.0076, 0.0076],
        [0.0085, 0.0285, 0.007, 0.0074, 0.0074],
      ]).map((q) => ({ ...q, x: x * 0.0118 })),
      {
        rings: [0, 1, 2, 3],
        seg: 8,
        ends: [0.004, 0.004],
        bands: 1,
        plumb: [0, 0, 1],
        paint: c.fur,
        marks: c.bib ? [cuff] : undefined,
      },
    );
    h.ball([x * 0.0118, 0.0058, 0.0332], [0.0088, 0.0058, 0.0122], 8, 4, paws(c));
    if (c.tabby)
      for (const y of [0.031, 0.043])
        h.stroke(
          [x * 0.0195, y, 0.0278],
          [x * 0.0045, y + 0.001, 0.0355],
          [x * 0.5, 0, 1],
          0.0032,
          0,
          c.dark,
        );
  }
  yield;
  yield* face(h, c, [0, 0.1245, 0.0205], 0.12, 0.08, false);
  const t = new Pelt(0.16);
  yield;
  tail(
    t,
    c,
    [
      [-0.012, 0.0095, -0.05],
      [0.026, 0.0092, -0.0475],
      [0.0475, 0.0088, -0.02],
      [0.048, 0.0082, 0.012],
      [0.033, 0.0076, 0.0385],
      [0.006, 0.0072, 0.0485],
    ],
    0.0088,
  );
  yield;
  return {
    body: h,
    tail: t,
    neck: { y: 0.097, z: 0.0078, length: 0.022, way: 1.33 },
    flick: { y: 0.0076, z: 0.034, way: 0 },
  };
}

function* loaf(c: CatCoat): Steps<Drawn> {
  const h = new Pelt(0.16);
  const edge = blots(9, 60);
  const flat = (y: number): number => Math.max(0, y);
  const line: Section[] = (
    [
      [-0.056, 0.05, 0.008, 0.0265, 0.024],
      [-0.041, 0.0655, 0.001, 0.0295, 0.0375],
      [-0.017, 0.0725, 0, 0.0305, 0.041],
      [0.009, 0.0705, 0, 0.031, 0.0385],
      [0.031, 0.066, 0.0015, 0.032, 0.033],
      [0.0475, 0.058, 0.0085, 0.0335, 0.0235],
    ] as const
  ).map(([z, top, low, mid, w]) => ({ z, y: mid, w, up: top - mid, down: mid - low }));
  const { rings, dark } = c.tabby
    ? striped(5, 7, [0.75, 1.3, 1.9, 2.5, 3.1, 3.7])
    : { rings: Array.from({ length: 8 }, (_, i) => (i * 5) / 7), dark: new Set<number>() };
  h.wear('fur');
  yield* h.forming(line, {
    rings,
    seg: 11,
    ends: [0.01, 0.0105],
    bands: 1,
    plumb: [0, 1, 0],
    // Flat where it lies; the stripes run a little back as they go down.
    warp: (p) => [p[0], flat(p[1]), p[2] - (Math.abs(p[2]) < 0.056 ? 0.003 * Math.sin(p[1] * 130) : 0)],
    paint: c.fur,
    band: (i) => (dark.has(i) ? c.dark : undefined),
    marks: c.bib
      ? [{ at: (p, n) => Math.min(n[2] - 0.25 + 0.1 * edge(p), 0.019 - Math.abs(p[0])) * 20, paint: c.light }]
      : undefined,
  });
  yield;
  // The neck short out of the shoulders, the haunches' round behind, the folded forepaws just showing under the chest.
  yield* h.forming(
    neckRows([
      [0.04, 0.034, 0.0262, 0.021, 0.027],
      [0.054, 0.0415, 0.0232, 0.019, 0.0238],
      [0.066, 0.046, 0.0192, 0.0165, 0.0196],
    ]),
    { rings: [0, 1, 2], seg: 11, ends: [0, 0.006], bands: 1, paint: c.fur },
  );
  yield;
  for (const x of [-1, 1]) {
    h.wear('fur');
    h.ball([x * 0.0232, 0.0262, -0.031], [0.02, 0.0252, 0.0268], 9, 5, c.fur);
    h.wear('hide');
    h.ball([x * 0.0128, 0.006, 0.0505], [0.0108, 0.006, 0.0128], 8, 4, paws(c));
  }
  yield;
  yield* face(h, c, [0, 0.0715, 0.0505], 0.16, 0.12, true);
  const t = new Pelt(0.16);
  yield;
  tail(
    t,
    c,
    [
      [0.01, 0.011, -0.0635],
      [-0.024, 0.0102, -0.0625],
      [-0.044, 0.0092, -0.0405],
      [-0.048, 0.0085, -0.008],
      [-0.0435, 0.0078, 0.022],
      [-0.029, 0.0074, 0.045],
    ],
    0.0088,
  );
  yield;
  return {
    body: h,
    tail: t,
    neck: { y: 0.05, z: 0.039, length: 0.02, way: 1.1 },
    flick: { y: 0.0078, z: 0.018, way: 0 },
  };
}

function* curl(c: CatCoat): Steps<Drawn> {
  const h = new Pelt(0.16);
  // A round of cat: the back a ring, the head laid on the hind paws, the tail over the nose.
  const R = 0.032;
  const wide = [0, 0.0235, 0.029, 0.031, 0.0318, 0.0318, 0.0308, 0.0285, 0.024, 0];
  // From the shoulder at the front right, round by the back to the rump at the front left (`u` 0 to 1).
  const ring = (u: number): V3[] => {
    const a = -0.15 - u * 5.3;
    const k = Math.min(8, Math.floor(u * 9));
    const r = wide[k]! + (wide[k + 1]! - wide[k]!) * (u * 9 - k);
    const [cx, cz, cy] = [Math.cos(a) * R, -Math.sin(a) * R, r ? r * 0.86 : 0.02];
    return Array.from({ length: 11 }, (_, j): V3 => {
      const t = (j / 11) * Math.PI * 2;
      const out = Math.sin(t) * r;
      return [cx + Math.cos(a) * out, Math.max(0, cy + Math.cos(t) * r * 0.94), cz - Math.sin(a) * out];
    });
  };
  // A tabby's back is ringed, two rings to a stripe.
  const at: number[] = c.tabby
    ? [0, 0.06, 0.13, 0.17, 0.205, 0.29, 0.335, 0.42, 0.455, 0.54, 0.585, 0.67, 0.705, 0.8, 0.9, 1]
    : Array.from({ length: 12 }, (_, i) => i / 11);
  const rows = at.map(ring);
  h.wear('fur');
  h.net(rows, {
    paint: c.fur,
    band: (i) => (c.tabby && i > 2 && i < 12 && i % 2 === 1 ? c.dark : undefined),
    marks: c.bib
      ? [
          {
            at: (p) => 0.013 - Math.hypot(p[0] - 0.012, p[2] - 0.028) + step(0.02, 0, p[1]) * 0.004,
            paint: c.light,
          },
        ]
      : undefined,
  });
  yield;
  // Filled in the middle, so no grass shows through a sleeping cat.
  h.ball([0.002, 0.019, 0.002], [0.023, 0.02, 0.023], 9, 5, tone(c.fur, c.dark, 0.18));
  h.wear('hide');
  yield;
  for (const [x, z] of [
    [0.004, 0.047],
    [-0.012, 0.049],
  ] as const)
    h.ball([x, 0.006, z], [0.0085, 0.006, 0.0105], 8, 4, paws(c));
  yield;
  yield* face(h, c, [0.021, 0.0295, 0.0395], 0.72, 0.32, true);
  const t = new Pelt(0.16);
  yield;
  tail(
    t,
    c,
    [
      [-0.044, 0.0115, 0.012],
      [-0.043, 0.0112, 0.038],
      [-0.022, 0.0115, 0.057],
      [0.008, 0.012, 0.062],
      [0.034, 0.0125, 0.055],
      [0.047, 0.013, 0.038],
    ],
    0.0088,
  );
  yield;
  return {
    body: h,
    tail: t,
    neck: { y: 0.012, z: 0.03, length: 0.02, way: 0.75 },
    flick: { y: 0.0115, z: 0.05, way: 0 },
  };
}

/** A living cat's parts, in its fur. */
export interface CatArt {
  body: BufferGeometry;
  tail: BufferGeometry;
  /** Where its head turns from: the root of its neck, how long that is and which way it points (flex.ts `setNape`). */
  neck: { y: number; z: number; length: number; way: number };
  /** Past here the end of its tail flicks (flex.ts `setJoint`). */
  flick: { y: number; z: number; way: number };
  pose: CatPose;
}
const DRAW: Record<CatPose, (c: CatCoat) => Steps<Drawn>> = { sit, loaf, curl };
const CATS = new Makings(
  (pose: CatPose, coat: number) => `${pose}:${coat}`,
  function* (pose, coat): Steps<CatArt> {
    const { body, tail: t, neck, flick } = yield* DRAW[pose](CAT_COATS[coat]!);
    yield;
    return { body: body.build(), tail: t.build(), neck, flick, pose };
  },
);

/** The making of what `catArt` gives, for whoever has a moment to spare for it. */
export const catMaking = (seed: number): Making<CatArt> => CATS.of(catPose(seed), catCoat(seed));

/** The living cat for a seed (pose and coat as `catPose` and `catCoat`), built once. */
export const catArt = (seed: number): CatArt => catMaking(seed).get();

const cats = new Map<number, BufferGeometry>();

/**
 * The yard's cat for a seed (pose and coat as `catPose` and `catCoat`), cached, in one piece with the kit attributes: warm to the
 * snow, but without the fur, which the kits' own material does not paint.
 */
export function catNear(seed: number): BufferGeometry {
  const pose = catPose(seed);
  const key = catCoat(seed) * 10 + ['sit', 'loaf', 'curl'].indexOf(pose);
  let g = cats.get(key);
  if (!g) {
    const a = catArt(seed);
    g = join([a.body, a.tail]);
    const n = g.getAttribute('position').count;
    g.setAttribute('surface', new Uint8BufferAttribute(new Uint8Array(n).fill(WARM_SURFACE), 1));
    // Standing on y 0: the paws and the tail's underside just touch it.
    g.computeBoundingBox();
    g.translate(0, -g.boundingBox!.min.y, 0);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    cats.set(key, g);
  }
  return g.clone();
}
