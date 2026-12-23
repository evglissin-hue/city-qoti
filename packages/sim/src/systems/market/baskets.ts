// Needs baskets (docs/spec/13-ledger.md, Households: amount and variety; i2-wave-notes, Purchases).
// Each tier lists a want per family (content FamilyWant); basketGroups turns each into a need
// group of the family's shelf goods a household uses, with the want's amount a day.
// Favorites: a household's weight for a good is the highest `flavorLikes` weight among its
// members' species and traits, else 1 (favoriteWeights); groups keep every flavor at weight 1.
// Variety: the 18:00 pass first marks what each household saw (markSeen, market/balances),
// and the goods need averages the basket's amount scores with a variety score for each want that
// asks for flavors on offer (householdVariety against `want.variety`).
// Households buy the good with the best price for how much they like it: Thrifty households care
// half as much which loaf it is, comfortable ones (savings in hand) a little more. The food group
// is bought on the residents' shopping outings through `shopFood`; Fuel by the warmth pass at 07:30,
// which burns it, asks the market for it and remembers how it went (`rememberFuel`), so the 18:00
// pass leaves it alone: buying the day's firewood here as well had every Village home burn two a
// winter day where the season card, the reserve and the woodpile's mark all reckon one. Treats are
// bought on the evening round (market/round.ts) and settled at 21:30, so the 18:00 pass only
// records their demand; every other group is bought at the 18:00 household pass and used up at
// supper. What a household could not get lowers that group's satisfaction (`household.basket`),
// and the `goods` need follows the basket's average.
// Demand for the price rule is what households want, not what they managed to buy: each day the
// household pass records every group's daily quantity, shared across its goods by preference
// weight, so an empty shelf still shows up as wanted (and its price climbs).
import { isMasterGood } from '../../state/masters';
import { masterGoodsInTown } from '../masters/api';
import { householdBought } from '../supplies/api';
import { content, type GoodFamily, type NeedsBasket } from '@qoti/content';
import { PENNIES_PER_COIN, TICKS_PER_HOUR, TIERS } from '../../constants';
import type { EntityId, Household, Resident, System, TickCtx, WorldState } from '../../contracts';
import { foodDays } from '../../conditions';
import { findById } from '../../state/entities';
import { goodOpen } from '../../state/village';
import { familyIndex } from '../../state/zones';
import { calendar } from '../clock/calendar';
import { dailyOffset, dayIndex, tickOfDay } from '../economy/time';
import { foodIndexes, pantryFood } from '../residents/needs';
import { announceHousehold } from '../residents/records';
import { countCustomer, countSold } from '../levels/counters';
import { householdVariety, markSeen, SHELF_GOODS, treatsWanted } from './balances';
import { inStock, marketOpen, outletFree, purchase, tillPrice } from './api';
import { ROUND_EVERY, TREATS_GROUP } from './round';
import { accrueTreats, doorstepErrand, tradePass } from './trade';

/** NEED_IDS index of the `goods` need. */
export const GOODS_NEED = 5;
/** The food group's id: bought on outings, eaten at breakfast. */
export const FOOD_GROUP = 'food';
/** The fuel group's id: bought and burned by the warmth pass at 07:30. */
export const FUEL_GROUP = 'fuel';
/** Savings per member, pennies, above which a household is comfortable and buys what it likes. */
export const COMFORTABLE_SAVINGS = 6 * PENNIES_PER_COIN;
/** Days of food in town stores below which comfortable households skip the supper treat. */
export const TREAT_FOOD_DAYS = 3;
/** Days a newly arrived household may eat on the slate while it finds its feet. */
export const SLATE_DAYS = 2;
/** 18:00, after wages at 17:00. */
export const BASKETS_OFFSET = dailyOffset(18);
/** 18:00 as a tick of the day (the system's own offset is now 0). */
const BASKETS_OFFSET_TOD = 18 * TICKS_PER_HOUR;

/**
 * A need group: what a household buys of one family, any of its goods doing (from a FamilyWant).
 * `goods` are [good id, preference weight]; `perDay` units a resident a day (a household's with
 * `perHousehold`), only in `season` when it names one.
 */
