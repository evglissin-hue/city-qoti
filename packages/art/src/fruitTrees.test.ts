// The trees people plant: every kind and shape at both levels, inside its budget, one tree near and far, with
// its whole year on it; told apart by outline; and the pieces that plant them draw nothing themselves.
import { describe, expect, it } from 'vitest';
import { Box3, type BufferGeometry, Vector3 } from 'three';
import { plantingOf } from './geometry';
import { kitById } from './kits';
import { PLANTED_SHAPES } from './kits/fruitTrees';
import { GROWS, PLACE } from './kits/trees';

const TREES = ['apple', 'cherry', 'pear', 'plum'];
const TIED = ['espalier', 'pleached'];
const NEAR = 1300;
const FAR = 180;

const build = (id: string, shape: number, lod: 'high' | 'low' = 'high', solid = false): BufferGeometry =>
  kitById.get(id)!.build({ seed: 61 + shape * 13, lod, params: { shape, ...(solid ? { solid: 1 } : {}) } });
const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;

/** The box round what grows (its lobes' own size, from the cards that stand for a whole lobe). */
function crownBox(g: BufferGeometry): Box3 {
  const [p, card, dab] = [g.getAttribute('position'), g.getAttribute('card'), g.getAttribute('dab')];
  const box = new Box3();
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    const place = Math.abs(card.getZ(i));
    if (Math.floor(place) !== PLACE.puff || Math.floor(dab.getX(i)) !== GROWS.leaf) continue;
    const w = Math.abs(card.getX(i));
    const h = Math.abs(card.getY(i));
    v.set(p.getX(i), p.getY(i), p.getZ(i));
    box.expandByPoint(v.clone().add(new Vector3(w, h, w)));
    box.expandByPoint(v.clone().sub(new Vector3(w, h, w)));
  }
  return box;
}

/** How many vertices there are of each thing a tree grows. */
function grows(g: BufferGeometry): Map<number, number> {
  const dab = g.getAttribute('dab');
  const out = new Map<number, number>();
  for (let i = 0; i < dab.count; i++) {
    const what = Math.floor(dab.getX(i) + 0.001);
    out.set(what, (out.get(what) ?? 0) + 1);
  }
  return out;
}

describe('the trees people plant', () => {
  it('keep to their budgets at both levels, in every shape', () => {
    for (const id of [...TREES, ...TIED])
      for (let shape = 0; shape < PLANTED_SHAPES; shape++) {
        const [near, far] = [tris(build(id, shape)), tris(build(id, shape, 'low'))];
        expect(near, `${id} ${shape} near`).toBeLessThanOrEqual(NEAR);
        expect(far, `${id} ${shape} far`).toBeLessThanOrEqual(FAR);
        expect(far, `${id} ${shape}`).toBeGreaterThan(20);
      }
  });

  it('are the same tree every time, and another in another shape', () => {
    for (const id of TREES) {
      const seen = new Set<string>();
      for (let shape = 0; shape < PLANTED_SHAPES; shape++) {
        const sig = (g: BufferGeometry): string => Array.from(g.getAttribute('position').array).join(',');
        expect(sig(build(id, shape))).toBe(sig(build(id, shape)));
        seen.add(sig(build(id, shape)));
      }
      expect(seen.size, id).toBe(PLANTED_SHAPES);
    }
  });

  it('carry their whole year: leaf, flower, fruit, bare twigs and, near, what has fallen', () => {
    for (const id of TREES)
      for (const lod of ['high', 'low'] as const) {
        const has = grows(build(id, 0, lod));
        for (const what of [GROWS.leaf, GROWS.petal, GROWS.berry, GROWS.twig, GROWS.wood])
          expect(has.get(what) ?? 0, `${id} ${lod} ${what}`).toBeGreaterThan(0);
        expect(has.has(GROWS.windfall)).toBe(lod === 'high');
      }
  });

  it('stand in the same outline near and far', () => {
    for (const id of [...TREES, ...TIED])
      for (let shape = 0; shape < PLANTED_SHAPES; shape++) {
        const [near, far] = [crownBox(build(id, shape)), crownBox(build(id, shape, 'low'))];
        for (const k of ['x', 'y', 'z'] as const) {
          expect(Math.abs(near.min[k] - far.min[k]), `${id} ${shape} ${k}`).toBeLessThan(0.02);
          expect(Math.abs(near.max[k] - far.max[k]), `${id} ${shape} ${k}`).toBeLessThan(0.02);
        }
      }
  });

  it('are told apart by outline: an apple wide, a pear tall, a cherry on a clean stem', () => {
    const size = (id: string, shape: number): Vector3 => crownBox(build(id, shape)).getSize(new Vector3());
    for (const shape of [0, 1, 3]) {
      const [apple, pear] = [size('apple', shape), size('pear', shape)];
      expect(apple.x / apple.y, `apple ${shape}`).toBeGreaterThan(1.35);
      expect(pear.x / pear.y, `pear ${shape}`).toBeLessThan(0.95);
      expect(crownBox(build('pear', shape)).max.y).toBeGreaterThan(crownBox(build('apple', shape)).max.y);
    }
    expect(crownBox(build('cherry', 0)).min.y).toBeGreaterThan(crownBox(build('apple', 0)).min.y);
    // And the ones tied to a wall lie flat against it.
    for (const shape of [0, 1]) expect(size('espalier', shape).z).toBeLessThan(0.36);
  });

  it('are plain lumps where no material knows their cards', () => {
    for (const id of TREES) {
      const card = build(id, 0, 'high', true).getAttribute('card');
      for (let i = 0; i < card.count; i++) expect(Math.abs(card.getZ(i))).toBeLessThan(0.5);
    }
  });

  it('are planted, not drawn, by the pieces a player sets down', () => {
    for (const [id, plant] of [
      ['apple-tree', 'apple'],
      ['cherry-tree', 'cherry'],
      ['pear-tree', 'pear'],
    ] as const)
      for (const lod of ['high', 'low'] as const) {
        const g = kitById.get(id)!.build({ lod });
        expect(plantingOf(g).woody.map((p) => p.id)).toEqual([plant]);
        expect(plantingOf(g).woody[0]!.at).toEqual([0, 0, 0]);
      }
  });
});
