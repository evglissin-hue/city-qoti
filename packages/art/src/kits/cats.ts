// P11G: the yard cat's near make, as a cat. Three ways a cat keeps a yard, by the seed: sitting up
// with its tail round its feet, loafed with its paws tucked under, or curled nose to tail. Four coats:
// a ginger tabby, a gray tabby, a black with a white bib, and a cream. Facing +z, on y 0, tiles. The
// dressing layer draws its pieces still, so the cat is all in the sculpt: no twitching tail tip.
import type { BufferGeometry } from 'three';
import type { V3 } from '../geometry';
import { PAINT, type Channel, type RigBuilder } from '../rig';
import { hexOf, part, ss, unit, type Tints } from './animals';
import { join } from './dogs';

export type CatPose = 'sit' | 'loaf' | 'curl';

/** The coats: the fur, its light (the bib, the belly, the muzzle), stripes or none. */
const CAT_COATS: { fur: number; light: number; tabby: boolean }[] = [
  { fur: 0xc9884a, light: 0xf1dcb8, tabby: true },
  { fur: 0x8f8d88, light: 0xdcd8d0, tabby: true },
  { fur: 0x2c2826, light: 0xeee8dc, tabby: false },
  { fur: 0xe2cfa8, light: 0xf6eedc, tabby: false },
];
const IRIS = 0xb8c25a;
const NOSE = 0xc98a86;
const LID = 0x1a1614;

const furCh = (t: number, shade = 1): Channel => ({
  hex: 0xffffff,
  paint: (PAINT.fur + t) as Channel['paint'],
  ...(shade !== 1 ? { shade } : {}),
});

/** The pose by the seed, as the yard's far make chooses it. */
export function catPose(seed: number): CatPose {
  return (['sit', 'loaf', 'curl'] as const)[Math.floor(Math.abs(seed) / 4) % 3]!;
}

/** The coat by the seed (0 to 3). */
export function catCoat(seed: number): number {
  return Math.abs(seed) % 4;
}