export interface NeedGroup {
  /** The family id ('food', 'fuel', 'wares', 'treats'). */
  id: GoodFamily;
  name: string;
  goods: [good: string, weight: number][];
  perDay: number;
  perHousehold?: boolean;
  season?: number;
}

const FAMILY_NAMES: readonly [GoodFamily, string][] = [
  ['food', 'Food'],
  ['fuel', 'Fuel'],
  ['materials', 'Materials'],
  ['wares', 'Wares'],
  ['treats', 'Treats'],
];

const groupsByTier = new Map<string, readonly NeedGroup[]>();

/**
 * The need groups of a basket, one per want, in the basket's order. Every flavor weighs 1 here;
 * favorites come from the household (favoriteWeights).
 */
export function basketGroups(basket: NeedsBasket): readonly NeedGroup[] {
  let groups = groupsByTier.get(basket.tier);
  if (!groups) {
    groups = basket.wants.map((w) => {
      const group: NeedGroup = {
        id: w.family,
        name: FAMILY_NAMES.find(([f]) => f === w.family)?.[1] ?? w.family,
        goods: (SHELF_GOODS[familyIndex(w.family)] ?? []).map((g): [string, number] => [
          content.goods[g]!.id,
          1,
        ]),
        perDay: w.amount,
      };
      if (w.perHousehold) group.perHousehold = true;
      if (w.season !== undefined) group.season = w.season;
      return group;
    });
    groupsByTier.set(basket.tier, groups);
  }
  return groups;
}

export function basketOf(h: Household): NeedsBasket | undefined {
  return content.basketByTier.get(h.tier);
}

function isThrifty(state: WorldState, h: Household): boolean {
  for (const id of h.members) {
    const r = findById(state.residents, id);
    if (r && r.stage !== 'child' && r.traits.includes('thrifty')) return true;
  }
  return false;
}

/**
 * How much a household likes a good, in halves: Thrifty 1 + (w - 1) / 2, plain w, comfortable
 * 2w - 1 (a weight of 1 is 1 for everybody: bread is bread).
 */
export function likeHalves(weight: number, thrifty: boolean, comfortable: boolean): number {
  if (thrifty) return weight + 1;
  if (comfortable) return 4 * weight - 2;
  return 2 * weight;
}

/** Value for money: liking per penny, scaled to stay an integer. Higher is better. */
export function valueOf(likes: number, price: number): number {
  return Math.floor((likes * 1_000_000) / Math.max(1, price));
}

/**
 * A household's weight for each good, by good index: the highest `flavorLikes` weight among the
 * species and traits of its members, else 1. Computed once per household per call.
 */
export function favoriteWeights(state: WorldState, h: Household): number[] {
  const w = new Array<number>(content.goods.length).fill(1);
  const have = new Set<string>();
  for (const id of h.members) {
    const r = findById(state.residents, id);
    if (!r) continue;
    have.add(r.species);
    for (const t of r.traits) have.add(t);
  }
  for (const like of content.flavorLikes) {
    const gi = content.goodIndex.get(like.good);
    if (gi !== undefined && have.has(like.who) && like.weight > w[gi]!) w[gi] = like.weight;
  }
  return w;
}

export interface Taste {
  thrifty: boolean;
  comfortable: boolean;
}

export function tasteOf(state: WorldState, h: Household): Taste {
  return {
    thrifty: isThrifty(state, h),
    comfortable: h.savings >= COMFORTABLE_SAVINGS * Math.max(1, h.members.length),
  };
}

/** Keeps `basket` and `owed` the length of the household's basket (a new tier starts afresh). */
export function ensureBasket(h: Household): NeedsBasket | undefined {
  const b = basketOf(h);
  const n = b ? basketGroups(b).length : 0;
  if (!h.basket || h.basket.length !== n) h.basket = new Array<number>(n).fill(100);
  if (!h.owed || h.owed.length !== n) h.owed = new Array<number>(n).fill(0);
  return b;
}

/** Moves a group's satisfaction halfway to `to`. */
export function satisfy(h: Household, group: number, to: number): void {
  const s = h.basket![group] ?? 100;
  h.basket![group] = Math.round((s + to) / 2);
}

