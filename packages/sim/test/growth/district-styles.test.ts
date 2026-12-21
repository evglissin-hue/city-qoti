// The style a building grows in (docs/spec/12-hearth.md, District styles): its district's, read when
// it grows; with no district style the lot leans to the callings the town has earned; else the lot's
// own pick. A Steam style waits for the Age of Steam.
import { describe, expect, it } from 'vitest';
import type { WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { growLot, grownStyle } from '../../src/systems/growth/api';
import { callingLean, pickStyle } from '../../src/systems/growth/desirability';
import { styleFor } from '../../src/systems/districts/api';
import { rejection, run } from '../helpers';
import { paintDistrict, setStyle, townFixture, turnEra } from '../districts/helpers';

describe('the style a building grows in', () => {
  it("is its district's, though the lot was cut in another, and only inside the district", () => {
    const f = townFixture();
    const s = f.state;
    const [, a, b] = f.lots.homes.map((id) => findById(s.lots, id)!);
    expect(a!.style).toBe('timber');
    paintDistrict(s, 1, [a!.x, a!.z, a!.x + a!.w - 1, a!.z + a!.d - 1]);
    // No style yet: the lot's own.
    expect(styleFor(s, a!)).toBe('timber');
    setStyle(s, 1, 'stone');
    expect(styleFor(s, a!)).toBe('stone');
    expect(styleFor(s, b!)).toBe('timber');
    const inside = growLot(s, null, a!.id, 'cottage')!;
    const outside = growLot(s, null, b!.id, 'cottage')!;
    expect(inside.style).toBe('stone');
    expect(findById(s.lots, a!.id)!.style).toBe('stone');
    expect(outside.style).toBe('timber');
  });

  it('may be a Steam style only once the valley is in the Age of Steam', () => {
    const f = townFixture();
    const s = f.state;
    const a = findById(s.lots, f.lots.homes[1]!)!;
    paintDistrict(s, 1, [a.x, a.z, a.x + a.w - 1, a.z + a.d - 1]);
    expect(rejection(run(s, { t: 'district.setStyle', id: 1, style: 'terrace' }))).toBe('LOCKED');
    turnEra(s);
    setStyle(s, 1, 'terrace');
    const grown = growLot(s, null, a.id, 'cottage')!;
    expect(grown.style).toBe('terrace');
    expect(grown.era).toBe('steam');
  });
});

/** A lot of the fixture that picks its style from the land with nothing but its zone to go on. */
function landLot(s: WorldState, ids: readonly number[]) {
  // A shops lot alone in its row: no neighbor to follow.
  const lot = findById(s.lots, ids[0]!)!;
  for (const other of s.lots) if (other.id !== lot.id && other.zone === lot.zone) other.style = '';
  return lot;
}

describe('the lean of a calling', () => {
  it('adds each earned calling’s weights and nothing without one', () => {
    const { state: s } = townFixture();
    expect(callingLean(s, 'brick')).toBe(0);
    s.townBook.callings = ['mill-town'];
    expect(callingLean(s, 'brick')).toBe(3);
    expect(callingLean(s, 'stone')).toBe(2);
    expect(callingLean(s, 'plaster')).toBe(0);
    s.townBook.callings = ['mill-town', 'pilgrims-rest'];
    expect(callingLean(s, 'stone')).toBe(5);
  });

  it('turns the pick of a lot that reads the land, and shows when the lot grows', () => {
    const f = townFixture();
    const s = f.state;
    const lot = landLot(s, f.lots.shops);
    const plain = pickStyle(s, lot);
    // With no calling the lot keeps the style it was cut in, whatever a fresh pick would say.
    lot.style = 'plaster';
    expect(grownStyle(s, lot)).toBe('plaster');
    // Pilgrims' Rest leans to stone, hard enough to win here.
    s.townBook.callings = ['pilgrims-rest'];
    const leaning = pickStyle(s, lot);
    expect(plain).not.toBe('stone');
    expect(leaning).toBe('stone');
    expect(grownStyle(s, lot)).toBe('stone');
    const grown = growLot(s, null, lot.id, 'corner-shop', undefined, 'grocer');
    expect(grown?.style).toBe('stone');
  });

  it('gives way to a district style', () => {
    const f = townFixture();
    const s = f.state;
    const lot = landLot(s, f.lots.shops);
    s.townBook.callings = ['pilgrims-rest'];
    paintDistrict(s, 1, [lot.x, lot.z, lot.x + lot.w - 1, lot.z + lot.d - 1]);
    setStyle(s, 1, 'timber');
    expect(grownStyle(s, lot)).toBe('timber');
  });
});
