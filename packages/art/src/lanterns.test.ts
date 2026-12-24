// The lamps (kits/lanterns.ts): what each may cost, that its frame stands round the glass the client
// lights and never across it, and that no two of them can be taken for each other across a street.
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { kitById } from './kits';
import { GLASS_TAPER, readLampGlow } from './kits/lamplight';

/** Triangles near (as the client draws it, waiting for its flame) and far. */
const BUDGET: Readonly<Record<string, readonly [near: number, far: number]>> = {
  'gas-lamp': [620, 100],
  'hanging-lantern': [440, 100],
  lantern: [520, 100],
  // Two lanterns on it.
  'lamp-post': [840, 200],
  'old-town-lantern': [560, 100],
  // Lit every night by nobody: its own glass and flame are in the count.
  'street-lamp': [640, 120],
};
const IDS = Object.keys(BUDGET);

const build = (id: string, lod?: 'low'): BufferGeometry =>
  kitById.get(id)!.build({ params: id === 'street-lamp' ? {} : { flame: 'off' }, ...(lod ? { lod } : {}) });
const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;

/** The outline seen from the side (x and y, or z and y for a lamp that reaches over the road), in cells. */
function outline(g: BufferGeometry, cell: number): Set<string> {
  const pos = g.getAttribute('position');
  const out = new Set<string>();
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const along = b.max.x - b.min.x >= b.max.z - b.min.z ? 0 : 2;
  for (let t = 0; t < pos.count; t += 3) {
    const p = [0, 1, 2].map((k) => [pos.getComponent(t + k, along), pos.getY(t + k)] as const);
    for (let i = 0; i <= 6; i++)
      for (let j = 0; j + i <= 6; j++) {
        const [a, c, d] = [i / 6, j / 6, 1 - (i + j) / 6];
        const x = p[0]![0] * a + p[1]![0] * c + p[2]![0] * d;
        const y = p[0]![1] * a + p[1]![1] * c + p[2]![1] * d;
        out.add(`${Math.round(x / cell)},${Math.round(y / cell)}`);
      }
  }
  return out;
}

describe('the lamps', () => {
  it('keep to what they may cost', () => {
    for (const id of IDS) {
      const [near, far] = BUDGET[id]!;
      expect(tris(build(id)), id).toBeLessThanOrEqual(near);
      expect(tris(build(id, 'low')), id).toBeLessThanOrEqual(far);
    }
  });

  it('stand round their glass: no iron between the flame and the eye', () => {
    for (const id of IDS) {
      const kit = kitById.get(id)!;
      for (const f of kit.anchors!({}).flames ?? []) {
        const g = build(id);
        const pos = g.getAttribute('position');
        const surf = g.getAttribute('surface');
        let irons = 0;
        for (let v = 0; v < pos.count; v++) {
          // Iron at the flame's own height, on any side of it, is at a corner of the glass or outside it.
          if (surf.getX(v) === 0 || Math.abs(pos.getY(v) - f.center[1]) > f.half[1] * 0.35) continue;
          const [x, z] = [Math.abs(pos.getX(v) - f.center[0]), Math.abs(pos.getZ(v) - f.center[2])];
          if (Math.max(x, z) > f.half[0] * 1.3) continue;
          irons++;
          expect(Math.min(x, z) / f.half[0], `${id} across its glass`).toBeGreaterThan(GLASS_TAPER * 0.7);
        }
        void irons;
      }
    }
  });

  it('light their glass inside the frame, at the same place near and far', () => {
    const lit = (lod?: 'low'): number[] => {
      const g = kitById.get('street-lamp')!.build(lod ? { lod } : {});
      const [pos, glow] = [g.getAttribute('position'), g.getAttribute('glow')];
      const y: number[] = [];
      for (let v = 0; v < pos.count; v++) if (readLampGlow(glow.getX(v))) y.push(pos.getY(v));
      return [Math.min(...y), Math.max(...y)];
    };
    const [near, far] = [lit(), lit('low')];
    expect(near[0]).toBeCloseTo(far[0]!, 2);
    expect(near[1]).toBeCloseTo(far[1]!, 2);
  });

  it('are told from each other by their outline, near and far', () => {
    for (const lod of [undefined, 'low'] as const) {
      const shapes = IDS.map((id) => outline(build(id, lod), 0.03));
      for (let i = 0; i < IDS.length; i++)
        for (let j = i + 1; j < IDS.length; j++) {
          const [a, b] = [shapes[i]!, shapes[j]!];
          let both = 0;
          for (const c of a) if (b.has(c)) both++;
          const alike = both / (a.size + b.size - both);
          expect(alike, `${IDS[i]} and ${IDS[j]} ${lod ?? 'near'}`).toBeLessThan(0.62);
        }
    }
  });
});
