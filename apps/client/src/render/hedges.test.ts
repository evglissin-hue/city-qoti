// Hedges join along a run, turn a corner on a post, round off a free end and stand a pier by a gate; a run is
// one kind of hedge; and a piece far away changes nothing.
import { HEDGE_LENGTHS, HEDGE_PART } from '@qoti/art';
import { TILE_FP, type DecorView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { hedgeKindAt, hedgePlantings } from './hedges';

let next = 1;
const put = (def: string, x: number, z: number, rot = 0): DecorView => ({
  id: next++,
  def,
  fx: Math.round(x * TILE_FP),
  fz: Math.round(z * TILE_FP),
  rot,
  builtBy: 0,
});
const run = (x: number, z: number, n: number, step = 1): DecorView[] =>
  Array.from({ length: n }, (_, i) => put('hedge', x + i * step, z));
/** How many of each part a set of plantings has: lengths, ends, posts and piers. */
function parts(all: ReturnType<typeof hedgePlantings>): Record<string, number> {
  const n = { length: 0, end: 0, post: 0, pier: 0 };
  for (const p of all.values())
    for (const w of p.woody) {
      if (w.shape! < HEDGE_LENGTHS) n.length++;
      else if (w.shape === HEDGE_PART.end) n.end++;
      else if (w.shape === HEDGE_PART.post) n.post++;
      else n.pier++;
    }
  return n;
}

describe('hedges', () => {
  it('meet along a run and are rounded off at its two ends', () => {
    expect(parts(hedgePlantings(run(40.5, 40.5, 6)))).toEqual({ length: 6, end: 2, post: 0, pier: 0 });
    expect(parts(hedgePlantings([put('hedge', 9.5, 9.5)]))).toEqual({ length: 1, end: 2, post: 0, pier: 0 });
    expect(hedgePlantings([put('bench', 9.5, 9.5)]).size).toBe(0);
  });

  it('are drawn out or in to touch when the run is not a whole number of tiles', () => {
    for (const step of [0.86, 1.14]) {
      const pieces = run(40, 40, 4, step);
      const grown = hedgePlantings(pieces);
      // Each length's far side is the next one's near side.
      const spans = pieces.map((p) => {
        const w = grown.get(p.id)!.woody[0]!;
        const mid = p.fx / TILE_FP + w.at[0];
        return [mid - w.stretch! / 2, mid + w.stretch! / 2] as const;
      });
      for (let i = 0; i + 1 < spans.length; i++) expect(spans[i]![1]).toBeCloseTo(spans[i + 1]![0], 1);
    }
  });

  it('turn a corner on one post, and stand a pier either side of a gate', () => {
    // Four by three, a gate in the middle of the south side.
    const box = [
      ...run(20.5, 20, 4),
      ...[0, 1, 3].map((i) => put('hedge', 20.5 + i, 23)),
      ...[0, 1, 2].flatMap((k) => [put('hedge', 20, 20.5 + k, 16), put('hedge', 24, 20.5 + k, 16)]),
    ];
    expect(parts(hedgePlantings(box))).toEqual({ length: 13, end: 2, post: 4, pier: 0 });
    expect(parts(hedgePlantings([...box, put('garden-gate', 22.5, 23)]))).toEqual({
      length: 13,
      end: 0,
      post: 4,
      pier: 2,
    });
  });

  it('are one kind all along a run, and of every kind over the valley', () => {
    for (let z = 10; z < 180; z += 23) {
      const kinds = new Set(
        [...hedgePlantings(run(12.5, z, 40)).values()].flatMap((p) => p.woody.map((w) => w.id)),
      );
      expect(kinds.size, `z ${z}`).toBe(1);
    }
    const count = new Map<string, number>();
    for (let z = 0; z < 192; z += 3)
      for (let x = 0; x < 192; x += 3) {
        const k = hedgeKindAt(x, z);
        count.set(k, (count.get(k) ?? 0) + 1);
      }
    for (const [k, n] of count) expect(n / 4096, k).toBeGreaterThan(0.18);
    expect(count.size).toBe(3);
  });

  it('are posted as the same planting while nothing near them changes', () => {
    const pieces = run(40.5, 40.5, 5);
    const before = hedgePlantings(pieces);
    const after = hedgePlantings([...pieces, put('hedge', 90.5, 90.5), put('bench', 41, 41)]);
    for (const p of pieces) expect(after.get(p.id)).toBe(before.get(p.id));
    // One more at the end: only the last one's end goes.
    const longer = hedgePlantings([...pieces, put('hedge', 45.5, 40.5)]);
    expect(pieces.filter((p) => longer.get(p.id) !== before.get(p.id))).toEqual([pieces[4]]);
  });
});
