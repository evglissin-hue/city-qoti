import { describe, expect, it } from 'vitest';
import {
  DISC_RIM,
  NEAR_END,
  NEAR_FULL,
  NEAR_MAX_END,
  nearAmount,
  nearDensity,
  nearDisc,
  nearDiscMaxTiles,
  nearEnd,
  nearGrow,
  nearShare,
} from './nearDetail';
import { QUALITY_PRESETS } from './quality';

describe('P6F the near-detail rule', () => {
  it('is nothing from the end out, whole at the feet, and monotone between', () => {
    expect(nearAmount(NEAR_END)).toBe(0);
    expect(nearAmount(35)).toBe(0);
    expect(nearAmount(60)).toBe(0);
    expect(nearAmount(NEAR_FULL)).toBe(1);
    expect(nearAmount(2)).toBe(1);
    let last = 1;
    for (let d = 0; d <= 40; d += 0.25) {
      const a = nearAmount(d);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(1);
      expect(a).toBeLessThanOrEqual(last + 1e-12);
      last = a;
    }
  });

  it('has no step: a quarter tile never moves the amount by much', () => {
    for (const level of [1, 1.3, 1.6])
      for (let d = 0; d <= 40; d += 0.25)
        expect(Math.abs(nearAmount(d, level) - nearAmount(d + 0.25, level))).toBeLessThan(0.07);
  });

  it('Low has none, and no level adds anything past 35 tiles', () => {
    expect(QUALITY_PRESETS.low.nearDetail).toBe(0);
    expect(nearEnd(0)).toBe(0);
    expect(nearAmount(1, 0)).toBe(0);
    expect(nearShare(1, 0)).toBe(0);
    expect(nearDisc(10, 2, 10, 14, 0, 10, 0).r).toBe(0);
    for (const q of ['low', 'medium', 'high', 'ultra'] as const) {
      const level = QUALITY_PRESETS[q].nearDetail;
      expect(nearEnd(level)).toBeLessThanOrEqual(NEAR_MAX_END);
      expect(nearAmount(35, level)).toBe(0);
      // The opening camera: 60 tiles out at 45 degrees stands 42 tiles up.
      expect(nearDisc(100, 42.4, 142.4, 100, 0, 100, level).r).toBe(0);
      expect(nearShare(42.4, level)).toBe(0);
    }
  });

  it('a higher level reaches wider and stands denser', () => {
    expect(nearEnd(1.6)).toBeGreaterThan(nearEnd(1));
    expect(nearDensity(1.6)).toBeGreaterThan(nearDensity(1));
    expect(nearDensity(1.6)).toBeLessThanOrEqual(1);
    expect(nearAmount(12, 1.6)).toBeGreaterThan(nearAmount(12, 1));
  });

  it('the disc lies from the camera forward and its area is bounded however close the view comes', () => {
    for (const level of [1, 1.3, 1.6]) {
      const max = nearDiscMaxTiles(level);
      for (let dist = 3; dist <= 60; dist += 1.5)
        for (const pitch of [0.15, 0.38, 0.79, 1.13]) {
          const cy = dist * Math.sin(pitch);
          const cz = 100 + dist * Math.cos(pitch);
          const d = nearDisc(100, cy, cz, 100, 0, 100, level);
          expect(Math.PI * d.r * d.r).toBeLessThanOrEqual(max + 1e-9);
          if (d.r === 0) continue;
          // Ahead of the camera's feet, toward the focus.
          expect(d.x).toBeCloseTo(100, 9);
          expect(d.z).toBeLessThan(cz);
          // The camera's feet are inside the part that does not fade, and it ends within the reach.
          expect(cz - d.z).toBeLessThan(d.r * DISC_RIM);
          expect(cz - d.z + d.r).toBeLessThanOrEqual(nearEnd(level));
        }
    }
    // Medium's disc: about 250 tiles at the most.
    expect(nearDiscMaxTiles(1)).toBeLessThan(260);
  });

  it('looking straight down the disc sits under the camera', () => {
    const d = nearDisc(50, 8, 50, 50, 0, 50, 1);
    expect(d.x).toBe(50);
    expect(d.z).toBe(50);
    expect(d.r).toBeGreaterThan(0);
  });

  it('ranked things grow in one after another and never past the density', () => {
    expect(nearGrow(0.1, 0)).toBe(0);
    expect(nearGrow(0.1, 1)).toBe(1);
    expect(nearGrow(0.9, 0.5)).toBe(0);
    expect(nearGrow(0.9, 1)).toBe(1);
    expect(nearGrow(0.8, 1, 0.72)).toBe(0);
    for (const rank of [0.05, 0.3, 0.6, 0.95]) {
      let last = 0;
      for (let a = 0; a <= 1.0001; a += 0.02) {
        const g = nearGrow(rank, a);
        expect(g).toBeGreaterThanOrEqual(last - 1e-12);
        last = g;
      }
    }
  });

  it('the share to draw covers every rank that can have grown at that height', () => {
    for (const level of [1, 1.6])
      for (let h = 0; h <= 30; h += 0.5) {
        const share = nearShare(h, level);
        const amount = nearAmount(h, level);
        for (let rank = 0.005; rank < 1; rank += 0.01)
          if (nearGrow(rank, amount, nearDensity(level)) > 0) expect(rank).toBeLessThan(share);
      }
  });
});
