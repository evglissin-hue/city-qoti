// The coats of the village's dogs and of the wolf, on the skeletons and measures of kits/dogs.ts, with the brushes of
// kits/pelt.ts: the trunk and the tail (the neck and the head are in kits/dogFaces.ts, the legs in kits/dogLimbs.ts). Each part is one smooth
// form with its markings cut into it along a wandering edge, and long hair, where a breed has it, as locks that grow out of
// it and break its outline. The coat itself (strokes along the way the hair lies, an outline frayed into hairs) is
// painted by the figures' material, by what each face is said to wear.
//
//   terrier  a wire coat: broken all along its outline, brows, a beard, breeches; a leather collar with a brass tag
//   collie   a white ruff over the shoulders, skirts and breeches, a full brush with a white tip
//   spaniel  liver patches like a map on white, or gold; waves on long ears, skirts, a flag of a tail
//   hound    smooth, a saddle with a clean edge, a white bib and socks, a leather collar with a brass tag
//   wolf     lean: a dark cape with a ragged hem, a pale throat and cheeks, a brush that hangs
import type { BufferGeometry } from 'three';
import type { V3 } from '../geometry';
import type { Steps } from '../making';
import type { AnimalLevel } from './animals';
import { blots, bump, norm, tone, type Mark } from './coat';
import type { CanineFrame } from './dogs';
import {
  chance,
  onForm,
  painted,
  Pelt,
  trunk,
  washed,
  type Painting,
  type Place,
  type Section,
} from './pelt';

export const [TERRIER, COLLIE, SPANIEL, HOUND, WOLF] = [0, 1, 2, 3, 4];

const TAU = Math.PI * 2;

/** The colors of a coat: the main one, the light, the dark, and the main one a shade down (what lies under a lock). */
export interface Coat {
  main: number;
  light: number;
  dark: number;
  under: number;
}
export const coatOf = (fr: CanineFrame): Coat => {
  const [main, light, dark] = fr.br.coats[fr.coat]!;
  return { main, light, dark, under: tone(main, dark, 0.34) };
};

/** How far back a collie's white ruff comes at each height (withers' heights): round the withers, forward of the shoulder, back along the chest. */
const ruffHem = (y: number): number => 0.24 + 0.05 * bump(y, 0.7, 0.2);

/** The trunk's markings, each with an edge drawn by hand (`near`), or washed over a mesh too coarse for one. */
export function trunkPaint(fr: CanineFrame, c: Coat, near = true): Painting {
  const { H } = fr.br;
  const edge = blots(fr.breed * 7 + fr.coat + 3, 14 / H);
  const fine = blots(fr.breed * 5 + 11, 30 / H);
  const y = (p: V3): number => p[1] / H;
  const z = (p: V3): number => p[2] / H;
  const belly = (at: number, wander = 0.025): Mark => ({
    at: (p) => at + wander * edge(p) - y(p) + 0.12 * bump(z(p), 0.55, 0.22),
    paint: c.light,
  });
  const breast = (from: number, lean: number): Mark => ({
    at: (p) => z(p) - from - 0.03 * fine(p) + (0.7 - y(p)) * lean,
    paint: c.light,
  });
  const saddle = (low: number, from: number, to: number, paint: number): Mark => ({
    at: (p) =>
      Math.min(
        y(p) - low - 0.04 * edge(p) - 0.012 * fine(p),
        (z(p) - from) * 1.3 + 0.04 * fine(p) + 0.03 * edge(p),
        (to - z(p)) * 1.3 + 0.04 * fine(p) + 0.03 * edge(p),
      ),
    paint,
  });
  switch (fr.breed) {
    case TERRIER:
      return { ground: c.main, marks: [belly(0.5), saddle(0.76, -0.36, 0.28, c.dark)] };
    case COLLIE:
      return {
        ground: c.main,
        marks: [belly(0.51), { at: (p) => (z(p) - ruffHem(y(p))) * 1.2 + 0.02 * fine(p), paint: c.light }],
      };
    case SPANIEL: {
      if (fr.coat === 1)
        return { ground: c.main, marks: [{ ...belly(0.47), paint: tone(c.main, c.light, 0.5) }] };
      const map = blots(23, 9 / H);
      const round = (p: V3, a: number, b: number, w: number, h: number): number =>
        1 - ((z(p) - a) / w) ** 2 - ((y(p) - b) / h) ** 2;
      return {
        ground: c.light,
        marks: [
          {
            at: (p) =>
              // A saddle, a patch on the rump, one on a shoulder; white between and below.
              Math.max(
                round(p, -0.02, 0.99, 0.23, 0.28),
                round(p, -0.46, 0.93, 0.15, 0.27),
                p[0] > 0 ? round(p, 0.31, 0.9, 0.11, 0.15) : -1,
              ) +
              0.35 * map(p),
            paint: c.main,
          },
        ],
      };
    }
    case HOUND:
      return {
        ground: c.main,
        // (Washed, white spreads up from the corner it is on: it is laid lower to end where it does up close.)
        marks: [
          belly(near ? 0.57 : 0.5),
          fr.coat === 1 ? saddle(0.7, -0.36, 0.26, c.dark) : breast(0.4, 0.55),
        ],
      };
    default:
      return {
        ground: c.main,
        marks: [
          { at: (p) => 0.57 + 0.035 * edge(p) - y(p) + 0.32 * bump(z(p), 0.52, 0.16), paint: c.light },
          // The cape: down behind the shoulders (under the neck it would only show in slivers) and back to the tail.
          {
            at: (p) => y(p) - (0.88 - 0.12 * bump(z(p), 0.12, 0.3)) - 0.03 * fine(p) - 0.02 * edge(p),
            paint: c.dark,
          },
        ],
      };
  }
}

