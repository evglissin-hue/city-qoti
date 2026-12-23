// The carrier (docs/spec/13-ledger.md, The carrier and trade): the peddler grown up, a cart at the
// valley gate at 10:00 every day the pass is open, and the boat from Millhaven every three days once
// a River Dock stands and while the river runs. It buys what a family is short of and sells what is
// over twice its reserve, within the family's rule, the day's budget and what it can carry, and
// books both as imports and exports (the money invariant: book() only).
//
// The visit, in order:
// 1. The record rolls a day (`bought`, `sold`, `spentToday`). While snow closes the pass the cart
//    does not come (the boat, held by the ice in winter, keeps its own rule).
// 2. Essentials, in the fixed order, for every family whose rule is not Never: Food the town would
//    go without today (under a day's eating, counting pantries), Fuel likewise on a winter day,
//    Materials an open site (or a home upgrade) waits for beyond stock (from coins in hand only),
//    and raw goods a maker is resting for (a baker with no grain), under the rule for the family of
//    what it makes. Essentials are always carried:
//    the day's budget does not cap them. The treasury pays while it can (within the County Bank's
//    credit line); past that, Food and Fuel for households and a maker's raw good still come on the
//    County tab, up to TAB_PER_RESIDENT coins a resident, and past the cap nothing comes and the
//    town goes short (a site's Materials never go on the tab: lean times stop building anyway).
// 3. The tab is paid down from what is left of the day's budget.
// 4. For families on Always, in the order Food, Fuel, Materials, Wares, Treats, within the day's
//    budget and the coins in hand (never the bank's credit): first a share of each flavor some tier in town still lacks (the cheapest not on offer),
//    in every family before any bulk, so variety never waits behind another family's reserve; then
//    each reserve, the cheapest unit by unit, up to days of the family's use (Materials: what open
//    sites need plus the reserve in units). From Autumn day 4 to the thaw it buys toward the season
//    plan's winter mark when that is more.
// 4b. For each family with `places` on and a rule other than Never, the carrier buys what places
//    want tonight (candles, firewood, cloth: `placesWant`) above the places' floor, within the day's
//    budget and coins in hand (never the tab); what it buys lands in the stores like any purchase, and
//    is noted for places (`supplies.carried`), so that night they may draw it though the family
//    stands under its reserve.
// 5. Selling, with a load of its own (the cart goes out as full as it came in), for families with
//    `sell` on and a rule other than Never:
//    what is over twice the reserve (from Summer day 4 to the thaw, never under the winter mark),
//    the flavor the stores hold most of first (places' want tonight is kept, bought in 4b). A
//    festival's put-by goods are out of the stores, so
//    they are never sold.
//
// docs/build/i4-wave-notes.md, Rulings 34 and 35: before anything else goes out, the cart loads the
// contracts taken on (systems/agreements), oldest first, from stock above each family's reserve and
// winter mark (not twice the reserve: the town promised them), the shops' shelves last (loads.ts), paid
// at the contract's price; and from Town rank the cart reaches Port Amberly like any neighbor (never the
// boat, which is Millhaven's).
//
// docs/build/cycle-p12-one-valley.md, The trade page: goods put first (`carrier.first`) sell
// before step 5 by the rules that would sell them later, so only the order changes when the room runs
// short; then 6. the buyer's cart (with a Trading Post, once the town is known for a good: standing.ts,
// buyer.ts) takes the known-for goods outside the cart's room, over the same keep. Every unit sold
// counts toward its good's standing (`carrier.shipped`).
//
// Every unit goes by the cheaper of the cart and the boat that day (the boat only to Millhaven),
// nudging that neighbor's price, and lands in the store nearest the gate (the dock for the boat)
// with room for its family. Goods are stowed once per good at the end of the visit.
import { content, type BuildingDef, type ProductionMethod } from '@qoti/content';
import {
  CARRIER_DAYS,
  CARRIER_HOUR,
  IMPACT_PER_UNIT,
  MAP_SIZE,
  PENNIES_PER_COIN,
  TAB_PER_RESIDENT,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  TIERS,
} from '../../constants';
import type { Building, DealOffer, NeighborState, System, TickCtx, WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { seasonAt } from '../../state/seasons';
import { isMasterGood } from '../../state/masters';
import { familyIndex, GOODS_BY_FAMILY } from '../../state/zones';
import { balancesView } from '../../view/balances';
import { dockView } from '../../view/seasons';
import { tradeView } from '../../view/village';
import { placesWant } from '../supplies/want';
import { book } from '../economy/api';
import { coinsText, listText } from '../economy';
import { emitMoney } from '../economy/emit';
import { dailyOffset, dayIndex } from '../economy/time';
import { overdraftLimit } from '../loans/credit';
import { isStorehouse, storageSpace, takes, tileDistance } from '../logistics/stores';
import { seasonTerm } from '../hand/api';
import { roadPercent } from '../hand/road';
import { familyUses, flavorsOnOffer, onOfferGoods, SHELF_GOODS, wantedVariety } from '../market/balances';
import { doorTile } from '../movement/api';
import { renownEffect } from '../renown/api';
import { calendar } from '../clock/calendar';
import { isFrozen } from '../seasons/api';
import { firewoodADay } from '../seasons/stores';
import { worksWants } from '../steam/api';
import { isOpen, owed, owing } from '../agreements/api';
import { agreementViews } from '../../view/agreements';
import { buyerUnits } from './buyer';
import { buysForPlaces, freeToLoad, isShelf, keptForPlaces, loadable } from './loads';
import { carryForPlaces, placesFloor } from './places';
import { knownFor } from './standing';
import { buyingTowardMarks, marksStand, PASS_EVENT, passClosed, winterMark } from './api';
import {
  activeDeal,
  type CarrierTerms,
  BOAT_BUY_PERCENT,
  BOAT_DAYS,
  BOAT_NEIGHBOR,
  BOAT_SELL_PERCENT,
  BOAT_UNITS,
  termsFor,
  cartPercent,
  logTrade,
  neighborTrades,
  nudge,
} from './terms';

/** Family indexes, in GOOD_FAMILIES order. */
const FOOD = 0;
const FUEL = 1;
const MATERIALS = 2;
/** The fixed buying order of reserves (docs/spec/13-ledger.md): Food, Fuel, Materials, Wares, Treats. */
const ORDER = [0, 1, 2, 3, 4] as const;
/** Cycles of a maker's raw good the carrier brings when it is resting for want of it (a day's work). */
export const MAKER_CYCLES = 4;
/** Hours the boat stays moored at the dock after it calls (for the dock view). */
export const BOAT_MOORED_HOURS = 4;
/**
 * A lacking flavor's share: a day of the family's use split among the flavors wanted, at least
 * LACKING_MIN units (so a shelf shows it for a day or two) and at most a LACKING_LOAD-th of the day's load.
 */
export const LACKING_MIN = 2;
export const LACKING_LOAD = 4;

/**
 * How a purchase is paid: within the budget; an essential outside it; or outside it and on the tab if
 * need be. 'budget' and 'essential' (a site's Materials) are paid from coins in hand only; the
 * County Bank's credit and the tab are kept for households' Food and Fuel and a maker's raw good.
 */
type Pay = 'budget' | 'essential' | 'tab';

interface Store {
  b: Building;
  def: BuildingDef;
  space: number;
  /** Families it takes, by family index. */
  takes: boolean[];
  /** Its door tile. */
  door: number;
}

/**
 * A neighbor's standing for a good today, worked out once a visit: the regional price before drift
 * and impact (base x factor x season, exact integers as regionalPrice has them) and the percents the
 * cart and the boat trade at (0 when the boat does not reach it).
 */
interface Quote {
  n: NeighborState;
  k: number;
  cart: number;
  boat: number;
}

interface Vehicle {
  boat: boolean;
  room: number;
  /** Stores by distance from where it unloads (the gate, the dock), nearest first. */
  stores: Store[];
  /** What to stow at the end: [index into `stores`, good, units]. */
  stow: [store: number, good: number, qty: number][];
  traded: boolean;
  /** By family: the store roomFor last found (still checked for room), -1 when none or not yet. */
  room4: number[];
}

interface Day {
  /** Today's cart terms and each family's use a day in hundredths, worked out once a visit. */
  terms: CarrierTerms;
  use: number[];
  /** By good: the neighbors that sell it to the carrier, and those that buy it from it. */
  sellers: Quote[][];
  buyers: Quote[][];
  /** Renown's `trade` effect, percent. */
  renown: number;
  cart: Vehicle;
  boat: Vehicle | null;
  stores: Store[];
  /** Makers with an output buffer (the carrier collects surplus at the door, never a shelf). */
  makers: Building[];
  deal: DealOffer | null;
  /** Pennies paid from the treasury today (imports), booked to the tab, and paid off the tab. */
  spent: number;
  onTab: number;
  repaid: number;
  earned: number;
  bought: number[];
  sold: number[];
  /** Units by good the boat brought and took, for its record in the dock view. */
  boatBought: number[];
  boatSold: number[];
  /** Units by good the buyer's cart took, and the pennies it left. */
  buyerSold: number[];
  buyerEarned: number;
  /** Units by good sent on contracts, and the pennies they left. */
  agreementSold: number[];
  agreementEarned: number;
  /** Running stock by good: stores, shelves and output buffers, plus what it bought today. */
  town: number[];
  /** Food and Fuel in the pantries, by good. */
  pantry: number[];
  /** The day's deals for the trade log: units and pennies by neighbor and good (cell = neighbor x goods + good). */
  neighborIndex: Map<NeighborState, number>;
  dealQty: number[];
  dealPennies: number[];
  dealCells: number[];
  /** Essentials it could not bring for want of money or tab. */
  shortOfCredit: boolean;
  /** Bumped when a store fills or a vehicle runs out of room. */
  changes: number;
  /** What the season's undertakings make of what the road pays, percent by good; null with none that do. */
  road: number[] | null;
  /** The scratch offers buyOffer and sellOffer fill. */
  buyScratch: Offer;
  sellScratch: Offer;
  /** The price of the next unit of the good `buy` last bought, or Infinity. */
  next: number;
  /** The County Bank's credit line and the tab's cap today, pennies. */
  overdraft: number;
  tabCap: number;
}

/** The County tab's cap, pennies: TAB_PER_RESIDENT coins a resident. */
export function tabCap(state: WorldState): number {
  return TAB_PER_RESIDENT * PENNIES_PER_COIN * state.residents.length;
}

/** A family's units in the day's running stock (shelf goods only, pantries for Food and Fuel). */
function have(day: Day, family: number): number {
  let n = 0;
  for (const g of SHELF_GOODS[family]!) n += (day.town[g] ?? 0) + (day.pantry[g] ?? 0);
  return n;
}

function addDeal(day: Day, n: NeighborState, good: number, qty: number, pennies: number): void {
  // A flat tally by neighbor and good: a unit at a time, so no list is searched.
  const i = day.neighborIndex.get(n)! * content.goods.length + good;
  if (day.dealQty[i] === 0 && day.dealPennies[i] === 0 && !day.dealCells.includes(i)) day.dealCells.push(i);
  day.dealQty[i]! += qty;
  day.dealPennies[i]! += pennies;
}

/** The nearest store in a vehicle's list with room for a good's family, or -1 (cached by family). */
function roomFor(v: Vehicle, good: number): number {
  const f = GOOD_FAMILY[good]!;
  const cached = v.room4[f]!;
  if (cached >= 0 && v.stores[cached]!.space > 0) return cached;
  for (let i = 0; i < v.stores.length; i++) {
    const s = v.stores[i]!;
    if (s.space > 0 && s.takes[f]) return (v.room4[f] = i);
  }
  return (v.room4[f] = -1);
}

/** Family index by good index, and a good of each family (for `takes`). */
const GOOD_FAMILY: readonly number[] = content.goods.map((g) => familyIndex(g.family));

/** The regional price of a quote now (regionalPrice's formula, with today's drift and impact). */
function regional(q: Quote, good: number): number {
  return Math.max(1, Math.round((q.k * (q.n.drift[good] ?? 1000) * (q.n.impact[good] ?? 1000)) / 1e10));
}

/** What the carrier pays at a percent (carrierBuyPrice's formula). */
function paid(day: Day, q: Quote, good: number, pct: number): number {
  return Math.max(1, Math.round((regional(q, good) * pct * (100 - day.renown)) / 10000));
}

/** What the carrier is paid at a percent (carrierSellPrice's formula). */
function taken(day: Day, q: Quote, good: number, pct: number): number {
  const pennies = Math.round((regional(q, good) * pct * (100 + day.renown)) / 10000);
  return day.road ? Math.round((pennies * day.road[good]!) / 100) : pennies;
}

/** A neighbor's standing terms for one good (content is fixed, so worked out once). */
interface Standing {
  g: number;
  sells: number | undefined;
  buys: number | undefined;
  base: number;
  seasonal: [season: number, pct: number][];
}

const STANDING = new Map<string, Standing[]>();

/** The goods a neighbor trades, in goods order, with what it sells and buys them at. */
function standingOf(id: string): Standing[] {
  let list = STANDING.get(id);
  if (!list) {
    list = [];
    const def = content.neighborById.get(id);
    if (def) {
      for (let g = 0; g < content.goods.length; g++) {
        const gid = content.goods[g]!.id;
        const sells = def.sells.find(([x]) => x === gid)?.[1];
        const buys = def.buys.find(([x]) => x === gid)?.[1];
        if ((sells ?? buys) === undefined) continue;
        list.push({
          g,
          sells,
          buys,
          base: content.goods[g]!.basePrice * (sells ?? buys)!,
          seasonal: (def.seasonal ?? []).filter(([x]) => x === gid).map(([, s, pct]) => [s, pct]),
        });
      }
    }
    STANDING.set(id, list);
  }
  return list;
}

/** Every neighbor's quotes for every good today, sellers and buyers, in neighbor order. */
function quotes(state: WorldState, terms: CarrierTerms, deal: DealOffer | null): [Quote[][], Quote[][]] {
  const n = content.goods.length;
  const sellers: Quote[][] = Array.from({ length: n }, () => []);
  const buyers: Quote[][] = Array.from({ length: n }, () => []);
  const season = calendar(state.tick).season;
  for (const ns of state.trade.neighbors) {
    if (!neighborTrades(state, ns.id)) continue;
    if (!content.neighborById.get(ns.id)) continue;
    for (const { g, sells, buys, base, seasonal: seasons } of standingOf(ns.id)) {
      let seasonal = 100;
      for (const [s, pct] of seasons) if (s === season) seasonal = pct;
      const k = base * seasonal;
      const boat = ns.id === BOAT_NEIGHBOR;
      if (sells !== undefined) {
        const cart = cartPercent(state, ns.id, g, false, terms, deal);
        sellers[g]!.push({ n: ns, k, cart, boat: boat ? Math.min(BOAT_BUY_PERCENT, cart) : 0 });
      }
      if (buys !== undefined) {
        const cart = cartPercent(state, ns.id, g, true, terms, deal);
        buyers[g]!.push({ n: ns, k, cart, boat: boat ? Math.max(BOAT_SELL_PERCENT, cart) : 0 });
      }
    }
  }
  return [sellers, buyers];
}

interface Offer {
  v: Vehicle;
  n: NeighborState;
  price: number;
}

/** The cheapest way to bring a unit of a good today: a vehicle with room, and a store with room. */
function buyOffer(day: Day, good: number): Offer | null {
  // One scratch offer a visit (callers read it before asking again), so a busy cart allocates nothing.
  const best = day.buyScratch;
  best.price = Infinity;
  const cart = day.cart.room > 0 && roomFor(day.cart, good) >= 0;
  const boat = day.boat && day.boat.room > 0 && roomFor(day.boat, good) >= 0 ? day.boat : null;
  if (!cart && !boat) return null;
  for (const q of day.sellers[good]!) {
    if (cart) {
      const p = paid(day, q, good, q.cart);
      if (p < best.price) set(best, day.cart, q.n, p);
    }
    if (boat && q.boat > 0) {
      const p = paid(day, q, good, q.boat);
      if (p <= best.price) set(best, boat, q.n, p);
    }
  }
  return best.price === Infinity ? null : best;
}

function set(o: Offer, v: Vehicle, n: NeighborState, price: number): void {
  o.v = v;
  o.n = n;
  o.price = price;
}

/** The best paying way to take a unit of a good away today, or null. */
function sellOffer(day: Day, good: number): Offer | null {
  const best = day.sellScratch;
  best.price = -1;
  const cart = day.cart.room > 0;
  const boat = day.boat && day.boat.room > 0 ? day.boat : null;
  if (!cart && !boat) return null;
  for (const q of day.buyers[good]!) {
    if (cart) {
      const p = taken(day, q, good, q.cart);
      if (p > best.price) set(best, day.cart, q.n, p);
    }
    if (boat && q.boat > 0) {
      const p = taken(day, q, good, q.boat);
      if (p >= best.price) set(best, boat, q.n, p);
    }
  }
  return best.price < 0 ? null : best;
}

/**
 * Pays for a unit: within the budget when `pay` is 'budget', from the treasury within the credit
 * line, and for a household's Food or Fuel on the County tab when the treasury cannot. False when
 * it cannot be paid.
 */
function settle(state: WorldState, day: Day, price: number, pay: Pay): boolean {
  const c = state.carrier;
  if (pay === 'budget' && c.spentToday + day.spent + day.repaid + price > c.budget) return false;
  // The budget and a site's Materials are bought with coins in hand only; the County Bank's
  // credit is kept for households and makers (a young Village borrowed forty coins a day for Treats
  // and ninety for its grown sites' timber while its whole tax take was fifteen).
  const floor = pay === 'tab' ? -day.overdraft : 0;
  if (state.economy.treasury - day.spent - day.repaid - price >= floor) {
    day.spent += price;
    return true;
  }
  if (pay !== 'tab') return false;
  if (c.tab + day.onTab + price > day.tabCap) {
    day.shortOfCredit = true;
    return false;
  }
  day.onTab += price;
  return true;
}

/** Buys up to `n` units of a good. Returns the units bought. */
function buy(state: WorldState, day: Day, good: number, n: number, pay: Pay): number {
  // The cart comes up empty in a season that undertook to buy nothing in.
  if (seasonTerm(state, 'empty-cart')) return 0;
  let got = 0;
  let o = buyOffer(day, good);
  while (got < n) {
    if (!o || !settle(state, day, o.price, pay)) break;
    const si = roomFor(o.v, good);
    // A store or a vehicle running out changes what every other good can come by.
    if (--o.v.stores[si]!.space === 0) day.changes++;
    const last = o.v.stow[o.v.stow.length - 1];
    if (last && last[0] === si && last[1] === good) last[2]++;
    else o.v.stow.push([si, good, 1]);
    if (--o.v.room === 0) day.changes++;
    o.v.traded = true;
    day.bought[good]! += 1;
    day.town[good]! += 1;
    if (o.v.boat) day.boatBought[good]! += 1;
    addDeal(day, o.n, good, 1, -o.price);
    nudge(o.n, good, IMPACT_PER_UNIT);
    got++;
    // The next unit's offer, which buyCheapest reads too (`day.next`).
    o = buyOffer(day, good);
  }
  day.next = o ? o.price : Infinity;
  return got;
}

/** The cheapest good of a list it can bring today, or -1. */
function cheapest(day: Day, goods: readonly number[]): number {
  let best = -1;
  let bestPrice = Infinity;
  for (const g of goods) {
    const p = buyOffer(day, g)?.price;
    if (p !== undefined && p < bestPrice) {
      bestPrice = p;
      best = g;
    }
  }
  return best;
}

/**
 * Buys `want` units of a family's goods, the cheapest unit by unit. Returns the units bought. Each
 * unit moves only its own good's price, so only that offer is worked out again, unless a store or a
 * vehicle ran out (`day.changes`).
 */
function buyCheapest(state: WorldState, day: Day, goods: readonly number[], want: number, pay: Pay): number {
  let got = 0;
  let seen = day.changes;
  const prices = goods.map((g) => buyOffer(day, g)?.price ?? Infinity);
  while (got < want) {
    let i = -1;
    for (let k = 0; k < goods.length; k++) if (prices[k]! < (i < 0 ? Infinity : prices[i]!)) i = k;
    if (i < 0 || buy(state, day, goods[i]!, 1, pay) === 0) break;
    got++;
    if (day.changes !== seen) {
      seen = day.changes;
      for (let k = 0; k < goods.length; k++) prices[k] = buyOffer(day, goods[k]!)?.price ?? Infinity;
    } else prices[i] = day.next;
  }
  return got;
}

/** Units a day the town uses of a family, rounded up. */
function dayUse(day: Day, family: number): number {
  return Math.ceil(day.use[family]! / 100);
}

/** The family's reserve in units: days of use (or the winter mark, with `toward`), or Materials' units. */
function reserveUnits(
  state: WorldState,
  day: Day,
  family: number,
  siteTotal: number,
  toward: boolean,
): number {
  return reserveUnitsFor(state, family, day.use[family]!, siteTotal, toward);
}

/**
 * reserveUnits for a family whose use a day (in hundredths) the caller has: the trade page's view
 * reads the reserve as the visit does.
 */
export function reserveUnitsFor(
  state: WorldState,
  family: number,
  useHundredths: number,
  siteTotal: number,
  toward: boolean,
): number {
  const terms = state.carrier.families[family]!;
  if (family === MATERIALS) return siteTotal + terms.reserve;
  let days = terms.reserve;
  const mark = toward ? winterMark(state, family) : null;
  if (mark !== null && mark > days) days = mark;
  return Math.ceil((days * useHundredths) / 100);
}

/** Stores by distance from a tile, nearest first (ties in buildings order, as stowNearest has them). */
function storesFrom(stores: readonly Store[], tile: number): Store[] {
  const keyed = stores.map((s, i) => ({ s, i, d: tileDistance(tile, s.door) }));
  keyed.sort((a, b) => a.d - b.d || a.i - b.i);
  return keyed.map((k) => k.s);
}

/** Rolls the carrier's record a day on: the oldest day drops, today starts at zero. */
function rollDay(state: WorldState): void {
  const c = state.carrier;
  const n = content.goods.length;
  c.bought.push(new Array<number>(n).fill(0));
  c.sold.push(new Array<number>(n).fill(0));
  while (c.bought.length > CARRIER_DAYS) c.bought.shift();
  while (c.sold.length > CARRIER_DAYS) c.sold.shift();
  c.spentToday = 0;
}

/** The goods text of a notice: "12 grain and 4 timber". */
function goodsText(units: readonly number[]): string {
  const parts: string[] = [];
  for (let g = 0; g < units.length; g++) {
    if (units[g]) parts.push(`${units[g]} ${content.goods[g]!.name.toLowerCase()}`);
  }
  return listText(parts);
}

/** The dock, when the boat calls today: a River Dock stands, the river runs, three days since its last call. */
function boatDue(state: WorldState, dock: Building | null): Building | null {
  if (!dock || isFrozen(state)) return null;
  const last = state.carrier.boatDay;
  if (last !== undefined && dayIndex(state.tick) - last < BOAT_DAYS) return null;
  return dock;
}

/**
 * Adds a maker's want to `want` when it is resting for its raw good (a maker with hands whose input
 * buffer, with what porters are bringing, cannot run a cycle): MAKER_CYCLES cycles' worth, under the
 * rule for the family of what it makes.
 */
function makerWant(state: WorldState, b: Building, want: number[]): void {
  const rt = b.rt;
  if (b.stage !== 'built' || !rt || rt.paused || rt.workers.length === 0) return;
  addMakerWant(state, rt, methodInfo(b), want);
}

/** makerWant for a runtime whose method info the caller already has. */
function addMakerWant(
  state: WorldState,
  rt: NonNullable<Building['rt']>,
  info: MethodInfo | null,
  want: number[],
): void {
  if (!info || info.inputs.length === 0 || info.family < 0) return;
  if (state.carrier.families[info.family]!.rule === 'never') return;
  for (const [g, qty] of info.inputs) {
    const held = (rt.input[g] ?? 0) + (rt.reservedIn[g] ?? 0);
    if (held < qty) want[g]! += MAKER_CYCLES * qty - held;
  }
}

/**
 * What the visit needs of a method, worked out once per trade or def: its outputs by good index
 * (and id), and, for a craft, its raw inputs and the family of what it makes (whose rule counts).
 */
interface MethodInfo {
  outputs: number[];
  /** What may stand at its door: its outputs, and its master's own good. */
  door: number[];
  ids: string[];
  inputs: [good: number, qty: number][];
  family: number;
}

function infoOf(m: ProductionMethod | null | undefined, of: string): MethodInfo | null {
  if (!m) return null;
  const outputs = m.outputs.flatMap(([id]) => content.goodIndex.get(id) ?? []);
  const masters = content.masters.flatMap((x) =>
    x.of === of && x.good ? (content.goodIndex.get(x.good) ?? []) : [],
  );
  const craft = m.kind === 'craft';
  return {
    outputs,
    door: [...outputs, ...masters.filter((g) => !outputs.includes(g))],
    ids: m.outputs.map(([id]) => id),
    inputs: craft
      ? m.inputs.flatMap(([id, q]): [number, number][] => {
          const g = content.goodIndex.get(id);
          return g === undefined ? [] : [[g, q]];
        })
      : [],
    family: outputs.length > 0 ? GOOD_FAMILY[outputs[0]!]! : -1,
  };
}

const TRADE_METHODS: ReadonlyMap<string, MethodInfo | null> = new Map(
  content.trades.map((t) => [t.id, infoOf(t.method, t.id)]),
);
const DEF_METHODS: ReadonlyMap<string, MethodInfo | null> = new Map(
  content.buildings.map((d) => [d.id, infoOf(d.methods?.[0], d.id)]),
);

/** A building's method info: its trade's for a business, else its def's (as methodOf has it). */
function methodInfo(b: Pick<Building, 'def' | 'trade'>): MethodInfo | null {
  return (b.trade ? TRADE_METHODS.get(b.trade) : DEF_METHODS.get(b.def)) ?? null;
}

/** Units of each raw good makers are resting for want of (makerWant), by good. */
export function makersShort(state: WorldState): number[] {
  const want = new Array<number>(content.goods.length).fill(0);
  for (const b of state.buildings) makerWant(state, b, want);
  return want;
}

/** What the scan needs of each def, worked out once: holds goods, a store, the families it takes. */
const DEF_INFO: ReadonlyMap<
  string,
  {
    def: BuildingDef;
    storage: boolean;
    methods: boolean;
    storehouse: boolean;
    takes: boolean[];
    /** The def's own method info (a business's comes from its trade). */
    method: MethodInfo | null;
    dock: boolean;
  }
> = new Map(
  content.buildings.map((def) => [
    def.id,
    {
      def,
      method: DEF_METHODS.get(def.id) ?? null,
      dock: def.id === 'river-dock',
      storage: !!def.storage,
      methods: !!def.methods?.length,
      storehouse: isStorehouse(def),
      takes: GOODS_BY_FAMILY.map((goods) => takes(def, goods[0]!)),
    },
  ]),
);

/** What the visit reads off the buildings, in one pass (a City has a thousand of them). */
interface Scan {
  /** Stock by good in stores, shelves and output buffers (townStock). */
  town: number[];
  /** Units open sites still need, by good, and of Materials in all. */
  needs: number[];
  siteTotal: number;
  stores: Store[];
  makers: number[];
  /** Built makers (not stores, stalls or shops), whose output buffers the carrier may sell from. */
  outputs: Building[];
  /** By good index: some built building makes it (the Balances view's `made`). */
  made: boolean[];
  /** The Trading Post (the first by id), and the River Dock. */
  post: Building | null;
  dock: Building | null;
}

function scan(state: WorldState): Scan {
  const n = content.goods.length;
  const out: Scan = {
    town: new Array<number>(n).fill(0),
    needs: new Array<number>(n).fill(0),
    siteTotal: 0,
    stores: [],
    makers: new Array<number>(n).fill(0),
    outputs: [],
    made: new Array<boolean>(n).fill(false),
    post: null,
    dock: null,
  };
  const bs = state.buildings;
  for (let i = 0; i < bs.length; i++) {
    const b = bs[i]!;
    const rt = b.rt;
    if (!rt) continue;
    const c = rt.construction;
    if (c) for (let g = 0; g < n; g++) out.needs[g]! += c.needs[g] ?? 0;
    // A home upgrading for its household's next tier waits on its materials as a site does
    // (a Craftsfolk home's brick before any Brickworks): the carrier brings them too, or the
    // porters hand the next site's brick to the upgrades and both wait.
    const u = rt.upgrade;
    if (u) for (let g = 0; g < n; g++) out.needs[g]! += u[g] ?? 0;
    if (b.stage !== 'built') continue;
    const info = DEF_INFO.get(b.def);
    // Goods lie in a store's shelves, or in a maker's output buffer (only ever what it makes); a
    // cottage's arrays stay empty. The visit runs once a day, so this loop stays cheap by reading
    // only what can hold something.
    if (info?.storage) {
      const st = rt.store;
      const op = rt.output;
      for (let g = 0; g < n; g++) out.town[g]! += (st[g] ?? 0) + (op[g] ?? 0);
    }
    const mi = b.trade ? (TRADE_METHODS.get(b.trade) ?? null) : info ? info.method : methodInfo(b);
    if (mi) {
      for (let k = 0; k < mi.outputs.length; k++) out.made[mi.outputs[k]!] = true;
      if (!info?.storage) {
        for (let k = 0; k < mi.door.length; k++) out.town[mi.door[k]!]! += rt.output[mi.door[k]!] ?? 0;
        out.outputs.push(b);
      }
    }
    if (info?.storehouse) {
      const def = info.def;
      out.stores.push({ b, def, space: storageSpace(b, rt), takes: info.takes, door: doorTile(b, def) });
      if (!out.post && def.tags?.includes('trading-post')) out.post = b;
    }
    if (!out.dock && (info ? info.dock : b.def === 'river-dock')) out.dock = b;
    if (mi && mi.inputs.length > 0 && !rt.paused && rt.workers.length > 0)
      addMakerWant(state, rt, mi, out.makers);
  }
  for (const g of GOODS_BY_FAMILY[MATERIALS]!) out.siteTotal += out.needs[g] ?? 0;
  return out;
}

/** The 10:00 visit. */
export function carrierDay(state: WorldState, ctx: TickCtx): void {
  rollDay(state);
  const c = state.carrier;
  const n = content.goods.length;
  const today = dayIndex(state.tick);
  const closed = passClosed(state);
  const seen = scan(state);
  const terms = termsFor(state, !!seen.post);
  const [gx, gz] = state.meta.valleyGate;
  const gate = Math.min(MAP_SIZE - 1, gz) * MAP_SIZE + Math.min(MAP_SIZE - 1, gx);

  const stores = seen.stores;
  const dock = boatDue(state, seen.dock);
  // Food and Fuel in the pantries, counted on familyUses' pass over the households.
  const pantry = new Array<number>(n).fill(0);
  const counts = TIERS.map(() => 0);
  const uses = familyUses(state, seen.siteTotal, pantry, counts);
  const deal = activeDeal(state);
  const [sellers, buyers] = quotes(state, terms, deal);
  const cartVehicle: Vehicle = {
    boat: false,
    room: closed ? 0 : terms.units,
    stores: storesFrom(stores, gate),
    stow: [],
    traded: false,
    room4: [-1, -1, -1, -1, -1],
  };
  const day: Day = {
    terms,
    use: uses,
    sellers,
    buyers,
    renown: renownEffect(state, 'trade'),
    cart: cartVehicle,
    boat: dock
      ? {
          boat: true,
          room: BOAT_UNITS,
          stores: storesFrom(stores, doorTile(dock)),
          stow: [],
          traded: false,
          room4: [-1, -1, -1, -1, -1],
        }
      : null,
    stores,
    makers: seen.outputs,
    deal,
    spent: 0,
    onTab: 0,
    repaid: 0,
    earned: 0,
    bought: new Array<number>(n).fill(0),
    sold: new Array<number>(n).fill(0),
    boatBought: new Array<number>(n).fill(0),
    boatSold: new Array<number>(n).fill(0),
    buyerSold: new Array<number>(n).fill(0),
    buyerEarned: 0,
    agreementSold: new Array<number>(n).fill(0),
    agreementEarned: 0,
    town: seen.town,
    pantry,
    neighborIndex: new Map(state.trade.neighbors.map((x, i) => [x, i])),
    dealQty: new Array<number>(state.trade.neighbors.length * n).fill(0),
    dealPennies: new Array<number>(state.trade.neighbors.length * n).fill(0),
    dealCells: [],
    shortOfCredit: false,
    changes: 0,
    road: roadPercent(state),
    buyScratch: { v: cartVehicle, n: state.trade.neighbors[0]!, price: 0 },
    sellScratch: { v: cartVehicle, n: state.trade.neighbors[0]!, price: 0 },
    next: Infinity,
    overdraft: overdraftLimit(state),
    tabCap: tabCap(state),
  };
  if (dock) c.boatDay = today;
  const families = c.families;
  const needs = seen.needs;
  const siteTotal = seen.siteTotal;

  // 2. Essentials, in the fixed order: Food, Fuel, the works' coal, Materials a site waits for, raw
  // goods for makers.
  if (families[FOOD]!.rule !== 'never') {
    const want = dayUse(day, FOOD) - have(day, FOOD);
    if (want > 0) buyCheapest(state, day, SHELF_GOODS[FOOD]!, want, 'tab');
  }
  if (families[FUEL]!.rule !== 'never' && seasonAt(state.tick).season === 3) {
    const want = firewoodADay(state) - have(day, FUEL);
    if (want > 0) buyCheapest(state, day, SHELF_GOODS[FUEL]!, want, 'tab');
  }
  // The works' fuel (a steam mill's coal), from coins in hand: a mill never runs on the tab. A few
  // units, ahead of a site's Materials: a growing town's cart is full of those every day, and an
  // engine without coal rests and its mill loses its room (the sites' Materials come tomorrow).
  for (const [g, units] of worksWants(state)) {
    const want = units - (day.town[g] ?? 0);
    if (want > 0) buy(state, day, g, want, 'essential');
  }
  if (families[MATERIALS]!.rule !== 'never') {
    for (const g of GOODS_BY_FAMILY[MATERIALS]!) {
      const want = (needs[g] ?? 0) - (day.town[g] ?? 0);
      if (want > 0) buy(state, day, g, want, 'essential');
    }
  }
  // A maker's raw good comes on the tab too when the treasury cannot pay: nothing stalls (rule 3).
  const makers = seen.makers;
  for (let g = 0; g < n; g++) {
    const want = makers[g]! - (day.town[g] ?? 0);
    if (want > 0) buy(state, day, g, want, 'tab');
  }

  // 3. The tab is paid down from what is left of the day's budget.
  if (c.tab > 0) {
    const left = Math.max(0, c.budget - day.spent);
    const cash = Math.max(0, state.economy.treasury - day.spent);
    day.repaid = Math.min(c.tab, left, cash);
  }

  // 4. For families on Always, in the fixed order and within the budget: first a share of each
  // flavor some tier in town still lacks (the cheapest not on offer, even when the reserve is met),
  // so variety never waits behind another family's bulk; then the reserve, the cheapest unit by unit.
  const toward = buyingTowardMarks(state);
  const offered = onOfferGoods(state);
  for (const f of ORDER) {
    if (families[f]!.rule !== 'always') continue;
    const wanted = wantedVariety(state, f, counts);
    let lacking = wanted - flavorsOnOffer(state, f, offered);
    if (lacking <= 0) continue;
    const share = Math.max(
      LACKING_MIN,
      Math.min(Math.ceil(dayUse(day, f) / Math.max(1, wanted)), Math.ceil(terms.units / LACKING_LOAD)),
    );
    const tried: number[] = [];
    while (lacking > 0) {
      const fresh = SHELF_GOODS[f]!.filter(
        (g) => !offered[g] && !tried.includes(g) && (day.town[g] ?? 0) === 0,
      );
      const g = cheapest(day, fresh);
      if (g < 0) break;
      tried.push(g);
      if (buy(state, day, g, share, 'budget') > 0) lacking--;
    }
  }
  for (const f of ORDER) {
    if (families[f]!.rule !== 'always') continue;
    const want = reserveUnits(state, day, f, siteTotal, toward) - have(day, f);
    if (want > 0) buyCheapest(state, day, SHELF_GOODS[f]!, want, 'budget');
  }

  // 4b. Places: buys what places want tonight above their floor, within the budget and coins in hand.
  let forPlaces = new Array<number>(families.length).fill(0);
  if (ORDER.some((f) => buysForPlaces(state, f))) {
    const want = placesWant(state);
    forPlaces = keptForPlaces(state, want);
    for (const f of ORDER) {
      if (!buysForPlaces(state, f)) continue;
      let surplus = have(day, f) - placesFloor(state, f);
      for (const g of SHELF_GOODS[f]!) {
        const w = want[g] ?? 0;
        if (w <= 0) continue;
        const can = Math.max(0, Math.min(surplus, day.town[g] ?? 0));
        const short = w - can;
        if (short > 0) {
          const got = buy(state, day, g, short, 'budget');
          // Bought for places, so places may draw it tonight though the family stands under its floor.
          carryForPlaces(state, g, got);
          surplus += got;
        }
        surplus -= w;
      }
    }
  }

  // 5. Selling: what is over twice the reserve, never under a mark. The cart (and the boat)
  // carries its load each way, coming in full and going out full, so a day's buying never leaves the
  // town nothing to sell (a Village that bought its load every morning sold nothing for weeks).
  day.cart.room = closed ? 0 : terms.units;
  if (day.boat) day.boat.room = BOAT_UNITS;
  const stands = marksStand(state);
  const sell: SellCtx = { siteTotal, stands, forPlaces, exportKeep: content.mastery.exportKeep ?? 8 };
  // Contracts go first on the cart's room out (the agreements system judges them at 23:54).
  if (day.cart.room > 0 && state.agreements.list.length > 0) sendAgreements(state, day, sell);
  // Goods put first go before the rest, each by the rule it would sell by later (its family's
  // surplus, and a master's good's own), so only the order changes when the room out runs short.
  // With none put first the visit is exactly as before.
  for (const g of c.first) sellFirst(state, day, g, sell);
  for (let f = 0; f < families.length; f++) {
    const t = families[f]!;
    if (!t.sell || t.rule === 'never') continue;
    sellFamily(day, f, SHELF_GOODS[f]!, familyKeep(state, day, f, sell));
  }

  // 5b. A master's good is the town's own, so it sells on its own surplus, not behind its
  // family's twice-the-reserve gate: what is over the larger of `exportKeep` and twice what households
  // bought of it yesterday, while the cart or the boat has room, and never what places want tonight.
  // It never sells into its family's reserve: butter and smoked fish are Food, and a larder under its
  // reserve keeps every flavor it has (the hazel festival run sold the town's fish while it held 35
  // Food for 119 residents).
  for (let g = 0; g < content.goods.length; g++) {
    if (!isMasterGood(g)) continue;
    let over = masterSurplus(state, day, g, sell);
    while (over > 0 && (day.cart.room > 0 || (day.boat?.room ?? 0) > 0) && sellOne(day, g)) over--;
  }

  // 6. The buyer's cart, with a Trading Post and a good the town is known for (standing.ts):
  // BUYER_UNITS of the known-for goods outside the cart's room (BUYER_LIVELY_UNITS after a lively
  // evening by the post), richest standing first and turn about, from what the cart left over the
  // same keep (a kept good is kept). It does not come while snow shuts the pass.
  if (!closed && seen.post) {
    const known = knownFor(state);
    if (known.length > 0) buyerCart(state, day, known, buyerUnits(state, seen.post, known), sell);
  }

  // Stow what came, once per store and good.
  for (const v of [day.cart, day.boat]) {
    if (!v) continue;
    for (const [si, g, qty] of v.stow) v.stores[si]!.b.rt!.store[g]! += qty;
  }

  // Books, record and log.
  const tday = c.bought.length - 1;
  for (let g = 0; g < n; g++) {
    c.bought[tday]![g]! += day.bought[g]!;
    c.sold[tday]![g]! += day.sold[g]!;
    // Every unit that left the valley counts toward its good's standing, and never fades.
    if (day.sold[g]! > 0) c.shipped[g] = (c.shipped[g] ?? 0) + day.sold[g]!;
  }
  c.spentToday += day.spent + day.repaid;
  c.tab += day.onTab - day.repaid;
  if (day.spent > 0) book(state, 'imports', day.spent);
  if (day.repaid > 0) book(state, 'repayments', day.repaid);
  if (day.earned > 0) book(state, 'exports', day.earned);
  const deals: [string, number, number, number][] = day.dealCells.map((i) => [
    state.trade.neighbors[Math.floor(i / n)]!.id,
    i % n,
    day.dealQty[i]!,
    day.dealPennies[i]!,
  ]);
  deals.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]));
  for (const [neighbor, good, qty, pennies] of deals) logTrade(state, neighbor, good, qty, pennies);
  if (day.boat?.traded) moorBoat(state, ctx, day);

  const lines = visitLines(state, day, closed);
  const at: [number, number] = [Math.min(MAP_SIZE - 1, gx), Math.min(MAP_SIZE - 1, gz)];
  if (lines.length > 0) ctx.events.push({ e: 'notify', kind: 'carrier', text: lines.join(' '), at });
  if (day.spent + day.repaid + day.earned + day.onTab > 0) {
    // The budget and the treasury now; the stocks report follows within the hour (economy).
    emitMoney(state, ctx);
    ctx.events.push({ e: 'trade.updated', t: tradeView(state, { post: seen.post }) });
  }
  // Every open contract as the visit leaves it, sent on or not: the page says what is to spare "now".
  if (state.agreements.list.some(isOpen))
    ctx.events.push({ e: 'agreements.updated', a: agreementViews(state) });
  const stock = day.town.map((n, g) => n + (day.pantry[g] ?? 0));
  ctx.events.push({
    e: 'balances.updated',
    b: balancesView(state, {
      stock,
      uses: day.use,
      made: content.goods.flatMap((g, i) => (seen.made[i] ? [g.id] : [])),
      visit: { post: seen.post ?? null, sites: seen.siteTotal },
    }),
  });
}

