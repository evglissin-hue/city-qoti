// Ivy, garden hedges and the reed bed laid in dabs (`kits/details.ts`, `kits/greens.ts`). The
// helpers run inside building kits that draw everything after them from the same random stream, so
// the hard constraint is that they draw exactly as many times as the code they replaced: the
// reference bodies below are copies of today's, and the tests compare draw counts and far levels.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Dabs from './dabs';
import { plantingOf, seeded, ShapeBuilder, vary, type Lod } from './geometry';
import { kitById } from './kits';
import { hedgeRun, ivyLeaves, ivyPart, IVY, IVY_LIGHT } from './kits/details';
import { HEDGE_PART } from './kits/hedges';
import { facePoint, type Face } from './kits/parts';
import { SURFACE } from './surface';

const dabCalls: { size: number; lift?: number | undefined; count: number }[] = [];
vi.mock('./dabs', async (importOriginal) => {
  const real = await importOriginal<typeof Dabs>();
  return {
    ...real,
    brushDabs: (...args: Parameters<typeof real.brushDabs>) => {
      dabCalls.push({ size: args[2].size, lift: args[2].lift, count: args[2].count });
      return real.brushDabs(...args);
    },
  };
});
afterEach(() => (dabCalls.length = 0));

/** A random stream that counts its draws. */
function counted(seed: number): { rnd: () => number; draws: () => number } {
  const base = seeded(seed);
  let n = 0;
  return {
    rnd: () => {
      n++;
      return base();
    },
    draws: () => n,
  };
}

/** Today's ivy (before V2B), as the reference for draws and nothing else. */
function refIvy(s: ShapeBuilder, f: Face, u0: number, u1: number, top: number, rnd: () => number): void {
  s.nearOnly(() => {
    s.surface(SURFACE.leaf);
    const n = Math.max(4, Math.round((u1 - u0) * 9 + top * 7));
    for (let i = 0; i < n; i++) {
      const t = rnd();
      const y = 0.04 + Math.sqrt(t) * top;
      const spread = (1 - (y / top) * 0.6) * (u1 - u0);
      const u = u0 + (u1 - u0) * 0.5 + (rnd() - 0.5) * spread;
      const p = facePoint(f, u, y, 0.03);
      const r = 0.045 + rnd() * 0.04;
      s.blob(p[0], p[1], p[2], r, r * 0.9, r, vary(rnd() < 0.5 ? IVY : IVY_LIGHT, rnd, 0.8), 0);
    }
    s.surface(SURFACE.plain);
  });
}

const LODS: Lod[] = ['high', 'low'];
const FACES: Face[] = [
  { dir: 'z+', plane: 1.2 },
  { dir: 'x-', plane: 0.3 },
  { dir: 'x+', plane: 2 },
];
const RUNS: [[number, number], [number, number]][] = [
  [
    [0, 0],
    [0.3, 0],
  ],
  [
    [0.2, 1],
    [1.9, 1],
  ],
  [
    [0.5, 0.2],
    [0.5, 2.4],
  ],
];

function leafTriangles(b: ShapeBuilder): number {
  const surface = b.build(false).getAttribute('surface');
  let n = 0;
  for (let v = 0; v < surface.count; v += 3) if (surface.getX(v) === SURFACE.leaf) n++;
  return n;
}