/** A winter day's firewood, as the warmth pass burned it: `share` percent of what the day asked. */
export function rememberFuel(h: Household, share: number): void {
  const basket = ensureBasket(h);
  const gi = basket ? basketGroups(basket).findIndex((g) => g.id === FUEL_GROUP) : -1;
  if (gi >= 0) satisfy(h, gi, share);
}

/**
 * The goods need: the average over the basket of an amount score (the group's satisfaction, for
 * each want with an amount in season) and a variety score (flavors seen over flavors wanted, up
 * to 100, for each want that asks for variety). 100 when nothing counts.
 */
export function basketScore(state: WorldState, h: Household): number {
  const wants = basketOf(h)?.wants;
  if (!wants) return 100;
  const season = calendar(state.tick).season;
  let sum = 0;
  let n = 0;
  wants.forEach((w, gi) => {
    if (w.amount > 0 && (w.season === undefined || w.season === season)) {
      sum += h.basket?.[gi] ?? 100;
      n++;
    }
    if (w.variety > 0) {
      const have = householdVariety(state, h, familyIndex(w.family));
      sum += Math.min(100, Math.floor((100 * have) / w.variety));
      n++;
    }
  });
  return n === 0 ? 100 : Math.round(sum / n);
}

/**
 * A shopping outing at an outlet with the market open. P3A (meals): fill the belly, then please it.
 * A household whose pantry does not cover tomorrow's breakfast buys what tomorrow's meals need: the
 * food it likes best for the price when the shelf and the purse cover every mouth with it, else the
 * plainest, cheapest food on this shelf, as much as the purse stretches to (a Thrifty or
 * favorite-loving household no longer spends its coins on one dear loaf and goes hungry). Once the
 * pantry covers tomorrow, it buys the food it likes best for the price (a nudge toward what the
 * pantry is short of, for variety), as much as it can pay for up to `want`.
 * A household whose purse cannot pay for what is still missing takes the rest on the slate: the
 * cheapest food, free, enough for breakfast, and the basket remembers it (`onTheSlate`: newcomers,
 * households with nobody in work, and, now, a household in work whose purse is short of the
 * cheapest food). Returns the food carried home, or null.
 */
export function shopFood(
  state: WorldState,
  h: Household,
  outlet: EntityId,
  want: number,
): [good: number, qty: number] | null {
  if (want <= 0) return null;
  const basket = ensureBasket(h);
  const groups = basket ? basketGroups(basket) : [];
  const gi = groups.findIndex((g) => g.id === FOOD_GROUP);
  const taste = tasteOf(state, h);
  const likes = favoriteWeights(state, h);
  // The plainest food on this shelf: the lowest price, a favorite winning a tie.
  let cheapest = -1;
  let cheapestPrice = Infinity;
  let cheapestLiking = -1;
  for (const g of foodIndexes()) {
    if (outletFree(state, outlet, g) <= 0) continue;
    const price = tillPrice(state, g);
    const liking = likeHalves(likes[g] ?? 1, taste.thrifty, taste.comfortable);
    if (price < cheapestPrice || (price === cheapestPrice && liking > cheapestLiking)) {
      cheapestPrice = price;
      cheapestLiking = liking;
      cheapest = g;
    }
  }
  if (cheapest < 0) return null;
  const members = Math.max(1, h.members.length);
  const short = members - pantryFood(h);
  if (short > 0) {
    // The belly first: tomorrow's meals. The food the household likes best when the shelf and the
    // purse cover every mouth at its price (variety: Craftsfolk ask for three kinds, and plain food
    // every time left willow's households with one), else the plainest food on the shelf.
    const need = Math.min(want, short);
    const liked = likedFood(state, h, outlet, need);
    if (liked >= 0) {
      const got = purchase(state, h, liked, need, outlet);
      if (got > 0) {
        if (gi >= 0) satisfy(h, gi, 100);
        return [liked, got];
      }
    }
    let got = purchase(state, h, cheapest, need, outlet);
    if (got > 0 && gi >= 0) satisfy(h, gi, 100);
    if (got < need && h.savings < cheapestPrice && onTheSlate(state, h, cheapestPrice)) {
      // On the slate: nobody in the valley goes without breakfast for want of a coin.
      const n = Math.min(need - got, outletFree(state, outlet, cheapest));
      const shop = findById(state.buildings, outlet);
      if (shop?.rt && n > 0) {
        shop.rt.store[cheapest]! -= n;
        countSold(shop, n);
        countCustomer(shop);
        got += n;
        // Elders and children are the town's to look after; grown-ups without work feel it.
        if (gi >= 0 && canWork(state, h)) satisfy(h, gi, 0);
      }
    }
    return got > 0 ? [cheapest, got] : null;
  }
  // The belly is covered: what the household likes, for the price.
  const best = likedFood(state, h, outlet, 1);
  if (best < 0) return null;
  const got = purchase(state, h, best, want, outlet);
  if (got <= 0) return null;
  if (gi >= 0) satisfy(h, gi, 100);
  return [best, got];
}

