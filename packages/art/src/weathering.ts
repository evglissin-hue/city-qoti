// Weathering with age (docs/spec/17-presentation.md, Homes that look lived in). An older home
// gathers moss on the side of its roof that faces north and goes softer and darker at the foot of its
// walls, where the rain splashes up; a fresh one stays crisp. Applied to a building's geometry as
// built (its vertex colors), so it costs nothing to draw. Ivy is the kit's own (`params.aged` 2 turns
// it on, districtLook in kits/district.ts).
import type { BufferGeometry } from 'three';
import { AGE_STEP, SURFACE } from './surface';

/** Moss: a damp olive green (#66733a), mixed into a roof's north faces by age. Linear, as vertex colors are. */
export const MOSS = [0.133, 0.171, 0.042] as const;
/** The grime at a wall's foot: a dark earthy green-gray (#4a4a3c), mixed in by age. Linear. */
export const GRIME = [0.069, 0.069, 0.045] as const;

const ROOFS: ReadonlySet<number> = new Set([SURFACE.tile, SURFACE.slate, SURFACE.thatch, SURFACE.zinc]);
const WALLS: ReadonlySet<number> = new Set([
  SURFACE.plaster,
  SURFACE.brick,
  SURFACE.stone,
  SURFACE.timber,
  SURFACE.stucco,
]);

/** How far up a wall the grime climbs (tiles). */
export const GRIME_HEIGHT = 0.9;

/** How much moss and grime by age (1 settled, 2 old). */
export function weatherAmounts(aged: number): { moss: number; grime: number } {
  if (aged >= 2) return { moss: 0.42, grime: 0.32 };
  if (aged >= 1) return { moss: 0.22, grime: 0.18 };
  return { moss: 0, grime: 0 };
}

/**
 * Weathers a building's geometry in place by `aged` (0 none, 1 settled, 2 old). `north` is the
 * world's north (-z) in the kit's own space, as [x, z]; `seed` varies the moss from patch to patch.
 * Roof faces turned to the north take moss, patchy by where they are; wall faces darken toward their
 * foot. Lit and coded faces (glow) are left alone. Returns the geometry.
 */
export function weatherGeometry(
  g: BufferGeometry,
  aged: number,
  north: readonly [number, number],
  seed = 0,
): BufferGeometry {
  const { moss, grime } = weatherAmounts(aged);
  if (moss === 0 && grime === 0) return g;
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const col = g.getAttribute('color');
  const surf = g.getAttribute('surface');
  const glow = g.getAttribute('glow');
  if (!pos || !nor || !col || !surf) return g;
  for (let i = 0; i < pos.count; i++) {
    if (glow && glow.getX(i) > 0) continue;
    const s = surf.getX(i) % AGE_STEP;
    // The kit shader finds its age there and lays streaks, lichen and bare brick by it (materials.ts, `qPatina`).
    if (ROOFS.has(s) || WALLS.has(s)) surf.setX(i, s + AGE_STEP * Math.min(2, aged));
    let k = 0;
    let to: readonly [number, number, number] | null = null;
    if (ROOFS.has(s)) {
      const ny = nor.getY(i);
      const facing = nor.getX(i) * north[0] + nor.getZ(i) * north[1];
      if (ny > 0.15 && facing > 0.1) {
        // Patchy: a slow hash of the spot, so the moss gathers in drifts along the courses.
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const y = pos.getY(i);
        const p = 0.5 + 0.5 * Math.sin(x * 5.1 + z * 3.7 + y * 4.3 + seed * 1.7);
        // Thicker low on the slope, where the water runs off slowest.
        k = moss * Math.min(1, facing * 1.6) * (0.45 + 0.55 * p) * (y < 1.2 ? 1 : 0.8);
        to = MOSS;
      }
    } else if (WALLS.has(s) && Math.abs(nor.getY(i)) < 0.5) {
      const y = pos.getY(i);
      k = grime * Math.max(0, 1 - y / GRIME_HEIGHT);
      to = GRIME;
    }
    if (k <= 0 || !to) continue;
    col.setXYZ(
      i,
      col.getX(i) + (to[0] - col.getX(i)) * k,
      col.getY(i) + (to[1] - col.getY(i)) * k,
      col.getZ(i) + (to[2] - col.getZ(i)) * k,
    );
  }
  col.needsUpdate = true;
  return g;
}