/**
 * Loads the contracts taken on, oldest first: each good's units owed, within the cart's room out and
 * the family's spare above its reserve and winter mark (and what places want tonight), from wherever
 * the town keeps the good (loads.ts): the shelves last, the fullest first, so a promise is not missed
 * over goods the town can see. Each unit is paid at the contract's price and counts toward standing.
 */
function sendAgreements(state: WorldState, day: Day, sell: SellCtx): void {
  const shelves = state.buildings.filter((b) => b.stage === 'built' && isShelf(b));
  for (const a of owing(state)) {
    const g = a.good;
    const f = GOOD_FAMILY[g];
    if (f === undefined) continue;
    const ns = state.trade.neighbors.find((x) => x.id === a.neighbor);
    if (!ns) continue;
    let reserve = reserveUnits(state, day, f, sell.siteTotal, false);
    if (sell.stands) reserve = Math.max(reserve, reserveUnits(state, day, f, sell.siteTotal, true));
    let spare = Math.min(loadable(state, g), have(day, f) - reserve - sell.forPlaces[f]!, owed(a));
    while (spare > 0 && day.cart.room > 0 && (takeOne(day, g) || takeShelf(day, shelves, g))) {
      spare--;
      day.cart.room--;
      day.cart.traded = true;
      a.delivered++;
      day.earned += a.price;
      day.agreementEarned += a.price;
      day.sold[g]! += 1;
      day.agreementSold[g]! += 1;
      addDeal(day, ns, g, -1, a.price);
      nudge(ns, g, -IMPACT_PER_UNIT);
    }
  }
}