/**
 * The food on the outlet's shelf a household likes best for the price, with at least `need` units
 * free and `need` of them within its purse; -1 when none. Variety: each unit already in the pantry
 * makes another of it a little less tempting.
 */
function likedFood(state: WorldState, h: Household, outlet: EntityId, need: number): number {
  const taste = tasteOf(state, h);
  const likes = favoriteWeights(state, h);
  let best = -1;
  let bestValue = -1;
  for (const g of foodIndexes()) {
    if (outletFree(state, outlet, g) < need) continue;
    const price = tillPrice(state, g);
    if (price * need > h.savings) continue;
    const liking = likeHalves(likes[g] ?? 1, taste.thrifty, taste.comfortable);
    const value = Math.floor((valueOf(liking, price) * 4) / (4 + (h.pantry[g] ?? 0)));
    if (value > bestValue) {
      bestValue = value;
      best = g;
    }
  }
  return best;
}

/**
 * Who may eat on the slate: newcomers in their first SLATE_DAYS, households with nobody in work
 * (elders, children, the jobless), and (meals) any household whose purse is under `price`, the
 * cheapest food on the shelf: a wage that cannot buy even the plainest food today is not a reason
 * to miss breakfast. A household whose purse can pay still pays its way, so shortfalls of price
 * show up at the market (stock stays on the shelf, and the price eases) rather than vanish.
 */
export function onTheSlate(state: WorldState, h: Household, price = 0): boolean {
  if (dayIndex(state.tick) - h.arrivedDay < SLATE_DAYS) return true;
  if (price > 0 && h.savings < price) return true;
  for (const id of h.members) if ((findById(state.residents, id)?.jobId ?? 0) !== 0) return false;
  return true;
}

/** True when someone in the household is of working age (young or adult). */
function canWork(state: WorldState, h: Household): boolean {
  for (const id of h.members) {
    const stage = findById(state.residents, id)?.stage;
    if (stage === 'young' || stage === 'adult') return true;
  }
  return false;
}

/** Units a group asks of a household per day, in hundredths. */
export function perDayHundredths(state: WorldState, g: NeedGroup, h: Household): number {
  const n = Math.round(g.perDay * 100) * (g.perHousehold ? 1 : Math.max(1, h.members.length));
  return g.id === TREATS_GROUP ? treatsWanted(state, n) : n;
}

/**
 * Buys up to `units` of a group's goods across outlets, best value first, falling back to the
 * next good when one runs out or costs more than the purse. Returns the units bought.
 */
function buyGroup(
  state: WorldState,
  h: Household,
  g: NeedGroup,
  units: number,
  taste: Taste,
  likes: readonly number[],
): number {
  let left = units;
  const tried: number[] = [];
  while (left > 0) {
    let best = -1;
    let bestValue = -1;
    for (const [id] of g.goods) {
      const gi = content.goodIndex.get(id);
      if (gi === undefined || tried.includes(gi)) continue;
      const price = tillPrice(state, gi);
      if (price > h.savings || !inStock(state, gi)) continue;
      const value = valueOf(likeHalves(likes[gi] ?? 1, taste.thrifty, taste.comfortable), price);
      if (value > bestValue) {
        bestValue = value;
        best = gi;
      }
    }
    if (best < 0) break;
    tried.push(best);
    const got = purchase(state, h, best, left);
    if (got > 0) {
      state.economy.today.consumed[best]! += got;
      state.economy.season.consumed[best]! += got;
      left -= got;
      // A candle bought within its Wares lights its windows (R3A's body).
      householdBought(state, h, best, got);
    }
  }
  return units - left;
}

