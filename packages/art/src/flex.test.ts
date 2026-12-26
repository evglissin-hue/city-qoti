// The bends' sums: what stays, what is carried whole, and the shader's copy saying the same.
import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  FLEX,
  FLEX_VERTEX_HEAD,
  flexMatrix,
  flexPoint,
  neckRun,
  newFlex,
  setBack,
  setHide,
  setJoint,
  setLimb,
  setNeck,
  setWhip,
  type Flex,
} from './flex';
import type { V3 } from './geometry';

const gap = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('how a part bends', () => {
  it('none of it moves without a bend, and a turn of nought moves nothing', () => {
    const p: V3 = [0.03, 0.4, 0.2];
    for (const x of [
      newFlex(),
      setBack(newFlex(), 0.3, 0, 0.2, 0, 0, 0, 1),
      setJoint(newFlex(), 0.3, 0.1, 0.05, 0.4, 0),
      setLimb(newFlex(), 0.3, 0.1, 0.05, 0.08, 0),
      setNeck(newFlex(), 0.35, 0.15, neckRun(0.17, 0.3), 0, 0),
      setWhip(newFlex(), 0.45, -0.3, 0.3, -Math.PI / 2, 0),
    ])
      expect(gap(flexPoint(x, p), p)).toBeLessThan(1e-9);
  });

  it('a neck stays where it grows from the shoulders, and carries its head whole', () => {
    const run = neckRun(0.17, 0.3);
    const x = setNeck(newFlex(), 0.35, 0.15, run, 1.1, -0.4, 0.3);
    // Behind the root nothing moves: the chest it grows out of is another part.
    const back: V3 = [0.02, 0.3, 0.09];
    expect(gap(flexPoint(x, back), back)).toBeLessThan(1e-9);
    // Two points of the face keep their distance, and the face is turned by the two joints together.
    const [a, b]: [V3, V3] = [
      [0.02, 0.36, 0.44],
      [-0.01, 0.33, 0.5],
    ];
    const [fa, fb] = [flexPoint(x, a), flexPoint(x, b)];
    expect(gap(fa, fb)).toBeCloseTo(gap(a, b), 9);
    expect(fa[1]).toBeLessThan(a[1] - 0.15);
    const nod = flexMatrix(setNeck(newFlex(), 0.35, 0.15, run, 1.1, -0.4), a, new Matrix4());
    const face = new Vector3(0, 0, 1).transformDirection(nod);
    expect(Math.atan2(-face.y, face.z)).toBeCloseTo(0.7, 6);
  });

  it('the turn a bend gives what hangs on it puts that where the bend does', () => {
    const p: V3 = [0.02, 0.31, 0.21];
    for (const x of [
      setBack(newFlex(), 0.3, 0.02, 0.2, 0.2, 0.1, -0.1, 1.05),
      setJoint(newFlex(), 0.3, 0.2, 0.05, 0.4, 0.5, 0.1),
      setLimb(newFlex(), 0.28, 0.2, 0.05, 0.08, 0.4, 0.05, 0.02),
      setNeck(newFlex(), 0.28, 0.15, neckRun(0.17, 0.3), 0.8, 0.2, 0.2),
      setWhip(newFlex(), 0.35, 0.1, 0.3, -1.2, 0.3, 0, 0.6),
    ]) {
      const m = flexMatrix(x, p, new Matrix4());
      const at = new Vector3(...p).applyMatrix4(m);
      expect(gap([at.x, at.y, at.z], flexPoint(x, p)), `${x.at[3]}`).toBeLessThan(1e-9);
    }
  });

  it('a tail that hangs down swings aside by its roll, as long as it was', () => {
    const x = setWhip(newFlex(), 0.45, -0.3, 0.3, -Math.PI / 2, 0, 0, 0.9);
    const tip = flexPoint(x, [0, 0.15, -0.3]);
    expect(tip[0]).toBeGreaterThan(0.08);
    // Along its curve it keeps its length.
    let sum = 0;
    let last = flexPoint(x, [0, 0.45, -0.3]);
    for (let k = 1; k <= 40; k++) {
      const next = flexPoint(x, [0, 0.45 - (0.3 * k) / 40, -0.3]);
      sum += gap(last, next);
      last = next;
    }
    expect(sum).toBeCloseTo(0.3, 3);
  });

  it('a hide carries the number of its map without changing how it bends', () => {
    const plain = setBack(newFlex(), 0.3, 0.02, 0.2, 0.2, 0.1, -0.1, 1.05);
    const pied: Flex = { f: [...plain.f], at: [...plain.at] };
    setHide(pied, 23);
    expect(Math.round((pied.at[3] % 1) * 100)).toBe(23);
    const p: V3 = [0.05, 0.4, 0.17];
    expect(gap(flexPoint(pied, p), flexPoint(plain, p))).toBe(0);
    expect(FLEX.back + 0.4).toBeLessThan(1.5);
  });

  it('writes whole GLSL: no stray template text', () => {
    expect(FLEX_VERTEX_HEAD).not.toMatch(/\$\{|undefined|NaN/);
  });
});