/** Sells a unit of a good from the store holding most of it. False when it cannot. */
function sellOne(day: Day, good: number): boolean {
  const o = sellOffer(day, good);
  if (!o || !takeOne(day, good)) return false;
  day.earned += o.price;
  o.v.room--;
  o.v.traded = true;
  day.sold[good]! += 1;
  if (o.v.boat) day.boatSold[good]! += 1;
  addDeal(day, o.n, good, -1, o.price);
  nudge(o.n, good, -IMPACT_PER_UNIT);
  return true;
}

/** Takes a unit of a good out of the town for sale. False when there is none free. */
function takeOne(day: Day, good: number): boolean {
  // First from a maker's output buffer, collected at its door before porters take it to a
  // shelf, then from the storehouses, so what the town keeps stays where households see it (a
  // village's candles were sold off the storehouse shelf while the two kept sat at the chandler's,
  // seen by nobody, and its Craftsfolk slid back for want of Wares).
  let maker: Building | null = null;
  let most = 0;
  for (const b of day.makers) {
    const rt = b.rt!;
    const free = rt.output[good]! - rt.reservedOut[good]!;
    if (free > most) {
      most = free;
      maker = b;
    }
  }
  if (maker) {
    maker.rt!.output[good]! -= 1;
  } else {
    let from: Store | null = null;
    for (const s of day.stores) {
      const free = s.b.rt!.store[good]! - s.b.rt!.reservedOut[good]!;
      if (free > most) {
        most = free;
        from = s;
      }
    }
    if (!from) return false;
    from.b.rt!.store[good]! -= 1;
    from.space++;
  }
  day.town[good]! -= 1;
  return true;
}

