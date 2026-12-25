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

  interface Seen {
    n: [number, number];
    /** The pane's middle: along its wall and up it. */
    at: [number, number];
    dressed: string;
  }

  /** The panes of a kit, one entry for each pane however many triangles it has. */
  const panes = (kit: string, seed: number, lod: 'high' | 'low'): Seen[] => {
    const g = kitById.get(kit)!.build({ size: [2, 2], entrance: [1, 1], seed, lod });
    const pos = g.getAttribute('position');
    const col = g.getAttribute('color');
    const sur = g.getAttribute('surface');
    const nor = g.getAttribute('normal');
    const seen = new Map<string, Seen>();
    for (let i = 0; i < pos.count; i++) {
      if (sur.getX(i) !== SURFACE.glass) continue;
      const look = readPane(col.getX(i), col.getY(i), col.getZ(i));
      if (!look) continue;
      const n: [number, number] = [nor.getX(i), nor.getZ(i)];
      const x = pos.getX(i) - n[1] * look.x;
      const z = pos.getZ(i) + n[0] * look.x;
      const at: [number, number] = [x * n[1] - z * n[0], pos.getY(i) - look.y];
      const dressed = `${look.dress} ${look.glaze} ${look.seed}`;
      seen.set([...n, ...at].map((v) => v.toFixed(3)).join(' ') + dressed, { n, at, dressed });
    }
    return [...seen.values()];
  };

  it('dresses a window alike near and far', () => {
    for (const kit of ['cottage', 'house', 'townhouse', 'shop'])
      for (const seed of [1, 2, 3, 4]) {
        const far = panes(kit, seed, 'low');
        const near = panes(kit, seed, 'high');
        expect(far.length, kit).toBeGreaterThan(1);
        // (A bay's lights stand a little lower in the far level, which draws no panel under them.)
        for (const p of far)
          expect(
            near.some(
              (q) =>
                q.dressed === p.dressed &&
                Math.hypot(q.n[0] - p.n[0], q.n[1] - p.n[1]) < 0.02 &&
                Math.abs(q.at[0] - p.at[0]) < 0.03 &&
                Math.abs(q.at[1] - p.at[1]) < 0.05,
            ),
            `${kit} ${seed}: ${JSON.stringify(p)}`,
          ).toBe(true);
      }
  });

  it('gives a street of houses more than one taste in curtains', () => {
    const tastes = new Set<string>();
    for (let seed = 1; seed <= 8; seed++)
      for (const p of panes('cottage', seed, 'high')) tastes.add(p.dressed);
    expect(tastes.size).toBeGreaterThan(6);
  });
});
