import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { GLOW_DIAL } from './homeCodes';
import { kitById, kits } from './kits';

// The owner saw the town hall's clock as a solid orange square: a flat panel tagged glow 2, the
// lantern flame, which burns at flame strength in the era's color, flickers and blooms. A flame is a
// small thing. These tests pin that no kit tags a big flat face as a flame (use GLOW_DIAL for a lit
// dial, or a pane, glow 1, for a window), and that the town hall's dials are real dials.

const OPTS = { size: [3, 3] as [number, number], entrance: [1, 2] as [number, number] };

/** Largest face a flame may have: the cluster's two longest bounding-box sides multiplied (tile units). */
const FLAME_FACE_MAX_AREA = 0.02;

/**
 * Deliberate exceptions: kit id to [the largest flame cluster it may have, the reason]. Each cap sits
 * just above what the kit draws today, so it cannot grow unnoticed. Real lanterns are under 0.01.
 */
const EXCEPTIONS: Record<string, [number, string]> = {
  bakery: [
    0.4,
    'the bow window: a bay of warm, lit panes with mullions, a shop front that stays lit all night',
  ],
  bonfire: [0.09, 'a fire: a volume of flame blobs, not a panel'],
  brazier: [0.1, 'a fire: a volume of flame blobs in a bowl, not a panel'],
  'brick-kiln': [0.05, 'a fire seen through the kiln mouth, set into dark brick'],
  brickworks: [0.05, 'the kiln mouth, as the brick kiln'],
  lighthouse: [0.065, 'the lamp: a lens in the lantern room, a volume and the one light the building is for'],
  smithy: [0.075, 'the forge hearth: embers under the hood, set into a dark hearth'],
};

interface Cluster {
  min: number[];
  max: number[];
  tris: number;
}

/** The glow-2 triangles of a geometry, joined into clusters by shared corners (one flame, one lamp). */
function flameClusters(g: BufferGeometry): Cluster[] {
  const pos = g.getAttribute('position');
  const glow = g.getAttribute('glow');
  const key = (i: number): string =>
    `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
  const parent: number[] = [];
  const find = (a: number): number => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]!]!;
      a = parent[a]!;
    }
    return a;
  };
  const byCorner = new Map<string, number>();
  const tris: number[] = [];
  for (let t = 0; t < pos.count; t += 3) {
    // A flame lit every night, in any light (the light is the part after the point: 2, 2.2, 2.4).
    if (glow.getX(t) < 1.99 || glow.getX(t) > 2.99) continue;
    const id = parent.length;
    parent.push(id);
    tris.push(t);
    for (let k = 0; k < 3; k++) {
      const c = key(t + k);
      const seen = byCorner.get(c);
      if (seen === undefined) byCorner.set(c, id);
      else parent[find(id)] = find(seen);
    }
  }
  const out = new Map<number, Cluster>();
  tris.forEach((t, id) => {
    const r = find(id);
    let c = out.get(r);
    if (!c)
      out.set(
        r,
        (c = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], tris: 0 }),
      );
    c.tris++;
    for (let k = 0; k < 3; k++)
      for (let a = 0; a < 3; a++) {
        const v = [pos.getX, pos.getY, pos.getZ][a]!.call(pos, t + k);
        c.min[a] = Math.min(c.min[a]!, v);
        c.max[a] = Math.max(c.max[a]!, v);
      }
  });
  return [...out.values()];
}

function area(c: Cluster): number {
  const e = [0, 1, 2].map((a) => c.max[a]! - c.min[a]!).sort((a, b) => b - a);
  return e[0]! * e[1]!;
}

describe('flames are small', () => {
  it('no kit tags a large flat face as a flame (glow 2)', { tags: ['long'] }, () => {
    const big: string[] = [];
    let flames = 0;
    for (const kit of kits) {
      for (const lod of ['high', 'low'] as const) {
        for (const c of flameClusters(kit.build({ ...OPTS, lod }))) {
          flames++;
          if (area(c) > (EXCEPTIONS[kit.id]?.[0] ?? FLAME_FACE_MAX_AREA))
            big.push(`${kit.id} (${lod}): ${area(c).toFixed(4)}`);
        }
      }
    }
    // The check has teeth: there are flames to look at.
    expect(flames).toBeGreaterThan(20);
    expect(big).toEqual([]);
  });

  it('every exception names a kit and a reason', () => {
    for (const [id, [cap, why]] of Object.entries(EXCEPTIONS)) {
      expect(kitById.has(id), id).toBe(true);
      expect(cap, id).toBeGreaterThan(FLAME_FACE_MAX_AREA);
      expect(why.length, id).toBeGreaterThan(10);
    }
  });
});

describe("the town hall's dials", () => {
  const g = kitById.get('town-hall')!.build(OPTS);
  const anchors = kitById.get('town-hall')!.anchors!(OPTS);

  /** Bounding box of the dial-coded faces nearest each clock anchor. */
  function dialBox(center: number[], normal: number[]): { size: number[]; tris: number } {
    const pos = g.getAttribute('position');
    const glow = g.getAttribute('glow');
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    let tris = 0;
    for (let t = 0; t < pos.count; t += 3) {
      if (glow.getX(t) !== GLOW_DIAL) continue;
      // This dial's triangles: all three corners within the radius of its center.
      const near = [0, 1, 2].every((k) => {
        const d = [pos.getX(t + k) - center[0]!, pos.getY(t + k) - center[1]!, pos.getZ(t + k) - center[2]!];
        return Math.hypot(d[0]!, d[1]!, d[2]!) < 0.2;
      });
      if (!near) continue;
      tris++;
      for (let k = 0; k < 3; k++)
        [pos.getX, pos.getY, pos.getZ].forEach((f, a) => {
          const v = f.call(pos, t + k);
          min[a] = Math.min(min[a]!, v);
          max[a] = Math.max(max[a]!, v);
        });
    }
    expect(tris).toBeGreaterThan(0);
    void normal;
    return { size: [0, 1, 2].map((a) => max[a]! - min[a]!), tris };
  }

  it('has a dial on each of the four faces of the tower, looking out along its own axis', () => {
    const normals = anchors.clocks!.map((c) => c.normal.join());
    expect([...normals].sort()).toEqual(['-1,0,0', '0,0,-1', '0,0,1', '1,0,0']);
  });

  it('carries the dial glow code on a round face that stands upright, thin along the wall normal', () => {
    for (const c of anchors.clocks!) {
      const { size, tris } = dialBox(c.center, c.normal);
      const along = c.normal.map((n) => Math.abs(n));
      for (let a = 0; a < 3; a++) {
        if (along[a]) expect(size[a], `${c.normal} thin`).toBeLessThan(0.01);
        else expect(size[a]!, `${c.normal} axis ${a}`).toBeGreaterThan(0.27);
        if (!along[a]) expect(size[a]!).toBeLessThan(0.33);
      }
      // Cheap: a dial is a fan of triangles, not a hundred.
      expect(tris).toBeLessThanOrEqual(16);
    }
  });

  it('keeps the dial out of the flame range and every dial triangle in range of the glow code', () => {
    expect(GLOW_DIAL).toBeGreaterThan(3.5);
    expect(GLOW_DIAL).toBeLessThan(4.5);
    // No flame cluster on the hall is bigger than a lantern's.
    for (const c of flameClusters(g)) expect(area(c)).toBeLessThan(FLAME_FACE_MAX_AREA);
  });
});
