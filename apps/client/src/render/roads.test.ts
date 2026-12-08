import { CHUNK_SIZE, Flags, MAP_SIZE } from '@qoti/sim';
import { PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import type { Mirror } from '../state/mirror';
import { BEND_UNIT, JUNCTION_BIT, ROAD_GLSL, roadShape, roadsLayer } from './layers/roads';

function fakeMirror(road: (x: number, z: number) => number, water: (x: number, z: number) => number): Mirror {
  return {
    road: (x: number, z: number) => road(x, z),
    water: (x: number, z: number) => water(x, z),
    height: () => 1,
    layers: { flags: new Uint8Array(MAP_SIZE * MAP_SIZE) },
  } as unknown as Mirror;
}

describe('roads layer', () => {
  it('builds a plank bridge where a road crosses water, and nothing for roads on land', () => {
    const scene = new Scene();
    // A path along x = 20 from z = 10 to 16, crossing a river at z = 12..14.
    const mirror = fakeMirror(
      (x, z) => (x === 20 && z >= 10 && z <= 16 ? 1 : 0),
      (_x, z) => (z >= 12 && z <= 14 ? 1 : 0),
    );
    const layer = roadsLayer();
    layer.init({
      scene,
      mirror,
      material: undefined as never,
      invalidate: () => {},
      camera: new PerspectiveCamera(),
    });
    const meshes = scene.children;
    expect(meshes.length).toBe(1);
    const g = (meshes[0] as unknown as { geometry: { getAttribute(n: string): { count: number } } }).geometry;
    expect(g.getAttribute('position').count / 3).toBeGreaterThan(100);
    expect(MAP_SIZE % CHUNK_SIZE).toBe(0);
    layer.dispose();
  });
});

describe('P8E road shapes', () => {
  const N = MAP_SIZE;
  const layers = () => ({
    road: new Uint8Array(N * N),
    height: new Uint8Array(N * N).fill(2),
    flags: new Uint8Array(N * N),
    water: new Uint8Array(N * N),
  });
  const SIDES = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  it('every link pattern: a bend is exactly two roads at a right angle, three or four a junction', () => {
    for (let mask = 0; mask < 16; mask++) {
      const L = layers();
      L.road[20 * N + 20] = 2;
      SIDES.forEach(([dx, dz], s) => {
        if (mask & (1 << s)) L.road[(20 + dz) * N + 20 + dx] = 1;
      });
      const links = SIDES.filter((_, s) => mask & (1 << s));
      const shape = roadShape(L, 20, 20);
      if (links.length >= 3) expect(shape).toBe(JUNCTION_BIT);
      else if (links.length === 2 && links[0]![0] !== -links[1]![0] && links[0]![1] !== -links[1]![1]) {
        const code = shape / BEND_UNIT;
        // 1 plus the corner: bit 0 the +x side, bit 1 the +z side, pointing at both neighbors.
        const sx = (code - 1) % 2 === 1 ? 1 : -1;
        const sz = code - 1 > 1.5 ? 1 : -1;
        expect(links).toContainEqual([sx, 0]);
        expect(links).toContainEqual([0, sz]);
      } else expect(shape).toBe(0);
    }
  });

  it('no bend in a 2 by 2 block, on a bridge, beside a flight of steps, or off a road', () => {
    const L = layers();
    const set = (x: number, z: number) => (L.road[z * N + x] = 2);
    set(20, 20);
    set(19, 20);
    set(20, 21);
    expect(roadShape(L, 20, 20)).toBe(BEND_UNIT * (1 + 2));
    expect(roadShape(L, 21, 21)).toBe(0);
    set(19, 21);
    expect(roadShape(L, 20, 20)).toBe(0);
    L.road[21 * N + 19] = 0;
    L.water[20 * N + 20] = 1;
    expect(roadShape(L, 20, 20)).toBe(0);
    L.water[20 * N + 20] = 0;
    L.height[20 * N + 19] = 3;
    expect(roadShape(L, 20, 20)).toBe(BEND_UNIT * 3);
    L.flags[20 * N + 19] = Flags.stairs;
    expect(roadShape(L, 20, 20)).toBe(0);
  });

  it('shades bends as arcs and lays street courses along them (no axis snap left)', () => {
    expect(ROAD_GLSL).toContain('qRoadArc(');
    expect(ROAD_GLSL).toContain('qStreetUv(');
    expect(ROAD_GLSL).not.toContain('normalize(abs(dir.x) > abs(dir.y)');
    // Nothing reads the time or the camera: the paint holds still as the view moves.
    expect(ROAD_GLSL).not.toMatch(/uTime|cameraPosition/);
  });
});
