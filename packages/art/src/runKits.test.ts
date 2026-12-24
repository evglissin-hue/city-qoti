// The pieces that stand in runs (kits/walls.ts, kits/fences.ts) in every kind, end and hand: what they
// cost, that they keep to their tile, that a wall is a wall where it is sat on and stands over the joint
// into its neighbor, and that what two pieces share is built once.
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { kitById } from './kits';
import { RUN_KINDS_OF } from './kits/fences';
import { packRunLook, RUN_HANDS, RunEnd, type RunLook } from './kits/runLook';

/** Triangles near and far, the dearest look of each. */
const BUDGET: Readonly<Record<string, readonly [near: number, far: number]>> = {
  fence: [760, 130],
  'iron-railing': [880, 130],
  'low-wall': [1380, 150],
};
/** And a tile in the middle of a run, which is what a run is made of. */
const MIDDLE: Readonly<Record<string, number>> = { fence: 620, 'iron-railing': 780, 'low-wall': 1000 };
const KITS = Object.keys(BUDGET);
const ENDS = Object.values(RunEnd);

const build = (id: string, look: Partial<RunLook>, lod?: 'low'): BufferGeometry =>
  kitById.get(id)!.build({
    ...(lod ? { lod } : {}),
    params: {
      variant: packRunLook({
        left: RunEnd.lead,
        right: RunEnd.lead,
        kind: 0,
        hand: 0,
        crossed: false,
        ...look,
      }),
    },
  });
const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;

/** Every look worth building: each kind with each pair of ends, and each hand of each kind. */
function* looks(id: string): Generator<Partial<RunLook>> {
  for (let kind = 0; kind < RUN_KINDS_OF.get(id)!; kind++) {
    for (const left of ENDS) for (const right of ENDS) yield { kind, left, right };
    for (let hand = 0; hand < RUN_HANDS; hand++) {
      yield { kind, hand };
      yield { kind, hand, left: RunEnd.stop, right: RunEnd.stop };
      if (id === 'low-wall') yield { kind, hand, crossed: true };
    }
  }
}

describe('fences, walls and railings', () => {
  it('cost what they may in every look, near and far', () => {
    for (const id of KITS) {
      let [near, far] = [0, 0];
      for (const look of looks(id)) {
        near = Math.max(near, tris(build(id, look)));
        far = Math.max(far, tris(build(id, look, 'low')));
      }
      expect(near, id).toBeLessThanOrEqual(BUDGET[id]![0]);
      expect(far, id).toBeLessThanOrEqual(BUDGET[id]![1]);
      expect(far, id).toBeGreaterThan(8);
      for (let kind = 0; kind < RUN_KINDS_OF.get(id)!; kind++)
        expect(tris(build(id, { kind, left: RunEnd.follow })), `${id} ${kind}`).toBeLessThanOrEqual(
          MIDDLE[id]!,
        );
    }
  });

  it('stand on the ground and keep to their tile, but for a corner and what reaches over a joint', () => {
    for (const id of KITS)
      for (const look of looks(id))
        for (const lod of [undefined, 'low'] as const) {
          const g = build(id, look, lod);
          g.computeBoundingBox();
          const b = g.boundingBox!;
          const tag = `${id} ${JSON.stringify(look)} ${lod ?? 'high'}`;
          expect(b.min.y, tag).toBeGreaterThan(-0.004);
          expect(b.min.y, tag).toBeLessThan(0.02);
          expect(b.max.y, tag).toBeLessThan(0.4);
          expect(b.max.x, tag).toBeLessThan(0.63);
          expect(b.min.x, tag).toBeGreaterThan(-0.63);
          expect(Math.max(b.max.z, -b.min.z), tag).toBeLessThan(0.18);
        }
  });

  it('make a run of one kind and never the same tile twice running', () => {
    for (const id of KITS) {
      const sum = (g: BufferGeometry): number =>
        Array.from(g.getAttribute('position').array).reduce((a, v, i) => a + v * ((i % 97) + 1), 0);
      const hands = [0, 1, 2].map((hand) => sum(build(id, { hand })));
      expect(new Set(hands).size, id).toBe(3);
      const kinds = Array.from({ length: RUN_KINDS_OF.get(id)! }, (_, kind) => build(id, { kind }));
      const paint = kinds.map((g) => `${tris(g)}:${g.getAttribute('color').getX(0).toFixed(3)}`);
      expect(new Set(paint).size, id).toBe(kinds.length);
    }
  });

  it('build a shared post once: the piece that leads has it, the one that follows leaves it', () => {
    /** Triangles about a joint, within a hand of x and above the rails. */
    const about = (g: BufferGeometry, x: number, y: number): number => {
      const p = g.getAttribute('position');
      let n = 0;
      for (let v = 0; v < p.count; v++) if (Math.abs(p.getX(v) - x) < 0.05 && p.getY(v) > y) n++;
      return n;
    };
    for (let kind = 0; kind < RUN_KINDS_OF.get('fence')!; kind++) {
      const lead = about(build('fence', { kind, right: RunEnd.lead }), 0.5, 0.27);
      const follow = about(build('fence', { kind, right: RunEnd.follow }), 0.5, 0.27);
      if (kind === 4) continue; // A mooring post is no higher than its rope's end.
      expect(lead, `kind ${kind}`).toBeGreaterThan(follow);
    }
  });

  it('give a wall a top to sit on, and stones that reach over the joint into the next piece', () => {
    for (let kind = 0; kind < 3; kind++)
      for (let hand = 0; hand < RUN_HANDS; hand++) {
        const g = build('low-wall', { kind, hand, right: RunEnd.lead, left: RunEnd.follow });
        const p = g.getAttribute('position');
        let top = 0;
        let [over, under] = [-Infinity, -Infinity];
        for (let v = 0; v < p.count; v++) {
          const [x, y, z] = [p.getX(v), p.getY(v), p.getZ(v)];
          if (Math.abs(x) < 0.12 && Math.abs(z) < 0.09) top = Math.max(top, y);
          if (y < 0.05) over = Math.max(over, x);
          if (y > 0.07 && y < 0.09) under = Math.max(under, x);
        }
        expect(top).toBeGreaterThan(0.18);
        expect(top).toBeLessThan(0.205);
        // The bottom course runs on past the tile and the one above stops short of it.
        expect(over).toBeGreaterThan(0.52);
        expect(under).toBeLessThan(0.48);
      }
  });
});
