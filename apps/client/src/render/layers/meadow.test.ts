// @vitest-environment happy-dom
// The meadow carpet's CPU side: which tiles a chunk keeps, the fill by radius, when it refills,
// the blade patch and the chunk build time. (The blades themselves are built in the vertex shader.)
import { CHUNK_SIZE, MAP_SIZE, Terrain, Water } from '@qoti/sim';
import { type Mesh, type MeshStandardMaterial, PerspectiveCamera, Scene, ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import { atReferenceSpeed, describeReading, hostSpeed } from '../../../../../tools/measure/hostSpeed';
import { Mirror } from '../../state/mirror';
import { bankKind, shingleAt } from '../banks';
import { createWorldEnv } from '../env';
import { GroundTextures } from '../ground';
import { groundTexturesFor } from '../groundRead';
import { SurfaceTiles } from '../surface';
import {
  BLADES_PER_TILE,
  bladePatchGeometry,
  buildMeadowChunk,
  FILL_MARGIN,
  FillRule,
  FLOATS_PER_TILE,
  flooredTiles,
  keepsTile,
  VERGE_HALF,
  vergeAmount,
  meadowLayer,
  REST_FRAMES,
  selectFill,
  type MeadowChunk,
  EYE_REACH,
} from './meadow';

const at = (x: number, z: number): number => z * MAP_SIZE + x;

/** A mirror whose chunk (1, 1) holds a mix of ground, with some height variation. */
function mixed(): Mirror {
  const m = new Mirror();
  const L = m.layers;
  for (let z = 0; z < MAP_SIZE; z++) for (let x = 0; x < MAP_SIZE; x++) L.terrain[at(x, z)] = Terrain.grass;
  for (let z = 16; z < 32; z++) {
    for (let x = 16; x < 32; x++) {
      if ((x + z) % 5 === 0) L.terrain[at(x, z)] = Terrain.meadow;
      L.height[at(x, z)] = Math.floor((x + z) / 9) % 2;
    }
  }
  return m;
}

describe('which tiles the carpet keeps', () => {
  it('keeps grass and meadow (a path or lane through them too), and drops streets, water, buildings, fields and forest floor', () => {
    const m = new Mirror();
    const L = m.layers;
    const set = (x: number, terrain: number): void => {
      L.terrain[at(x, 5)] = terrain;
    };
    set(0, Terrain.grass);
    set(1, Terrain.meadow);
    set(2, Terrain.grass);
    L.road[at(2, 5)] = 3;
    set(3, Terrain.grass);
    L.water[at(3, 5)] = Water.river;
    set(4, Terrain.grass);
    L.occupant[at(4, 5)] = 7;
    set(5, Terrain.field);
    set(6, Terrain.forestFloor);
    set(7, Terrain.sand);
    set(8, Terrain.rock);
    // The verge: a path's and a lane's tile keep the carpet (the shader clears the trodden band).
    set(9, Terrain.grass);
    L.road[at(9, 5)] = 1;
    set(10, Terrain.meadow);
    L.road[at(10, 5)] = 2;
    set(11, Terrain.grass);
    L.road[at(11, 5)] = 4;
    const kept = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].filter((x) => keepsTile(L, at(x, 5)));
    // A sandy bank is painted as grass, so it keeps the carpet (tile 7); shingle does not. The hill's rock is
    // turf with the rock coming up through it, and the shader keeps blades off the bare of it (tile 8). A lot
    // has its lawn up to the walls, which the shader finds on the ground plan (tile 4).
    expect(kept).toEqual([0, 1, 4, 7, 8, 9, 10]);
  });

  it('keeps a grassy bank and leaves its shingle clear (P8F)', () => {
    const L = new Mirror().layers;
    // A river that turns a corner, with sand on every bank tile round it.
    for (let x = 20; x <= 40; x++) for (let z = 28; z <= 30; z++) L.water[z * MAP_SIZE + x] = Water.river;
    for (let z = 30; z <= 50; z++) for (let x = 38; x <= 40; x++) L.water[z * MAP_SIZE + x] = Water.river;
    let grassy = 0;
    let bare = 0;
    for (let z = 20; z <= 55; z++)
      for (let x = 15; x <= 45; x++) {
        const i = z * MAP_SIZE + x;
        if (L.water[i] || bankKind(L.water, x, z) !== 'river') continue;
        L.terrain[i] = Terrain.sand;
        expect(keepsTile(L, i)).toBe(!shingleAt(L.water, x, z));
        if (keepsTile(L, i)) grassy++;
        else bare++;
      }
    expect(grassy).toBeGreaterThan(bare);
    expect(bare).toBeGreaterThan(0);
  });

  it('the verge: no blade on the trodden band, full height a fifth of a tile off it', () => {
    const straight = [true, true, false, false];
    // On the path's middle and just inside its painted edge: nothing.
    expect(vergeAmount(0.3, 0, VERGE_HALF[0], straight)).toBe(0);
    expect(vergeAmount(-0.4, 0.2, VERGE_HALF[0], straight)).toBe(0);
    // Out by the tile's edge: the full blade; in between, a shorter one.
    expect(vergeAmount(0.1, 0.46, VERGE_HALF[0], straight)).toBe(1);
    const mid = vergeAmount(0.1, 0.33, VERGE_HALF[0], straight);
    expect(mid).toBeGreaterThan(0.1);
    expect(mid).toBeLessThan(0.9);
    // A lane is wider, so the same root stands shorter beside it.
    expect(vergeAmount(0.1, 0.4, VERGE_HALF[1], straight)).toBeLessThan(
      vergeAmount(0.1, 0.4, VERGE_HALF[0], straight),
    );
    // A dead end: grass closes round the far side of the last tile.
    expect(vergeAmount(0.45, 0, VERGE_HALF[0], [false, true, false, false])).toBe(1);
    expect(vergeAmount(-0.45, 0, VERGE_HALF[0], [false, true, false, false])).toBe(0);
  });

  it('P8E: on a bend the blades keep off the arc: bare where it leaves, grass in the outer corner', () => {
    // Every bend code (1 plus the corner: bit 0 the +x side, bit 1 the +z side).
    for (let code = 1; code <= 4; code++) {
      const sx = (code - 1) % 2 === 1 ? 1 : -1;
      const sz = code - 1 > 1.5 ? 1 : -1;
      const none = [false, false, false, false];
      // Bare at the middle of both edges it leaves through, and on the arc's middle.
      expect(vergeAmount(0.5 * sx, 0, VERGE_HALF[1], none, code)).toBe(0);
      expect(vergeAmount(0, 0.5 * sz, VERGE_HALF[1], none, code)).toBe(0);
      const m = 0.5 - 0.5 * Math.SQRT1_2;
      expect(vergeAmount(sx * m, sz * m, VERGE_HALF[0], none, code)).toBe(0);
      // The outer corner, which a square corner paved, grows grass again.
      expect(vergeAmount(-0.45 * sx, -0.45 * sz, VERGE_HALF[0], none, code)).toBe(1);
      // The far edges' middles are not road.
      expect(vergeAmount(-0.5 * sx, 0, VERGE_HALF[0], none, code)).toBeGreaterThan(0.5);
    }
  });

  it('builds a chunk of only its open tiles, with the tile and its heights in each instance', () => {
    const m = mixed();
    const L = m.layers;
    L.road[at(17, 17)] = 3;
    L.occupant[at(20, 20)] = 3;
    L.water[at(25, 25)] = Water.pond;
    const c = buildMeadowChunk(new SurfaceTiles(m), m, 1, 1);
    expect(c.count).toBe(CHUNK_SIZE * CHUNK_SIZE - 2);
    expect(c.data.length).toBe(c.count * FLOATS_PER_TILE);
    const seen = new Set<number>();
    for (let t = 0; t < c.count; t++) {
      const x = c.data[t * FLOATS_PER_TILE]!;
      const z = c.data[t * FLOATS_PER_TILE + 1]!;
      expect(x).toBeGreaterThanOrEqual(16);
      expect(x).toBeLessThan(32);
      expect(z).toBeGreaterThanOrEqual(16);
      expect(z).toBeLessThan(32);
      seen.add(at(x, z));
      for (let k = 2; k < 8; k++)
        if (k !== 3) expect(Number.isFinite(c.data[t * FLOATS_PER_TILE + k]!)).toBe(true);
    }
    expect(seen.size).toBe(c.count);
    expect(seen.has(at(17, 17))).toBe(false);
    expect(seen.has(at(20, 20))).toBe(true);
    expect(seen.has(at(25, 25))).toBe(false);
  });

  it('stops the carpet under a floored piece (a gazebo, a pond), and only there', () => {
    const m = mixed();
    const fp = (t: number) => Math.round(t * 256);
    const decor = [
      { def: 'gazebo', fx: fp(20.5), fz: fp(20.5) },
      { def: 'duck-pond', fx: fp(26.5), fz: fp(18.5) },
      { def: 'bench', fx: fp(18.5), fz: fp(27.5) },
    ];
    const floor = flooredTiles(decor);
    // The gazebo's own tile and its near neighbors; the pond's tile; never the bench's.
    expect(floor.has(at(20, 20))).toBe(true);
    expect(floor.has(at(21, 20))).toBe(true);
    expect(floor.has(at(26, 18))).toBe(true);
    expect(floor.has(at(18, 27))).toBe(false);
    expect(floor.has(at(24, 20))).toBe(false);
    const L = m.layers;
    expect(keepsTile(L, at(20, 20))).toBe(true);
    expect(keepsTile(L, at(20, 20), floor)).toBe(false);
    const before = buildMeadowChunk(new SurfaceTiles(m), m, 1, 1).count;
    const after = buildMeadowChunk(new SurfaceTiles(m), m, 1, 1, floor);
    let inside = 0;
    for (const i of floor) {
      const x = i % MAP_SIZE;
      const z = Math.floor(i / MAP_SIZE);
      if (x >= 16 && x < 32 && z >= 16 && z < 32 && keepsTile(L, i)) inside++;
    }
    expect(after.count).toBe(before - inside);
    for (let t = 0; t < after.count; t++) {
      const x = after.data[t * FLOATS_PER_TILE]!;
      const z = after.data[t * FLOATS_PER_TILE + 1]!;
      expect(floor.has(at(x, z))).toBe(false);
    }
  });

  it('builds nothing on a chunk of water', () => {
    const m = new Mirror();
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) m.layers.terrain[at(x, z)] = Terrain.water;
    expect(buildMeadowChunk(new SurfaceTiles(m), m, 0, 0).count).toBe(0);
  });
});

