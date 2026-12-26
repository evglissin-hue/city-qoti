import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  dogGait,
  dogGaitFor,
  dogLookFor,
  dogRest,
  dogScratch,
  dogSolve,
  dogStride,
  newDogLook,
  newDogPose,
  type DogGait,
  type DogRest,
} from './dogMotion';
import { flexPoint } from './flex';
import { dogArt, newDogMatrices, poseDog, wolfArt } from './kits/dogs';
import { quadHeight } from './quadGait';

const CAP: Record<DogGait, number> = { walk: 1.9, trot: 2.6, gallop: 2.9 };

describe('dogGaitFor', () => {
  const legs = dogArt(0, 'far').quad.legs;
  const h = quadHeight(legs);

  it('walks slowly, trots at heel, and keeps each gait within its cadence', () => {
    expect(dogGaitFor(legs, 1 * h, CAP, 'trot').gait).toBe('walk');
    expect(dogGaitFor(legs, 5 * h, CAP, 'trot').gait).toBe('trot');
    for (let r = 0.5; r < 15; r += 0.5) {
      const g = dogGaitFor(legs, r * h, CAP, 'trot');
      expect(g.rate).toBeLessThanOrEqual(CAP[g.gait] + 1e-9);
      // The feet keep up (no slide) until the gallop's own cap.
      if (g.gait !== 'gallop') expect(r * h - g.rate * g.stride).toBeLessThan(1e-9);
    }
  });

  it('goes up a gait when the cadence is spent, rather than letting the stride outrun the feet', () => {
    // At 9 leg heights a second the trot would pass its cap: a gallop, even with a trot asked for.
    expect(dogGaitFor(legs, 9 * h, CAP, 'trot').gait).toBe('gallop');
  });
});

