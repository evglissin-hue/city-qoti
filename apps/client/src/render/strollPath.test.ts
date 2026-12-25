import { describe, expect, it } from 'vitest';
import { HALF_APART, StrollPath, type OnPath } from './strollPath';

const S = 192;
const at = (x: number, z: number): number => z * S + x;
/** East along a street, then south down another. */
const corner = [
  ...Array.from({ length: 10 }, (_, i) => at(20 + i, 40)),
  ...Array.from({ length: 10 }, (_, i) => at(29, 41 + i)),
];

const turn = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));

describe('the line of a walk', () => {
  it('goes by the middle of the tiles and round the corner, never a sudden turn', () => {
    const p = new StrollPath(corner);
    expect(p.end).toBe(19);
    expect(p.at(5).z).toBeCloseTo(40.5, 5);
    expect(p.at(5).heading).toBeCloseTo(Math.PI / 2, 5);
    expect(p.at(15).heading).toBeCloseTo(0, 5);
    let last: OnPath = { ...p.at(0) };
    for (let s = 0.05; s <= p.end; s += 0.05) {
      const now = p.at(s);
      expect(turn(last.heading, now.heading)).toBeLessThan(0.12);
      expect(Math.hypot(now.x - last.x, now.z - last.z)).toBeLessThan(0.056);
      last = { ...now };
    }
  });

  it('keeps the two of them side by side, the first on the left', () => {
    const p = new StrollPath(corner);
    // Eastward, left is north.
    const left = p.beside(5, -HALF_APART);
    const right = p.beside(5, HALF_APART);
    expect(left.z).toBeLessThan(right.z);
    expect(right.z - left.z).toBeCloseTo(HALF_APART * 2, 5);
  });

  it('goes round a lamp post in the road, on one side of it, and comes back', () => {
    const post = { x: 24.6, z: 40.55, r: 0.06 };
    const p = new StrollPath(corner, [post]);
    let least = Infinity;
    for (let s = 0; s <= 9; s += 0.1) {
      const q = p.at(s);
      least = Math.min(least, Math.hypot(q.x - post.x, q.z - post.z));
    }
    // Room for the nearer of the two to pass it without a sleeve on it.
    expect(least).toBeGreaterThan(HALF_APART + 0.06);
    expect(Math.abs(p.at(1).z - 40.5)).toBeLessThan(0.08);
    expect(Math.abs(p.at(8).z - 40.5)).toBeLessThan(0.1);
  });

  it('stands still at its ends, and is nothing for no way at all', () => {
    const p = new StrollPath(corner);
    expect(p.at(-3)).toEqual(p.at(0));
    expect(p.at(99)).toEqual(p.at(19));
    expect(new StrollPath([]).at(2)).toEqual({ x: 0, z: 0, heading: 0 });
    expect(new StrollPath([at(3, 4)]).at(0)).toMatchObject({ x: 3.5, z: 4.5 });
  });

  it('comes back up a street it went down on its own right, turning round in a curve', () => {
    const down = Array.from({ length: 8 }, (_, i) => at(30, 50 + i));
    const way = [...down, ...down.slice(0, -1).reverse()];
    const p = new StrollPath(way);
    expect(p.turns).toEqual([7]);
    // South with -x on the right, north with +x.
    expect(p.at(3).x).toBeLessThan(30.42);
    expect(p.at(11).x).toBeGreaterThan(30.58);
    let last = { ...p.at(0) };
    for (let s = 0.05; s <= p.end; s += 0.05) {
      const now = p.at(s);
      expect(Math.hypot(now.x - last.x, now.z - last.z)).toBeLessThan(0.07);
      last = { ...now };
    }
  });
});