function fakeChunks(): Map<number, MeadowChunk> {
  const m = new Mirror();
  const chunks = new Map<number, MeadowChunk>();
  const tiles = new SurfaceTiles(m);
  for (let cz = 0; cz < 4; cz++)
    for (let cx = 0; cx < 4; cx++)
      chunks.set(cz * (MAP_SIZE / CHUNK_SIZE) + cx, buildMeadowChunk(tiles, m, cx, cz));
  return chunks;
}

describe('the fill', () => {
  it('holds the tiles within the radius of the center and none beyond', () => {
    const chunks = fakeChunks();
    const out = new Float32Array(64 * 64 * FLOATS_PER_TILE);
    const n = selectFill(chunks, 30, 30, 10, out);
    expect(n).toBeGreaterThan(250);
    expect(n).toBeLessThan(330);
    for (let t = 0; t < n; t++) {
      const dx = out[t * FLOATS_PER_TILE]! + 0.5 - 30;
      const dz = out[t * FLOATS_PER_TILE + 1]! + 0.5 - 30;
      expect(Math.hypot(dx, dz)).toBeLessThanOrEqual(10);
    }
    expect(selectFill(chunks, 30, 30, 20, out)).toBeGreaterThan(n);
  });

  it('reports -1 when the buffer is too small, so the caller can grow it', () => {
    expect(selectFill(fakeChunks(), 30, 30, 10, new Float32Array(FLOATS_PER_TILE * 10))).toBe(-1);
  });
});

