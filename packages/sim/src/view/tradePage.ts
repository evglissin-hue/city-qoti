// The trade page (docs/build/cycle-p12-one-valley.md, The trade page): the Balances book's
// first tab, the steward's view of what leaves the valley, what comes in and what stays. Derived on
// every read from saved state (the carrier's record and terms, `shipped`, `first`, the lean, the
// masters, the trade log, the evenings), so a seat that joins mid-season reads the same page. Views
// may use floats freely: nothing here feeds state.
//
// "The last visit" is the carrier's latest 10:00 call: today's after ten, yesterday's before. Its
// room out is the cart's load, the boat's when it called that day, and the buyer's cart's as it stood
// then (the town's standing before that visit's sales, and the evening before it).
import { content } from '@qoti/content';
import { CARRIER_HOUR, GOOD_FAMILIES, RANKS } from '../constants';
import type {
  Agreement,
  Building,
  BuyerView,
  EditionLine,
  MasterHintView,
  TradeContractView,
  TradeGoodView,
  TradeList,
  TradePageView,
  WorldState,
} from '../contracts';
import { placeState } from '../state/evenings';
import { isMasterGood } from '../state/masters';
import { reserveUnitsFor } from '../systems/carrier';
import { marksStand, passClosed } from '../systems/carrier/api';
import { buyerUnits, livelyByPost } from '../systems/carrier/buyer';
import { firstRefusal, keptReason } from '../systems/carrier/first';
import {
  ASKED_FOR,
  askedFor,
  BUYER_LIVELY_FOLK,
  BUYER_LIVELY_REACH,
  BUYER_LIVELY_UNITS,
  firstLimit,
  isLeanGood,
  KNOWN_FOR,
  knownFor,
  LEAN_FACTOR,
  MASTER_FACTOR,
} from '../systems/carrier/standing';
import { BOAT_UNITS, POST_CART_UNITS, POST_CARTS_MAX, termsFor, tradingPost } from '../systems/carrier/terms';
import { dayIndex, hourOf } from '../systems/economy/time';
import { listText } from '../systems/economy';
import { masterMakes } from '../systems/masters/api';
import { SHELF_GOODS } from '../systems/market/balances';
import { leanGoods } from '../state/lean';
import { owed, owing } from '../systems/agreements/api';
import { winterDay } from '../systems/agreements/time';
import { contractHolds, spareBook } from './agreements';

/** The day index of the carrier's last visit: today's from ten, yesterday's before. */
export function lastVisitDay(state: WorldState): number {
  const d = dayIndex(state.tick);
  return hourOf(state.tick) >= CARRIER_HOUR ? d : d - 1;
}

/**
 * Which evening (entries back from the end of a place's visitors) was the last closed one at the
 * last visit: the last entry from ten until the evening starts, the one before it after.
 */
function eveningBeforeVisit(state: WorldState): number {
  const h = hourOf(state.tick);
  return h >= CARRIER_HOUR && h < content.places.eveningHour ? 1 : 2;
}

/** Which entry is the last closed evening now (watched ground's reading). */
function lastClosedEvening(state: WorldState): number {
  const h = hourOf(state.tick);
  return h >= content.places.eveningHour && h < content.places.homeHour ? 2 : 1;
}

/** `shipped` as it stood before the last visit's sales. */
function shippedBeforeVisit(state: WorldState): number[] {
  const c = state.carrier;
  const row = c.sold[c.sold.length - 1];
  return c.shipped.map((n, g) => n - (row?.[g] ?? 0));
}

/** Units of Materials open sites and home upgrades still need (the carrier's siteTotal). */
export function siteTotal(state: WorldState): number {
  const mats = new Set<number>(SHELF_GOODS[2]!);
  let n = 0;
  for (const b of state.buildings) {
    const rt = b.rt;
    if (!rt) continue;
    for (const g of mats) n += (rt.construction?.needs[g] ?? 0) + (rt.upgrade?.[g] ?? 0);
  }
  return n;
}

/**
 * Units of each good over what its family keeps back from the cart now (twice the reserve, or the
 * winter mark; what places want tonight is not counted here), shared among the family's goods as the
 * cart sells them, the most held first; a master's good by its own keep too.
 */
