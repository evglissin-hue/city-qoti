// The legs of the village's dogs and of the wolf, on the joints they have (dogMotion.ts `DogLeg`): an upper part from inside
// the body past the elbow or the stifle to the wrist or the hock, and a lower one from there to the toes. Each is one
// smooth form drawn as it stands, about its own pivot, and it bends where the leg does (flex.ts); the two meet in one
// section, the same on either side of the joint, so that no cuff shows there. Long hair behind them where a breed has it.
import type { BufferGeometry } from 'three';
import type { DogLegs } from '../dogMotion';
import type { V3 } from '../geometry';
import type { Steps } from '../making';
import type { AnimalLevel } from './animals';
import { blots, step, tone, type Mark } from './coat';
import { COLLIE, coatOf, HOUND, SPANIEL, TERRIER, trunkPaint, WOLF } from './dogCoat';
import type { CanineFrame } from './dogs';
import type { QuadLimbs } from './limbs';
import { onForm, Pelt, washed, type Painting, type Section } from './pelt';

/** A dog's legs' parts: the shared ones, a lower part of their own for the hind legs (near), and how softly each joint bends. */
export interface DogLimbs extends QuadLimbs {
  lowerHind: BufferGeometry | null;
  /** Half the length over which the elbow and the stifle bend, and the toes (tiles). */
  joint: readonly [elbow: number, stifle: number];
  toe: number;
}

const CLAW = 0x4c4038;
const UP: V3 = [0, 1, 0];

type Joint = readonly [number, number];