describe('when the carpet refills', () => {
  it('fills first, again when the reach changes, never at reach 0', () => {
    const r = new FillRule();
    expect(r.due(50, 50, 0)).toBe(false);
    expect(r.due(50, 50, 45)).toBe(true);
    r.filled(50, 50, 45);
    expect(r.due(50, 50, 45)).toBe(false);
    expect(r.due(50, 50, 30)).toBe(true);
    r.filled(50, 50, 30);
    expect(r.due(50, 50, 0)).toBe(false);
  });

  it('refills a moving view only beyond a quarter of the reach', () => {
    const r = new FillRule();
    r.due(50, 50, 40);
    r.filled(50, 50, 40);
    let x = 50;
    let refills = 0;
    for (let f = 0; f < 200; f++) {
      x += 0.5;
      if (r.due(x, 50, 40)) {
        refills++;
        expect(Math.abs(x - r.centerX)).toBeGreaterThan(10);
        r.filled(x, 50, 40);
      }
    }
    // 100 tiles of pan at 10 tiles a refill, not a refill every frame.
    expect(refills).toBeGreaterThanOrEqual(8);
    expect(refills).toBeLessThanOrEqual(10);
  });

  it('refills a resting view when it differs by more than a tile, and stays quiet within one', () => {
    const r = new FillRule();
    r.due(50, 50, 40);
    r.filled(50, 50, 40);
    // Drifted 5 tiles while moving (no refill), then holds still.
    r.due(55, 50, 40);
    let due = false;
    for (let f = 0; f < REST_FRAMES - 1; f++) due = r.due(55, 50, 40) || due;
    expect(due).toBe(false);
    expect(r.due(55, 50, 40)).toBe(true);
    r.filled(55, 50, 40);
    // Within a tile at rest: nothing.
    for (let f = 0; f < 30; f++) expect(r.due(55.6, 50, 40)).toBe(false);
  });

  it('trims a moving fill to the reach once the view rests, then stays quiet', () => {
    const r = new FillRule();
    r.due(50, 50, 40);
    expect(r.radius(40)).toBe(40 * FILL_MARGIN);
    r.filled(50, 50, 40);
    expect(r.wide).toBe(true);
    let due = false;
    for (let f = 0; f < REST_FRAMES - 1; f++) due = r.due(50, 50, 40) || due;
    expect(due).toBe(false);
    expect(r.due(50, 50, 40)).toBe(true);
    expect(r.radius(40)).toBe(40);
    r.filled(50, 50, 40);
    expect(r.wide).toBe(false);
    for (let f = 0; f < 30; f++) expect(r.due(50, 50, 40)).toBe(false);
  });

  it('keeps the focus inside the filled margin between refills', () => {
    // A moving view refills at reach / 4 drift, and the fill reaches FILL_MARGIN times the reach.
    expect((FILL_MARGIN - 1) * 40).toBeGreaterThanOrEqual(40 / 4);
  });
});

