// The close level of a building (KitBuildOptions.close): the near one with what only shows to somebody
// standing at the door. It may cost more, as there are never more than a dozen, but it is the same house.
import { describe, expect, it } from 'vitest';
import { content } from '@qoti/content';
import { DOORS_AJAR, GLOW_DOOR_AJAR, GLOW_DOOR_SHUT } from './homeCodes';
import { artKitId, kitById, kits } from './kits';
import type { KitBuildOptions } from './kits/types';
import { readPane } from './panes';

const CLOSE_BUDGET = 14000;

function placed(id: string): Pick<KitBuildOptions, 'size' | 'entrance'> {
  const def = content.buildings.find((b) => artKitId(b.art) === id);
  const fp = kitById.get(id)!.footprint;
  return { size: def?.size ?? fp?.size ?? [2, 2], entrance: def?.entrance ?? fp?.entrance ?? [0, 1] };
}

const buildings = kits.filter((k) => k.kind === 'building');

describe('the doorstep', () => {
  it('is the same building, finer: in its outline, with its windows as they were', { timeout: 60000 }, () => {
    for (const kit of buildings) {
      const opts = { ...placed(kit.id), seed: 3 };
      const near = kit.build(opts);
      const close = kit.build({ ...opts, close: true, params: { no: 27 } });
      expect(close.getAttribute('position').count / 3, kit.id).toBeLessThan(CLOSE_BUDGET);
      expect(close.getAttribute('position').count, kit.id).toBeGreaterThanOrEqual(
        near.getAttribute('position').count,
      );
      const [a, b] = [near.boundingBox!, close.boundingBox!];
      for (const k of ['x', 'y', 'z'] as const) {
        expect(b.min[k], `${kit.id} ${k}`).toBeGreaterThan(a.min[k] - 0.06);
        expect(b.max[k], `${kit.id} ${k}`).toBeLessThan(a.max[k] + 0.06);
      }
      const dressed = (g: typeof near): string[] => {
        const c = g.getAttribute('color');
        const seen = new Set<string>();
        for (let i = 0; i < c.count; i++) {
          const p = readPane(c.getX(i), c.getY(i), c.getZ(i));
          if (p) seen.add(`${p.dress} ${p.glaze} ${p.seed} ${p.w.toFixed(3)} ${p.h.toFixed(3)}`);
        }
        return [...seen].sort();
      };
      expect(dressed(close), kit.id).toEqual(dressed(near));
    }
  });

  it('paints a house its own number', () => {
    const at = (no: number): number =>
      kitById
        .get('cottage')!
        .build({ ...placed('cottage'), seed: 2, close: true, params: { no } })
        .getAttribute('position').count;
    expect(at(0)).toBeLessThan(at(1));
    expect(at(1)).toBeLessThan(at(88));
  });

  it('hangs some doors twice, shut and ajar, and most of them once', () => {
    let doors = 0;
    for (const id of ['cottage', 'house', 'townhouse'])
      for (let seed = 1; seed <= 12; seed++) {
        const glow = kitById
          .get(id)!
          .build({ ...placed(id), seed })
          .getAttribute('glow');
        const seen = [false, false];
        for (let i = 0; i < glow.count; i++) {
          const g = glow.getX(i);
          if (g < GLOW_DOOR_SHUT || g >= GLOW_DOOR_AJAR + 1) continue;
          seen[Math.floor(g + 1e-4) - GLOW_DOOR_SHUT] = true;
          // Only a door that some evening opens is drawn both ways.
          expect((g - Math.floor(g + 1e-4)) / 0.9).toBeLessThan(DOORS_AJAR);
        }
        expect(seen[0], `${id} ${seed}`).toBe(seen[1]);
        if (seen[0]) doors++;
      }
    expect(doors).toBeGreaterThan(3);
    expect(doors).toBeLessThan(16);
  });
});