/** Takes a unit of a good promised on contract from the shelf holding most of it. False when none has any free. */
function takeShelf(day: Day, shelves: readonly Building[], good: number): boolean {
  let from: Building | null = null;
  let most = 0;
  for (const b of shelves) {
    const free = freeToLoad(b, good);
    if (free > most) {
      most = free;
      from = b;
    }
  }
  if (!from) return false;
  from.rt!.store[good]! -= 1;
  day.town[good]! -= 1;
  return true;
}

/** What selling reads, worked out once a visit. */
interface SellCtx {
  siteTotal: number;
  /** The season plan's winter marks stand (Summer day 4 to the thaw). */
  stands: boolean;
  /** Units places want tonight by family (bought in 4b, never sold). */
  forPlaces: number[];
  exportKeep: number;
}

/** What a family keeps back from the cart: twice its reserve, the winter mark, what places want tonight. */
function familyKeep(state: WorldState, day: Day, f: number, sell: SellCtx): number {
  let keep = 2 * reserveUnits(state, day, f, sell.siteTotal, false);
  if (sell.stands) keep = Math.max(keep, reserveUnits(state, day, f, sell.siteTotal, true));
  // What places want tonight is not for sale (4b bought it a moment ago).
  return keep + sell.forPlaces[f]!;
}