/**
 * Adds a group's day to the wanted tally, in hundredths of a unit per good, by weight. A master's
 * good the town does not have (`inTown`, masterGoodsInTown) is not asked for: it keeps its base
 * price, and the day goes to the family's other flavors. Nor is a good of a later rank before the
 * valley reaches it (the Town's tea: `askable`).
 */
function want(g: NeedGroup, hundredths: number, tally: number[], inTown: readonly boolean[]): void {
  let total = 0;
  for (const [id, w] of g.goods) if (asked(id, inTown)) total += w;
  if (total <= 0) return;
  for (const [id, w] of g.goods) {
    if (!asked(id, inTown)) continue;
    const gi = content.goodIndex.get(id);
    if (gi !== undefined) tally[gi]! += Math.floor((hundredths * w) / total);
  }
}

/** True unless the good is a master's and the town has none of it, or of a rank the valley has not reached. */
function asked(id: string, open: readonly boolean[]): boolean {
  const gi = content.goodIndex.get(id);
  return gi === undefined || open[gi] === true;
}

/** By good: the town can be asked for it now (`asked`). */
function askable(state: WorldState): boolean[] {
  const inTown = masterGoodsInTown(state);
  return content.goods.map((_, g) => (!isMasterGood(g) || inTown[g] === true) && goodOpen(state, g));
}

/**
 * What a household puts by for its next home, in pennies: the next tier's savings once the
 * Charter has unlocked it. Supper treats only come out of a purse above it (or above the
 * comfortable mark, whichever is more), so a family can save for a townhouse at all (before,
 * treats emptied every purse past 6 coins a head, and the 30 coins Craftsfolk need was never
 * reached).
 */
function savingFor(state: WorldState, h: Household): number {
  const next = TIERS[TIERS.indexOf(h.tier) + 1];
  if (!next || !state.hearth.unlocked.includes(next)) return 0;
  return (content.basketByTier.get(next)?.savings ?? 0) * PENNIES_PER_COIN;
}

/**
 * A comfortable household treats itself at supper: up to one unit of its favorite food for each
 * member, while its purse stays above the comfortable mark. Purses that fill flow back
 * through the till instead of piling up, and the market hears what the well-off would like.
 */
function supperTreat(state: WorldState, h: Household, basket: NeedsBasket): void {
  const group = basketGroups(basket).find((g) => g.id === FOOD_GROUP);
  if (!group) return;
  const reserve = Math.max(COMFORTABLE_SAVINGS * Math.max(1, h.members.length), savingFor(state, h));
  const likes = favoriteWeights(state, h);
  let left = h.members.length;
  while (left > 0) {
    let best = -1;
    let bestValue = -1;
    for (const [id] of group.goods) {
      const gi = content.goodIndex.get(id);
      if (gi === undefined) continue;
      const price = tillPrice(state, gi);
      if (h.savings - price < reserve || !inStock(state, gi)) continue;
      const value = valueOf(likeHalves(likes[gi] ?? 1, false, true), price);
      if (value > bestValue) {
        bestValue = value;
        best = gi;
      }
    }
    if (best < 0 || purchase(state, h, best, 1) === 0) break;
    state.economy.today.consumed[best]! += 1;
    state.economy.season.consumed[best]! += 1;
    left--;
  }
}

/**
 * The household pass at 18:00: every group but fuel (the warmth pass's, all of it) records what it
 * asks for the day as demand; every one of those but food (bought on outings) and Treats (the
 * evening round's) accrues it (fractions carry over) and buys the whole units it owes; unmet units
 * are let go, and the group's satisfaction moves halfway to the share it got. The `goods` need of
 * each member follows.
 */