function surplus(
  state: WorldState,
  stock: readonly number[],
  uses: readonly number[],
  sitesKnown?: number,
): number[] {
  const n = content.goods.length;
  const over = new Array<number>(n).fill(0);
  const c = state.carrier;
  const stands = marksStand(state);
  let sites = sitesKnown ?? -1;
  for (let f = 0; f < GOOD_FAMILIES.length; f++) {
    const t = c.families[f]!;
    if (!t.sell || t.rule === 'never') continue;
    if (f === 2 && sites < 0) sites = siteTotal(state);
    const reserve = (toward: boolean) => reserveUnitsFor(state, f, uses[f]!, Math.max(0, sites), toward);
    let keep = 2 * reserve(false);
    if (stands) keep = Math.max(keep, reserve(true));
    const goods = SHELF_GOODS[f]!;
    const left = goods.map((g) => stock[g] ?? 0);
    let spare = left.reduce((a, b) => a + b, 0) - keep;
    // The cart takes the flavor held most of, a unit at a time: level the tops down.
    while (spare > 0) {
      let k = -1;
      for (let i = 0; i < goods.length; i++) if (left[i]! > 0 && (k < 0 || left[i]! > left[k]!)) k = i;
      if (k < 0) break;
      const next = goods.reduce((m, _, i) => (i !== k && left[i]! < left[k]! ? Math.max(m, left[i]!) : m), 0);
      const take = Math.max(1, Math.min(spare, left[k]! - next));
      left[k]! -= take;
      over[goods[k]!]! += take;
      spare -= take;
    }
    // A master's good sells on its own surplus too (the carrier's step 5b).
    for (const g of goods) {
      if (!isMasterGood(g)) continue;
      const own =
        (stock[g] ?? 0) - Math.max(content.mastery.exportKeep ?? 8, 2 * (state.market.bought?.[g] ?? 0));
      const familySpare = goods.reduce((a, x) => a + (stock[x] ?? 0), 0) - reserve(false);
      over[g] = Math.max(over[g]!, Math.min(own, familySpare));
    }
  }
  return over.map((x) => Math.max(0, x));
}

/** Pennies the last visit's deals took and paid, by good (from the trade log). */
function visitPennies(state: WorldState): { sold: number[]; bought: number[] } {
  const n = content.goods.length;
  const sold = new Array<number>(n).fill(0);
  const bought = new Array<number>(n).fill(0);
  const day = lastVisitDay(state);
  // The log is in tick order, newest last: the visit's deals are at its end.
  const log = state.trade.log;
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i]!;
    const d = dayIndex(e.tick);
    if (d < day) break;
    if (d !== day) continue;
    if (e.qty < 0) sold[e.good] = (sold[e.good] ?? 0) + e.pennies;
    else bought[e.good] = (bought[e.good] ?? 0) - e.pennies;
  }
  return { sold, bought };
}

/** The good the master's trade makes before a master comes ("fish" for the master fisher). */
function masterFrom(of: string): string | null {
  const trade = content.tradeById.get(of);
  if (trade?.makes) return trade.makes;
  const def = content.buildingById.get(of);
  return def?.methods?.[0]?.outputs[0]?.[0] ?? null;
}

/** Masters' goods the valley leans to that no master in town makes yet. */
function masterHints(state: WorldState, leans: readonly number[]): MasterHintView[] {
  if (leans.length === 0) return [];
  const lean = new Set(leans);
  const out: MasterHintView[] = [];
  for (const m of content.masters) {
    if (m.good === undefined) continue;
    const g = content.goodIndex.get(m.good);
    if (g === undefined || !lean.has(g) || masterMakes(state, m.good)) continue;
    out.push({ good: m.good, title: m.title, from: masterFrom(m.of) });
  }
  return out;
}

const LIST_ORDER: Record<TradeList, number> = { sell: 0, buy: 1, keep: 2 };