/** Free units of a good: in the storehouses and makers' output buffers, less what porters have claimed. */
function freeUnits(day: Day, g: number): number {
  let free = 0;
  for (const s of day.stores) free += Math.max(0, s.b.rt!.store[g]! - s.b.rt!.reservedOut[g]!);
  for (const b of day.makers) free += Math.max(0, b.rt!.output[g]! - b.rt!.reservedOut[g]!);
  return free;
}

/** Step 5 for a family: sells what is over `keep`, choosing among `goods` the flavor held most of. */
function sellFamily(day: Day, f: number, goods: readonly number[], keep: number): void {
  let over = have(day, f) - keep;
  while (over > 0 && (day.cart.room > 0 || (day.boat?.room ?? 0) > 0)) {
    // The flavor the stores hold most of that someone takes (ties to the first in goods order).
    let good = -1;
    let most = 0;
    for (const g of goods) {
      const free = freeUnits(day, g);
      if (free > most && sellOffer(day, g)) {
        most = free;
        good = g;
      }
    }
    if (good < 0 || !sellOne(day, good)) break;
    over--;
  }
}

/** Step 5b for a master's good: units over its own keep and within its family's spare. 0 when none. */
function masterSurplus(state: WorldState, day: Day, g: number, sell: SellCtx): number {
  const f = familyIndex(content.goods[g]!.family);
  const t = state.carrier.families[f]!;
  if (!t.sell || t.rule === 'never') return 0;
  let reserve = reserveUnits(state, day, f, sell.siteTotal, false);
  if (sell.stands) reserve = Math.max(reserve, reserveUnits(state, day, f, sell.siteTotal, true));
  const familySpare = have(day, f) - reserve - sell.forPlaces[f]!;
  if (familySpare <= 0) return 0;
  const keep = Math.max(sell.exportKeep, 2 * (state.market.bought?.[g] ?? 0)) + sell.forPlaces[f]!;
  return Math.min(freeUnits(day, g) - keep, familySpare);
}

