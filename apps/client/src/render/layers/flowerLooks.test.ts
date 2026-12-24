// @vitest-environment happy-dom
// What is planted in a piece costs no draw, and what is made of it is in the one draw all decor shares, a kind
// of pot being a look in it; wildflowers, which have nothing made in them, are not in it at all.
import type { DecorView } from '@qoti/sim';
import { PerspectiveCamera, Scene, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { CHUNKS_PER_SIDE, TILE_FP } from '@qoti/sim';
import { Mirror } from '../../state/mirror';
import { createWorldEnv } from '../env';
import { plantingBoard } from '../plantingBoard';
import { decorLayer } from './decor';

const piece = (id: number, def: string, fx: number, fz: number): DecorView => ({
  id,
  def,
  fx,
  fz,
  rot: 0,
  builtBy: 0,
});

describe('flower pieces in the decor layer', () => {
  it('draws twenty beds alike, twenty pots in at most three looks and wildflowers in none, all in one draw', () => {
    const mirror = new Mirror();
    for (let i = 0; i < 20; i++) {
      const x = Math.round((90 + i * 0.7) * TILE_FP);
      mirror.decor.set(100 + i, piece(100 + i, 'wildflowers', x, 96.5 * TILE_FP));
      mirror.decor.set(200 + i, piece(200 + i, 'flower-bed', x, 99.5 * TILE_FP));
      mirror.decor.set(300 + i, piece(300 + i, 'planter', x, 101.5 * TILE_FP));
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
    const names = [...new Set(standing.map((p) => p.key))];
    const of = (def: string): string[] => names.filter((n) => n.startsWith(def));
    expect(of('wildflowers')).toHaveLength(0);
    expect(of('flower-bed')).toHaveLength(1);
    expect(of('planter').length).toBeGreaterThan(1);
    expect(of('planter').length).toBeLessThanOrEqual(3);
    // All sixty are on the board, planted by more than one pair of hands.
    const board = plantingBoard(mirror);
    const beds = new Set(
      Array.from({ length: CHUNKS_PER_SIDE * CHUNKS_PER_SIDE }, (_, c) => [...board.in(c)]).flat(),
    );
    expect(beds.size).toBe(60);
    expect(new Set([...beds].map((b) => b.planting)).size).toBeGreaterThan(20);
  });
});
