// The two bends a neck and a pair of wings are made of (flex.ts): what is to stay still stays still, what is stiff
// stays stiff, and nothing stretches.
import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { flexMatrix, flexPoint, newFlex, setNeck, setWings } from './flex';
import type { V3 } from './geometry';

const far = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const at = (x: ReturnType<typeof newFlex>, p: V3): V3 => flexPoint(x, p, [0, 0, 0]);

describe('a neck and its head', () => {
  const [y, z, len, way] = [0.1, 0.05, 0.08, 0.9];
  const along = (u: number, off = 0): V3 => [
    0,
    y + Math.sin(way) * u * len + Math.cos(way) * off,
    z + Math.cos(way) * u * len - Math.sin(way) * off,
  ];
  const neck = setNeck(newFlex(), y, z, len, way, 1.1, 0.6, -0.7);

  it('stands still at its root and is as it was built with no turn in it', () => {
    for (const p of [along(0), along(-0.4, 0.02), along(-1, -0.03)])
      expect(far(at(neck, p), p)).toBeLessThan(1e-9);
    const none = setNeck(newFlex(), y, z, len, way, 0, 0, 0);
    for (const u of [0.2, 0.8, 1.3]) expect(far(at(none, along(u, 0.01)), along(u, 0.01))).toBeLessThan(1e-9);
  });

  it('keeps its length, and the head on it keeps its shape', () => {
    let run = 0;
    let last = at(setNeck(newFlex(), y, z, len, way, 1.1), along(0));
    for (let k = 1; k <= 60; k++) {
      const p = at(setNeck(newFlex(), y, z, len, way, 1.1), along(k / 60));
      run += far(p, last);
      last = p;
    }
    expect(run).toBeCloseTo(len, 4);
    const [a, b, c] = [along(1.3, 0.02), along(1.6, -0.03), [0.02, y + 0.12, z + 0.09] as V3];
    for (const [p, q] of [
      [a, b],
      [b, c],
      [a, c],
    ] as const)
      expect(far(at(neck, p), at(neck, q))).toBeCloseTo(far(p, q), 6);
  });

  it('carries what is fixed to the head with it', () => {
    const root = along(1.4, 0.03);
    const m = flexMatrix(neck, root, new Matrix4());
    for (const p of [root, along(1.5, 0.05), along(1.7, -0.02)]) {
      const v = new Vector3(...p).applyMatrix4(m);
      expect(far([v.x, v.y, v.z], at(neck, p))).toBeLessThan(1e-6);
    }
  });
});

describe('a pair of wings', () => {
  const [x, y, len] = [0.03, 0.01, 0.2];
  const wings = setWings(newFlex(), x, y, len, 0.5, 0.4, 0.3, 0.2);

  it('leave the body between them alone', () => {
    for (const p of [
      [0, 0.03, 0.1],
      [0.029, -0.02, 0],
      [-0.029, 0.01, -0.05],
    ] as V3[])
      expect(far(at(wings, p), p)).toBeLessThan(1e-9);
  });

  it('go up together, back together, and keep their length', () => {
    const [l, r] = [at(wings, [x + len, y, 0]), at(wings, [-x - len, y, 0])];
    expect(l[0]).toBeCloseTo(-r[0], 9);
    expect(l[1]).toBeCloseTo(r[1], 9);
    expect(l[2]).toBeCloseTo(r[2], 9);
    expect(l[1]).toBeGreaterThan(y + 0.05);
    expect(l[2]).toBeLessThan(-0.01);
    const beat = setWings(newFlex(), x, y, len, 0, 0.9);
    let run = 0;
    let last: V3 = [x, y, 0];
    for (let k = 1; k <= 60; k++) {
      const p = at(beat, [x + (len * k) / 60, y, 0]);
      run += far(p, last);
      last = p;
    }
    expect(run).toBeCloseTo(len, 4);
  });
});