/** The trade page. `stock` and `uses` are the Balances view's (units by good, use a day in hundredths). */
export function tradePageView(
  state: WorldState,
  stock: readonly number[],
  uses: readonly number[],
  made: ReadonlySet<string>,
  /** What the carrier's visit already found (the Trading Post, the Materials sites need); else looked up. */
  found?: { post: Building | null; sites: number },
): TradePageView {
  const c = state.carrier;
  const n = content.goods.length;
  const last = c.sold.length - 1;
  const soldRow = c.sold[last] ?? [];
  const boughtRow = c.bought[last] ?? [];
  const pennies = visitPennies(state);
  const known = knownFor(state);
  const post = found ? found.post : tradingPost(state);
  const terms = termsFor(state, !!post);
  // The last visit's room out: the cart's load (none while snow shut the pass), the boat's when it
  // called, the buyer's cart's as it stood that morning.
  const visit = lastVisitDay(state);
  const closed = passClosed(state) && hourOf(state.tick) >= CARRIER_HOUR;
  const cartRoom = closed ? 0 : terms.units;
  const boat = c.boatDay === visit;
  const before = known.length > 0 ? knownFor(state, shippedBeforeVisit(state)) : [];
  const buyerThen = closed ? 0 : buyerUnits(state, post, before, eveningBeforeVisit(state));
  let out = 0;
  for (const q of soldRow) out += q;
  const room = cartRoom + (boat ? BOAT_UNITS : 0) + buyerThen;
  // Nothing stayed behind for want of room while the cart went out with room to spare: what a
  // neighbor would not take, or the keep held back, is not the cart's doing. So what is over the
  // keep is worked out only when a row reads it (it is the page's dearest sum, and the carrier's
  // day builds this view).
  const full = out >= room;
  let overAll: number[] | null = null;
  const overOf = (g: number): number => {
    overAll ??= surplus(state, stock, uses, found?.sites);
    return overAll[g] ?? 0;
  };
  const lean = leanGoods(state);
  // The carrier's kept days, read only for a row that asks (most goods are in store or made here).
  const everIn = (rows: readonly (readonly number[])[], g: number): boolean => {
    for (const row of rows) if ((row[g] ?? 0) > 0) return true;
    return false;
  };
  const limit = firstLimit(state);
  // Contracts taken on, by good: units still owed (they load first, so the good is on the sell list).
  const taken = owing(state);
  const owedOf = new Array<number>(n).fill(0);
  for (const a of taken) owedOf[a.good]! += owed(a);

  const goods: TradeGoodView[] = [];
  for (let g = 0; g < n; g++) {
    const id = content.goods[g]!.id;
    const sold = soldRow[g] ?? 0;
    const bought = boughtRow[g] ?? 0;
    const shipped = c.shipped[g] ?? 0;
    const has = stock[g] ?? 0;
    const isMade = made.has(id);
    const at = c.first.indexOf(g);
    const present =
      owedOf[g]! > 0 ||
      has > 0 ||
      isMade ||
      sold > 0 ||
      bought > 0 ||
      shipped > 0 ||
      at >= 0 ||
      everIn(c.sold, g) ||
      everIn(c.bought, g);
    if (!present) continue;
    const kept = keptReason(state, g);
    let list: TradeList;
    if (sold > 0 || owedOf[g]! > 0) list = 'sell';
    else if (bought > 0 || (everIn(c.bought, g) && !everIn(c.sold, g) && has <= overOf(g))) list = 'buy';
    else if (kept !== null) list = 'keep';
    else list = 'sell';
    // Its standing, as standing.ts reads it (standingOf, standingFactor, askedFor), worked out once.
    const master = isMasterGood(g);
    const leaning = isLeanGood(state, g);
    const factor = (leaning ? LEAN_FACTOR : 1) * (master ? MASTER_FACTOR : 1);
    const standing = shipped > 0 ? shipped * factor : 0;
    const row: TradeGoodView = {
      good: id,
      list,
      sold,
      soldPennies: pennies.sold[g] ?? 0,
      bought,
      boughtPennies: pennies.bought[g] ?? 0,
      stock: has,
      over: list === 'sell' && full ? overOf(g) : 0,
      shipped,
      standing,
      factor,
      lean: leaning,
      master,
      asked: standing >= ASKED_FOR,
      known: known.includes(g),
      made: isMade,
      first: at,
      refusal: at >= 0 ? null : firstRefusal(state, g, kept, limit),
    };
    if (list === 'keep' && kept) row.kept = kept;
    if (owedOf[g]! > 0) row.contract = owedOf[g]!;
    goods.push(row);
  }
  // Ties stay in content order: the rows were pushed in it, and the sort is stable.
  goods.sort(
    (a, b) =>
      LIST_ORDER[a.list] - LIST_ORDER[b.list] ||
      Number(b.known) - Number(a.known) ||
      Number(b.asked) - Number(a.asked) ||
      (a.first < 0 ? n : a.first) - (b.first < 0 ? n : b.first) ||
      (b.list === 'buy' ? b.boughtPennies - a.boughtPennies : b.soldPennies - a.soldPennies) ||
      b.stock - a.stock,
  );

  let buyer: BuyerView | null = null;
  if (post && known.length > 0) {
    const place = livelyByPost(state, post, lastClosedEvening(state));
    const row = place ? placeState(state, place.id) : undefined;
    const folk = place?.folk ?? 0;
    const lively = folk >= BUYER_LIVELY_FOLK;
    buyer = {
      units: buyerUnits(state, post, known, lastClosedEvening(state)),
      livelyUnits: BUYER_LIVELY_UNITS,
      lively,
      place: row ? (row.custom ?? row.name) : null,
      folk,
      livelyFolk: BUYER_LIVELY_FOLK,
      reach: BUYER_LIVELY_REACH,
    };
  }
  return {
    goods,
    out,
    room,
    cartRoom,
    boat,
    post: !!post,
    nextCart: post && state.carts.length < POST_CARTS_MAX ? POST_CART_UNITS : 0,
    rank: state.charter.rank ?? RANKS[0],
    buyer,
    firstLimit: limit,
    askedAt: ASKED_FOR,
    knownAt: KNOWN_FOR,
    leanGoods: lean.map((g) => content.goods[g]!.id),
    masterHints: masterHints(state, lean),
    // Absent with no contract under way, so a valley without them reads exactly as before.
    ...(taken.length > 0 ? { contracts: contractRows(state, taken, stock, uses, found?.sites) } : {}),
  };
}

