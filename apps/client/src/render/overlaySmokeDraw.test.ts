// The Smoke overlay's plume shape: the sim's (systems/steam `smokeAt`), worked by hand.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import {
  arrowSpots,
  DIR_X,
  DIR_Z,
  halfWidth,
  plumeLength,
  PLUME_LENGTH_BY_STRENGTH,
  SMOKE_ARROW_LENGTH,
  smokeShare,
  smokeTiles,
  smokingWorks,
  stack,
  windArrow,
  type Works,
} from './overlaySmokeDraw';
import { overlays } from '../ui/lenses';

const L = content.steam.plumeLength;
const SPREAD = content.steam.plumeSpread;
const works = (sx: number, sz: number, share = 1, id = 1): Works => ({ id, sx, sz, share });

describe('the plume', () => {
  it('runs a tenth of the strength table: 500 to 1250 permille of the content length', () => {
    for (let s = 0; s < 4; s++)
      expect(plumeLength({ dir: 0, strength: s })).toBe((L * PLUME_LENGTH_BY_STRENGTH[s]!) / 1000);
  });

  it('spreads from half a tile to half plus the content spread at its end', () => {
    expect(halfWidth(0, 10)).toBe(0.5);
    expect(halfWidth(10, 10)).toBe(0.5 + SPREAD);
  });

  for (let dir = 0; dir < 8; dir++)
    for (let strength = 0; strength < 4; strength++) {
      it(`wind ${dir} at strength ${strength}: full at the stack, none upwind, none past the end`, () => {
        const wind = { dir, strength };
        const sx = 100.5;
        const sz = 100.5;
        const w = [works(sx, sz)];
        const length = plumeLength(wind);
        const ux = DIR_X[dir]!;
        const uz = DIR_Z[dir]!;
        // The stack's own tile: along 0, across 0, so the whole share.
        expect(smokeShare(w, wind, 100, 100)).toBeCloseTo(1, 10);
        // Downwind halfway along the line (the tile whose center sits on it): half the share.
        const mid = length / 2;
        const tx = Math.round(sx + ux * mid - 0.5);
        const tz = Math.round(sz + uz * mid - 0.5);
        const vx = tx + 0.5 - sx;
        const vz = tz + 0.5 - sz;
        const along = vx * ux + vz * uz;
        const across = Math.abs(vx * uz - vz * ux);
        const side = 1 - across / (halfWidth(along, length) + 1);
        expect(smokeShare(w, wind, tx, tz)).toBeCloseTo(Math.max(0, ((length - along) * side) / length), 10);
        expect(smokeShare(w, wind, tx, tz)).toBeGreaterThan(0);
        // Upwind: nothing.
        expect(smokeShare(w, wind, Math.round(sx - ux * 3 - 0.5), Math.round(sz - uz * 3 - 0.5))).toBe(0);
        // Past the end: nothing.
        expect(
          smokeShare(
            w,
            wind,
            Math.round(sx + ux * (length + 1) - 0.5),
            Math.round(sz + uz * (length + 1) - 0.5),
          ),
        ).toBe(0);
      });
    }

  it('hand worked: wind east at strength 2, ten tiles long, a tile 4 along and 1 across', () => {
    // Stack at (50.5, 50.5), toward east (dir 2): tile (54, 51) has center (54.5, 51.5): along 4, across 1.
    const wind = { dir: 2, strength: 2 };
    const side = 1 - 1 / (0.5 + (SPREAD * 4) / L + 1);
    expect(smokeShare([works(50.5, 50.5)], wind, 54, 51)).toBeCloseTo(((L - 4) * side) / L, 10);
  });

  it('scales with the works smoke, and two works add and clamp to 1', () => {
    const wind = { dir: 2, strength: 2 };
    expect(smokeShare([works(50.5, 50.5, 0.5)], wind, 52, 50)).toBeCloseTo(
      smokeShare([works(50.5, 50.5, 1)], wind, 52, 50) / 2,
      10,
    );
    const two = [works(50.5, 50.5, 1, 1), works(50.5, 50.5, 1, 2)];
    expect(smokeShare(two, wind, 50, 50)).toBe(1);
    const a = smokeShare([works(50.5, 50.5, 0.3, 1)], wind, 53, 50);
    expect(smokeShare([works(50.5, 50.5, 0.3, 1), works(50.5, 50.5, 0.3, 2)], wind, 53, 50)).toBeCloseTo(
      a * 2,
      10,
    );
  });
});

