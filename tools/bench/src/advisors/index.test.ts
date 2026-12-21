// The advisor registry stays one alphabetical line each, with distinct ids and visit slots.
import { describe, expect, it } from 'vitest';
import { advisors } from '.';

describe('the advisors', () => {
  it('are registered alphabetically, once each', () => {
    const ids = advisors.map((a) => a.id);
    expect(ids).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('visit in distinct slots, in the I2 order', () => {
    const order = [...advisors].sort((a, b) => a.slot - b.slot).map((a) => a.id);
    expect(new Set(advisors.map((a) => a.slot)).size).toBe(advisors.length);
    expect(order).toEqual([
      'village',
      // The land advisor took the street advisor's slot, the plan advisor the seasons advisor's.
      'land',
      'shops',
      'charter',
      'money',
      // The Ledger makes what places burn
      'supplies',
      // The Ledger answers the neighbors' offers
      'contracts',
      'watch',
      // The Town's engine house, its quarters and its civic buildings
      'steam',
      'quarters',
      'civic',
      'hamlet',
      'plan',
      'festivals',
      'hearth',
      // The Hearth's places, after the wishes
      'places',
      // The Hearth keeps places alive, after the places are composed
      'lamps',
      // The pair read the Town Book, after the places and lamps
      'townBook',
      'nature',
      // The Hearth dresses the quarters the Ledger drew
      'styles',
      // and composes the Pattern Book's Town pages
      'townPages',
      // The Hearth's Village projects
      'projects',
      'together',
      // The story folk advisor reads the letters after the two have worked together.
      'storyfolk',
      'guide',
    ]);
  });
});
