// The town's decor in one draw: what is in view shows at the level its distance asks for, small props go
// beyond the detail distance, and a look is a geometry in the same mesh.
import { BoxGeometry, Matrix4, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from 'three';
import { Float32BufferAttribute, Uint8BufferAttribute, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import type { FieldKind } from './lod';
import { PieceBatch } from './pieceBatch';

function box(w: number): BufferGeometry {
  const g = new BoxGeometry(w, w, w).toNonIndexed();
  const n = g.getAttribute('position').count;
  g.deleteAttribute('uv');
  g.setAttribute('color', new Float32BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('glow', new Float32BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('surface', new Uint8BufferAttribute(new Uint8Array(n), 1));
  return g;
}

const kinds: Record<string, FieldKind> = {
  bench: { high: box(1), low: box(0.9), small: true, height: 1 },
  'bench~v3': { high: box(1.1), low: box(0.9), small: true, height: 1 },
  gazebo: { high: box(3), low: box(2.9), small: false, height: 3 },
};

function setup(vertices?: number) {
  const scene = new Scene();
  let built = 0;
  const batch = new PieceBatch(
    scene,
    new MeshBasicMaterial(),
    (k) => {
      built++;
      return kinds[k]!;
    },
    vertices,
  );
  const camera = new PerspectiveCamera(100, 1.6, 0.5, 2000);
  camera.position.set(96, 40, 140);
  camera.lookAt(96, 0, 96);
  camera.updateMatrixWorld();
  return { batch, scene, camera, built: () => built };
}

const at = (key: string, x: number, z: number) => ({ key, matrix: new Matrix4().makeTranslation(x, 0, z) });
const focus = new Vector3(96, 0, 96);
const shown = (b: PieceBatch): string[] =>
  b
    .standing()
    .filter((p) => p.shown)
    .map((p) => `${p.key}:${p.level}`)
    .sort();

describe('the decor batch', () => {
  it('is one mesh whatever stands in it, and builds only what is in view', () => {
    const { batch, scene, camera } = setup();
    batch.set([at('bench', 96, 96), at('bench~v3', 100, 100), at('gazebo', 96, 190)]);
    expect(batch.update(camera, focus)).toBe(true);
    expect(scene.children).toHaveLength(1);
    expect(shown(batch)).toEqual(['bench:high', 'bench~v3:high']);
    // The gazebo stands behind the camera: no geometry of it has been laid in.
    expect(batch.keys().sort()).toEqual(['bench', 'bench~v3']);
    // Nothing moved: nothing sorted.
    expect(batch.update(camera, focus)).toBe(false);
  });

  it('switches larger pieces to their far level and lets small props go beyond the distance', () => {
    const { batch, camera } = setup();
    batch.setDetail(40);
    // About 50 and 120 tiles from the camera, both in view.
    batch.set([at('bench', 96, 96), at('gazebo', 96, 96), at('bench', 96, 20), at('gazebo', 96, 20)]);
    batch.update(camera, focus);
    expect(shown(batch)).toEqual(['gazebo:low', 'gazebo:low']);
    batch.setDetail(80);
    batch.update(camera, focus);
    expect(shown(batch)).toEqual(['bench:high', 'gazebo:high', 'gazebo:low']);
    expect(batch.drawn).toEqual({ high: 2, low: 1 });
  });

  it('takes pieces away and puts others in their place without leaving one behind', () => {
    const { batch, camera } = setup();
    batch.set([at('bench', 96, 96), at('bench', 98, 96), at('gazebo', 94, 96)]);
    batch.update(camera, focus);
    expect(shown(batch)).toHaveLength(3);
    batch.set([at('gazebo', 96, 96)]);
    batch.update(camera, focus);
    expect(shown(batch)).toEqual(['gazebo:high']);
    batch.set([at('bench~v3', 96, 96), at('bench', 97, 96)]);
    batch.update(camera, focus);
    expect(shown(batch)).toEqual(['bench:high', 'bench~v3:high']);
  });

  it('grows past the room it opened with', () => {
    const { batch, camera } = setup(60);
    batch.set([
      ...Array.from({ length: 300 }, (_, i) => at('bench', 80 + (i % 30), 90 + Math.floor(i / 30))),
      at('bench~v3', 96, 96),
      at('gazebo', 96, 96),
    ]);
    batch.update(camera, focus);
    expect(shown(batch)).toHaveLength(302);
    expect(batch.used).toBeGreaterThan(60);
  });
});