describe('a dog on its own bones', () => {
  const PACE: Record<DogGait, number> = { walk: 2.8, trot: 9, gallop: 20 };

  it('keeps every planted paw where it was put, on the ground, in every gait', () => {
    for (const a of [
      dogArt(0, 'near'),
      dogArt(2, 'near'),
      dogArt(4, 'near'),
      dogArt(6, 'near'),
      wolfArt(0, 'near'),
    ]) {
      const { legs, limbs } = a.quad;
      const h = quadHeight(legs);
      const m = newDogMatrices();
      const pose = newDogPose();
      for (const gait of ['walk', 'trot', 'gallop'] as const) {
        const { stride } = dogStride(legs, PACE[gait] * h);
        const at: (Vector3 | null)[] = [null, null, null, null];
        for (let k = 0; k <= 60; k++) {
          dogGait(legs, gait, k / 60, stride, pose);
          poseDog(a, pose, newDogLook(), new Matrix4().makeTranslation(0, 0, (stride * k) / 60), m);
          expect(pose.miss / h, gait).toBeLessThan(0.002);
          for (let i = 0; i < 4; i++) {
            if (!pose.planted[i]) {
              at[i] = null;
              continue;
            }
            // The toes' joint of the lower part, through its bend and its matrix: over the sole, and it does not slide.
            const leg = legs[i]!;
            const M = i < 2 ? limbs.built.lower : leg.bones[2];
            const toes = new Vector3(
              ...flexPoint(m.bend.lower[i]!, [0, -M * Math.cos(leg.stand[2]), M * Math.sin(leg.stand[2])]),
            ).applyMatrix4(m.lower[i]!);
            const was = (at[i] ??= toes.clone());
            // (It rolls over them as it leaves.)
            expect(Math.abs(toes.z - was.z) / h, `${gait} leg ${i}`).toBeLessThan(0.08);
            expect(toes.y / h, `${gait} leg ${i}`).toBeGreaterThan(0.02);
            expect(toes.y / h, `${gait} leg ${i}`).toBeLessThan(0.14);
          }
        }
      }
    }
  });

  it('carries its body smoothly: no gait drops it from one moment to the next', () => {
    for (const a of [dogArt(0, 'far'), wolfArt(0, 'far')]) {
      const { legs } = a.quad;
      const h = quadHeight(legs);
      for (const gait of ['walk', 'trot', 'gallop'] as const) {
        const { stride } = dogStride(legs, PACE[gait] * h);
        let was: number | null = null;
        for (let k = 0; k <= 200; k++) {
          const { rise } = dogSolve(legs, dogGait(legs, gait, k / 200, stride));
          if (was !== null) expect(Math.abs(rise - was) / h, `${gait} ${k}`).toBeLessThan(0.015);
          was = rise;
        }
      }
    }
  });

  it('scratches with its leg outside its body: out at the hip, up beside the flank and down the same way', () => {
    for (const v of [0, 2, 4, 6]) {
      const a = dogArt(v, 'near');
      const { legs } = a.quad;
      const h = quadHeight(legs);
      const leg = legs[2];
      const [U, , M] = leg.bones;
      const [s0, , s2] = leg.stand;
      a.body.computeBoundingBox();
      const broad = a.body.boundingBox!.max.x;
      const m = newDogMatrices();
      const pose = newDogPose();
      let was: Vector3[] | null = null;
      for (let k = 0; k <= 108; k++) {
        poseDog(a, dogScratch(legs, k / 108, pose), newDogLook(), new Matrix4(), m);
        const [stifle, hock, toes] = [
          new Vector3(0, -U * Math.cos(s0), U * Math.sin(s0)).applyMatrix4(m.upper[2]!),
          new Vector3().applyMatrix4(m.lower[2]!),
          new Vector3(0, -M * Math.cos(s2), M * Math.sin(s2)).applyMatrix4(m.lower[2]!),
        ];
        const joints = [stifle, hock, toes];
        // Never nearer the middle than its hip stands, the hock clear of the ribs while the foot rakes at the neck.
        for (const j of joints) expect(j.x / leg.pivot[0], `${v} at ${k}`).toBeGreaterThan(1);
        if (k > 24 && k < 86) {
          expect(hock.x / broad, `${v} at ${k}`).toBeGreaterThan(1.1);
          expect(toes.y / h, `${v} at ${k}`).toBeGreaterThan(0.8);
        }
        // (At sixty pictures a second the quickest moves 0.114 of its height in one.)
        if (was) for (const i of [0, 1, 2]) expect(joints[i]!.distanceTo(was[i]!) / h).toBeLessThan(0.13);
        was = joints;
      }
    }
  });

  it('rests on the ground, not in it, and its bones keep their lengths', () => {
    const { legs } = dogArt(2, 'far').quad;
    const h = quadHeight(legs);
    for (const rest of ['stand', 'sit', 'down', 'flop', 'curl', 'bow', 'scratch'] as DogRest[]) {
      const p = dogSolve(legs, dogRest(legs, rest, 0.3));
      expect(p.miss / h, rest).toBeLessThan(0.02);
      for (let i = 0; i < 4; i++) {
        expect(p.feet[i]![1] / h, rest).toBeGreaterThan(-0.05);
        for (const v of [p.upper[i], p.mid[i], p.lower[i], p.hoof[i]])
          expect(Number.isFinite(v), rest).toBe(true);
      }
    }
  });

  it('sits with its tail on the ground behind it, whatever tail it has', () => {
    const base = new Matrix4().makeTranslation(3, 0.4, 7).multiply(new Matrix4().makeRotationY(0.7));
    const [end, root] = [new Vector3(), new Vector3()];
    for (let v = 0; v < 8; v += 2) {
      const a = dogArt(v, 'far');
      const { length, way } = a.tailWhip;
      for (const t of [0, 0.2, 0.4, 0.6, 0.8]) {
        const m = poseDog(a, dogRest(a.quad.legs, 'sit', t), dogLookFor('sit', t), base, newDogMatrices());
        const p = flexPoint(m.bend.tail, [0, length * Math.sin(way), length * Math.cos(way)]);
        const own = base.clone().invert().multiply(m.tail);
        end.set(...p).applyMatrix4(own);
        root.set(0, 0, 0).applyMatrix4(own);
        // (Two fingers over it is its own half thickness.)
        expect(end.y, `${v} at ${t}`).toBeGreaterThan(0.01);
        expect(end.y, `${v} at ${t}`).toBeLessThan(0.06);
        expect(end.z, `${v} at ${t}`).toBeLessThan(root.z - 0.6 * length);
      }
    }
  });
});
