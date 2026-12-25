// The river's data: the dawn haze map, the course for the endpaper map, the per-vertex flow
// direction (downstream) and the foam weight around a bridge. The course's own coordinates
// (downstream and continuous), still ponds, and the ice left as it was.
import { MAP_SIZE } from '@qoti/sim';
import { Vector2 } from 'three';
import { describe, expect, it } from 'vitest';
import { lightingAt, RIVER_HAZE_SIZE, SKY_STOPS } from '../lighting';
import { bridgesIn, pierStones } from '../bridges';
import { SurfaceTiles, type SurfaceReader } from '../surface';
import {
  courseAt,
  courseLine,
  flowAt,
  riverCourse,
  riverNearness,
  WATER_MIRROR_GLSL,
  waterGeometry,
} from './water';

type WaterFn = (x: number, z: number) => number;

/** A flat valley with the given water and roads. */
function valley(water: WaterFn, roads: Set<number> = new Set(), flow: 'ns' | 'we' = 'ns') {
  const r: SurfaceReader & { road(x: number, z: number): number; meta: { flow: string } } = {
    height: () => 0,
    water,
    occupant: () => 0,
    road: (x, z) => (roads.has(z * MAP_SIZE + x) ? 1 : 0),
    meta: { flow },
  };
  return r;
}

const straight: WaterFn = (x) => (x >= 90 && x < 96 ? 1 : 0);
/** Slants east as it runs south: the center sits at 40 + 0.4 z, six tiles wide across x. */
const slanted: WaterFn = (x, z) => (Math.abs(x + 0.5 - (40 + 0.4 * z)) <= 3 ? 1 : 0);

describe('river nearness for the haze', () => {
  const n = riverNearness({ water: straight });
  const at = (tileX: number) => n[10 * RIVER_HAZE_SIZE + Math.floor(tileX / 3)]!;

  it('is one byte per texel, 255 over water and 0 far from it', () => {
    expect(n.length).toBe(RIVER_HAZE_SIZE * RIVER_HAZE_SIZE);
    expect(at(92)).toBe(255);
    expect(at(10)).toBe(0);
    expect(at(180)).toBe(0);
  });

  it('falls off smoothly and monotonically with distance, gone by about ten tiles', () => {
    let prev = 256;
    for (let x = 96; x < 130; x += 3) {
      expect(at(x)).toBeLessThanOrEqual(prev);
      prev = at(x);
    }
    expect(at(96 + 12)).toBe(0);
    expect(at(96 + 4)).toBeGreaterThan(0);
    expect(at(96 + 4)).toBeLessThan(255);
  });

  it('is all zero with no water', () => {
    expect(riverNearness({ water: () => 0 }).every((v) => v === 0)).toBe(true);
  });
});

describe('river course for the map', () => {
  it('runs a straight river from edge to edge in flow order with its width', () => {
    const c = riverCourse({ water: straight });
    const n = c.widths.length;
    expect(n).toBeGreaterThan(MAP_SIZE / 4);
    expect(c.points.length).toBe(n * 2);
    expect(c.points[1]).toBeLessThan(2);
    expect(c.points[n * 2 - 1]).toBeGreaterThan(MAP_SIZE - 2);
    for (let k = 0; k < n; k++) {
      expect(c.points[k * 2]).toBeCloseTo(93, 5);
      expect(c.widths[k]).toBeCloseTo(6, 5);
      if (k > 0) {
        expect(c.points[k * 2 + 1]! - c.points[k * 2 - 1]!).toBeGreaterThan(1.9);
        expect(c.points[k * 2 + 1]! - c.points[k * 2 - 1]!).toBeLessThanOrEqual(4);
      }
    }
  });

  it('follows a bent river and shortens the width to the true cross section', () => {
    const c = riverCourse({ water: slanted });
    const n = c.widths.length;
    expect(n).toBeGreaterThan(20);
    const first = n > 0 ? c.points[0]! : 0;
    const last = c.points[(n - 1) * 2]!;
    expect(last).toBeGreaterThan(first + 20);
    for (let k = 1; k < n; k++) {
      expect(c.points[k * 2 + 1]!).toBeGreaterThan(c.points[k * 2 - 1]!);
      expect(c.points[k * 2]!).toBeGreaterThanOrEqual(c.points[k * 2 - 2]!);
    }
    const mid = c.widths[Math.floor(n / 2)]!;
    // About 6 * cos(atan(0.4)) = 5.57, within the tile grid's rounding.
    expect(mid).toBeGreaterThan(4.8);
    expect(mid).toBeLessThan(6);
  });

  it('finds a west to east river by its extent', () => {
    const c = riverCourse({ water: (_x, z) => (z >= 50 && z < 54 ? 1 : 0) });
    expect(c.points[0]).toBeLessThan(2);
    expect(c.points[c.points.length - 2]).toBeGreaterThan(MAP_SIZE - 2);
    expect(c.points[1]).toBeCloseTo(52, 5);
    expect(c.widths[0]).toBeCloseTo(4, 5);
  });

  it('is empty with no water', () => {
    expect(riverCourse({ water: () => 0 }).points.length).toBe(0);
  });
});

