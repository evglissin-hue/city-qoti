// Every row kit, at every storeys value, corner, style and era, stays within the homes' far cap.
import { describe, expect, it } from 'vitest';
import { kitById } from './kits';
import type { KitBuildOptions } from './kits/types';

const KITS = ['cottage', 'house', 'merchant-house', 'townhouse', 'shop'] as const;
/** '' is the hamlet's own look; the rest are district styles. */
const STYLES = ['', 'brick', 'timber', 'stone', 'plaster'];
/**
 * A look is a style in an era: every Old Age style as it always drew (no era), the two Steam
 * styles, and the hamlet's look and two Old Age styles built in the Age of Steam.
 */
const LOOKS: readonly (readonly [style: string, era: string])[] = [
  ...STYLES.map((style) => [style, ''] as const),
  ['terrace', 'steam'],
  ['crescent', 'steam'],
  ['', 'steam'],
  ['brick', 'steam'],
  ['timber', 'steam'],
];
const STOREYS = [undefined, 1, 1.5, 2, 2.5, 3, 3.5, 4];
const CORNERS = [undefined, 'L', 'R'] as const;
/** Homes: at most this many triangles at the far level (levels.test.ts says what they are spent on). */
const HOME_LOW = 290;

describe('far level cap across the row matrix (V3X)', () => {
  it('keeps every row kit at 290 triangles or fewer, far', { timeout: 240000 }, () => {
    let worst = 0;
    let worstAt = '';
    const over: string[] = [];
    for (const id of KITS)
      for (const [style, era] of LOOKS)
        for (const storeys of STOREYS)
          for (const corner of CORNERS)
            for (const level of [0, 1, 2, 3])
              for (const seed of [1, 2, 3, 4, 5, 6]) {
                const params: Record<string, string | number | boolean> = {};
                if (style) params.style = style;
                if (era) params.era = era;
                if (style && level) params.level = level;
                else if (!style && level) continue;
                if (storeys) params.storeys = storeys;
                if (corner) {
                  params.corner = corner;
                  params[`street${corner}`] = true;
                }
                const o: KitBuildOptions = {
                  size: id === 'house' || id === 'shop' ? [2, 3] : [2, 2],
                  entrance: [1, id === 'house' || id === 'shop' ? 2 : 1],
                  seed,
                  lod: 'low',
                  params,
                };
                const n = kitById.get(id)!.build(o).getAttribute('position').count / 3;
                const label = `${id} ${style || 'hamlet'}${era ? ' in ' + era : ''} storeys ${storeys ?? 'native'} corner ${corner ?? '-'} level ${level} seed ${seed}: ${n}`;
                if (n > worst) {
                  worst = n;
                  worstAt = label;
                }
                if (n > HOME_LOW) over.push(label);
              }
    console.info(`[rowCap] worst far: ${worst} at ${worstAt}; ${over.length} over`);
    expect(over.slice(0, 20)).toEqual([]);
  });
});
