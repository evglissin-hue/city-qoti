// Trade contracts as the client sees them (docs/build/i4-wave-notes.md, Rulings 32 to 34): every
// contract on the list, with its neighbor's name, the good by id, and what the town could load of it
// now (the carrier's spare: above the family's reserve and winter mark).
import { content } from '@qoti/content';
import type { Agreement, AgreementView, WorldState } from '../contracts';
import { familyIndex } from '../state/zones';
import { reserveUnitsFor } from '../systems/carrier';
import { marksStand } from '../systems/carrier/api';
import { buysForPlaces, keptForPlaces, loadables } from '../systems/carrier/loads';
import { balanceStock, familyUses, SHELF_GOODS } from '../systems/market/balances';
import { isOpen, owed, owing } from '../systems/agreements/api';
import { winterDay } from '../systems/agreements/time';
import { placesWant } from '../systems/supplies/want';
import { siteTotal } from './tradePage';

/** Materials' family index (counted in units, with no winter mark). */
const MATERIALS = 2;

/** What the count of spare goods reads, worked out once for any number of contracts. */
export interface SpareBook {
  /** The families' stock, pantries with it (balanceStock). */
  stock: readonly number[];
  /** The families' uses a day, in hundredths. */
  uses: readonly number[];
  /** Units of Materials open sites still need. */
  sites: number;
  /** What the cart could load of each good (loads.ts). */
  load: readonly number[];
  /** What each family keeps for the places tonight. */
  places: readonly number[];
}

/** The spare book, with what the caller has counted already. */
export function spareBook(
  state: WorldState,
  known: Partial<Pick<SpareBook, 'stock' | 'uses' | 'sites'>> = {},
): SpareBook {
  const sites = known.sites ?? siteTotal(state);
  const forPlaces = state.carrier.families.some((_, f) => buysForPlaces(state, f));
  return {
    stock: known.stock ?? balanceStock(state),
    uses: known.uses ?? familyUses(state, sites),
    sites,
    load: loadables(state),
    places: forPlaces ? keptForPlaces(state, placesWant(state)) : state.carrier.families.map(() => 0),
  };
}

/**
 * Units of a good the cart may load on contract now: what the town holds of it where the cart can take
 * it (never the pantries), within the family's stock above its reserve, (while the marks stand, or
 * always with `markAlways`) its winter mark and what places want tonight, less what the contracts
 * `ahead` of it take: of the good itself all they still want, of the family's other goods what the town
 * has of them.
 */
export function contractSpare(
  state: WorldState,
  good: number,
  book: SpareBook,
  { markAlways = false, ahead = [] }: { markAlways?: boolean; ahead?: readonly Agreement[] } = {},
): number {
  const def = content.goods[good];
  if (!def) return 0;
  const f = familyIndex(def.family);
  const use = book.uses[f] ?? 0;
  let reserve = reserveUnitsFor(state, f, use, book.sites, false);
  if (marksStand(state)) reserve = Math.max(reserve, reserveUnitsFor(state, f, use, book.sites, true));
  else if (markAlways && f !== MATERIALS)
    reserve = Math.max(reserve, Math.ceil((markDays(state, f) * use) / 100));
  let family = 0;
  for (const g of SHELF_GOODS[f]!) family += book.stock[g] ?? 0;
  let spare = family - reserve - (book.places[f] ?? 0);
  let load = book.load[good] ?? 0;
  for (const a of ahead) {
    if (a.good === good) {
      load -= owed(a);
      spare -= owed(a);
    } else if (content.goods[a.good]?.family === def.family)
      spare -= Math.min(owed(a), book.load[a.good] ?? 0);
  }
  return Math.max(0, Math.min(load, spare));
}

/**
 * What the page says of an open contract: units to spare for it now, after the contracts the cart loads
 * before it (those taken on earlier; for an offer, every one taken on), and units more the town keeps
 * back.
 */
export function contractHolds(
  state: WorldState,
  a: Agreement,
  book: SpareBook,
): [holds: number, keeps: number] {
  const ahead = owing(state).filter((b) => b !== a && (a.status === 'offered' || b.id < a.id));
  const holds = contractSpare(state, a.good, book, { ahead });
  return [holds, (book.load[a.good] ?? 0) - contractSpare(state, a.good, book)];
}

/** The season plan's winter mark for a family in days, as `winterMark` reads it while the marks stand. */
function markDays(state: WorldState, family: number): number {
  const plan = state.seasonPlan;
  if (family === 0) return plan.food ?? plan.reserve;
  if (family === 1) return plan.fuel ?? plan.reserve;
  return plan.reserve;
}

/** `agreements.updated` and the snapshot's agreements: sorted by id. */
export function agreementViews(state: WorldState): AgreementView[] {
  // The town's stock is read only when an open contract asks what it could spare.
  let book: SpareBook | null = null;
  return state.agreements.list.map((a) => {
    const [holds, keeps] = isOpen(a) ? contractHolds(state, a, (book ??= spareBook(state))) : [0, 0];
    const view: AgreementView = {
      id: a.id,
      neighbor: a.neighbor,
      neighborName: content.neighborById.get(a.neighbor)?.name ?? a.neighbor,
      good: content.goods[a.good]?.id ?? '',
      amount: a.amount,
      delivered: a.delivered,
      price: a.price,
      fee: a.fee,
      offeredDay: a.offeredDay,
      deadline: a.deadline,
      status: a.status,
      holds,
    };
    if (keeps > 0) view.keeps = keeps;
    if (a.acceptedBy !== undefined) view.acceptedBy = a.acceptedBy;
    if (winterDay(a.deadline)) view.winter = true;
    return view;
  });
}
