// The Balances view (docs/spec/13-ledger.md, Reports: Balances; R1A owns it). Views may use floats
// freely: nothing here feeds state. One line a family, in GOOD_FAMILIES order:
// - stock: units across the town, with Food and Fuel in the pantries (familyStock of balanceStock);
// - use: units the town uses a day (familyUse); cover: days of cover in hundredths (familyCover);
// - flavors: one per shelf good of the family in goods order (wool is never listed): `onOffer` when
//   a household saw it in the last three days, `made` when a built building's method outputs it,
//   `stock` its units;
// - price: pennies, the family's shelf goods' market prices averaged and weighted by what
//   households bought yesterday (a plain average when nothing was bought);
// - carriedIn and carriedOut: the carrier's units today and yesterday;
// - rule, reserve, sell: the carrier's terms; forPlaces: whether it buys for places too;
//   drawnByPlaces: the family's units places drew last night and the night before (supplies.drawn);
//   mark: the season plan's winter mark, or null;
// - history: the family's cover in hundredths at each day's end, oldest first, up to a year.
// Around the lines: the carrier's budget and spend today, the County tab and its cap, whether the
// pass is closed, the season plan and the deal offers. `trade`, the trade page (view/tradePage.ts).
import { isMasterGood } from '../state/masters';
import { content } from '@qoti/content';
import { GOOD_FAMILIES, PENNIES_PER_COIN, TAB_PER_RESIDENT } from '../constants';
import type { BalanceLine, BalancesView, Building, WorldState } from '../contracts';
import { methodOf } from '../state/zones';
import { goodOpen } from '../state/village';
import { tradePageView } from './tradePage';
import { passBarred, passClosed, winterMark } from '../systems/carrier/api';
import {
  balanceStock,
  familyCover,
  familyStock,
  familyUses,
  onOfferGoods,
  SHELF_GOODS,
} from '../systems/market/balances';

/** `balances.updated`: the five families and the carrier's purse. */
export function balancesView(
  state: WorldState,
  pre?: {
    stock?: readonly number[];
    uses?: readonly number[];
    made?: readonly string[];
    /** What the carrier's visit already found: the Trading Post (null for none), the Materials sites need. */
    visit?: { post: Building | null; sites: number };
  },
): BalancesView {
  // The carrier passes what it already worked out on its visit (its running stock and the uses).
  const stock = pre?.stock ?? balanceStock(state);
  const offered = onOfferGoods(state);
  const uses = pre?.uses ?? familyUses(state);
  const c = state.carrier;
  const today = c.bought.length - 1;
  const sum = (row: readonly number[] | undefined, goods: readonly number[]): number =>
    goods.reduce((t, g) => t + (row?.[g] ?? 0), 0);
  const made = new Set<string>(pre?.made ?? madeGoods(state));
  const bought = state.market.bought;
  // `supplies.drawn` rows are by good index, oldest first; the last row is last night.
  const drawnSum = (st: WorldState, goods: readonly number[], back: number): number => {
    const rows = st.supplies?.drawn ?? [];
    const row = rows[rows.length - back];
    return goods.reduce((t, g) => t + (row?.[g] ?? 0), 0);
  };
  const lines: BalanceLine[] = GOOD_FAMILIES.map((family, f) => {
    // A master's good is listed once some master makes it, it is in store or on offer, so the
    // book shows nobody a flavor the town has never had (SHELF_GOODS holds none until R3B adds them).
    // A good the valley cannot have before a later rank (the Town's tea and glass) waits for it too.
    const goods = SHELF_GOODS[f]!.filter((g) => {
      const def = content.goods[g]!;
      const seen = made.has(def.id) || (stock[g] ?? 0) > 0 || offered[g] === true;
      return (!isMasterGood(g) || seen) && (goodOpen(state, g) || seen);
    });
    const terms = c.families[f]!;
    const priceOf = (g: number): number => state.market.prices[g] ?? content.goods[g]!.basePrice;
    let weight = 0;
    let priced = 0;
    for (const g of goods) {
      const w = bought?.[g] ?? 0;
      weight += w;
      priced += w * priceOf(g);
    }
    if (weight === 0) {
      for (const g of goods) priced += priceOf(g);
      weight = goods.length;
    }
    return {
      family,
      stock: familyStock(stock, f),
      use: Math.ceil(uses[f]! / 100),
      cover: familyCover(state, f, stock, uses[f]),
      flavors: goods.map((g) => ({
        good: content.goods[g]!.id,
        onOffer: offered[g] === true,
        made: made.has(content.goods[g]!.id),
        stock: stock[g] ?? 0,
      })),
      price: weight > 0 ? Math.round(priced / weight) : 0,
      carriedIn: sum(c.bought[today], goods),
      carriedOut: sum(c.sold[today], goods),
      carriedInYesterday: sum(c.bought[today - 1], goods),
      carriedOutYesterday: sum(c.sold[today - 1], goods),
      rule: terms.rule,
      reserve: terms.reserve,
      sell: terms.sell,
      mark: winterMark(state, f),
      drawnByPlaces: {
        lastNight: drawnSum(state, SHELF_GOODS[f]!, 1),
        before: drawnSum(state, SHELF_GOODS[f]!, 2),
      },
      forPlaces: terms.places === true,
      history: (c.history ?? []).map((row) => row[f] ?? 0),
    };
  });
  return {
    lines,
    budget: c.budget,
    spentToday: c.spentToday,
    tab: c.tab,
    tabCap: TAB_PER_RESIDENT * PENNIES_PER_COIN * state.residents.length,
    passClosed: passClosed(state),
    ...(passBarred(state) && { passBarred: true as const }),
    plan: { ...state.seasonPlan },
    offers: c.offers.map((o) => ({ ...o })),
    // The trade page, the book's first tab.
    trade: tradePageView(state, stock, uses, made, pre?.visit),
  };
}

/** Goods some built building makes (a business's trade or a specialized building's method), by id. */
export function madeGoods(state: WorldState): string[] {
  const made = new Set<string>();
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !(b.trade || content.buildingById.get(b.def)?.methods)) continue;
    for (const [good] of methodOf(b)?.outputs ?? []) made.add(good);
  }
  return [...made];
}