const UP: V3 = [0, 1, 0];

/** Places for a row of locks, `n` of them, each off its mark a little. */
export function strew(n: number, salt: number, at: (u: number, slip: number) => Place): Place[] {
  return Array.from({ length: n }, (_, i) =>
    at((i + 0.25 + 0.5 * chance(i, salt)) / n, chance(i, salt + 11) - 0.5),
  );
}

export function* canineBody(fr: CanineFrame, level: AnimalLevel): Steps<BufferGeometry> {
  const { br, breed } = fr;
  const { H } = br;
  const near = level === 'near';
  const c = coatOf(fr);
  const h = new Pelt(H * 1.3);
  const form = trunk(br.trunk, H);
  const drawn = trunkPaint(fr, c, near);
  const coat = near ? drawn : washed(drawn, drawn.marks.length - 1);
  h.wear(breed === HOUND ? 'hair' : 'fur');
  yield* h.forming(form, {
    rings: near ? 13 : 6,
    seg: near ? 16 : 8,
    ends: [0.05 * H, 0.045 * H],
    bands: near ? 2 : 1,
    plumb: UP,
    // The shoulder blade stands out a little, the flank behind the ribs is hollow.
    warp: (p) => {
      const [y, z] = [p[1] / H, p[2] / H];
      const k =
        1 +
        0.08 * bump(z, 0.32, 0.16) * bump(y, 0.78, 0.24) -
        0.09 * bump(z, -0.09, 0.14) * bump(y, 0.68, 0.16);
      return [p[0] * k, p[1], p[2]];
    },
    paint: coat.ground,
    marks: coat.marks,
  });
  const at = painted(coat);
  /** A place on the trunk: `z` along it (withers' heights), `a` round it from the ridge. */
  const on = (z: number, a: number, lift = 0): Place => {
    let i = 0;
    while (i < form.length - 2 && form[i + 1]!.z < z * H) i++;
    const [r, q] = [form[i]!, form[i + 1]!];
    return onForm(form, i + Math.min(1, Math.max(0, (z * H - r.z) / (q.z - r.z))), a, lift, UP);
  };
  /** The same with the way hair lies there: back, and by `fall` (0 to 1) down. */
  const lie = (z: number, a: number, fall: number, lift = 0): Place => {
    const q = on(z, a, lift);
    return {
      ...q,
      way: norm([q.way[0] * -(1 - fall), q.way[1] * -(1 - fall) - fall, q.way[2] * -(1 - fall)]),
    };
  };
  if (breed === COLLIE && near)
    // The ruff's hem, over the black of the shoulder.
    for (const s of [-1, 1])
      h.locks(
        strew(8, 21 + s, (u, slip) => {
          const a = 0.15 + 2.3 * u;
          return lie(ruffHem(0.7 + 0.28 * Math.cos(a)) + 0.035 + 0.02 * slip, s * a, 0.12 + 0.36 * u);
        }),
        { long: 0.13 * H, w: 0.05 * H, lift: 0.012 * H, curl: 0.2, paint: c.light, salt: 23 + s },
      );
  if (breed === COLLIE || breed === SPANIEL) {
    // Skirts along the belly, longest behind the elbow.
    const light = breed === SPANIEL && fr.coat === 1 ? tone(c.main, c.light, 0.5) : c.light;
    const long = breed === SPANIEL ? 0.13 : 0.11;
    for (const s of [-1, 1])
      h.fringe(
        [0.3, 0.12, -0.06, -0.22, -0.34].map((z) => on(z, s * 2.3, -0.004 * H).p),
        (u) => [-s * 0.02 * H, -H * long * (1 - 0.45 * u), -H * 0.05],
        {
          tufts: near ? 7 : 3,
          lit: [s, 0.2, 0],
          paint: light,
          tip: tone(light, c.dark, 0.05),
          ragged: 0.5,
          salt: 5 + s,
          swell: 0.012 * H,
          plain: !near,
        },
      );
  }
  yield;
  if (!near) return h.build();
  if (breed === TERRIER) {
    // Wire: the coat broken all along the back, the flanks and the breast, no two locks lined up.
    const rows: readonly (readonly [number, number, number, number])[] = [
      [0.1, 0.06, 6, 0.026],
      [0.95, 0.35, 4, 0.016],
      [1.8, 0.6, 4, 0.016],
      [2.7, 0.8, 5, 0.022],
    ];
    for (const s of [-1, 1])
      rows.forEach(([a, fall, n, lift], k) =>
        h.locks(
          strew(n, 7 * k + s, (u, slip) => lie(0.38 - 0.74 * u, s * (a + 0.4 * slip), fall)),
          {
            long: 0.12 * H,
            w: 0.026 * H,
            lift: lift * H,
            curl: 0.8,
            paint: at,
            both: k > 2,
            salt: 9 * k + s,
          },
        ),
      );
  }
  if (breed === WOLF) {
    // Hackles along the shoulders, the cape's ragged hem down the ribs, a rough belly.
    for (const s of [-1, 1])
      for (const [z0, z1, a0, a1, n, fall] of [
        [0.3, -0.32, 0.1, 0.1, 5, 0.02],
        [0.12, -0.3, 0.84, 0.56, 5, 0.35],
        [0.24, -0.24, 2.6, 2.7, 4, 0.5],
      ] as const)
        h.locks(
          strew(n, 13 * a0 + s, (u, slip) =>
            lie(z0 + (z1 - z0) * u, s * (a0 + (a1 - a0) * u + 0.14 * slip), fall),
          ),
          {
            long: 0.13 * H,
            w: 0.034 * H,
            lift: 0.01 * H,
            paint: a0 < 1 ? c.dark : at,
            both: a0 > 2,
            salt: 17 * a0 + s,
          },
        );
  }
  yield;
  return h.build();
}

