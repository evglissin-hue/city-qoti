// What the cart may load on a trade contract, and where it lies (docs/build/i4-wave-notes.md, Rulings
// 34 and 61): a maker's output and the storehouses first, as in any sale, then the shelves of the shops
// and stalls. A town that uses a good keeps it on the shelves and none in a storehouse: one held forty
// cloth to spare in its shops while the cart went by them eight mornings running, and missed a contract
// for fifteen. The homes' share is the family's reserve, which no contract touches; what lies in their
// pantries is theirs. The neighbors' offers, the "town holds" the player reads and the cart itself all
// count `loadable`, so nobody is asked for, or shown, goods the cart would leave behind.
import { content } from '@qoti/content';
import type { Building, WorldState } from '../../contracts';
import { familyIndex } from '../../state/zones';
import { isStorehouse } from '../logistics/stores';

/** Materials' family index: no place draws them. */
const MATERIALS = 2;

/** Where a building keeps goods the cart may load: a storehouse, a shop's shelf, or a maker's output. */
type Keeps = 'store' | 'shelf' | 'output';

const KEEPS: ReadonlyMap<string, Keeps | null> = new Map(
  content.buildings.map((d) => [
    d.id,
    isStorehouse(d) ? 'store' : d.tags?.includes('outlet') ? 'shelf' : d.storage ? null : 'output',
  ]),
);

/** True for the shops and stalls whose shelves a contract may be filled from. */
export function isShelf(b: Pick<Building, 'def'>): boolean {
  return KEEPS.get(b.def) === 'shelf';
}

/** Units of a good at one building the cart may load on contract, less what porters have claimed. */
export function freeToLoad(b: Building, good: number): number {
  const rt = b.rt;
  const keeps = KEEPS.get(b.def);
  if (!rt || !keeps || b.stage !== 'built') return 0;
  const held = keeps === 'output' ? rt.output : rt.store;
  return Math.max(0, (held[good] ?? 0) - (rt.reservedOut[good] ?? 0));
}

/** Units of a good in the town the cart may load on contract, before its family's reserve. */
export function loadable(state: WorldState, good: number): number {
  let n = 0;
  for (const b of state.buildings) n += freeToLoad(b, good);
  return n;
}

/** `loadable` of every good, by index, in one pass over the buildings. */
export function loadables(state: WorldState): number[] {
  const out = content.goods.map(() => 0);
  for (const b of state.buildings) for (let g = 0; g < out.length; g++) out[g]! += freeToLoad(b, g);
  return out;
}

/**
 * Units each family keeps from the cart for what places want tonight (`want`, placesWant's), by
 * GOOD_FAMILIES index: only the families the Ledger has the carrier buy for places.
 */
export function keptForPlaces(state: WorldState, want: readonly number[]): number[] {
  const out = state.carrier.families.map(() => 0);
  for (let g = 0; g < want.length; g++) {
    const f = familyIndex(content.goods[g]!.family);
    if (want[g]! > 0 && buysForPlaces(state, f)) out[f]! += want[g]!;
  }
  return out;
}

/** True when the carrier buys a family's goods for places: its `places` switch, and a rule that buys (Materials never). */
export function buysForPlaces(state: WorldState, family: number): boolean {
  const row = state.carrier.families[family];
  return family !== MATERIALS && !!row && row.places === true && row.rule !== 'never';
}
