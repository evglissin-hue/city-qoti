// @vitest-environment happy-dom
// Flower pieces draw one batch per look, so twenty drifts stay a handful of draws.
import type { DecorView } from '@qoti/sim';
import { PerspectiveCamera, Scene, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { TILE_FP } from '@qoti/sim';
import { Mirror } from '../../state/mirror';
import { createWorldEnv } from '../env';
import { decorLayer } from './decor';

const piece = (id: number, def: string, fx: number, fz: number): DecorView => ({
  id,
  def,
  fx,
  fz,
  rot: 0,
  builtBy: 0,
});

describe('flower looks in the decor layer (P8G)', () => {
  it('draws twenty wildflowers in at most four looks and twenty beds in at most three, all in one draw', () => {
    const mirror = new Mirror();
    for (let i = 0; i < 20; i++) {
      mirror.decor.set(
        100 + i,
        piece(100 + i, 'wildflowers', Math.round((90 + i * 0.7) * TILE_FP), 96.5 * TILE_FP),
      );
      mirror.decor.set(200 + i, piece(200 + i, 'flower-bed', Math.round((90 + i) * TILE_FP), 99.5 * TILE_FP));
    }
    const env = createWorldEnv(new PerspectiveCamera(60, 1.6, 0.5, 500));
    env.camera.position.set(96, 8, 110);
    env.camera.lookAt(96, 0, 96);
    env.camera.updateMatrixWorld();
    env.focus.set(96, 0, 96);
    const scene = new Scene();
    const layer = decorLayer();
    layer.init({
      scene,
      mirror,
      material: undefined as never,
      invalidate: () => {},
      camera: env.camera,
      env,
    });
    layer.frame?.(0.016);
    const batches: Object3D[] = [];
    scene.traverse((o) => {
      if (o.userData.standing) batches.push(o);
    });
    expect(batches).toHaveLength(1);
    const standing = (batches[0]!.userData.standing as () => { key: string; shown: boolean }[])();
    expect(standing).toHaveLength(40);
    const names = [...new Set(standing.map((p) => p.key))];
    const wild = names.filter((n) => n.startsWith('wildflowers'));
    const beds = names.filter((n) => n.startsWith('flower-bed'));
    expect(wild.length).toBeGreaterThan(1);
    expect(wild.length).toBeLessThanOrEqual(4);
    expect(beds.length).toBeGreaterThan(1);
    expect(beds.length).toBeLessThanOrEqual(3);
  });
});
