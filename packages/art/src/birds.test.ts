import { describe, expect, it } from 'vitest';
import { clockHandArt, flierArt, kiteArt, KITE_COLORS, storkArt, storkNest, vaneArt } from './kits/birds';
import { WATERFOWL, waterfowlArt } from './kits/birdPaint';
import { fowlArt } from './kits/fowl';
import { kitById } from './kits';
import { ICICLE_GLOW, ICICLE_RANKS } from './kits/roofs';

const tris = (g: { getAttribute(n: string): { count: number } }): number =>
  g.getAttribute('position').count / 3;

describe('birds, wind toys and icicles', () => {
  it('builds small: a stork, its nest, the fliers, a kite, a vane and a clock hand', () => {
    // The caps for a bird, its legs in: 900 near and 200 far. Measured, standing: 762 (the crow) to 859 (the stork)
    // near and 181 to 195 far; in the air 594 (the crow) to 852 (the kestrel) and 166 to 198; in the yard 795 (a hen)
    // to 886 (the cock) and 167 to 195, a chick 245 and 102.
    for (const level of ['near', 'far'] as const) {
      const cap = level === 'near' ? 900 : 200;
      const a = storkArt(level);
      expect(tris(a.body) + tris(a.legs), level).toBeLessThanOrEqual(cap);
      expect(tris(a.air.body), level).toBeLessThanOrEqual(cap);
      for (const kind of ['chick', 'cock', 'goose', 'gosling', 'hen'] as const) {
        const f = fowlArt(kind, 0, level);
        expect(tris(f.body) + 2 * tris(f.leg), `${kind} ${level}`).toBeLessThanOrEqual(cap);
      }
      for (const kind of ['swallow', 'goose', 'rook', 'kestrel', 'owl', 'robin'] as const) {
        const f = flierArt(kind, level);
        expect(tris(f.body), `${kind} ${level}`).toBeLessThanOrEqual(cap);
        // Its wings are as long as they are said to be, either side of it.
        f.body.computeBoundingBox();
        const { min, max } = f.body.boundingBox!;
        expect(max.x).toBeCloseTo(-min.x, 2);
        expect(max.x, kind).toBeGreaterThan((f.wing.x + f.wing.length) * 0.95);
        expect(max.x, kind).toBeLessThan((f.wing.x + f.wing.length) * 1.12);
        if (!f.perch) continue;
        // A bird that perches stands on its own feet.
        expect(tris(f.perch.body) + 2 * tris(f.perch.leg), `${kind} ${level}`).toBeLessThanOrEqual(cap);
        f.perch.leg.computeBoundingBox();
        expect(f.perch.leg.boundingBox!.min.y, kind).toBeCloseTo(-f.perch.length, 2);
      }
    }
    expect(tris(storkNest(0))).toBeLessThan(450);
    expect(tris(storkNest(2))).toBeGreaterThan(tris(storkNest(0)));
    for (const kind of WATERFOWL) {
      const w = waterfowlArt(kind);
      // Measured 282 (a cygnet) to 470 (the swan, for her wings).
      expect(tris(w.body) + tris(w.head), kind).toBeLessThan(480);
      // It sits in the water, not on it.
      w.body.computeBoundingBox();
      expect(w.body.boundingBox!.min.y).toBeLessThan(0);
      expect(w.body.boundingBox!.min.y).toBeGreaterThan(-0.03);
    }
    for (const c of KITE_COLORS) expect(tris(kiteArt(c))).toBeLessThan(120);
    expect(tris(vaneArt())).toBeLessThan(80);
    expect(tris(clockHandArt())).toBe(12);
  });

  it('gives the town hall and the mill a vane to turn, and the hall a clock', () => {
    const hall = kitById.get('town-hall')!.anchors!({ size: [5, 4] } as never);
    expect(hall.vanes).toHaveLength(1);
    expect(hall.clocks).toHaveLength(4);
    expect(hall.clocks![0]!.normal).toEqual([0, 0, 1]);
    expect(hall.clocks!.map((c) => c.normal.join())).toEqual(['0,0,1', '1,0,0', '0,0,-1', '-1,0,0']);
    expect(kitById.get('windmill')!.anchors!({ size: [2, 2] } as never).vanes).toHaveLength(1);
  });

  it('hangs icicles on the near make only, with no length until a material draws them down', () => {
    for (const id of ['cottage', 'townhouse', 'town-hall']) {
      const kit = kitById.get(id)!;
      const near = kit.build({ size: [3, 3] } as never);
      const far = kit.build({ size: [3, 3], lod: 'low' } as never);
      const count = (g: typeof near): number => {
        const glow = g.getAttribute('glow');
        const pos = g.getAttribute('position');
        const nor = g.getAttribute('normal');
        let n = 0;
        for (let i = 0; i < glow.count; i += 3) {
          const v = glow.getX(i);
          if (v < ICICLE_GLOW - 0.5) continue;
          n++;
          // One code for the whole icicle: its rank and its length.
          expect(glow.getX(i + 1)).toBe(v);
          expect(glow.getX(i + 2)).toBe(v);
          expect(Math.floor(v - ICICLE_GLOW)).toBeLessThan(ICICLE_RANKS);
          expect(v - Math.floor(v)).toBeGreaterThan(0.2);
          // Flat under the eave: the tip (normal straight down) is level with the ring.
          const ys = [pos.getY(i), pos.getY(i + 1), pos.getY(i + 2)];
          expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1e-6);
          const tips = [0, 1, 2].filter((k) => nor.getY(i + k) < -0.99).length;
          expect(tips).toBe(1);
        }
        return n;
      };
      expect(count(near), id).toBeGreaterThan(4);
      expect(count(far), id).toBe(0);
    }
  });
});