export function* canineLimbs(fr: CanineFrame, level: AnimalLevel, legs: DogLegs): Steps<DogLimbs> {
  const { br, breed, coat } = fr;
  const { H } = br;
  const near = level === 'near';
  const c = coatOf(fr);
  const white = breed === SPANIEL && coat === 0;
  const rough = breed === TERRIER ? 1.12 : 1;
  const [fa, wr, pa, paw] = br.bone.map((v, i) => (i < 3 ? v * rough : v)) as [
    number,
    number,
    number,
    number,
  ];
  const hw = wr * 0.88;
  const SEG = near ? 10 : 5;
  const body = trunkPaint(fr, c);
  const edge = blots(breed + 41, 12 / H);
  /** How high each breed's socks come, fore and hind (withers' heights). A collie's fore leg is white to the top: it goes up under a white ruff. */
  const socks = (
    { [COLLIE]: [1.2, 0.36], [HOUND]: [0.34, 0.32], [WOLF]: [0.24, 0.2] } as Record<number, Joint>
  )[breed];
  const sockPaint = breed === WOLF ? tone(c.main, c.light, 0.65) : c.light;
  /** A leg's own markings, `pivot` where its part hangs in the standing dog (a leg is a leg on either side). */
  const coatOn = (pivot: V3, hind: boolean): Painting => {
    if (white)
      return {
        ground: c.light,
        marks: hind ? [{ at: (p) => p[1] + pivot[1] - 0.6 * H + 0.03 * H * edge(p), paint: c.main }] : [],
      };
    const place = (p: V3): V3 => [Math.abs(p[0]) + 0.02 * H, p[1] + pivot[1], p[2] + pivot[2]];
    // The trunk's own markings run down onto the leg, but not its white belly.
    const marks: Mark[] =
      breed === COLLIE || breed === SPANIEL
        ? []
        : body.marks.slice(1).map((m) => ({ at: (p, n) => m.at(place(p), n), paint: m.paint }));
    if (!socks) return { ground: c.main, marks };
    /** How far below a sock's top a place is (withers' heights). */
    const below = (p: V3): number => socks[hind ? 1 : 0] + 0.03 * edge(p) - (p[1] + pivot[1]) / H;
    // (A wolf has no socks: its legs pale toward its paws.)
    if (breed === WOLF) return { ground: (p) => tone(c.main, sockPaint, step(-0.07, 0.07, below(p))), marks };
    marks.push({ at: (p) => below(p) * H, paint: sockPaint });
    return { ground: c.main, marks };
  };
  const sec = ([y, z]: Joint, w: number, up: number, down: number, lean: number): Section => ({
    y: y * H,
    z: z * H,
    w: w * H,
    up: up * H,
    down: down * H,
    lean,
  });
  const between = (a: Joint, b: Joint, t: number): Joint => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
  ];
  const from = (list: readonly Joint[]): Joint[] => list.map(([y, z]) => [y - list[0]![0], z - list[0]![1]]);

  /** An upper part, and the hair behind it from one of its sections to another: a dog's breeches, the fringe of its forearm. */
  const upper = function* (
    hind: boolean,
    form: readonly Section[],
    cuts: readonly number[],
    hair: Joint,
  ): Steps<BufferGeometry> {
    const pivot = legs[hind ? 2 : 0].pivot;
    const h = new Pelt(H * 1.3, pivot[1]);
    const paint = near ? coatOn(pivot, hind) : washed(coatOn(pivot, hind));
    h.wear('hide');
    yield* h.forming(form, {
      rings: cuts,
      seg: near ? SEG : hind ? 6 : 5,
      ends: [0, wr * 0.7 * H],
      bands: 1,
      apart: true,
      plumb: 'lean',
      paint: paint.ground,
      marks: paint.marks,
    });
    const silk = breed === COLLIE || breed === SPANIEL;
    // (Far off, only the breeches are left of it.)
    if (!near && !(silk && hind)) return h.build();
    if (!silk && !br.wire && breed !== WOLF) return h.build();
    const ink =
      breed === COLLIE ? c.light : breed === SPANIEL ? tone(c.main, c.light, white ? 1 : 0.45) : c.main;
    const k = silk ? 1 : 0.55;
    yield;
    h.wear('fur');
    h.fringe(
      [0, 0.25, 0.5, 0.75, 1].map(
        (u) => onForm(form, hair[0] + (hair[1] - hair[0]) * u, Math.PI, -0.006 * H, 'lean').p,
      ),
      (u) => [0, -H * k * (hind ? 0.1 : 0.08), -H * k * (hind ? 0.1 - 0.05 * u : 0.09 - 0.05 * u)],
      {
        tufts: near ? 5 : 3,
        lit: [1, 0.55, -0.2],
        paint: ink,
        tip: tone(ink, c.dark, 0.05),
        ragged: 0.5,
        salt: hind ? 47 : 41,
        plain: !near,
      },
    );
    return h.build();
  };

  // The foreleg from the shoulder blade inside the body, past the elbow, to the wrist.
  const [a0, a1, a2] = legs[0].stand;
  const wristLean = (a1 + a2) / 2;
  const [, fe, fw] = from(br.fore) as [Joint, Joint, Joint, Joint];
  const upperFore = yield* upper(
    false,
    [
      sec([0.14, -0.1], 0.014, 0.05, 0.05, a0 * 0.4),
      sec([0.02, -0.05], 0.036, 0.08, 0.09, a0 * 0.5),
      sec([fe[0] * 0.6, fe[1] * 0.74], 0.05, 0.068, 0.082, a0 * 0.5),
      sec(fe, fa * 1.0, fa * 1.06, fa * 1.26, a0 * 0.32),
      sec(between(fe, fw, 0.18), fa * 0.98, fa * 1.06, fa * 1.02, a1),
      sec(between(fe, fw, 0.5), (fa + wr) * 0.47, (fa + wr) * 0.5, (fa + wr) * 0.46, a1),
      sec(between(fe, fw, 0.84), wr * 0.96, wr * 0.97, wr * 0.97, a1),
      sec(fw, wr, wr, wr, wristLean),
    ],
    near ? [0.4, 1.4, 2.2, 2.9, 3.6, 4.4, 5.6, 7] : [0.8, 2.8, 4.6, 7],
    [2.9, 6.4],
  );

  // The hind leg: a broad thigh, the stifle, the shin narrowing to the hock with its tendon standing out behind it.
  const [b0, b1, b2] = legs[2].stand;
  const hockLean = (b1 + b2) * 0.45;
  const [, hk, hc] = from(br.hind) as [Joint, Joint, Joint, Joint];
  yield;
  const upperHind = yield* upper(
    true,
    [
      sec([0.05, -0.02], 0.012, 0.07, 0.07, b0 * 0.3),
      sec([-0.06, -0.004], 0.04, 0.114, 0.124, b0 * 0.4),
      sec([hk[0] * 0.55, hk[1] * 0.42 - 0.012], 0.06 * rough, 0.102, 0.13, b0 * 0.2),
      sec([hk[0] * 0.92, hk[1] - 0.032], 0.056 * rough, 0.064, 0.1, b1 * 0.25),
      sec(between([hk[0], hk[1] - 0.02], hc, 0.3), 0.045 * rough, 0.05, 0.068, b1 * 0.75),
      sec(between(hk, hc, 0.64), 0.033 * rough, 0.036, 0.048, b1),
      sec(between(hk, hc, 0.87), hw * 0.95, hw * 0.98, hw * 1.45, b1 * 0.85),
      sec(hc, hw, hw * 1.02, hw * 1.45, hockLean),
    ],
    near ? [0.3, 1.1, 1.8, 2.5, 3.1, 3.8, 4.7, 5.8, 7] : [0.6, 2.2, 4.4, 7],
    [1.6, 5.4],
  );

  // Below the wrist and the hock: the pastern, and a paw of four toes.
  const lowerOf = function* (hind: boolean): Steps<BufferGeometry> {
    yield;
    const leg = legs[hind ? 2 : 0];
    const M = leg.bones[2];
    const s2 = leg.stand[2];
    const [ty, tz] = [-Math.cos(s2) * M, Math.sin(s2) * M];
    const pivot: V3 = [leg.pivot[0], M * Math.cos(s2) + leg.toe[0], leg.pivot[2]];
    const h = new Pelt(H * 1.3, pivot[1]);
    const paint = white ? { ground: c.light, marks: [] } : coatOn(pivot, hind);
    const [a, b, r] = [(hind ? hw : wr) * H, pa * H, paw * H];
    const sole = ty - leg.toe[0];
    const foot = socks || white ? sockPaint : c.main;
    h.wear('hide');
    if (!near) {
      // Far off, the pastern and the paw are one stroke.
      h.form(
        [
          { y: a * 0.4, z: 0, w: a, up: a, down: a * 1.1 },
          { y: sole + r * 1.05, z: tz + r * 0.1, w: r * 0.86, up: r * 0.8, down: r * 0.8 },
          { y: sole + r * 0.44, z: tz + r * 1.35, w: r * 0.98, up: r * 0.42, down: r * 0.42 },
        ],
        {
          rings: [0, 1, 2],
          seg: 5,
          ends: [0, r * 0.6],
          bands: 1,
          paint: foot,
          marks: socks ? undefined : paint.marks,
        },
      );
      return h.build();
    }
    const back = hind ? 1.45 : 1;
    yield* h.forming(
      [
        { y: 0, z: 0, w: a, up: a * (hind ? 1.02 : 1), down: a * back, lean: hind ? hockLean : wristLean },
        {
          y: ty * 0.28,
          z: tz * 0.28,
          w: (a + b) * 0.49,
          up: (a + b) * 0.5,
          down: (a + b) * (hind ? 0.58 : 0.5),
          lean: s2 * 0.8,
        },
        { y: ty * 0.68, z: tz * 0.68, w: b * 0.95, up: b * 0.98, down: b, lean: s2 },
        { y: ty, z: tz, w: b * 1.14, up: b * 1.2, down: b * 1.05, lean: s2 + 0.2 },
        {
          y: ty - leg.toe[0] * 0.42,
          z: tz + r * 0.24,
          w: r * 0.86,
          up: r * 0.88,
          down: r * 0.78,
          lean: 0.35,
        },
      ],
      {
        rings: [0, 0.7, 1.8, 2.8, 4],
        seg: SEG,
        ends: [a * 0.7, r * 0.2],
        bands: 1,
        apart: true,
        plumb: 'lean',
        paint: paint.ground,
        marks: paint.marks,
      },
    );
    yield;
    const print = (list: readonly (readonly [number, number, number, number])[]): Section[] =>
      list.map(([z, y, w, up]) => ({ y: sole + r * y, z: tz + r * z, w: r * w, up: r * up, down: r * y }));
    yield* h.forming(
      print([
        [-0.45, 0.42, 0.55, 0.4],
        [0.1, 0.5, 0.88, 0.6],
        [0.8, 0.46, 0.97, 0.5],
        [1.3, 0.36, 0.7, 0.3],
      ]),
      { rings: 4, seg: 8, ends: [r * 0.16, r * 0.12], bands: 1, plumb: UP, paint: foot },
    );
    for (const [x, z] of [
      [0.27, 1.42],
      [0.76, 1.12],
    ] as const)
      for (const s of [-1, 1]) {
        h.wear('hide');
        h.ball([s * x * r, sole + r * 0.36, tz + z * r], [r * 0.3, r * 0.38, r * 0.56], 6, 3, foot);
        h.wear('warm');
        const [cx, cy, cz] = [s * x * r, sole + r * 0.3, tz + (z + 0.44) * r];
        for (const e of [-1, 1])
          h.tri(
            [cx, cy + r * 0.08, cz],
            [cx + e * r * 0.07, cy - r * 0.05, cz],
            [cx, cy - r * 0.16, cz + r * 0.2],
            CLAW,
            [e, 0.6, 0.4],
          );
      }
    return h.build();
  };

  // One leg in its standing shape from the pivot to the ground, for far away.
  const pivot = legs[0].pivot;
  const whole = new Pelt(H * 1.3, pivot[1]);
  const [, , , ft] = from(br.fore) as [Joint, Joint, Joint, Joint];
  whole.wear('hide');
  yield* whole.forming(
    [
      sec([0, -0.08], 0.03, 0.06, 0.07, 0),
      sec(fe, fa, fa * 1.1, fa * 1.2, 0),
      sec(fw, wr * 0.95, wr, wr, 0),
      sec([ft[0] - 0.01, ft[1] + 0.02], paw * 0.95, paw * 1.2, paw * 0.9, 0),
    ],
    {
      rings: [0, 1, 2, 3],
      seg: 5,
      ends: [0, br.fore[3][0] * 0.6 * H],
      bands: 1,
      plumb: 'lean',
      paint: white ? c.light : c.main,
      band: (i) => (socks && i >= (breed === COLLIE ? 0 : 1) ? sockPaint : undefined),
    },
  );
  yield;
  const lower = yield* lowerOf(false);
  const lowerHind = near ? yield* lowerOf(true) : null;
  yield;
  return {
    upperFore,
    upperHind,
    lower,
    lowerHind,
    whole: whole.build(),
    built: { upperFore: legs[0].upper, upperHind: legs[2].upper, lower: legs[0].bones[2], whole: pivot[1] },
    joint: [0.055 * H, 0.075 * H],
    toe: 0.022 * H,
  };
}
