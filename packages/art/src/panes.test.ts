// Window glass carries where it is on its window, how large that is and how it is dressed, in the color a
// pane has no use for (panes.ts). Both levels of a building must say the same, or a window would change its
// curtains as the eye comes nearer.
import { describe, expect, it } from 'vitest';
import { kitById } from './kits';
import { DRESS, GLAZE, isPaneCode, paneCode, readPane, type PaneLook } from './panes';
import { SURFACE } from './surface';

describe('coded glass', () => {
  it('reads back what was written, and is never taken for a color', () => {
    const look: PaneLook = { w: 0.21, h: 0.34, dress: DRESS.cafe, glaze: GLAZE.diamonds, seed: 29 };
    const code = paneCode(look, -0.105, 0.17).map(Math.fround) as [number, number, number];
    expect(isPaneCode(code[0])).toBe(true);
    const back = readPane(...code)!;
    expect(back).toMatchObject({ dress: look.dress, glaze: look.glaze, seed: look.seed });
    expect(back.w).toBeCloseTo(look.w, 2);
    expect(back.h).toBeCloseTo(look.h, 2);
    expect(back.x).toBeCloseTo(-0.105, 4);
    expect(back.y).toBeCloseTo(0.17, 4);
    for (const v of [0, 0.5, 1]) expect(readPane(v, v, v)).toBeNull();
  });

  /** The panes of a kit: middle (in whole hundredths of a tile), dress, cloth. */
  const panes = (kit: string, seed: number, lod: 'high' | 'low'): string[] => {
    const g = kitById.get(kit)!.build({ size: [2, 2], entrance: [1, 1], seed, lod });
    const pos = g.getAttribute('position');
    const col = g.getAttribute('color');
    const sur = g.getAttribute('surface');
    const nor = g.getAttribute('normal');
    const seen = new Set<string>();
    for (let i = 0; i < pos.count; i++) {
      if (sur.getX(i) !== SURFACE.glass) continue;
      const look = readPane(col.getX(i), col.getY(i), col.getZ(i));
      if (!look || Math.abs(nor.getY(i)) > 0.5) continue;
      const x = pos.getX(i) - nor.getZ(i) * look.x;
      const z = pos.getZ(i) + nor.getX(i) * look.x;
      const along = Math.abs(nor.getZ(i)) > 0.5 ? x : z;
      seen.add(
        [
          nor.getX(i),
          nor.getZ(i),
          along.toFixed(2),
          (pos.getY(i) - look.y).toFixed(2),
          look.dress,
          look.glaze,
          look.seed,
        ].join(' '),
      );
    }
    return [...seen].sort();
  };

  it('dresses a window alike near and far', () => {
    for (const kit of ['cottage', 'house', 'townhouse'])
      for (const seed of [1, 2, 3]) {
        const far = panes(kit, seed, 'low');
        const near = new Set(panes(kit, seed, 'high'));
        expect(far.length, kit).toBeGreaterThan(1);
        for (const p of far) expect(near.has(p), `${kit} ${seed}: ${p}`).toBe(true);
      }
  });

  it('gives a street of houses more than one taste in curtains', () => {
    const tastes = new Set<string>();
    for (let seed = 1; seed <= 8; seed++)
      for (const p of panes('cottage', seed, 'high')) tastes.add(p.split(' ').slice(4).join(' '));
    expect(tastes.size).toBeGreaterThan(6);
  });
});