/** A good put first: sold now by each rule that would sell it later in the visit. */
function sellFirst(state: WorldState, day: Day, g: number, sell: SellCtx): void {
  const f = GOOD_FAMILY[g];
  if (f === undefined) return;
  const t = state.carrier.families[f]!;
  if (!t.sell || t.rule === 'never') return;
  if (SHELF_GOODS[f]!.includes(g)) sellFamily(day, f, [g], familyKeep(state, day, f, sell));
  if (isMasterGood(g)) {
    let over = masterSurplus(state, day, g, sell);
    while (over > 0 && (day.cart.room > 0 || (day.boat?.room ?? 0) > 0) && sellOne(day, g)) over--;
  }
}

/** Units of a good the buyer's cart may take: what any of the cart's rules would still sell of it. */
function buyerSpare(state: WorldState, day: Day, g: number, sell: SellCtx): number {
  const f = GOOD_FAMILY[g]!;
  const t = state.carrier.families[f]!;
  if (!t.sell || t.rule === 'never') return 0;
  let spare = 0;
  if (SHELF_GOODS[f]!.includes(g)) {
    spare = Math.min(freeUnits(day, g), have(day, f) - familyKeep(state, day, f, sell));
  }
  if (isMasterGood(g)) spare = Math.max(spare, masterSurplus(state, day, g, sell));
  return Math.max(0, spare);
}