describe('river chunks', () => {
  /** A street over the river at z 42, bank to bank. */
  const roads = new Set(Array.from({ length: 8 }, (_, i) => 42 * MAP_SIZE + 89 + i));

  it('flow runs downstream along a straight river', () => {
    const v = new Vector2();
    flowAt({ water: straight }, 93, 40, new Vector2(0, 1), v);
    expect(v.y).toBeGreaterThan(0.9);
    // On the bank, where the gradient is strong, it still runs along it, downstream.
    flowAt({ water: straight }, 90, 40, new Vector2(0, 1), v);
    expect(v.y).toBeGreaterThan(0.9);
    expect(Math.abs(v.x)).toBeLessThan(0.2);
    flowAt({ water: straight }, 96, 40, new Vector2(0, 1), v);
    expect(v.y).toBeGreaterThan(0.9);
  });

  it('gives every vertex a downstream flow, with the flow axis the other way round', () => {
    const tiles = new SurfaceTiles(valley(straight));
    const g = waterGeometry(tiles, 5, 2)!;
    const f = g.getAttribute('wflow');
    expect(f.count).toBeGreaterThan(100);
    for (let i = 0; i < f.count; i++) {
      expect(f.getY(i)).toBeGreaterThan(0.8);
      expect(Math.abs(f.getX(i))).toBeLessThan(0.3);
    }
    const sideways = new SurfaceTiles(valley((_x, z) => (z >= 90 && z < 96 ? 1 : 0), new Set(), 'we'));
    const h = waterGeometry(sideways, 2, 5)!;
    const hf = h.getAttribute('wflow');
    for (let i = 0; i < hf.count; i++) expect(hf.getX(i)).toBeGreaterThan(0.8);
  });

  it('puts foam at the piers of a bridge, trailing downstream, and none far away or upstream', () => {
    const reader = valley(straight, roads);
    const street = { ...reader, road: (x: number, z: number) => (reader.road(x, z) ? 3 : 0) };
    const tiles = new SurfaceTiles(street);
    const g = waterGeometry(tiles, 5, 2)!;
    const p = g.getAttribute('position');
    const foam = g.getAttribute('wfoam');
    const shade = g.getAttribute('wshade');
    const piers = bridgesIn(street, 80, 32, 95, 47).flatMap(pierStones);
    expect(piers.length).toBeGreaterThan(1);
    // The pier's nose on the downstream side, somewhere in this chunk.
    const nose = piers.filter((s) => s.z > 42.5 && s.x < 95.5)[0]!;
    let at = 0;
    let down = 0;
    let up = 0;
    let far = 0;
    let under = 0;
    let clear = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const near = Math.abs(x - nose.x) < 0.2;
      if (near && Math.abs(z - nose.z) < 0.2) at = Math.max(at, foam.getX(i));
      if (near && z > nose.z + 0.6 && z < nose.z + 1) down = Math.max(down, foam.getX(i));
      if (z > 40.5 && z < 41.4) up = Math.max(up, foam.getX(i));
      if (z < 38) far = Math.max(far, foam.getX(i));
      if (z > 42.3 && z < 42.7) under = Math.max(under, shade.getX(i));
      if (z < 41.7 || z > 43.3) clear = Math.max(clear, shade.getX(i));
    }
    expect(at).toBeGreaterThan(0.9);
    expect(down).toBeGreaterThan(0.3);
    expect(up).toBeLessThan(0.05);
    expect(far).toBe(0);
    // It lies dark under the deck, and nowhere else.
    expect(under).toBeGreaterThan(0.95);
    expect(clear).toBe(0);
  });

  it('has no foam without a bridge', () => {
    const g = waterGeometry(new SurfaceTiles(valley(straight)), 5, 2)!;
    const foam = g.getAttribute('wfoam');
    for (let i = 0; i < foam.count; i++) expect(foam.getX(i)).toBe(0);
  });
});

