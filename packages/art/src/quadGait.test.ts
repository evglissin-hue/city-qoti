import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { animalArt } from './kits/animals';
import { newQuadMatrices, poseQuad } from './kits/limbs';
import {
  mixQuadPose,
  newQuadPose,
  QUAD_GAITS,
  quadFoot,
  quadGait,
  quadHeight,
  quadLeg,
  quadRest,
  quadStride,
  restFoot,
  type QuadGaitName,
  type QuadLegs,
  type QV,
} from './quadGait';

const GAITS = Object.keys(QUAD_GAITS) as QuadGaitName[];
const sheep = (): QuadLegs => animalArt('sheep', 0, 'far').quad!.legs;
/** A long-legged dog's legs (paw feet, a deep hock), to see the sums hold for another build. */
const dog = (): QuadLegs => {
  const fore = { upper: 0.07, lower: 0.06, bend: 1 as const, rest: [0.25, -0.15] as [number, number] };
  const hind = { upper: 0.08, lower: 0.055, bend: -1 as const, rest: [-0.5, 0.3] as [number, number] };
  return [
    quadLeg({ x: 0.04, z: 0.12, ...fore }),
    quadLeg({ x: -0.04, z: 0.12, ...fore }),
    quadLeg({ x: 0.04, z: -0.12, ...hind }),
    quadLeg({ x: -0.04, z: -0.12, ...hind }),
  ];
};
const BUILDS: [string, () => QuadLegs][] = [
  ['sheep', sheep],
  ['cow', () => animalArt('cow', 0, 'far').quad!.legs],
  ['pony', () => animalArt('pony', 0, 'far').quad!.legs],
  ['dog', dog],
];
const N = 96;

