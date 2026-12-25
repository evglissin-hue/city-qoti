import { BoxGeometry, CylinderGeometry } from 'three';
import { MAP_SIZE, TILE_FP, type DecorView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { sizeOf, standsBy } from './strollGround';
import { TREES } from './treeTable';

const S = MAP_SIZE;
const way = Array.from({ length: 12 }, (_, i) => 50 * S + 40 + i);
const piece = (id: number, def: string, x: number, z: number): DecorView =>
  ({ id, def, fx: x * TILE_FP, fz: z * TILE_FP, rot: 0 }) as DecorView;

function ground(decor: DecorView[], trees: [x: number, z: number, v: number][] = []) {
  const tree = new Uint8Array(S * S);
  for (const [x, z, v] of trees) tree[z * S + x] = v;
  return {
    decor: new Map(decor.map((d) => [d.id, d])),
    layers: { tree } as never,
  };
}

describe('what stands by the way', () => {
  it('is measured where it matters: at the foot, at a head and at an eye', () => {
    // A tall box has no corner anywhere between its foot and its top, and is as wide all the way up.
    const post = new BoxGeometry(0.2, 2, 0.2).translate(0, 1, 0);
    for (const r of Object.values(sizeOf(post))) expect(r).toBeCloseTo(Math.SQRT2 / 10, 5);
    // A cone on a pole: wide at an eye's height, a pole at the foot.
    const crown = new CylinderGeometry(0, 1, 1, 12).translate(0, 1.05, 0);
    expect(sizeOf(crown).foot).toBe(0);
    expect(sizeOf(crown).eye).toBeGreaterThan(0.7);
    // A rug is walked on.
    expect(sizeOf(new BoxGeometry(1, 0.04, 1).translate(0, 0.02, 0))).toMatchObject({ foot: 0, eye: 0 });
  });

  it('is gone round when it stands in the road, and looked past when it is tall', () => {
    const by = standsBy(ground([piece(1, 'lamp-post', 45.5, 50.5), piece(2, 'bench', 47.5, 51.2)]), way);
    expect(by.round.map((o) => Math.round(o.x))).toContain(46);
    expect(by.talls.some((t) => Math.abs(t.x - 45.5) < 0.01)).toBe(true);
    // A bench is not in the way of an eye.
    expect(by.talls.some((t) => Math.abs(t.x - 47.5) < 0.01)).toBe(false);
    // The same things make the same line, and one more makes another.
    expect(standsBy(ground([piece(1, 'lamp-post', 45.5, 50.5)]), way).key).not.toBe(by.key);
  });

  it('has the trees that are there, each with its crown', () => {
    const species = TREES[0]!.species;
    // Grown, by the road and well off it.
    const grown = (species << 3) | 3;
    const by = standsBy(
      ground(
        [],
        [
          [44, 51, grown],
          [44, 60, grown],
        ],
      ),
      way,
    );
    expect(by.talls).toHaveLength(1);
    const [t] = by.talls;
    expect(Math.abs(t!.x - 44.5)).toBeLessThan(0.35);
    expect(t!.r).toBeGreaterThan(0.2);
  });
});
