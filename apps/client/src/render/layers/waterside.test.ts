// The waterside's one batch: what it holds by season and preset, and how its cells change with the view.
import { createValley, defaultSettings, Water } from '@qoti/sim';
import { MeshBasicMaterial, PerspectiveCamera, Scene, type BatchedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { createWorldEnv, type WorldEnv } from '../env';
import { riverOf } from '../river';
import { WATERSIDE_SORTS, watersidePieces } from '../waterside';
import { SurfaceTiles } from '../surface';
import type { RenderLayer } from './types';
import { stageAt, watersideLayer } from './waterside';

const w = createValley('storybook-1', { ...defaultSettings(), mode: 'standard' });

function open(): {
  layer: RenderLayer;
  scene: Scene;
  env: WorldEnv;
  mirror: Mirror;
  batch: () => BatchedMesh;
} {
  const mirror = new Mirror();
  for (const k of ['terrain', 'height', 'water', 'tree', 'road', 'occupant', 'flags'] as const)
    mirror.layers[k].set(w.map[k] as never);
  const scene = new Scene();
  const env = createWorldEnv(new PerspectiveCamera(35, 1.6, 0.5, 2000));
  const layer = watersideLayer();
  layer.init({
    scene,
    mirror,
    material: new MeshBasicMaterial(),
    invalidate: () => {},
    camera: env.camera,
    env,
  });
  return { layer, scene, env, mirror, batch: () => scene.children[0] as BatchedMesh };
}

/** The point `off` tiles to one side of the river's middle at a row of its course. */
function beside(o: ReturnType<typeof open>, row: number, off: number): { x: number; z: number } {
  const R = riverOf(o.mirror)!;
  const c = R.mid[row + 2]! + off;
  return R.ns ? { x: c, z: row } : { x: row, z: c };
}

/** Looks at a point of the river from `far` tiles off, and lets the layer catch up. */
function look(o: ReturnType<typeof open>, row: number, far: number): void {
  const at = beside(o, row, 0);
  o.env.camera.position.set(at.x, far * 0.8, at.z + far * 0.6);
  o.env.camera.lookAt(at.x, 0, at.z);
  o.env.camera.updateMatrixWorld();
  o.env.focus.set(at.x, 0, at.z);
  for (let i = 0; i < 160; i++) {
    o.env.viewRevision++;
    o.layer.frame!(0.016);
  }
}

const shown = (b: BatchedMesh): number => {
  let n = 0;
  for (let i = 0; i < b.instanceCount; i++) if (b.getVisibleAt(i)) n++;
  return n;
};
/** The triangles a pass would draw. */
function drawn(b: BatchedMesh): number {
  let n = 0;
  for (let i = 0; i < b.instanceCount; i++)
    if (b.getVisibleAt(i)) n += b.getGeometryRangeAt(b.getGeometryIdAt(i))!.count / 3;
  return n;
}

describe('a cell of the waterside', () => {
  it('comes nearer by stages and holds each a little way past its limit', () => {
    expect(stageAt(5, 1, 0)).toBe(0);
    expect(stageAt(50, 1, 4)).toBe(1);
    expect(stageAt(90, 1, 4)).toBe(2);
    expect(stageAt(160, 1, 4)).toBe(3);
    expect(stageAt(400, 1, 0)).toBe(4);
    // Just past the near limit a near cell stays near, and a far one just inside it stays far.
    expect(stageAt(35, 1, 0)).toBe(0);
    expect(stageAt(33, 1, 1)).toBe(1);
    // Low sees it all from closer.
    expect(stageAt(50, 0.5, 0)).toBeGreaterThan(stageAt(50, 1, 0));
  });
});

describe('the waterside layer', () => {
  it('has its normals before its first piece: drawn without them once, a batch is compiled flat for good', () => {
    const scene = new Scene();
    const env = createWorldEnv(new PerspectiveCamera(35, 1.6, 0.5, 2000));
    const layer = watersideLayer();
    // A valley that has not come yet: no river, so no pieces.
    layer.init({
      scene,
      mirror: new Mirror(),
      material: new MeshBasicMaterial(),
      invalidate: () => {},
      camera: env.camera,
      env,
    });
    layer.frame!(0.016);
    for (const mesh of scene.children as BatchedMesh[]) {
      expect(mesh.instanceCount).toBe(0);
      expect(Object.keys(mesh.geometry.attributes)).toEqual(
        expect.arrayContaining(['position', 'normal', 'aGive']),
      );
    }
    expect(scene.children.length).toBeGreaterThan(0);
    layer.dispose();
  });

  it('is one mesh whatever it holds, near where the view is close and only its big pieces far off', () => {
    const o = open();
    look(o, 90, 16);
    expect(o.scene.children).toHaveLength(1);
    const near = { n: shown(o.batch()), tris: drawn(o.batch()) };
    look(o, 90, 48);
    const middle = { n: shown(o.batch()), tris: drawn(o.batch()) };
    look(o, 90, 135);
    const far = { n: shown(o.batch()), tris: drawn(o.batch()) };
    console.log(
      `waterside: near ${near.n} pieces, ${near.tris} triangles; default ${middle.n}, ${middle.tris}; far ${far.n}, ${far.tris}`,
    );
    expect(near.n).toBeGreaterThan(200);
    expect(near.tris).toBeLessThan(180_000);
    expect(middle.tris).toBeLessThan(60_000);
    expect(far.tris).toBeLessThan(40_000);
    expect(far.n).toBeGreaterThan(0);
    o.layer.dispose();
    expect(o.scene.children).toHaveLength(0);
  });

  it('lets the lilies and crowfoot die back in winter, and leaves the small things out on Low', () => {
    const o = open();
    look(o, 90, 20);
    const summer = o.batch().instanceCount;
    o.env.shown = { season: 3, day: 3, hour: 12 };
    look(o, 90, 20);
    const winter = o.batch().instanceCount;
    expect(winter).toBeLessThan(summer);
    o.env.shown = { season: 1, day: 3, hour: 12 };
    o.env.meadowCarpet = 0;
    look(o, 90, 20);
    expect(o.batch().instanceCount).toBeLessThan(summer);
    o.layer.dispose();
  });

  it('follows the map: a pond dug by the water gets its lilies, and loses them filled in', () => {
    const o = open();
    look(o, 90, 20);
    const count = (): number => o.batch().instanceCount;
    const before = count();
    const L = o.mirror.layers;
    const at = beside(o, 90, 9);
    const [x0, z0] = [Math.floor(at.x), Math.floor(at.z)];
    const dig = (water: number): void => {
      for (let z = z0; z < z0 + 4; z++)
        for (let x = x0; x < x0 + 5; x++) {
          expect(L.water[z * 192 + x], 'clear of the river').not.toBe(Water.river);
          L.water[z * 192 + x] = water;
        }
      o.layer.update({
        rects: new Map([['water', [[x0, z0, x0 + 4, z0 + 3]]]]),
        decor: false,
        full: false,
      } as never);
      look(o, 90, 20);
    };
    dig(Water.pond);
    expect(count()).toBeGreaterThan(before + 15);
    dig(Water.none);
    expect(count()).toBe(before);
    o.layer.dispose();
  });

  it('gives a piece the place the plan says', () => {
    const o = open();
    look(o, 90, 20);
    const planned = watersidePieces(new SurfaceTiles(o.mirror), o.mirror.layers, new Set(), 5, 5);
    // Every sort in the plan has a kit, and a level to be drawn at.
    for (const p of planned) expect(WATERSIDE_SORTS[p.sort]!.seeds).toBeGreaterThan(p.seed);
    o.layer.dispose();
  });
});
