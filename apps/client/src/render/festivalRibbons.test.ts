import { MAYPOLE } from '@qoti/art';
import { describe, expect, it } from 'vitest';
import { idleEnd, layRibbon, ribbonGeometry, ribbonLine, type Pole, type Ribbon } from './festivalRibbons';

const pole: Pole = { x: 10, y: 2, z: 20, top: MAYPOLE.height };
const held = (passed: number): Ribbon => ({
  tied: 1,
  round: passed * 0.4,
  passed,
  x: 10.9,
  y: 2.46,
  z: 20.2,
  heading: 0.5,
});
const point = (l: Float64Array, i: number): [number, number, number] => [
  l[i * 3]!,
  l[i * 3 + 1]!,
  l[i * 3 + 2]!,
];

describe('a ribbon of the maypole', () => {
  it('comes from under the wreath, and down the plait as far as it has been danced', () => {
    let last = Infinity;
    for (const passed of [0, 2, 7]) {
      const line = ribbonLine(pole, held(passed), 0, 3);
      const top = point(line, 0);
      expect(Math.hypot(top[0] - pole.x, top[2] - pole.z)).toBeLessThan(0.05);
      expect(top[1]).toBeCloseTo(pole.y + 1.45, 5);
      const leaves = point(line, 5);
      expect(Math.hypot(leaves[0] - pole.x, leaves[2] - pole.z)).toBeLessThan(0.05);
      expect(leaves[1]).toBeLessThan(last);
      last = leaves[1];
    }
    // The longest plait ends well over anybody's head.
    expect(last).toBeGreaterThan(pole.y + 0.9);
  });

  it('is in the hand it is held in, and its end hangs from there', () => {
    const r = held(3);
    const line = ribbonLine(pole, r, 1, 8.2);
    const n = line.length / 3;
    let near = Infinity;
    for (let i = 0; i < n; i++) {
      const [x, y, z] = point(line, i);
      near = Math.min(near, Math.hypot(x - r.x, y - r.y, z - r.z));
      expect(y).toBeGreaterThan(pole.y + 0.2);
    }
    expect(near).toBeLessThan(1e-6);
    const end = point(line, n - 1);
    expect(end[1]).toBeLessThan(r.y - 0.1);
  });

  it('hangs by the pole and off the ground while nobody has come for it', () => {
    const end = { x: 0, y: 0, z: 0 };
    idleEnd(pole, 2, end);
    expect(Math.hypot(end.x - pole.x, end.z - pole.z)).toBeLessThan(0.2);
    expect(end.y).toBeGreaterThan(pole.y + 0.15);
  });

  it('is one piece of cloth for all of them, as wide as it is said to be', () => {
    const g = ribbonGeometry(16);
    expect(g.index!.count / 3).toBeLessThan(700);
    for (let k = 0; k < 16; k++) layRibbon(g, k, pole, held(k % 8), 1.5, 0.02);
    const p = g.getAttribute('position');
    const q = g.getAttribute('normal');
    for (let i = 0; i < p.count; i += 2) {
      const [dx, dy, dz] = [p.getX(i) - p.getX(i + 1), p.getY(i) - p.getY(i + 1), p.getZ(i) - p.getZ(i + 1)];
      expect(Math.hypot(dx, dy, dz)).toBeCloseTo(0.02, 4);
      expect(Math.hypot(q.getX(i), q.getY(i), q.getZ(i))).toBeCloseTo(1, 4);
    }
  });
});