/** The trade page's orders: the contracts taken on with goods still to send, oldest first. */
function contractRows(
  state: WorldState,
  taken: readonly Agreement[],
  stock: readonly number[],
  uses: readonly number[],
  sitesKnown?: number,
): TradeContractView[] {
  const book = spareBook(state, { stock, uses, sites: sitesKnown });
  return taken.map((a) => ({
    id: a.id,
    neighborName: content.neighborById.get(a.neighbor)?.name ?? a.neighbor,
    good: content.goods[a.good]?.id ?? '',
    amount: a.amount,
    delivered: a.delivered,
    left: owed(a),
    price: a.price,
    fee: a.fee,
    deadline: a.deadline,
    holds: contractHolds(state, a, book)[0],
    winter: winterDay(a.deadline),
  }));
}

const lower = (g: number) => content.goods[g]!.name.toLowerCase();

/**
 * The edition's trade news for `day` (view/evening.ts pushes it): goods first asked for by name
 * at that day's visit, and the first day the town is known for something. Empty on other days.
 */
export function tradeEditionLines(state: WorldState, day: number): EditionLine[] {
  if (lastVisitDay(state) !== day) return [];
  const c = state.carrier;
  const row = c.sold[c.sold.length - 1];
  if (!row || !row.some((q) => q > 0)) return [];
  const before = shippedBeforeVisit(state);
  const lines: EditionLine[] = [];
  const asked: number[] = [];
  for (let g = 0; g < row.length; g++) {
    if ((row[g] ?? 0) > 0 && askedFor(state, g) && !askedFor(state, g, before)) asked.push(g);
  }
  if (asked.length > 0) {
    const names = listText(asked.map(lower));
    lines.push({
      text: `Word has got about: the neighbors ask for our ${names} by name now, and pay the full price for ${asked.length === 1 ? 'it' : 'them'}.`,
      seats: [],
      refs: [],
    });
  }
  const now = knownFor(state);
  if (now.length > 0 && knownFor(state, before).length === 0) {
    const names = listText(now.map(lower));
    const tail = tradingPost(state)
      ? "A buyer's cart will call at the Trading Post for it."
      : "A buyer's cart would call for it, given a Trading Post to call at.";
    lines.push({ text: `The valley is known for its ${names} now. ${tail}`, seats: [], refs: [] });
  }
  return lines;
}
