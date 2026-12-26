// The brushes for a body with a coat on it (kits/pelt.ts): a form runs through the sections it is drawn by, its light is
// whole, and what grows on it grows from its skin.
import { describe, expect, it } from 'vitest';
import type { V3 } from './geometry';
import { norm, sub } from './kits/coat';
import { onForm, painted, Pelt, through, trunk, washed } from './kits/pelt';

const BARREL = trunk([
  [-0.5, 0.9, 0.6, 0.75, 0.1],
  [-0.2, 1, 0.5, 0.74, 0.2],
  [0.2, 1, 0.45, 0.72, 0.22, 0.2],
  [0.5, 0.9, 0.6, 0.74, 0.1],
]);

describe('a form', () => {
  it('runs through the sections it is drawn by, and never thinner than nothing between them', () => {
    const at = through(BARREL, [0, 1, 2, 3]);
    at.forEach((s, i) => {
      for (const k of ['y', 'z', 'w', 'up', 'down'] as const) expect(s[k]).toBeCloseTo(BARREL[i]![k], 9);
    });
    for (const s of through(BARREL, 40))
      for (const k of ['w', 'up', 'down'] as const) expect(s[k]).toBeGreaterThan(0);
  });

  it('is closed and lit whole: every normal a unit one that looks out', () => {
    const g = new Pelt(1)
      .form(BARREL, { rings: 9, seg: 12, ends: [0.05, 0.05], plumb: [0, 1, 0], paint: 0x808080 })
      .build();
    const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
    // (Every edge is met by another face: the volume under it is that of the whole.)
    let volume = 0;
    for (let i = 0; i < p.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k) - 0.72, p.getZ(i + k)] as V3);
      volume +=
        (a![0] * (b![1] * c![2] - b![2] * c![1]) -
          a![1] * (b![0] * c![2] - b![2] * c![0]) +
          a![2] * (b![0] * c![1] - b![1] * c![0])) /
        6;
    }
    expect(volume).toBeGreaterThan(0.12);
    expect(volume).toBeLessThan(0.16);
    for (let i = 0; i < p.count; i++) {
      expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 4);
      const out = n.getX(i) * p.getX(i) + n.getY(i) * (p.getY(i) - 0.73);
      if (Math.abs(p.getZ(i)) < 0.4) expect(out).toBeGreaterThan(-0.02);
    }
  });

  it('gives a place on its skin with the way out of it and the way along it', () => {
    const q = onForm(BARREL, 1.5, Math.PI / 2, 0.01, [0, 1, 0]);
    expect(q.p[0]).toBeGreaterThan(0.2);
    expect(q.n[0]).toBeGreaterThan(0.9);
    expect(q.way[2]).toBeGreaterThan(0.9);
    expect(onForm(BARREL, 1.5, -Math.PI / 2, 0.01, [0, 1, 0]).p[0]).toBeCloseTo(-q.p[0], 6);
  });

  it('leans each section as it says, for a leg whose bones do not run straight', () => {
    const leg = [
      { y: 0, z: 0, w: 0.1, up: 0.1, down: 0.1, lean: 0 },
      { y: -1, z: 0.4, w: 0.1, up: 0.1, down: 0.1, lean: 0.5 },
    ];
    const front = onForm(leg, 1, 0, 0, 'lean').p;
    expect(front[1]).toBeCloseTo(-1 + 0.1 * Math.sin(0.5), 6);
    expect(front[2]).toBeCloseTo(0.4 + 0.1 * Math.cos(0.5), 6);
  });
});

describe('a coat', () => {
  const coat = {
    ground: 0x111111,
    marks: [
      { at: (p: V3) => p[1], paint: 0x222222 },
      { at: (p: V3) => p[2], paint: 0x333333 },
    ],
  };

  it('reads its markings in turn, the last one on top', () => {
    const at = painted(coat);
    expect(at([0, -1, -1], [0, 1, 0])).toBe(0x111111);
    expect(at([0, 1, -1], [0, 1, 0])).toBe(0x222222);
    expect(at([0, 1, 1], [0, 1, 0])).toBe(0x333333);
  });

  it('far off is the same paint, with only the last markings keeping an edge', () => {
    const w = washed(coat, 1);
    expect(w.marks).toHaveLength(1);
    expect(painted(w)([0, 1, 1], [0, 1, 0])).toBe(0x333333);
    expect(painted(w)([0, 1, -1], [0, 1, 0])).toBe(0x222222);
    expect(washed(coat).marks).toHaveLength(0);
  });
});

describe('an ear', () => {
  it('is a cup: as deep as it is said to be, its lining toward the hollow and its back away from it', () => {
    for (const side of [
      [1, 0, 0],
      [0.7, 0, 0.7],
    ] as V3[]) {
      const g = new Pelt(1)
        .leaf({
          line: [
            [0, 0, 0],
            [0, 0.5, 0],
            [0, 1, 0],
          ],
          wide: [0.2, 0.2, 0.2],
          side,
          out: [0, 0, -1],
          cup: [1.2, 1.2, 1.2],
          cuts: [6, 4],
          outer: 0xff0000,
          inner: 0x0000ff,
        })
        .build();
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      expect(max.x - min.x).toBeCloseTo(0.4, 5);
      expect(max.z - min.z).toBeCloseTo(0.24, 5);
      const [p, c] = [g.getAttribute('position'), g.getAttribute('color')];
      for (let i = 0; i < p.count; i += 3) {
        const [a, b, d] = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)] as V3);
        const [e, f] = [sub(b!, a!), sub(d!, a!)];
        // The way the face looks, level, against the way to it from the middle of the hollow.
        const [nx, nz] = [e[1] * f[2] - e[2] * f[1], e[0] * f[1] - e[1] * f[0]];
        const [x, z] = [(a![0] + b![0] + d![0]) / 3, (a![2] + b![2] + d![2]) / 3];
        const away = nx * x + nz * (z - 0.3);
        expect(Math.sign(away)).toBe(c.getX(i) > c.getZ(i) ? 1 : -1);
      }
    }
  });
});

describe('long hair', () => {
  it('grows from where it is put, a tuft a place, and hangs no farther than it is long', () => {
    const places = [0, 1, 2, 3].map((i) => ({
      p: [i, 0, 0] as V3,
      n: [0, 0, 1] as V3,
      way: [0, -1, 0] as V3,
    }));
    const h = new Pelt(1).locks(places, { long: 0.4, w: 0.05, paint: 0x808080 });
    expect(h.triangles).toBe(4 * 3);
    const g = h.build();
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeLessThan(0.1);
    expect(g.boundingBox!.min.y).toBeGreaterThan(-0.4 * 1.31);
  });

  it('hangs in a fringe seen from both sides', () => {
    const h = new Pelt(1).fringe(
      [
        [0, 0, 0],
        [0, 0, 1],
      ],
      () => [0, -0.2, 0],
      { tufts: 4, lit: norm([1, 0.3, 0]), paint: 0x808080, plain: true },
    );
    expect(h.triangles).toBe(4 * 3 * 2);
  });
});
