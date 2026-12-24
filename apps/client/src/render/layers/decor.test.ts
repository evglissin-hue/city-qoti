// @vitest-environment happy-dom
// The decor layer: what grows in a piece goes on the planting board, and what is left keeps a far level.
import type { DecorView, SimEvent } from '@qoti/sim';
import { PerspectiveCamera, Scene, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { TILE_FP } from '@qoti/sim';
import { createWorldEnv } from '../env';
import { content } from '@qoti/content';
import { decorGeometry } from '../kitGeometry';
import { SMALL_RADIUS } from '../lod';
import { chunkOf, plantingBoard, type Bed } from '../plantingBoard';
import { decorLayer, hasFarLevel } from './decor';
import type { LayerContext } from './types';

const piece = (id: number, def: string, fx: number, fz: number): DecorView => ({
  id,
  def,
  fx,
  fz,
  rot: 0,
  builtBy: 0,
});

function setup() {
  const mirror = new Mirror();
  mirror.decor.set(1, piece(1, 'cherry-tree', 96.5 * TILE_FP, 96.5 * TILE_FP));
  mirror.decor.set(2, piece(2, 'bench', 98.5 * TILE_FP, 96.5 * TILE_FP));
  const env = createWorldEnv(new PerspectiveCamera(60, 1.6, 0.5, 500));
  env.camera.position.set(96, 8, 110);
  env.camera.lookAt(96, 0, 96);
  env.camera.updateMatrixWorld();
  env.focus.set(96, 0, 96);
  const scene = new Scene();
  const ctx: LayerContext = {
    scene,
    mirror,
    material: undefined as never,
    invalidate: () => {},
    camera: env.camera,
    env,
  };
  const layer = decorLayer();
  layer.init(ctx);
  layer.frame?.(0.016);
  /** What is drawn, a name a piece: what stands in the one batch, and any mesh beside it. */
  const drawn = (): string[] => {
    const names: string[] = [];
    scene.traverse((o) => {
      const standing = o.userData.standing as (() => { key: string }[]) | undefined;
      if (standing) names.push(...standing().map((p) => p.key.split('~')[0]!));
      else if ((o as Mesh).isMesh) names.push(o.name);
    });
    return names;
  };
  return { layer, mirror, drawn, beds: (): Bed[] => [...plantingBoard(mirror).in(chunkOf(96.5, 96.5))] };
}

describe('what grows in a piece of decor', () => {
  it('stands on the planting board where the piece does, and has no part in the batch', () => {
    const { drawn, beds } = setup();
    expect(drawn()).toEqual(['bench']);
    const [bed] = beds();
    expect(bed!.planting.woody.map((p) => p.id)).toEqual(['cherry']);
    expect(bed!.matrix.elements[12]).toBeCloseTo(96.5, 5);
    expect(bed!.matrix.elements[14]).toBeCloseTo(96.5, 5);
  });

  it('goes when the piece goes, and is not posted again for a change elsewhere', () => {
    const { layer, mirror, beds } = setup();
    const marked: number[] = [];
    plantingBoard(mirror).watch((c) => marked.push(c));
    marked.length = 0;
    const tell = (events: SimEvent[]): void => {
      mirror.apply({ t: 0, events, patches: [] });
      layer.update({ full: false, decor: true, rects: new Map() } as never);
    };
    tell([{ e: 'decor.added', d: piece(3, 'bench', 90 * TILE_FP, 90 * TILE_FP) }]);
    expect(marked).toEqual([]);
    tell([{ e: 'decor.removed', id: 1 }]);
    expect(beds()).toEqual([]);
    expect(marked).toEqual([chunkOf(96.5, 96.5)]);
  });
});

describe('far off, decor with a far level stays (V2X)', () => {
  it('planters, benches and the rest of the commonest pieces keep their far level in view', () => {
    for (const def of ['planter', 'flower-bed', 'bench', 'herb-planter']) {
      expect(hasFarLevel(decorGeometry(def, 'high'), decorGeometry(def, 'low')), def).toBe(true);
    }
  });

  it('every small decor piece either has a far level, glows, or is listed as left to shrink', () => {
    // Pieces that still shrink away beyond the decor distance (no far level yet). A new small
    // piece lands here only on purpose: give it a far level instead where it is common.
    const shrinking: string[] = [];
    for (const d of content.decor) {
      const high = decorGeometry(d.id, 'high');
      // (A piece that is only a plant is not this layer's to draw.)
      if (high.getAttribute('position').count === 0) continue;
      if (!high.boundingSphere) high.computeBoundingSphere();
      if ((high.boundingSphere?.radius ?? 1) >= SMALL_RADIUS) continue;
      if (hasFarLevel(high, decorGeometry(d.id, 'low'))) continue;
      const glow = high.getAttribute('glow');
      let lit = false;
      for (let i = 0; glow && i < glow.count; i++) if (glow.getX(i) > 0) lit = true;
      if (!lit) shrinking.push(d.id);
    }
    expect(shrinking.length).toBeLessThan(content.decor.length);
    for (const id of ['planter', 'flower-bed', 'bench']) expect(shrinking).not.toContain(id);
  });
});
