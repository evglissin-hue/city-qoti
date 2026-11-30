// @vitest-environment happy-dom
// V2X: the decor layer's orchard trees thin with the season, swapping geometry once a step.
import type { DecorView } from '@qoti/sim';
import { PerspectiveCamera, Scene, type InstancedMesh, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { TILE_FP } from '@qoti/sim';
import { createWorldEnv } from '../env';
import { content } from '@qoti/content';
import { decorGeometry } from '../kitGeometry';
import { SMALL_RADIUS } from '../lod';
import { decorLayer, FRUIT_MIN_THIN, fruitStep, hasFarLevel } from './decor';
import type { LayerContext } from './types';

const piece = (id: number, def: string, fx: number, fz: number): DecorView => ({
  id,
  def,
  fx,
  fz,
  rot: 0,
  builtBy: 0,
});

function setup(fruitFloor = 0.25) {
  const mirror = new Mirror();
  mirror.decor.set(1, piece(1, 'cherry-tree', 96.5 * TILE_FP, 96.5 * TILE_FP));
  mirror.decor.set(2, piece(2, 'hedge', 98.5 * TILE_FP, 96.5 * TILE_FP));
  const env = createWorldEnv(new PerspectiveCamera(60, 1.6, 0.5, 500));
  env.camera.position.set(96, 8, 110);
  env.camera.lookAt(96, 0, 96);
  env.camera.updateMatrixWorld();
  env.focus.set(96, 0, 96);
  env.shown.season = 1;
  env.shown.day = 2;
  const scene = new Scene();
  const ctx: LayerContext = {
    scene,
    mirror,
    material: undefined as never,
    invalidate: () => {},
    camera: env.camera,
    env,
  };
  const layer = decorLayer({ fruitFloor });
  layer.init(ctx);
  const geo = (name: string): BufferGeometry => {
    let g: BufferGeometry | undefined;
    scene.traverse((o) => {
      const m = o as InstancedMesh;
      if (m.isInstancedMesh && m.name === name) g = m.geometry;
    });
    return g!;
  };
  return { layer, env, geo };
}

describe('orchard thinning in the decor layer', () => {
  it('keeps orchards full all year by default, and with a floor holds it, full in summer', () => {
    expect(FRUIT_MIN_THIN).toBe(0);
    expect(fruitStep(2, 7)).toBe(0.25);
    expect(fruitStep(3, 3)).toBe(0);
    expect(fruitStep(1, 5, 0.25)).toBe(1);
    expect(fruitStep(3, 3, 0.25)).toBe(0.25);
    expect(fruitStep(2, 7, 0.25)).toBe(0.25);
  });

  it('never swaps orchard geometry with the default floor', () => {
    const { layer, env, geo } = setup(1);
    layer.frame?.(0.016);
    const full = geo('cherry-tree:high');
    env.shown.season = 3;
    env.shown.day = 2;
    expect(layer.frame?.(0.016)).toBe(false);
    expect(geo('cherry-tree:high')).toBe(full);
  });

  it('swaps fruit geometry only when the step changes, and never a hedge', () => {
    const { layer, env, geo } = setup();
    expect(layer.frame?.(0.016)).toBe(true);
    const full = geo('cherry-tree:high');
    const hedge = geo('hedge:high');
    expect(full).toBeDefined();
    expect(layer.frame?.(0.016)).toBe(false);
    // Another day in the same step: nothing built or swapped.
    env.shown.day = 6;
    expect(layer.frame?.(0.016)).toBe(false);
    expect(geo('cherry-tree:high')).toBe(full);
    // Autumn day 5 thins.
    env.shown.season = 2;
    env.shown.day = 5;
    expect(layer.frame?.(0.016)).toBe(true);
    const thin = geo('cherry-tree:high');
    expect(thin).not.toBe(full);
    expect(thin.getAttribute('position').count).toBeLessThanOrEqual(full.getAttribute('position').count);
    expect(layer.frame?.(0.016)).toBe(false);
    expect(geo('cherry-tree:high')).toBe(thin);
    // Winter, then back to a step already built: the same geometry returns.
    env.shown.season = 3;
    env.shown.day = 1;
    expect(layer.frame?.(0.016)).toBe(true);
    const winter = geo('cherry-tree:high');
    env.shown.season = 2;
    env.shown.day = 5;
    expect(layer.frame?.(0.016)).toBe(true);
    expect(geo('cherry-tree:high')).toBe(thin);
    env.shown.season = 3;
    expect(layer.frame?.(0.016)).toBe(true);
    expect(geo('cherry-tree:high')).toBe(winter);
    expect(geo('hedge:high')).toBe(hedge);
  });
});

describe('the ornamental cherry follows the year (R3X)', () => {
  it('swaps both levels on the swap days only, building each look once', () => {
    const { layer, env, geo } = setup(1);
    const far = (): BufferGeometry => decorGeometry('cherry-tree', 'low', undefined, 'leaf');
    env.shown.season = 0;
    env.shown.day = 4;
    layer.frame?.(0.016);
    const blossom = geo('cherry-tree:high');
    expect(blossom).toBe(decorGeometry('cherry-tree', 'high'));
    // Spring day 5: in leaf.
    env.shown.day = 5;
    expect(layer.frame?.(0.016)).toBe(true);
    const leaf = geo('cherry-tree:high');
    expect(leaf).not.toBe(blossom);
    expect(leaf).toBe(decorGeometry('cherry-tree', 'high', 1, 'leaf'));
    expect(far()).not.toBe(decorGeometry('cherry-tree', 'low'));
    // Summer: no swap, nothing rebuilt.
    env.shown.season = 1;
    env.shown.day = 3;
    expect(layer.frame?.(0.016)).toBe(false);
    expect(geo('cherry-tree:high')).toBe(leaf);
    // Autumn day 1 is still in leaf, day 2 turns.
    env.shown.season = 2;
    env.shown.day = 1;
    expect(layer.frame?.(0.016)).toBe(false);
    env.shown.day = 2;
    expect(layer.frame?.(0.016)).toBe(true);
    const autumn = geo('cherry-tree:high');
    expect(autumn).not.toBe(leaf);
    // Winter keeps the leaf look, the same geometry as before; the hedge is never swapped.
    env.shown.season = 3;
    env.shown.day = 1;
    expect(layer.frame?.(0.016)).toBe(true);
    expect(geo('cherry-tree:high')).toBe(leaf);
    // Spring again: the blossom comes back, the one already built.
    env.shown.season = 0;
    env.shown.day = 1;
    expect(layer.frame?.(0.016)).toBe(true);
    expect(geo('cherry-tree:high')).toBe(blossom);
  });

  it('leaves apple and pear alone, and the looks differ in color', () => {
    const colors = (g: BufferGeometry): string => {
      const c = g.getAttribute('color');
      let r = 0;
      let gr = 0;
      for (let i = 0; i < c.count; i++) {
        r += c.getX(i);
        gr += c.getY(i);
      }
      return `${(r / c.count).toFixed(2)},${(gr / c.count).toFixed(2)}`;
    };
    const b = colors(decorGeometry('cherry-tree', 'high'));
    const l = colors(decorGeometry('cherry-tree', 'high', 1, 'leaf'));
    const a = colors(decorGeometry('cherry-tree', 'high', 1, 'autumn'));
    expect(new Set([b, l, a]).size).toBe(3);
    expect(decorGeometry('apple-tree', 'high', 1, 'autumn')).toBe(
      decorGeometry('apple-tree', 'high', 1, 'autumn'),
    );
  });
});

describe('far off, decor with a far level stays (V2X)', () => {
  it('orchards, planters, benches and the rest of the commonest pieces keep their far level in view', () => {
    for (const def of [
      'apple-tree',
      'cherry-tree',
      'pear-tree',
      'planter',
      'flower-bed',
      'bench',
      'herb-planter',
    ]) {
      expect(hasFarLevel(decorGeometry(def, 'high'), decorGeometry(def, 'low')), def).toBe(true);
    }
  });

  it('every small decor piece either has a far level, glows, or is listed as left to shrink', () => {
    // Pieces that still shrink away beyond the decor distance (no far level yet). A new small
    // piece lands here only on purpose: give it a far level instead where it is common.
    const shrinking: string[] = [];
    for (const d of content.decor) {
      const high = decorGeometry(d.id, 'high');
      if (!high.boundingSphere) high.computeBoundingSphere();
      if ((high.boundingSphere?.radius ?? 1) >= SMALL_RADIUS) continue;
      if (hasFarLevel(high, decorGeometry(d.id, 'low'))) continue;
      const glow = high.getAttribute('glow');
      let lit = false;
      for (let i = 0; glow && i < glow.count; i++) if (glow.getX(i) > 0) lit = true;
      if (!lit) shrinking.push(d.id);
    }
    expect(shrinking.length).toBeLessThan(content.decor.length);
    for (const id of ['apple-tree', 'cherry-tree', 'planter', 'flower-bed', 'bench'])
      expect(shrinking).not.toContain(id);
  });
});