describe('the blade patch', () => {
  it('is 50 triangles of 3 vertices in ten tufts of five, roots inside the tile, corners 0 1 2', () => {
    const g = bladePatchGeometry();
    expect(BLADES_PER_TILE).toBe(50);
    const pos = g.getAttribute('position');
    expect(pos.count).toBe(150);
    expect(pos.count / 3).toBe(50);
    expect(g.getIndex()).toBeNull();
    const blade = g.getAttribute('aBlade');
    const corner = g.getAttribute('aCorner');
    expect(blade.itemSize).toBe(4);
    for (let i = 0; i < 150; i++) {
      expect(corner.getX(i)).toBe(i % 3);
      expect(blade.getX(i)).toBeGreaterThanOrEqual(0);
      expect(blade.getX(i)).toBeLessThan(1);
      expect(blade.getY(i)).toBeGreaterThanOrEqual(0);
      expect(blade.getY(i)).toBeLessThan(1);
      // The three vertices of a blade share its root and randoms.
      if (i % 3 > 0) {
        expect(blade.getX(i)).toBe(blade.getX(i - 1));
        expect(blade.getZ(i)).toBe(blade.getZ(i - 1));
      }
    }
  });
});

describe('the blade patch shading', () => {
  it('carries a normal attribute, so three does not compile the carpet flat shaded', () => {
    // Without one, three lights each blade by its own facet (dark stipple on short grass).
    expect(bladePatchGeometry().getAttribute('normal')).toBeDefined();
  });
});