/** The tail from its root at the origin: a brush, a carrot, a flag, a sabre, a wolf's brush. */
export function* canineTail(fr: CanineFrame, level: AnimalLevel): Steps<BufferGeometry> {
  const { br, breed, coat } = fr;
  const near = level === 'near';
  const T = br.tailLen * br.H;
  const c = coatOf(fr);
  const h = new Pelt(br.H * 1.3, br.H * 0.8);
  // The line down it in tail lengths (height, place along), half its width and its depth.
  const lines: Record<typeof br.tail, readonly (readonly [number, number, number, number])[]> = {
    brush: [
      [0.03, 0.06, 0.05, 0.055],
      [-0.15, -0.14, 0.08, 0.09],
      [-0.4, -0.29, 0.112, 0.13],
      [-0.66, -0.38, 0.116, 0.135],
      [-0.86, -0.49, 0.076, 0.085],
      [-0.94, -0.66, 0.01, 0.01],
    ],
    carrot: [
      [-0.08, 0.05, 0.105, 0.115],
      [0.18, -0.06, 0.1, 0.11],
      [0.5, -0.12, 0.085, 0.092],
      [0.8, -0.1, 0.062, 0.066],
      [1.0, -0.04, 0.012, 0.012],
    ],
    feather: [
      [0, 0.06, 0.062, 0.066],
      [0.02, -0.24, 0.056, 0.058],
      [0.04, -0.56, 0.042, 0.044],
      [0.07, -0.86, 0.026, 0.028],
      [0.1, -1, 0.006, 0.006],
    ],
    sabre: [
      [-0.03, 0.06, 0.06, 0.066],
      [0.12, -0.22, 0.05, 0.053],
      [0.36, -0.46, 0.043, 0.045],
      [0.64, -0.58, 0.036, 0.037],
      [0.93, -0.56, 0.01, 0.01],
    ],
    wolf: [
      [0.03, 0.06, 0.05, 0.055],
      [-0.2, -0.13, 0.09, 0.1],
      [-0.48, -0.22, 0.124, 0.14],
      [-0.76, -0.23, 0.114, 0.126],
      [-0.97, -0.2, 0.06, 0.066],
      [-1.09, -0.18, 0.008, 0.008],
    ],
  };
  const form: Section[] = lines[br.tail].map(([y, z, w, d]) => ({
    y: y * T,
    z: z * T,
    w: w * T,
    up: d * T,
    down: d * T,
  }));
  const last = form.length - 1;
  /** How far down it a place is, in shares of its sections (by the nearest). */
  const down = (p: V3): number => {
    let [best, u] = [1e9, 0];
    for (let i = 1; i <= last; i++) {
      const [a, b] = [form[i - 1]!, form[i]!];
      const [dy, dz] = [b.y - a.y, b.z - a.z];
      const t = Math.min(1, Math.max(0, ((p[1] - a.y) * dy + (p[2] - a.z) * dz) / (dy * dy + dz * dz)));
      const d = Math.hypot(p[1] - a.y - dy * t, p[2] - a.z - dz * t);
      if (d < best) [best, u] = [d, (i - 1 + t) / last];
    }
    return u;
  };
  const edge = blots(breed + 31, 6 / T);
  const tipped = breed === COLLIE || breed === HOUND ? c.light : breed === WOLF ? c.dark : 0;
  const ground =
    breed === TERRIER ? tone(c.main, c.dark, 0.35) : breed === HOUND && coat === 1 ? c.dark : c.main;
  const from = breed === HOUND ? 0.62 : 0.7;
  const coatOn: Painting = {
    ground,
    marks: tipped ? [{ at: (p) => down(p) - from + 0.05 * edge(p), paint: tipped }] : [],
  };
  const at = painted(coatOn);
  h.wear(breed === HOUND ? 'hair' : 'fur');
  yield* h.forming(form, {
    rings: near ? 9 : 4,
    seg: near ? 9 : 5,
    // (Far off, the end of it is as long as the hair at the end of the near one.)
    ends: [0, (near || br.tail === 'sabre' ? 0.008 : 0.1) * T],
    bands: 1,
    paint: ground,
    marks: coatOn.marks,
  });
  if (br.tail === 'feather') {
    // The flag: long hair hung under it, shorter to the tip.
    const pale = tone(c.main, c.light, coat === 0 ? 0.85 : 0.45);
    h.fringe(
      [0, 0.25, 0.5, 0.75, 1].map((u) => onForm(form, 0.35 + (last - 0.45) * u, Math.PI, -0.004 * T).p),
      (u) => [0, -T * (0.27 + 0.16 * bump(u, 0.35, 0.5) - 0.17 * u), -T * (0.2 + 0.1 * u)],
      {
        tufts: near ? 6 : 3,
        lit: [1, 0.6, 0],
        paint: coat === 0 ? pale : c.main,
        tip: pale,
        ragged: 0.4,
        hem: 0.6,
        salt: 21,
        plain: !near,
      },
    );
    return h.build();
  }
  if (!near || br.tail === 'sabre') return h.build();
  // Long hair all round it, each row over the roots of the next: a brush is made of it.
  const carrot = br.tail === 'carrot';
  const rows = carrot ? 4 : 5;
  for (let k = 0; k < rows; k++) {
    const n = carrot ? 4 : 6;
    h.locks(
      strew(n, 5 * k + 2, (u, slip) =>
        onForm(form, (0.12 + (0.8 * k) / rows + 0.05 * slip) * last, (u + 0.31 * k) * TAU),
      ),
      {
        long: (carrot ? 0.24 : 0.34) * T,
        w: (carrot ? 0.045 : 0.06) * T,
        lift: (carrot ? 0.024 : 0.022) * T,
        curl: carrot ? 0.8 : 0.5,
        paint: at,
        salt: 31 + 5 * k,
      },
    );
  }
  yield;
  return h.build();
}
