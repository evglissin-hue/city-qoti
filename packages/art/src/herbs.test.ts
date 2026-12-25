import { describe, expect, it } from 'vitest';
import { HERB_CELL, HERB_FRAME, HERB_GRID, HERB_SHAPES, HerbPainter, HERBS, herbSheets } from './herbs';

const sheets = herbSheets();
const CUT = 0.42 * 255;

/** The texels of a plant's cell at a level of the sheet: color and cover. */
function cellAt(
  level: number,
  plant: number,
  shape: number,
): { size: number; at: (x: number, y: number) => number[] } {
  const s = sheets[level]!;
  const size = HERB_CELL >> level;
  const cell = plant * HERB_SHAPES + shape;
  const [x0, y0] = [(cell % HERB_GRID[0]) * size, Math.floor(cell / HERB_GRID[0]) * size];
  return {
    size,
    at: (x, y) => {
      const o = ((y0 + y) * s.width + x0 + x) * 4;
      return [s.data[o]!, s.data[o + 1]!, s.data[o + 2]!, s.data[o + 3]!];
    },
  };
}

describe('the plants of the meadow', () => {
  it('are painted the same every time, all at once or a few a frame', () => {
    const slow = new HerbPainter();
    let steps = 1;
    while (!slow.step(4)) steps++;
    expect(steps).toBe(Math.ceil(HERBS.length / 4));
    expect(slow.sheets.length).toBe(sheets.length);
    expect(slow.sheets[0]!.data.every((v, i) => v === sheets[0]!.data[i])).toBe(true);
  });

  it('stand on the ground each in its own cell, and run into no neighbor', () => {
    const gutter = Math.round((HERB_FRAME.foot / HERB_FRAME.grow) * HERB_CELL);
    expect(gutter).toBeGreaterThan(2);
    HERBS.forEach((h, k) => {
      for (let v = 0; v < HERB_SHAPES; v++) {
        const c = cellAt(0, k, v);
        let covered = 0;
        let foot = 0;
        for (let y = 0; y < c.size; y++)
          for (let x = 0; x < c.size; x++) {
            const a = c.at(x, y)[3]!;
            if (a > CUT) covered++;
            if (a > CUT && y < gutter + 3) foot++;
            // (Clear all round, or its foot is drawn as a line over the head of the plant below it.)
            if (Math.min(x, y, c.size - 1 - x, c.size - 1 - y) < gutter)
              expect(a, `${h.id} in its cell's gutter`).toBe(0);
          }
        expect(covered / c.size ** 2, h.id).toBeGreaterThan(0.03);
        expect(covered / c.size ** 2, h.id).toBeLessThan(0.62);
        // (A company is seen from over it, and has no foot.)
        if (!('laid' in h)) expect(foot, `${h.id} on the ground`).toBeGreaterThan(0);
      }
    });
  });

  it('are still there an eighth the size, a spot of their flower', () => {
    const near = (hex: number, c: number[]): number =>
      Math.hypot(((hex >> 16) & 255) - c[0]!, ((hex >> 8) & 255) - c[1]!, (hex & 255) - c[2]!);
    for (const id of [
      'ox-eye',
      'poppy',
      'cornflower',
      'buttercup',
      'cow-parsley',
      'foxglove',
      'primrose',
    ] as const) {
      const k = HERBS.findIndex((h) => h.id === id);
      const c = cellAt(3, k, 0);
      let best = Infinity;
      let covered = 0;
      for (let y = 0; y < c.size; y++)
        for (let x = 0; x < c.size; x++) {
          const t = c.at(x, y);
          if (t[3]! <= CUT) continue;
          covered++;
          best = Math.min(best, near(HERBS[k]!.tint, t));
        }
      expect(covered, id).toBeGreaterThan(8);
      expect(best, `${id}'s color`).toBeLessThan(75);
    }
  });

  it('are told apart by their color or their height', () => {
    for (let a = 0; a < HERBS.length; a++)
      for (let b = a + 1; b < HERBS.length; b++) {
        const [p, q] = [HERBS[a]!, HERBS[b]!];
        const d = [16, 8, 0].reduce((s, k) => s + Math.abs(((p.tint >> k) & 255) - ((q.tint >> k) & 255)), 0);
        expect(d > 14 || Math.abs(p.tall - q.tall) > 0.08, `${p.id} and ${q.id}`).toBe(true);
      }
  });
});