describe('the layer', () => {
  it('draws nothing at reach 0 and adds one mesh otherwise', () => {
    const m = mixed();
    const scene = new Scene();
    const camera = new PerspectiveCamera();
    const env = createWorldEnv(camera);
    env.meadowCarpet = 0;
    const layer = meadowLayer();
    layer.init({ scene, mirror: m, material: undefined as never, invalidate: () => {}, camera, env });
    expect(layer.frame?.(0.016)).toBe(false);
    expect(scene.children.length).toBe(0);
    layer.dispose();
  });

  it('builds a mesh that casts nothing and opts out of the renderer casting it', () => {
    const m = mixed();
    const scene = new Scene();
    const camera = new PerspectiveCamera();
    const env = createWorldEnv(camera);
    env.meadowCarpet = 30;
    env.focus.set(24, 0, 24);
    camera.position.set(24, 20, 44);
    groundTexturesFor(env).value = new GroundTextures(m);
    const layer = meadowLayer();
    layer.init({ scene, mirror: m, material: undefined as never, invalidate: () => {}, camera, env });
    for (let f = 0; f < 40; f++) layer.frame?.(0.016);
    const mesh = scene.children.find((o) => o.name === 'meadow')!;
    expect(mesh).toBeDefined();
    expect(mesh.castShadow).toBe(false);
    expect(mesh.userData.qotiShadows).toBe(false);
    layer.dispose();
  });

  it('stands blades before the eye only: from over the default view grass is paint, and none are drawn', () => {
    const m = mixed();
    const scene = new Scene();
    const camera = new PerspectiveCamera();
    const env = createWorldEnv(camera);
    env.meadowCarpet = 30;
    env.focus.set(24, 0, 24);
    camera.position.set(24, 20, 44);
    groundTexturesFor(env).value = new GroundTextures(m);
    const layer = meadowLayer();
    layer.init({ scene, mirror: m, material: undefined as never, invalidate: () => {}, camera, env });
    for (let f = 0; f < 40; f++) layer.frame?.(0.016);
    const mesh = scene.children.find((o) => o.name === 'meadow')!;
    expect(mesh.visible).toBe(true);
    camera.position.set(24, 30 * EYE_REACH + 1, 44);
    // Going is a change of the picture, once.
    expect(layer.frame?.(0.016)).toBe(true);
    expect(mesh.visible).toBe(false);
    expect(layer.frame?.(0.016)).toBe(false);
    layer.dispose();
  });

  it('V2X: is shadowless and reads the light map as the ground does (the shared curve)', () => {
    expect(meadowLayer().shadowless).toBe(true);
    const m = mixed();
    const scene = new Scene();
    const camera = new PerspectiveCamera();
    const env = createWorldEnv(camera);
    env.meadowCarpet = 30;
    env.focus.set(24, 0, 24);
    camera.position.set(24, 20, 44);
    groundTexturesFor(env).value = new GroundTextures(m);
    const layer = meadowLayer();
    layer.init({ scene, mirror: m, material: undefined as never, invalidate: () => {}, camera, env });
    for (let f = 0; f < 40; f++) layer.frame?.(0.016);
    const mesh = scene.children.find((o) => o.name === 'meadow') as Mesh;
    const material = mesh.material as MeshStandardMaterial;
    expect(material.defines?.Q_LIGHT_MAP).toBe('');
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: ShaderLib.standard.vertexShader,
      fragmentShader: ShaderLib.standard.fragmentShader,
    };
    material.onBeforeCompile(shader as never, null as never);
    expect(shader.vertexShader).toContain('qLamp(root, 0.0)');
    expect(shader.uniforms.uLightMap).toBeDefined();
    layer.dispose();
  });
});

describe('streaming the carpet in', () => {
  it('reports a static change once the chunks round the focus are built, not after each one', () => {
    const m = mixed();
    const scene = new Scene();
    const camera = new PerspectiveCamera();
    const env = createWorldEnv(camera);
    env.meadowCarpet = 30;
    env.focus.set(24, 0, 24);
    camera.position.set(24, 20, 44);
    groundTexturesFor(env).value = new GroundTextures(m);
    const layer = meadowLayer();
    layer.init({ scene, mirror: m, material: undefined as never, invalidate: () => {}, camera, env });
    let changes = 0;
    for (let f = 0; f < 60; f++) if (layer.frame?.(0.016)) changes++;
    // The first (empty) fill, then one when the streaming is done, then the trim at rest.
    expect(changes).toBeLessThanOrEqual(3);
    layer.dispose();
  });
});

describe('chunk build time', () => {
  it('builds a full chunk well within the 4 ms rebuild budget', () => {
    const m = mixed();
    const tiles = new SurfaceTiles(m);
    // Warm up first (JIT, caches), then time each of the three chunks 7 times and take its fastest
    // run, so one slow run says nothing; the budget is per chunk, so the worst of those bests is held
    // to the 4 ms. CI's hosts differ by a factor of two, so the reading is held at an ordinary host's
    // speed (tools/measure/hostSpeed.ts). A real regression still fails: even the best run is then
    // slow, and the host's own speed has not changed.
    for (let k = 0; k < 3; k++) buildMeadowChunk(tiles, m, 1 + k, 1);
    const host = hostSpeed();
    let worst = 0;
    for (let c = 0; c < 3; c++) {
      let best = Infinity;
      for (let k = 0; k < 7; k++) {
        const t0 = performance.now();
        const chunk = buildMeadowChunk(tiles, m, 1 + c, 1);
        best = Math.min(best, performance.now() - t0);
        expect(chunk.count).toBeGreaterThan(0);
      }
      worst = Math.max(worst, best);
    }
    const reading = describeReading('meadow chunk, best of 7, worst chunk', worst, host);
    console.info(reading);
    expect(atReferenceSpeed(worst, host), reading).toBeLessThan(4);
  });
});