describe('the ivy on a wall and the hedge of a garden', () => {
  it('ivyPart draws from the stream exactly as before, at both levels', () => {
    for (const lod of LODS) {
      for (const f of FACES) {
        for (const [u0, u1, top] of [
          [0.1, 0.4, 0.85],
          [0.2, 0.55, 1.3],
          [0.05, 0.95, 1.2],
          [0, 0.1, 0.2],
        ] as const) {
          for (const draw of [ivyPart, ivyLeaves]) {
            const a = counted(5);
            const b = counted(5);
            draw(new ShapeBuilder(lod), f, u0, u1, top, a.rnd);
            refIvy(new ShapeBuilder(lod), f, u0, u1, top, b.rnd);
            expect(a.draws(), `${lod} ${f.dir} ${u0}`).toBe(b.draws());
            expect(a.rnd()).toBe(b.rnd());
          }
        }
      }
    }
  });

  it('a garden hedge is planted from one end of its run to the other, and draws nothing itself', () => {
    for (const lod of LODS)
      for (const [p, q] of RUNS) {
        const s = new ShapeBuilder(lod);
        hedgeRun(s, p, q, seeded(3));
        expect(s.triangles).toBe(0);
        const { woody } = plantingOf(s.build());
        expect(woody.length).toBeGreaterThan(0);
        const along = (at: readonly number[]): number => Math.hypot(at[0]! - p[0], at[2]! - p[1]);
        const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
        for (const h of woody) {
          expect(h.id).toBe('hedge-box');
          expect(along(h.at)).toBeGreaterThanOrEqual(0);
          expect(along(h.at)).toBeLessThanOrEqual(len + 1e-6);
        }
        // Its lengths, drawn out, are the run itself but for the rounded ends.
        const lengths = woody.filter((h) => h.shape! < HEDGE_PART.end);
        const cover = lengths.reduce((n, h) => n + h.size * (h.stretch ?? 1), 0);
        if (lengths.length) expect(cover).toBeCloseTo(len - 0.2 * lengths[0]!.size, 5);
      }
  });

  it('ivy up a house is one patch planted at the foot of its wall and turned to face out, near and far', () => {
    for (const lod of LODS)
      for (const f of FACES) {
        const s = new ShapeBuilder(lod);
        ivyPart(s, f, 0.1, 0.4, 0.85, seeded(1));
        expect(s.triangles).toBe(0);
        const { woody } = plantingOf(s.build());
        expect(woody.map((p) => p.id)).toEqual(['ivy']);
        const p = woody[0]!;
        const across = f.dir[0] === 'z' ? 0 : 2;
        expect(p.at[across]).toBeCloseTo(0.25, 6);
        expect(p.at[2 - across]).toBeCloseTo(f.plane, 6);
        // (What faces +z in the plant looks out of the wall.)
        const out = [Math.sin(p.yaw), Math.cos(p.yaw)];
        const want = { 'x+': [1, 0], 'x-': [-1, 0], 'z+': [0, 1], 'z-': [0, -1] }[f.dir];
        expect(out[0]).toBeCloseTo(want[0]!, 6);
        expect(out[1]).toBeCloseTo(want[1]!, 6);
      }
  });

  it('the far ivy of a wall writes nothing, as before', () => {
    const s = new ShapeBuilder('low');
    ivyLeaves(s, FACES[0]!, 0.1, 0.4, 0.85, seeded(1));
    expect(s.triangles).toBe(0);
  });

  it('near, it is all leaves', () => {
    const ivy = new ShapeBuilder('high');
    ivyLeaves(ivy, FACES[0]!, 0.1, 0.5, 1, seeded(2));
    expect(ivy.triangles).toBeGreaterThan(0);
    expect(leafTriangles(ivy)).toBe(ivy.triangles);
  });
});

describe('a grown home with ivy and a hedge', () => {
  it('builds at both levels with the same attributes, and the far level is unchanged', () => {
    // Found once with `find()` (a stone-district cottage with ivy and a garden hedge).
    const id = 'cottage';
    const style = 'stone';
    const seed = 12;
    const size: [number, number] = [3, 3];
    const kit = kitById.get(id)!;
    const opts = { seed, size, entrance: [1, size[1] - 1] as [number, number], params: { style } };
    const near = kit.build({ ...opts, lod: 'high' });
    const far = kit.build({ ...opts, lod: 'low' });
    const names = Object.keys(near.attributes).sort();
    expect(Object.keys(far.attributes).sort()).toEqual(names);
    expect(near.getAttribute('position').count).toBeGreaterThan(far.getAttribute('position').count);
    // The far level as recorded: its size and a checksum of its positions (new with its verge boards,
    // posts and window frames).
    const pos = far.getAttribute('position').array;
    let sum = 0;
    for (let i = 0; i < pos.length; i++) sum += pos[i]! * ((i % 7) + 1);
    expect({
      id,
      style,
      seed,
      size,
      count: far.getAttribute('position').count,
      sum: Math.round(sum * 1000) / 1000,
    }).toEqual(FAR_SNAPSHOT);
    // Its garden hedge is planted, and its ivy is leaves of its own: neither is laid in dabs.
    dabCalls.length = 0;
    const again = kit.build({ ...opts, lod: 'high' });
    expect(plantingOf(again).woody.some((h) => h.id === 'hedge-box')).toBe(true);
    expect(dabCalls.some((c) => c.size === 0.078 || c.size === 0.068)).toBe(false);
    dabCalls.length = 0;
  });
});

describe('the reed bed', () => {
  it('keeps its far level and stands in bent blades near, well over the water', () => {
    const kit = kitById.get('reed-bed')!;
    const near = kit.build({ lod: 'high', seed: 163 });
    const far = kit.build({ lod: 'low', seed: 163 });
    expect(Object.keys(near.attributes).sort()).toEqual(Object.keys(far.attributes).sort());
    expect(far.getAttribute('position').count).toBeLessThan(near.getAttribute('position').count);
    // Two dozen reeds and more, each standing clear of the bed and none wider than the bed is.
    const pos = near.getAttribute('position');
    const surf = near.getAttribute('surface');
    let tall = 0;
    for (let i = 0; i < pos.count; i++)
      if (surf.getX(i) === SURFACE.leaf && pos.getY(i) > 0.15) {
        tall++;
        expect(Math.hypot(pos.getX(i), pos.getZ(i))).toBeLessThan(0.4);
      }
    expect(tall).toBeGreaterThan(24);
  });
});

const FAR_SNAPSHOT = { id: 'cottage', style: 'stone', seed: 12, size: [3, 3], count: 351, sum: 4826.657 };