function sculpt(b: RigBuilder, pose: CatPose, tabby: boolean, bib: boolean): void {
  b.fine = 1;
  // Fur by the normal: the light under the chin and on the belly, a tabby's bands across the back.
  const coat =
    (light = 0.9) =>
    (nx: number, ny: number, nz: number): Channel => {
      const under = ss(-0.2, -0.75, ny) * light;
      const front = bib ? ss(0.45, 0.85, nz) * ss(0.3, -0.2, ny) : 0;
      const band = tabby ? 0.5 + 0.5 * Math.sin(Math.atan2(nx, nz) * 5 + ny * 3) : 1;
      return furCh(Math.max(under, front), tabby ? 0.78 + 0.22 * ss(0.25, 0.6, band) : 1);
    };
  const plain = coat(0);
  const head = (c: V3, turn: number, sleepy: boolean): void => {
    const s = Math.sin(turn);
    const k = Math.cos(turn);
    const at = (x: number, y: number, z: number): V3 => [
      c[0] + x * k + z * s,
      c[1] + y,
      c[2] - x * s + z * k,
    ];
    b.ellipsoid(c, [0.027, 0.023, 0.024], 8, 5, coat(0.6));
    // The muzzle's two pads and a chin, light; the nose a small pink wedge.
    for (const x of [-0.007, 0.007])
      b.ellipsoid(at(x, -0.006, 0.02), [0.009, 0.007, 0.007], 4, 2, () => furCh(1));
    b.ellipsoid(at(0, -0.001, 0.024), [0.0045, 0.003, 0.003], 4, 2, () => hexOf(NOSE));
    // The ears: a cone each, tipped out a little.
    for (const x of [-1, 1])
      b.tube([at(x * 0.015, 0.014, 0.0), at(x * 0.021, 0.037, -0.003)], [0.0105, 0.0004], 5, furCh(0, 0.85));
    for (const x of [-1, 1]) {
      const e = at(x * 0.011, 0.004, 0.02);
      if (sleepy)
        b.tube([at(x * 0.016, 0.003, 0.018), at(x * 0.006, 0.004, 0.022)], [0.0015, 0.0015], 3, hexOf(LID));
      else {
        // A green-gold eye with a slit of a pupil.
        const n = unit([x * 0.45 * k + 0.9 * s, 0.1, 0.9 * k - x * 0.45 * s]);
        const u = unit([n[2], 0, -n[0]]);
        b.dome(e, n, u, 0.0055, 0.0058, 0.0026, 7, 2, hexOf(IRIS));
        const f = (y: number): V3 => [e[0] + n[0] * 0.0027, e[1] + y, e[2] + n[2] * 0.0027];
        b.tube([f(0.0042), f(-0.0042)], [0.0011, 0.0011], 3, hexOf(LID));
      }
    }
  };
  if (pose === 'sit') {
    // The haunches, the chest rising out of them, the forelegs straight down to the paws in front.
    b.ellipsoid([0, 0.034, -0.016], [0.041, 0.035, 0.043], 9, 5, coat());
    b.ellipsoid([0, 0.072, 0.006], [0.029, 0.045, 0.028], 8, 5, coat());
    for (const x of [-0.013, 0.013]) {
      b.tube(
        [
          [x, 0.07, 0.018],
          [x, 0.03, 0.026],
          [x, 0.008, 0.028],
        ],
        [0.0095, 0.008, 0.007],
        5,
        furCh(bib ? 1 : 0.3),
      );
      b.ellipsoid([x, 0.005, 0.034], [0.0095, 0.0055, 0.012], 5, 3, () => furCh(bib ? 1 : 0.3));
    }
    for (const x of [-0.034, 0.034])
      b.ellipsoid([x, 0.006, 0.014], [0.01, 0.006, 0.016], 5, 3, () => furCh(0.3));
    head([0, 0.123, 0.022], 0, false);
    // The tail round the feet, its tip over the right forepaw.
    b.tube(
      [
        [-0.022, 0.01, -0.055],
        [0.032, 0.009, -0.045],
        [0.05, 0.008, -0.005],
        [0.04, 0.007, 0.03],
        [0.012, 0.007, 0.045],
      ],
      [0.009, 0.0085, 0.008, 0.0075, 0.005],
      6,
      tabby ? (i: number) => furCh(0, i % 2 ? 0.75 : 1) : furCh(0),
    );
    return;
  }
  if (pose === 'loaf') {
    // A loaf: the body low and long, the paws tucked out of sight, the head up a little, eyes half shut.
    b.ellipsoid([0, 0.033, -0.006], [0.039, 0.033, 0.06], 9, 5, coat());
    b.ellipsoid([0, 0.04, 0.044], [0.03, 0.03, 0.024], 8, 5, coat());
    head([0, 0.07, 0.062], 0.15, true);
    b.tube(
      [
        [0, 0.012, -0.062],
        [-0.034, 0.009, -0.046],
        [-0.044, 0.008, -0.005],
        [-0.04, 0.007, 0.026],
      ],
      [0.0085, 0.008, 0.0075, 0.005],
      6,
      tabby ? (i: number) => furCh(0, i % 2 ? 0.75 : 1) : furCh(0),
    );
    return;
  }
  // Curled: a round of cat, the head laid on the flank, the tail round over the nose.
  b.ellipsoid([0, 0.027, -0.004], [0.052, 0.027, 0.048], 10, 5, coat(0.4));
  b.ellipsoid([0.006, 0.026, 0.038], [0.034, 0.022, 0.022], 8, 5, plain);
  head([0.026, 0.044, 0.03], 1.1, true);
  b.tube(
    [
      [-0.05, 0.012, -0.02],
      [-0.048, 0.012, 0.03],
      [-0.012, 0.013, 0.058],
      [0.03, 0.016, 0.058],
      [0.05, 0.02, 0.046],
    ],
    [0.0085, 0.0085, 0.008, 0.0075, 0.005],
    6,
    tabby ? (i: number) => furCh(0, i % 2 ? 0.75 : 1) : furCh(0),
  );
}

const cats = new Map<number, BufferGeometry>();

/** The cat's near make for a seed (pose and coat as `catPose` and `catCoat`), cached, with the kit attributes. */
export function catNear(seed: number): BufferGeometry {
  const pose = catPose(seed);
  const c = catCoat(seed);
  const key = c * 10 + ['sit', 'loaf', 'curl'].indexOf(pose);
  let g = cats.get(key);
  if (!g) {
    const coat = CAT_COATS[c]!;
    const tints: Tints = { fur: coat.fur, light: coat.light };
    g = join([part('near', tints, (b) => sculpt(b, pose, coat.tabby, c === 2))]);
    // Standing on y 0: the paws and the tail's underside just touch it.
    g.computeBoundingBox();
    g.translate(0, -g.boundingBox!.min.y, 0);
    cats.set(key, g);
  }
  return g.clone();
}