describe('quadGait', () => {
  it('a leg made from its rest angles stands its foot on the ground', () => {
    for (const [, make] of BUILDS) for (const leg of make()) expect(restFoot(leg)[1]).toBeCloseTo(0, 12);
  });

  it('planted feet do not slide while the body moves over them', () => {
    for (const [name, make] of BUILDS) {
      const legs = make();
      for (const gait of GAITS) {
        const speed = QUAD_GAITS[gait].pace * quadHeight(legs);
        const stride = quadStride(legs, gait, speed);
        const pose = newQuadPose();
        // Two cycles, so a stance that runs over the cycle's end is seen whole.
        const held: (QV | null)[] = [null, null, null, null];
        let checked = 0;
        for (let k = 0; k <= 2 * N; k++) {
          const t = k / N;
          quadGait(legs, gait, t, stride, pose);
          expect(pose.miss, `${name} ${gait} reach at ${t}`).toBeLessThan(1e-9);
          for (let i = 0; i < 4; i++) {
            if (!pose.planted[i]) {
              held[i] = null;
              continue;
            }
            const f = quadFoot(legs, pose, i);
            const world: QV = [f[0], f[1], f[2] + stride * t];
            expect(Math.abs(world[1]), `${name} ${gait} foot ${i} on the ground`).toBeLessThan(1e-9);
            const h = held[i];
            if (h) {
              expect(
                Math.hypot(world[0] - h[0], world[2] - h[2]),
                `${name} ${gait} foot ${i} at ${t}`,
              ).toBeLessThan(1e-9);
              checked++;
            } else held[i] = world;
          }
        }
        expect(checked).toBeGreaterThan(N);
      }
    }
  });

  it('a swinging foot leaves and lands at the ground speed, clear of the ground between', () => {
    const legs = sheep();
    for (const gait of GAITS) {
      const stride = quadStride(legs, gait, QUAD_GAITS[gait].pace * quadHeight(legs));
      const pose = newQuadPose();
      for (let k = 0; k < N; k++) {
        quadGait(legs, gait, k / N, stride, pose);
        for (let i = 0; i < 4; i++) if (!pose.planted[i]) expect(pose.feet[i]![1]).toBeGreaterThanOrEqual(0);
      }
      // Around a footfall the foot's world speed is near nought on both sides.
      const g = QUAD_GAITS[gait];
      const t0 = g.strike[0];
      const at = (t: number): number => quadGait(legs, gait, t, stride, pose).feet[0]![2] + stride * t;
      const e = 1e-4;
      expect(Math.abs(at(t0 - e) - at(t0 - 2 * e)) / e).toBeLessThan(stride * 0.05);
    }
  });

  it('the beats come in their order', () => {
    const order = (g: QuadGaitName): number[] => [...QUAD_GAITS[g].strike];
    const [fl, fr, hl, hr] = order('walk');
    // Walk: lateral sequence, a beat a quarter apart: hind left, fore left, hind right, fore right.
    expect(fl! - hl!).toBeCloseTo(0.25);
    expect(hr! - fl!).toBeCloseTo(0.25);
    expect(fr! - hr!).toBeCloseTo(0.25);
    expect(QUAD_GAITS.walk.duty[0]).toBeCloseTo(0.65);
    // Trot: the diagonals together, half a cycle apart.
    const t = order('trot');
    expect(t[0]).toBe(t[3]);
    expect(t[1]).toBe(t[2]);
    expect(Math.abs(t[0]! - t[1]!)).toBeCloseTo(0.5);
    // Canter: the trailing hind, then the diagonal pair, then the leading fore.
    const c = order('canter');
    expect(c[3]).toBeLessThan(c[2]!);
    expect(Math.abs(c[2]! - c[1]!)).toBeLessThan(0.05);
    expect(c[0]).toBeGreaterThan(c[1]!);
    // Bound: the hind pair, then the fore pair. Hop: the forefeet, then the hind feet together.
    const b = order('bound');
    expect(Math.max(b[2]!, b[3]!)).toBeLessThan(Math.min(b[0]!, b[1]!));
    const h = order('hop');
    expect(h[2]).toBe(h[3]);
    expect(Math.max(h[0]!, h[1]!)).toBeLessThan(h[2]!);
    // Canter, bound and hop have a flight; the walk always has a foot down, mostly three.
    const legs = sheep();
    for (const gait of GAITS) {
      const stride = quadStride(legs, gait, QUAD_GAITS[gait].pace * quadHeight(legs));
      let flight = 0;
      let three = 0;
      for (let k = 0; k < N; k++) {
        const p = quadGait(legs, gait, k / N, stride);
        const down = p.planted.filter(Boolean).length;
        if (down === 0) flight++;
        if (down >= 3) three++;
      }
      if (gait === 'walk') {
        expect(flight).toBe(0);
        expect(three / N).toBeGreaterThan(0.5);
      }
      if (gait === 'canter' || gait === 'bound' || gait === 'hop') expect(flight).toBeGreaterThan(0);
    }
  });

  it('every angle stays inside its joint range, and the hind leg folds back, the foreleg forward', () => {
    for (const [name, make] of BUILDS) {
      const legs = make();
      const poses = [
        ...GAITS.flatMap((g) => {
          const stride = quadStride(legs, g, QUAD_GAITS[g].pace * quadHeight(legs));
          return Array.from({ length: N }, (_, k) => quadGait(legs, g, k / N, stride));
        }),
        ...(['stand', 'cock', 'lie'] as const).map((r) => quadRest(legs, r, 0.3)),
      ];
      for (const p of poses)
        for (let i = 0; i < 4; i++) {
          const leg = legs[i]!;
          const a = p.upper[i]!;
          const fold = leg.bend * (a - p.lower[i]!);
          expect(a, `${name} upper ${i}`).toBeGreaterThanOrEqual(leg.swing[0] - 1e-9);
          expect(a, `${name} upper ${i}`).toBeLessThanOrEqual(leg.swing[1] + 1e-9);
          expect(fold, `${name} fold ${i}`).toBeGreaterThanOrEqual(leg.fold[0] - 1e-9);
          expect(fold, `${name} fold ${i}`).toBeLessThanOrEqual(leg.fold[1] + 1e-9);
        }
    }
    expect(sheep()[0].bend).toBe(1);
    expect(sheep()[2].bend).toBe(-1);
    // The hock stands behind the hip.
    const hind = sheep()[2];
    expect(Math.sin(hind.rest[0])).toBeLessThan(0);
  });

  it('a faster pace takes a longer stride, never beyond the legs reach', () => {
    const legs = sheep();
    const slow = quadStride(legs, 'walk', 0.05);
    const fast = quadStride(legs, 'walk', 0.2);
    expect(fast).toBeGreaterThan(slow);
    expect(quadStride(legs, 'walk', 50)).toBeLessThan(0.3);
  });

  it('rests: square, a hind leg cocked on three, lying low', () => {
    const legs = sheep();
    const stand = quadRest(legs, 'stand', 0);
    for (let i = 0; i < 4; i++) {
      expect(stand.upper[i]).toBeCloseTo(legs[i]!.rest[0], 6);
      expect(stand.lower[i]).toBeCloseTo(legs[i]!.rest[1], 6);
    }
    const cock = quadRest(legs, 'cock', 0);
    expect(cock.planted.filter(Boolean).length).toBe(3);
    expect(cock.miss).toBeLessThan(1e-9);
    expect(quadFoot(legs, cock, 2)[1]).toBeGreaterThan(0);
    const lie = quadRest(legs, 'lie', 0);
    expect(lie.rise).toBeLessThan(-0.5 * quadHeight(legs));
  });

  it('poseQuad puts the parts where the sums put the feet', () => {
    const art = animalArt('sheep', 0, 'far');
    const { legs, limbs } = art.quad!;
    const out = newQuadMatrices();
    const base = new Matrix4();
    for (const gait of GAITS) {
      const stride = quadStride(legs, gait, QUAD_GAITS[gait].pace * quadHeight(legs));
      for (let k = 0; k < 16; k++) {
        const pose = quadGait(legs, gait, k / 16, stride);
        poseQuad(legs, limbs, pose, base, out);
        for (let i = 0; i < 4; i++) {
          const f = quadFoot(legs, pose, i);
          // The lower part's end is built at its own length and scaled to the bone.
          const end = new Vector3(0, -limbs.built.lower, 0).applyMatrix4(out.lower[i]!);
          expect(end.distanceTo(new Vector3(...f))).toBeLessThan(1e-6);
          // The upper's end meets the lower's top: the joint.
          const top = new Vector3(0, 0, 0).applyMatrix4(out.lower[i]!);
          const built = i < 2 ? limbs.built.upperFore : limbs.built.upperHind;
          const knee = new Vector3(0, -built, 0).applyMatrix4(out.upper[i]!);
          expect(knee.distanceTo(top)).toBeLessThan(1e-6);
        }
      }
    }
  });

  it('P11H: the farm animals walk at their own stride, feet planted, at an unhurried beat', () => {
    const hz: Record<string, number> = {};
    for (const kind of ['sheep', 'cow', 'pony'] as const) {
      const a = animalArt(kind, 0, 'far');
      const legs = a.quad!.legs;
      const stride = Math.min(a.stride, quadStride(legs, 'walk', 1e3));
      const pose = newQuadPose();
      for (let k = 0; k < N; k++) {
        quadGait(legs, 'walk', k / N, stride, pose);
        expect(pose.miss, `${kind} walk at ${k}`).toBeLessThan(1e-9);
      }
      hz[kind] = a.pace / stride;
    }
    expect(hz.sheep).toBeGreaterThanOrEqual(0.9);
    expect(hz.sheep).toBeLessThanOrEqual(1.2);
    expect(hz.cow).toBeLessThan(hz.sheep!);
  });

  it('P11H: kneeling on the forelegs, the hind standing, and poses blending between', () => {
    for (const [name, make] of BUILDS) {
      const legs = make();
      const stand = quadRest(legs, 'stand', 0);
      const kneel = quadRest(legs, 'kneel', 0);
      const lie = quadRest(legs, 'lie', 0);
      expect(kneel.miss, name).toBeLessThan(1e-6);
      expect(kneel.pitch, name).toBeGreaterThan(0.1);
      expect(kneel.rise).toBeLessThan(stand.rise);
      expect(kneel.rise).toBeGreaterThan(lie.rise);
      expect(Math.abs(quadFoot(legs, kneel, 2)[1]), `${name} hind foot down`).toBeLessThan(1e-6);
      const mid = mixQuadPose(stand, lie, 0.5);
      expect(mid.rise).toBeCloseTo((stand.rise + lie.rise) / 2, 9);
      expect(mid.upper[0]).toBeCloseTo((stand.upper[0]! + lie.upper[0]!) / 2, 9);
      // The ends are the poses themselves, and a blend may write over its first pose.
      expect(mixQuadPose(stand, lie, 0).rise).toBe(stand.rise);
      const into = quadRest(legs, 'stand', 0);
      mixQuadPose(into, lie, 1, into);
      expect(into.rise).toBeCloseTo(lie.rise, 12);
    }
  });
});