describe('P6D: the course coordinates the flow is drawn in', () => {
  /** A river with a pond well off to the east of it. */
  const withPond: WaterFn = (x, z) => (straight(x, z) ? 1 : x >= 120 && x < 124 && z >= 36 && z < 40 ? 3 : 0);

  it('runs downstream along a slanted river: farther down the valley is farther along', () => {
    const line = courseLine({ water: slanted })!;
    const out = [0, 0, 0];
    let prev = -1;
    for (let z = 4; z < MAP_SIZE - 4; z += 2) {
      const s = courseAt(line, 40 + 0.4 * z, z, out)[0]!;
      expect(s).toBeGreaterThan(prev);
      // Two tiles down the valley is about 2.15 along a course that slants 0.4 a tile.
      if (prev >= 0) expect(s - prev).toBeLessThan(3);
      expect(Math.abs(out[1]!)).toBeLessThan(0.8);
      expect(out[2]).toBe(0);
      prev = s;
    }
  });

  it('measures across the river with a sign, and past the bank', () => {
    const line = courseLine({ water: straight })!;
    const a = courseAt(line, 91, 50, [0, 0, 0]).slice();
    const b = courseAt(line, 95, 50, [0, 0, 0]).slice();
    expect(a[1]! * b[1]!).toBeLessThan(0);
    expect(Math.abs(a[1]!)).toBeCloseTo(2, 1);
    expect(a[0]).toBeCloseTo(b[0]!, 3);
    expect(courseAt(line, 103, 50, [0, 0, 0])[2]).toBeCloseTo(7, 1);
    expect(courseLine({ water: () => 0 })).toBeNull();
  });

  it('is continuous across a chunk border: the same point gets the same coordinates from both chunks', () => {
    const tiles = new SurfaceTiles(valley(slanted));
    const seen = new Map<string, [number, number]>();
    let shared = 0;
    for (const cz of [2, 3]) {
      const g = waterGeometry(tiles, 3, cz)!;
      const p = g.getAttribute('position');
      const c = g.getAttribute('wcourse');
      for (let i = 0; i < p.count; i++) {
        if (p.getZ(i) !== 48) continue;
        const key = `${p.getX(i)}`;
        const was = seen.get(key);
        if (cz === 2) seen.set(key, [c.getX(i), c.getY(i)]);
        else if (was) {
          expect(c.getX(i)).toBeCloseTo(was[0], 4);
          expect(c.getY(i)).toBeCloseTo(was[1], 4);
          shared++;
        }
      }
    }
    expect(shared).toBeGreaterThan(10);
  });

  it('keeps the river live and a pond still: no flow on the pond', () => {
    const tiles = new SurfaceTiles(valley(withPond));
    const river = waterGeometry(tiles, 5, 2)!;
    const rc = river.getAttribute('wcourse');
    for (let i = 0; i < rc.count; i++) expect(rc.getZ(i)).toBe(0);
    const pond = waterGeometry(tiles, 7, 2)!;
    const pc = pond.getAttribute('wcourse');
    const pf = pond.getAttribute('wflow');
    expect(pc.count).toBeGreaterThan(50);
    for (let i = 0; i < pc.count; i++) {
      expect(pc.getZ(i)).toBe(1);
      expect(Math.abs(pf.getX(i))).toBe(0);
      expect(Math.abs(pf.getY(i))).toBe(0);
    }
  });

  it('mirrors the sky the dome paints, so that a river at dusk is not mixed to mud', () => {
    expect(WATER_MIRROR_GLSL).toContain('qSkyPaints(uSky, refl.y)');
    const ramp = ([a, b]: readonly [number, number], x: number) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    // Looked down on as steeply as the game's camera stands, from its lowest: blue at every hour from the golden one
    // to the night, and never the brown that the horizon and the top of the sky make between them.
    for (const pitch of [0.45, 0.6, 0.785])
      for (const hour of [18.2, 18.8, 19.4, 20, 20.6, 21.2]) {
        const l = lightingAt(hour);
        const up = Math.sin(pitch);
        const seen = l.sky
          .clone()
          .lerp(l.band, ramp(SKY_STOPS.band, up))
          .lerp(l.skyTop, ramp(SKY_STOPS.top, up));
        expect(seen.b, `${hour} from ${pitch}`).toBeGreaterThan(seen.r * 1.4);
      }
  });

  it('leaves the winter ice as C5E drew it: the mirror and the standing map stand down when frozen', () => {
    // The ice keeps its old sky term, and the map's reflection is gated by the open water.
    expect(WATER_MIRROR_GLSL).toContain('mix(0.12 + fres * 0.55, qMirror, open)');
    expect(WATER_MIRROR_GLSL).toContain('QWATER_RICH && open > 0.01');
  });
});

describe('P8H: a pond filled back in leaves no water to draw', () => {
  it('builds the pond chunk while the water stands and no chunk at all once it is gone', () => {
    let pond = true;
    const reader = valley((x, z) => (pond && x >= 120 && x < 124 && z >= 36 && z < 40 ? 3 : 0));
    // The chunk is read afresh on each rebuild, as the layer does (a new cache over the same map).
    const dug = waterGeometry(new SurfaceTiles(reader), 7, 2);
    expect(dug).not.toBeNull();
    expect(dug!.getAttribute('position').count).toBeGreaterThan(50);
    pond = false;
    expect(waterGeometry(new SurfaceTiles(reader), 7, 2)).toBeNull();
  });
});
