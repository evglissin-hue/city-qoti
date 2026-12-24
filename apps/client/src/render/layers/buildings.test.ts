import { describe, expect, it } from 'vitest';
import { houseNumber } from '../kitGeometry';
import { boardPaint, BOARD_PAINTS } from '../signBoard';
import { buildingLevelFor, CLOSE_DISTANCE } from './buildings';

describe('the level a building is drawn at', () => {
  it('is close at the doorstep, near in the street and low across the valley', () => {
    expect(buildingLevelFor(undefined, 3, 60, CLOSE_DISTANCE)).toBe('close');
    expect(buildingLevelFor(undefined, 20, 60, CLOSE_DISTANCE)).toBe('high');
    expect(buildingLevelFor(undefined, 90, 60, CLOSE_DISTANCE)).toBe('low');
    // The Low preset asks for no close level.
    expect(buildingLevelFor(undefined, 3, 40, 0)).toBe('high');
  });

  it('does not flicker between the two at the line', () => {
    const line = CLOSE_DISTANCE + 0.4;
    expect(buildingLevelFor('close', line, 60, CLOSE_DISTANCE)).toBe('close');
    expect(buildingLevelFor('high', line, 60, CLOSE_DISTANCE)).toBe('high');
    expect(buildingLevelFor('close', CLOSE_DISTANCE + 1, 60, CLOSE_DISTANCE)).toBe('high');
  });
});

describe('the number on a door', () => {
  it('runs on along a street and is never the same next door or over the way', () => {
    for (let x = 100; x < 140; x += 2) {
      const here = houseNumber({ x, z: 80 });
      expect(here).toBeGreaterThan(0);
      expect(here).toBeLessThan(100);
      for (const [dx, dz] of [
        [2, 0],
        [3, 0],
        [0, 2],
        [0, 3],
        [0, 4],
        [2, 3],
      ] as const)
        expect(houseNumber({ x: x + dx, z: 80 + dz })).not.toBe(here);
    }
  });
});

describe('a painted board', () => {
  it('keeps its colors by the building, and a street has several', () => {
    expect(boardPaint(41)).toBe(boardPaint(41));
    const seen = new Set(Array.from({ length: 40 }, (_, i) => boardPaint(700 + i * 3)));
    expect(seen.size).toBeGreaterThan(BOARD_PAINTS.length - 3);
  });
});
