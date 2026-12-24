import { describe, expect, it } from 'vitest';
import { meadowSheets, STROKE_SIZE } from './meadowPaint';

const { washes, strokes } = meadowSheets();
const texels = (t: typeof washes): Uint8Array => t.image.data as unknown as Uint8Array;

describe("the meadow's brushes", () => {
  it('spread each wash evenly: over 0.7 is three tenths of the ground', () => {
    const d = texels(washes);
    for (let k = 0; k < 4; k++)
      for (const share of [0.3, 0.5, 0.7]) {
        let over = 0;
        for (let i = k; i < d.length; i += 4) if (d[i]! > share * 255) over++;
        expect(over / (d.length / 4)).toBeCloseTo(1 - share, 1);
      }
  });

  it('leave the paint as bright as it was: every stroke channel is a half on average', () => {
    const d = texels(strokes);
    for (let k = 0; k < 4; k++) {
      let sum = 0;
      for (let i = k; i < d.length; i += 4) sum += d[i]!;
      expect(sum / (d.length / 4) / 255).toBeCloseTo(0.5, 1);
    }
  });

  it('tile without a seam', () => {
    for (const [t, size] of [
      [washes, 256],
      [strokes, STROKE_SIZE],
    ] as const) {
      const d = texels(t);
      const step = (x0: number, x1: number): number => {
        let sum = 0;
        for (let y = 0; y < size; y++) sum += Math.abs(d[(y * size + x0) * 4]! - d[(y * size + x1) * 4]!);
        return sum / size;
      };
      let inside = 0;
      for (let x = 1; x < size; x++) inside += step(x - 1, x);
      expect(step(size - 1, 0)).toBeLessThan((inside / (size - 1)) * 2 + 2);
    }
  });
});