/**
 * The buyer's cart: up to `units` of the known-for goods, turn about from the richest, each at
 * the best price a neighbor pays at the cart's percent (the full price: a known-for good is asked for).
 */
function buyerCart(
  state: WorldState,
  day: Day,
  known: readonly number[],
  units: number,
  sell: SellCtx,
): void {
  let left = units;
  let i = 0;
  let idle = 0;
  while (left > 0 && idle < known.length) {
    const k = i++ % known.length;
    const g = known[k]!;
    let best: Quote | null = null;
    let price = -1;
    for (const q of day.buyers[g]!) {
      const p = taken(day, q, g, q.cart);
      if (p > price) {
        price = p;
        best = q;
      }
    }
    // Worked out again each unit: two known-for goods of one family share its surplus.
    if (!best || buyerSpare(state, day, g, sell) <= 0 || !takeOne(day, g)) {
      idle++;
      continue;
    }
    idle = 0;
    left--;
    day.earned += price;
    day.buyerEarned += price;
    day.sold[g]! += 1;
    day.buyerSold[g]! += 1;
    addDeal(day, best.n, g, -1, price);
    nudge(best.n, g, -IMPACT_PER_UNIT);
  }
}

/** The boat ties up at the dock for a few hours (a Boat for the dock view, cleared by the dock's pass). */
function moorBoat(state: WorldState, ctx: TickCtx, day: Day): void {
  const pairs = (units: readonly number[]): [number, number][] =>
    units.flatMap((q, g): [number, number][] => (q > 0 ? [[g, q]] : []));
  state.dock.boats.push({
    id: state.nextId++,
    neighbor: BOAT_NEIGHBOR,
    selling: pairs(day.boatSold),
    buying: pairs(day.boatBought),
    arriveTick: state.tick,
    departTick: state.tick + BOAT_MOORED_HOURS * TICKS_PER_HOUR,
    tile: -1,
  });
  ctx.events.push({ e: 'dock.updated', d: dockView(state) });
}

