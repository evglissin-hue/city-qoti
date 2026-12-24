// The town's own decor pieces (gas lamp, iron bench, iron railing, heritage plaque, old town
// lantern): each at both levels, standing on the ground inside its tile, the seat and the lamps'
// anchors where the client expects them, and every content decor def naming a kit that exists.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { artKitId, kitById } from './kits';
import { readLampGlow } from './kits/lamplight';
import { SURFACE } from './surface';

const PIECES = ['gas-lamp', 'heritage-plaque', 'iron-bench', 'iron-railing', 'old-town-lantern'];
const LAMPS = ['gas-lamp', 'old-town-lantern'];

const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;
const build = (id: string, lod?: 'low', params?: Record<string, string>): BufferGeometry =>
  kitById.get(id)!.build({ ...(lod ? { lod } : {}), ...(params ? { params } : {}) });

function bounds(g: BufferGeometry) {
  g.computeBoundingBox();
  return g.boundingBox!;
}

/** Highest glow over vertices. */
function glowMax(g: BufferGeometry): number {
  const a = g.getAttribute('glow');
  let m = 0;
  for (let i = 0; i < a.count; i++) m = Math.max(m, a.getX(i));
  return m;
}

describe('town decor kits', () => {
  it('draws each piece with a kit of its own', () => {
    for (const id of PIECES) {
      const def = content.decorById.get(id)!;
      expect(artKitId(def.art), id).toBe(id);
      expect(kitById.get(id)!.kind, id).toBe('decor');
    }
  });

  it('resolves every decor def to a registered kit', () => {
    for (const d of content.decor) expect(kitById.has(artKitId(d.art)), d.id).toBe(true);
  });

  it('stands on the ground inside its tile, with a lean far level of the same outline', () => {
    for (const id of PIECES) {
      const hi = build(id);
      const lo = build(id, 'low');
      // A lamp's glass and the flame in it are 180 of its triangles; lanterns.test.ts holds the rest.
      expect(tris(hi), id).toBeLessThanOrEqual(LAMPS.includes(id) ? 780 : 640);
      expect(tris(lo), id).toBeGreaterThan(0);
      expect(tris(lo), id).toBeLessThanOrEqual(tris(hi) * 0.3);
      const a = bounds(hi);
      const b = bounds(lo);
      expect(a.min.y, id).toBeGreaterThanOrEqual(-0.001);
      expect(a.min.y, id).toBeLessThan(0.03);
      for (const k of ['x', 'z'] as const) {
        expect(a.min[k], id).toBeGreaterThanOrEqual(-0.512);
        expect(a.max[k], id).toBeLessThanOrEqual(0.512);
      }
      for (const k of ['x', 'y', 'z'] as const) {
        expect(Math.abs(a.min[k] - b.min[k]), `${id} min ${k}`).toBeLessThanOrEqual(0.04);
        expect(Math.abs(a.max[k] - b.max[k]), `${id} max ${k}`).toBeLessThanOrEqual(0.04);
      }
    }
  });

  it('is the same geometry twice', () => {
    for (const id of PIECES)
      expect(Array.from(build(id).getAttribute('position').array), id).toEqual(
        Array.from(build(id).getAttribute('position').array),
      );
  });

  it('keeps each piece at its height', () => {
    const height = (id: string): number => bounds(build(id)).max.y;
    expect(height('gas-lamp')).toBeGreaterThan(0.9);
    expect(height('gas-lamp')).toBeLessThan(0.95);
    expect(height('iron-railing')).toBeGreaterThanOrEqual(0.3);
    expect(height('iron-railing')).toBeLessThanOrEqual(0.36);
    expect(height('heritage-plaque')).toBeGreaterThan(0.35);
    expect(height('heritage-plaque')).toBeLessThan(0.45);
    expect(height('old-town-lantern')).toBeGreaterThan(height('hanging-lantern'));
  });

  it("joins railing segments across the tile, as the fence's run does", () => {
    for (const lod of [undefined, 'low'] as const) {
      // Curb and rails to the tile's edges; a knob or a cap may lean a hair past them.
      const box = bounds(build('iron-railing', lod));
      expect(Math.abs(box.min.x + 0.5)).toBeLessThan(0.012);
      expect(Math.abs(box.max.x - 0.5)).toBeLessThan(0.012);
    }
  });

  it("seats the iron bench at the wooden bench's height, its back toward +z", () => {
    for (const lod of [undefined, 'low'] as const) {
      const g = build('iron-bench', lod);
      const p = g.getAttribute('position');
      const surface = g.getAttribute('surface');
      let seatTop = 0;
      let backZ = 0;
      for (let i = 0; i < p.count; i++) {
        const x = Math.abs(p.getX(i));
        const y = p.getY(i);
        const z = p.getZ(i);
        // The painted slats before the back: the seat.
        if (surface.getX(i) === SURFACE.paintedWood && z < 0.04 && x > 0.1) seatTop = Math.max(seatTop, y);
        if (y > 0.2) backZ = Math.max(backZ, z);
      }
      expect(seatTop, lod ?? 'high').toBeCloseTo(0.12, 5);
      expect(backZ, lod ?? 'high').toBeGreaterThan(0.05);
    }
  });

  it('gives each lamp one glass the client can light, its anchors inside it', () => {
    for (const id of LAMPS) {
      const anchors = kitById.get(id)!.anchors!();
      expect(anchors.lights, id).toHaveLength(1);
      expect(anchors.flames, id).toHaveLength(1);
      const [light] = anchors.lights!;
      const f = anchors.flames![0]!;
      for (let k = 0; k < 3; k++)
        expect(Math.abs(light![k]! - f.center[k]!), id).toBeLessThanOrEqual(f.half[k]! + 1e-6);
      for (const lod of [undefined, 'low'] as const) {
        // Lit every night, the gas lamp in gas light and the old town's lantern by candle.
        expect(readLampGlow(glowMax(build(id, lod))), id).toMatchObject({
          base: 2,
          light: id === 'gas-lamp' ? 'steam' : 'old',
        });
        expect(glowMax(build(id, lod, { flame: 'off' })), id).toBe(0);
        expect(glowMax(build(id, lod, { rest: 'unlit' })), id).toBe(0);
        const g = build(id, lod);
        const pos = g.getAttribute('position');
        const glow = g.getAttribute('glow');
        for (let v = 0; v < pos.count; v++) {
          if (glow.getX(v) < 1.5) continue;
          const at = [pos.getX(v), pos.getY(v), pos.getZ(v)];
          for (let k = 0; k < 3; k++)
            expect(Math.abs(at[k]! - f.center[k]!), id).toBeLessThanOrEqual(f.half[k]! + 1e-4);
        }
      }
    }
  });
});
