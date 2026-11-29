// P4: the schematic cards show goods as their icon and a count (the name on hover), so a good without
// a drawing reads as a blank dot. Every good the content defines has its own drawing.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { hasGoodIcon } from './goodIcons';

describe('good icons', () => {
  it('draws every good', () => {
    expect(content.goods.filter((g) => !hasGoodIcon(g.id)).map((g) => g.id)).toEqual([]);
  });
});