/** The visit in a line or two, for the notice. */
function visitLines(state: WorldState, day: Day, closed: boolean): string[] {
  const lines: string[] = [];
  if (closed) {
    const v = state.weather.events.find(
      (e) => e.event === PASS_EVENT && e.start <= state.tick && state.tick < e.end,
    );
    if (v && dayIndex(v.start) === dayIndex(state.tick))
      lines.push(
        'Snow has shut the valley road, and the carrier is waiting it out on the far side. The town lives on what it put by until the pass clears.',
      );
  }
  const paid = day.spent + day.onTab;
  if (paid > 0) {
    const tab = day.onTab > 0 ? `, ${coinsText(day.onTab)} of it on the County tab` : '';
    const boat = !!day.boat?.traded && !day.cart.traded;
    const who = boat ? 'The boat from Millhaven' : 'The carrier';
    const where = boat ? 'at the dock' : 'at the gate';
    lines.push(`${who} left ${goodsText(day.bought)} ${where} and took ${coinsText(paid)} for it${tab}.`);
  }
  // Contracts and the buyer's cart have lines of their own; the carrier's line is what the cart and
  // boat took besides.
  if (day.agreementEarned > 0) {
    const who = paid > 0 ? 'It' : 'The carrier';
    lines.push(
      `${who} loaded ${goodsText(day.agreementSold)} on contract first, for ${coinsText(day.agreementEarned)}.`,
    );
  }
  const earned = day.earned - day.buyerEarned - day.agreementEarned;
  if (earned > 0) {
    const who =
      paid > 0 || day.agreementEarned > 0
        ? 'It'
        : day.boat?.traded && !day.cart.traded
          ? 'The boat from Millhaven'
          : 'The carrier';
    const sold =
      day.buyerEarned > 0 || day.agreementEarned > 0
        ? day.sold.map((q, g) => q - day.buyerSold[g]! - day.agreementSold[g]!)
        : day.sold;
    lines.push(`${who} went off with ${goodsText(sold)}, leaving ${coinsText(earned)} behind.`);
  }
  if (day.buyerEarned > 0) {
    lines.push(
      `A buyer's cart came for what the town is known for and took ${goodsText(day.buyerSold)}, for ${coinsText(day.buyerEarned)}.`,
    );
  }
  if (day.repaid > 0) lines.push(`${coinsText(day.repaid)} went toward the County tab.`);
  if (day.shortOfCredit)
    lines.push(
      'The County tab is full, so nothing more comes on credit. Suppers will be plain until the books mend.',
    );
  return lines;
}

export const carrier: System = {
  id: 'carrier',
  order: 65,
  every: TICKS_PER_DAY,
  offset: dailyOffset(CARRIER_HOUR),
  tick(state, ctx) {
    if (!isStandard(state)) return;
    carrierDay(state, ctx);
  },
};