export function shopBaskets(state: WorldState, ctx: TickCtx): void {
  const season = calendar(state.tick).season;
  const tally = new Array<number>(content.goods.length).fill(0);
  const inTown = askable(state);
  // Nobody feasts while food is short, under three days a head (treats doubled the town's
  // eating the day the Village charter opened the market and ran the larder down to nothing).
  const feast = foodDays(state) >= TREAT_FOOD_DAYS;
  for (const h of state.households) {
    if (!h.homeId) continue;
    const basket = ensureBasket(h);
    if (!basket) continue;
    const taste = tasteOf(state, h);
    const likes = favoriteWeights(state, h);
    const before = h.savings;
    const groups = basketGroups(basket);
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i]!;
      if (g.season !== undefined && g.season !== season) continue;
      // The day's firewood was bought, burned and asked for at 07:30.
      if (g.id === FUEL_GROUP) continue;
      want(g, perDayHundredths(state, g, h), tally, inTown);
      // Food is bought on outings; Treats on the evening round and settled at 21:30.
      if (g.id === FOOD_GROUP || g.id === TREATS_GROUP) continue;
      h.owed![i]! += perDayHundredths(state, g, h);
      const units = Math.floor(h.owed![i]! / 100);
      if (units <= 0) continue;
      const got = buyGroup(state, h, g, units, taste, likes);
      h.owed![i]! -= units * 100;
      satisfy(h, i, Math.round((100 * got) / units));
    }
    if (taste.comfortable && feast) supperTreat(state, h, basket);
    setGoodsNeed(state, h);
    if (h.savings !== before) announceHousehold(state, ctx, h.id);
  }
  const d = state.market.demandToday;
  for (let g = 0; g < tally.length; g++) d[g] = (d[g] ?? 0) + Math.round(tally[g]! / 100);
}

/** Every member's `goods` need: the basket's average, or 100 when the market is shut. */
export function setGoodsNeed(state: WorldState, h: Household): void {
  const score = marketOpen(state) ? basketScore(state, h) : 100;
  for (const id of h.members) {
    const r: Resident | undefined = findById(state.residents, id);
    if (r && r.needs.length > GOODS_NEED) r.needs[GOODS_NEED] = score;
  }
}

/** Ticks of the day for each moment the baskets system works at (all multiples of ROUND_EVERY). */
const TICK_ACCRUE = content.places.eveningHour * TICKS_PER_HOUR;
const TICK_HOME = content.places.homeHour * TICKS_PER_HOUR;
const TICK_DOORSTEP =
  content.places.doorstepHour * TICKS_PER_HOUR +
  Math.round((content.places.doorstepMinute * TICKS_PER_HOUR) / 60);

/** The 18:00 household pass as built, minus Treats. */
function householdPass(state: WorldState, ctx: TickCtx): void {
  // The day's sightings come before any buying, market open or not.
  if (state.settings.mode === 'standard') markSeen(state);
  if (marketOpen(state)) {
    shopBaskets(state, ctx);
    return;
  }
  // Before the market opens nothing is for sale, so nobody misses anything.
  if (state.settings.mode !== 'standard') return;
  for (const h of state.households) setGoodsNeed(state, h);
}

/**
 * Runs every ROUND_EVERY ticks (a walker spends 4 ticks or more on any tile, so the evening
 * pass sees every tile one stands on). At 17:00 Treats accrue; from 17:00 to 21:00 the evening trade
 * pass runs (stops and passing trade); at 18:00 the household pass; at 21:30 the doorstep errand and
 * the settling. Every moment is a multiple of ROUND_EVERY ticks into the day.
 */
export const baskets: System = {
  id: 'baskets',
  order: 67,
  every: ROUND_EVERY,
  offset: 0,
  tick(state, ctx) {
    if (state.settings.mode !== 'standard') return;
    // The clock (order 10) has already moved state.tick on; the schedule matched the tick before it.
    const tod = tickOfDay(state.tick - 1);
    if (tod === TICK_ACCRUE) accrueTreats(state);
    if (tod >= TICK_ACCRUE && tod < TICK_HOME) tradePass(state, ctx);
    if (tod === BASKETS_OFFSET_TOD) householdPass(state, ctx);
    if (tod === TICK_DOORSTEP) doorstepErrand(state, ctx);
  },
};