describe('smokeTiles', () => {
  it('returns at once with no works', () => {
    expect(smokeTiles([], { dir: 3, strength: 3 })).toEqual([]);
  });

  it('lists exactly the tiles smokeShare says have smoke, each once, share clamped', () => {
    const wind = { dir: 3, strength: 1 };
    const ws = [works(60.5, 60.5, 1, 1), works(62.5, 61.5, 0.8, 2)];
    const tiles = smokeTiles(ws, wind);
    const seen = new Set<number>();
    for (const t of tiles) {
      expect(seen.has(t.z * 1000 + t.x)).toBe(false);
      seen.add(t.z * 1000 + t.x);
      expect(t.share).toBeCloseTo(smokeShare(ws, wind, t.x, t.z), 10);
      expect(t.share).toBeLessThanOrEqual(1);
      expect(t.share).toBeGreaterThan(0);
    }
    let count = 0;
    for (let z = 40; z < 90; z++) for (let x = 40; x < 90; x++) if (smokeShare(ws, wind, x, z) > 0) count++;
    expect(tiles.length).toBe(count);
  });
});

describe('smokingWorks and the arrows', () => {
  it('takes the buildings with smoke, stack at the footprint middle, share smoke over 100', () => {
    const def = content.buildingById.get('steam-mill') ?? [...content.buildingById.values()][0]!;
    const list = smokingWorks([
      { id: 2, def: def.id, x: 10, z: 10, rot: 0, smoke: 50 },
      { id: 1, def: def.id, x: 5, z: 5, rot: 0, smoke: 100 },
      { id: 3, def: def.id, x: 20, z: 20, rot: 0 },
      { id: 4, def: def.id, x: 30, z: 30, rot: 0, smoke: 0 },
    ]);
    expect(list.map((w) => w.id)).toEqual([1, 2]);
    expect(list[1]!.share).toBe(0.5);
    const [sx, sz] = stack({ id: 1, def: def.id, x: 5, z: 5, rot: 0 });
    expect([list[0]!.sx, list[0]!.sz]).toEqual([sx, sz]);
  });

  it('puts an arrow upwind of each works, or one at the fallback with none', () => {
    const wind = { dir: 2, strength: 1 };
    expect(arrowSpots([], wind, [7, 8])).toEqual([[7, 8]]);
    const [spot] = arrowSpots([works(50, 50)], wind, [0, 0]);
    expect(spot![0]).toBeLessThan(50);
    expect(spot![1]).toBeCloseTo(50, 10);
  });

  it('the arrow points the way the wind blows and grows with its strength', () => {
    const tip = (dir: number, strength: number) => {
      const tris = windArrow(0, 0, { dir, strength });
      return tris[2]![1]!;
    };
    expect(tip(0, 0)[1]).toBeLessThan(0);
    expect(tip(2, 0)[0]).toBeGreaterThan(0);
    expect(tip(4, 0)[1]).toBeGreaterThan(0);
    expect(tip(6, 0)[0]).toBeLessThan(0);
    expect(Math.hypot(...tip(2, 3))).toBeCloseTo(SMOKE_ARROW_LENGTH[3]! / 2, 10);
  });
});

describe('the Smoke lens entries', () => {
  it('sit in both lenses, in alphabetical order, gated on the era', () => {
    const smoke = overlays.filter((o) => o.id === 'smoke');
    expect(smoke.map((o) => o.lens)).toEqual(['hearth', 'ledger']);
    expect(smoke.every((o) => o.era === true && o.icon === 'smoke')).toBe(true);
    const ids = overlays.map((o) => o.id);
    expect(ids).toEqual([...ids].sort());
  });
});
