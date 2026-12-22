import { LAMP_COLORS } from '@qoti/art';
import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { flameColor, flameColors } from './material';

describe('lamp flames by era', () => {
  it('keeps the Old Age candle the glow it always was', () => {
    expect(flameColor('old').toArray()).toEqual([1, 0.7, 0.36]);
  });

  it('burns gas a greener gold and electric a paler warm white', () => {
    const old = flameColor('old');
    const gas = flameColor('steam');
    const electric = flameColor('bright');
    // Greener: more green against red than the candle, still gold (blue well below both).
    expect(gas.g / gas.r).toBeGreaterThan(old.g / old.r);
    expect(gas.b).toBeLessThan(gas.g * 0.5);
    // Paler: the smallest channel closer to the largest than the candle's, and still warm.
    expect(electric.b).toBeGreaterThan(old.b);
    expect(electric.r).toBeGreaterThanOrEqual(electric.b);
    for (const c of [gas, electric]) expect(Math.max(c.r, c.g, c.b)).toBeCloseTo(1);
  });

  it('reads the era table appended to the palette', () => {
    const linear = new Color().setHex(LAMP_COLORS.steam);
    const k = 1 / Math.max(linear.r, linear.g, linear.b);
    expect(flameColor('steam').r).toBeCloseTo(linear.r * k);
  });

  it('gives the kit material a flame color an era, and one color for all under a pin', () => {
    const each = flameColors(null);
    expect(each.old.toArray()).toEqual(flameColor('old').toArray());
    expect(each.steam.toArray()).toEqual(flameColor('steam').toArray());
    expect(each.bright.toArray()).toEqual(flameColor('bright').toArray());
    const pinned = flameColors('steam');
    for (const c of [pinned.old, pinned.steam, pinned.bright])
      expect(c.toArray()).toEqual(flameColor('steam').toArray());
  });
});
