import { artKitId, kitById } from '@qoti/art';
import { content } from '@qoti/content';
import { MAP_SIZE } from '@qoti/sim';
import { BoxGeometry, Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import { FLOOR, footingOf, GroundPlan, PLAN_TEXELS, PLAN_TOP, rowFooting, type Footing } from './groundPlan';

const noTrees = new Uint8Array(MAP_SIZE * MAP_SIZE);
const box = (w: number, h: number, d: number, y = 0): Footing =>
  footingOf(new BoxGeometry(w, h, d).translate(0, y + h / 2, 0));
const at = (x: number, z: number, turn = 0): Matrix4 =>
  new Matrix4().makeRotationY(turn).setPosition(x, 0.7, z);
/** The share of an eighth-of-a-tile grid over a square that something stands on. */
function covered(p: GroundPlan, x0: number, z0: number, x1: number, z1: number, over = 0): number {
  let n = 0;
  let on = 0;
  for (let z = z0 + 0.06; z < z1; z += 1 / PLAN_TEXELS)
    for (let x = x0 + 0.06; x < x1; x += 1 / PLAN_TEXELS) {
      n++;
      if (p.topAt(x, z) > over) on++;
    }
  return on / n;
}

describe('the ground plan', () => {
  it('fills a house and leaves a fenced yard open', () => {
    const p = new GroundPlan(noTrees);
    p.set('house', box(2, 1.4, 2), at(20, 20));
    p.set('yard', box(2, 0.3, 2), at(30, 20));
    p.update();
    expect(p.topAt(20, 20)).toBe(PLAN_TOP);
    expect(p.topAt(30, 20)).toBe(0);
    expect(p.topAt(29.02, 20)).toBeCloseTo(0.3, 1);
    expect(p.topAt(22, 20)).toBe(0);
  });

  it('knows nothing of what hangs over a street: an eave, a crown, an awning', () => {
    const p = new GroundPlan(noTrees);
    p.set('eave', box(2, 0.1, 2, 0.8), at(20, 20));
    p.update();
    expect(covered(p, 18, 18, 22, 22)).toBe(0);
  });

  it('has the floor of a yard, where nothing stands and no grass grows', () => {
    const p = new GroundPlan(noTrees);
    p.set('yard', box(2, 0.02, 2), at(20, 20));
    p.update();
    expect(p.at(20, 20)).toBe(FLOOR);
    expect(p.topAt(20, 20)).toBe(0);
    expect(p.at(21.3, 20)).toBe(0);
  });

  it('keeps a wall whole at any turn', () => {
    for (let k = 0; k < 12; k++) {
      const p = new GroundPlan(noTrees);
      p.set('wall', rowFooting(1, 0.1, 1), at(20, 20, (k * Math.PI) / 12));
      p.update();
      const [dx, dz] = [Math.cos((k * Math.PI) / 12), -Math.sin((k * Math.PI) / 12)];
      for (let t = -0.95; t <= 0.95; t += 0.05)
        expect(p.topAt(20 + dx * t, 20 + dz * t), `turn ${k}, ${t.toFixed(2)} along`).toBe(PLAN_TOP);
    }
  });

  it('takes away what has gone, and only that', () => {
    const p = new GroundPlan(noTrees);
    p.set('decor:1', box(0.5, 0.4, 0.5), at(20, 20));
    p.set('decor:2', box(0.5, 0.4, 0.5), at(20.4, 20));
    p.update();
    expect(p.update()).toBe(false);
    p.retain('decor:', new Set(['decor:2']));
    expect(p.update()).toBe(true);
    expect(p.topAt(19.78, 20)).toBe(0);
    expect(p.topAt(20.63, 20)).toBeGreaterThan(0.3);
    p.set('decor:2', box(0.5, 0.4, 0.5), at(20.4, 20));
    p.update();
    p.set('decor:2', box(0.5, 0.4, 0.5), at(26, 20));
    p.update();
    expect(covered(p, 18, 18, 24, 22)).toBe(0);
  });

  it('stands a trunk for a tree, not its crown', () => {
    const tree = new Uint8Array(MAP_SIZE * MAP_SIZE);
    tree[40 * MAP_SIZE + 40] = 8 + 3;
    const p = new GroundPlan(tree);
    p.update();
    const share = covered(p, 39, 39, 42, 42);
    expect(share).toBeGreaterThan(0);
    expect(share).toBeLessThan(0.03);
  });

  it('finds the walls of every home and workplace, and their floors', () => {
    let solid = 0;
    let all = 0;
    for (const def of content.buildings) {
      const kit = kitById.get(artKitId(def.art));
      if (!kit || !['home', 'production', 'service'].includes(def.category)) continue;
      const g = kit.build({ size: def.size, entrance: def.entrance, seed: 1, params: def.art.params ?? {} });
      const f = footingOf(g);
      all++;
      const share = f.tops.filter((t) => t >= 128).length / (def.size[0] * def.size[1] * PLAN_TEXELS ** 2);
      if (share > 0.16) solid++;
      g.dispose();
    }
    expect(all).toBeGreaterThan(20);
    // (The rest are open works: a kiln yard, a rope walk, a sawpit under a roof on posts.)
    expect(solid / all).toBeGreaterThan(0.75);
  });
});
