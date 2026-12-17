// P12F: the Floodplain overlay shades by the bank's shelter.
import { describe, expect, it } from 'vitest';
import { Color } from 'three';
import {
  chunkOfTile,
  FLOOD_ALPHA,
  FLOOD_ALPHA_FLOODING,
  FLOOD_ALPHA_SHELTERED,
  FLOOD_OPEN_COLOR,
  FLOOD_SHELTERED_COLOR,
  floodTint,
  shelterShares,
} from './overlayFloodDraw';
import { overlays } from '../ui/lenses';

describe('the Floodplain overlay reads the shelter', () => {
  it('bare bank is sky blue, deeper while a flood stands', () => {
    const c = new Color(FLOOD_OPEN_COLOR);
    expect(floodTint(0, false)).toEqual([c.r, c.g, c.b, FLOOD_ALPHA]);
    expect(floodTint(0, true)[3]).toBe(FLOOD_ALPHA_FLOODING);
  });

  it('a fully sheltered chunk is green, flood or no flood', () => {
    const c = new Color(FLOOD_SHELTERED_COLOR);
    expect(floodTint(1, false)).toEqual([c.r, c.g, c.b, FLOOD_ALPHA_SHELTERED]);
    expect(floodTint(1, true)).toEqual([c.r, c.g, c.b, FLOOD_ALPHA_SHELTERED]);
  });

  it('short of full it stays nearer blue than green, and still floods', () => {
    const half = floodTint(0.98, true);
    const open = new Color(FLOOD_OPEN_COLOR);
    const safe = new Color(FLOOD_SHELTERED_COLOR);
    const toOpen = Math.abs(half[0] - open.r) + Math.abs(half[1] - open.g) + Math.abs(half[2] - open.b);
    const toSafe = Math.abs(half[0] - safe.r) + Math.abs(half[1] - safe.g) + Math.abs(half[2] - safe.b);
    expect(toSafe).toBeGreaterThan(0);
    expect(toOpen).toBeGreaterThan(0);
    expect(half[3]).toBe(FLOOD_ALPHA_FLOODING);
  });

  it('shares come from the view, capped, by chunk', () => {
    const shares = shelterShares({
      chunks: [
        [3, 50],
        [4, 100],
        [9, 250],
      ],
    });
    expect(shares.get(3)).toBe(0.5);
    expect(shares.get(4)).toBe(1);
    expect(shares.get(9)).toBe(1);
    expect(shelterShares(null).size).toBe(0);
    expect(chunkOfTile(0, 0)).toBe(0);
    expect(chunkOfTile(16, 0)).toBe(1);
  });

  it('the hint says what the green means, in both lenses', () => {
    const rows = overlays.filter((o) => o.id === 'floodplain');
    expect(rows.map((o) => o.lens).sort()).toEqual(['hearth', 'ledger']);
    for (const o of rows) expect(o.hint).toMatch(/green/);
  });
});
