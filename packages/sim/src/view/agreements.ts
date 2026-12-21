// Trade contracts as the client sees them (docs/build/i4-wave-notes.md, Rulings 32 to 34): every
// contract on the list, with its neighbor's name, the good by id, and what the town could load of it
// now (the carrier's spare: above the family's reserve and winter mark).
import { content } from '@qoti/content';
import type { Agreement, AgreementView, WorldState } from '../contracts';
import { familyIndex } from '../state/zones';
import { reserveUnitsFor } from '../systems/carrier';
import { marksStand } from '../systems/carrier/api';
import { balanceStock, familyUses, SHELF_GOODS } from '../systems/market/balances';
import { winterDay } from '../systems/agreements/time';
import { siteTotal } from './tradePage';

/** Materials' family index (counted in units, with no winter mark). */
const MATERIALS = 2;

/**
 * Units of a good the cart may load on contract now: what the town holds of it, within the family's
 * stock above its reserve and (while the marks stand, or always with `markAlways`) its winter mark.
 * `uses` are the families' uses a day in hundredths, `sites` the Materials open sites still need.
 */
export function contractSpare(
  state: WorldState,
  good: number,
  stock: readonly number[],
  uses: readonly number[],
  sites: number,
  markAlways = false,
): number {
  const def = content.goods[good];
  if (!def) return 0;
  const f = familyIndex(def.family);
  const use = uses[f] ?? 0;
  let reserve = reserveUnitsFor(state, f, use, sites, false);
  if (marksStand(state)) reserve = Math.max(reserve, reserveUnitsFor(state, f, use, sites, true));
  else if (markAlways && f !== MATERIALS)
    reserve = Math.max(reserve, Math.ceil((markDays(state, f) * use) / 100));
  let family = 0;
  for (const g of SHELF_GOODS[f]!) family += stock[g] ?? 0;
  return Math.max(0, Math.min(stock[good] ?? 0, family - reserve));
}

/** The season plan's winter mark for a family in days, as `winterMark` reads it while the marks stand. */
function markDays(state: WorldState, family: number): number {
  const plan = state.seasonPlan;
  if (family === 0) return plan.food ?? plan.reserve;
  if (family === 1) return plan.fuel ?? plan.reserve;
  return plan.reserve;
}

const open = (a: Agreement): boolean => a.status === 'offered' || a.status === 'accepted';

/** `agreements.updated` and the snapshot's agreements: sorted by id. */
export function agreementViews(state: WorldState): AgreementView[] {
  const list = state.agreements.list;
  // The town's stock is read only when an open contract asks what it could spare.
  let found: { stock: number[]; uses: number[]; sites: number } | null = null;
  const holds = (a: Agreement): number => {
    if (!open(a)) return 0;
    if (!found) {
      const sites = siteTotal(state);
      found = { stock: balanceStock(state), uses: familyUses(state, sites), sites };
    }
    return contractSpare(state, a.good, found.stock, found.uses, found.sites);
  };
  return list.map((a) => {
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
      holds: holds(a),
    };
    if (a.acceptedBy !== undefined) view.acceptedBy = a.acceptedBy;
    if (winterDay(a.deadline)) view.winter = true;
    return view;
  });
}
