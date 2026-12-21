// View builders: market, levers, loans, lots, trade, the Charter, innovations, plans,
// requests and stories. Their output never feeds back into state.
import { content } from '@qoti/content';
import {
  CREDIT_MIN,
  CREDIT_PER_RESIDENT,
  LOAN_LIMITS,
  PENNIES_PER_COIN,
  RANKS,
  TARGET_COVER,
  TIERS,
  SEASON_NAMES,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  WAGES,
} from '../constants';
import type {
  Building,
  CharterView,
  EntityId,
  InnovationView,
  LeversView,
  LetterView,
  LoansView,
  Lot,
  MarketView,
  Plan,
  PlanView,
  RankId,
  RequestView,
  SeatRequest,
  StoryState,
  StoryView,
  TierBasketView,
  TradeView,
  WorldState,
} from '../contracts';
import { residentName, townStock } from './hamlet';
import { findById } from '../state/entities';
import { boardWaiting } from '../systems/charter/board';
import { eraView } from './era';
import { calendar } from '../systems/clock/calendar';
import { dayIndex } from '../systems/economy/time';
import { marketOpen } from '../systems/market/api';
import { termsFor, tradingPost } from '../systems/carrier/terms';
import { renownEffect } from '../systems/renown/api';
import { basketGroups } from '../systems/market/baskets';
import { targetPrice } from '../systems/market/prices';
import { profitReport } from '../systems/market/profit';
import { charmAt, evaluate } from '../conditions';
import { bindFor } from '../systems/hearth/wishes';
import { stepAsk } from '../systems/stories/predicates';

// lotView moved to view/lots.ts (R2F's in the wave); re-exported for its callers.
export { lotView } from './lots';

const goodId = (i: number): string => content.goods[i]?.id ?? '';

export function marketView(state: WorldState): MarketView {
  const m = state.market;
  const l = state.levers;
  const stock = townStock(state);
  return {
    lines: content.goods.map((g, i) => {
      const price = m.prices[i] ?? g.basePrice;
      const cover = m.cover[i] ?? 0;
      const demand = m.demand[i] ?? 0;
      const noSignal = cover === 0 && demand === 0 && (stock[i] ?? 0) === 0;
      const target = noSignal ? g.basePrice : targetPrice(g.basePrice, cover);
      return {
        good: g.id,
        price,
        base: g.basePrice,
        demand,
        cover: Math.round(cover) / 100,
        history: m.history.map((day) => day[i] ?? g.basePrice),
        cap: l.priceCaps[i] ?? 0,
        subsidy: l.subsidies[i] ?? 0,
        stock: stock[i] ?? 0,
        target,
        why: priceWhy(state, i, price, target, noSignal),
      };
    }),
    firstDay: Math.max(0, dayIndex(state.tick) - m.history.length + 1),
    profits: profitReport(state),
    tiers: tierBaskets(state),
  };
}

/** "a day's worth", "2.5 days' worth", "3 days' worth" (one decimal at most). */
function worthText(hundredths: number): string {
  const tenths = Math.round(hundredths / 10);
  if (tenths === 10) return "a day's worth";
  const n = tenths % 10 === 0 ? String(tenths / 10) : (tenths / 10).toFixed(1);
  return `${n} days' worth`;
}

/**
 * One line on why a price sits where it does, from the cover the last pass saw and where it is
 * pulling (docs/spec/13-ledger.md, Market and prices). Warm, dry and short; no numbers beyond days.
 */
export function priceWhy(
  state: WorldState,
  good: number,
  price: number,
  target: number,
  noSignal: boolean,
): string {
  if (!marketOpen(state))
    return 'The market opens with the Village charter. Until then, prices keep to custom.';
  const m = state.market;
  const cap = state.levers.priceCaps[good] ?? 0;
  const capped = cap > 0 && price > cap ? ' The Ledger caps it at the till.' : '';
  if (noSignal) return `Nobody makes it and nobody has asked, so it keeps its usual price.${capped}`;
  const cover = m.cover[good] ?? 0;
  const days = worthText(cover);
  const ratio = cover / TARGET_COVER;
  const base = content.goods[good]?.basePrice ?? price;
  const move =
    target > price
      ? target <= base
        ? 'The price is creeping back up.'
        : 'The price is climbing.'
      : target < price
        ? target >= base
          ? 'The price is settling back down.'
          : 'The price is easing.'
        : 'The price is holding.';
  let level: string;
  if ((m.demand[good] ?? 0) === 0 && (state.economy.yesterday.consumed[good] ?? 0) === 0)
    level = 'Plenty in store and nobody asking for it.';
  else if (cover === 0) level = 'Wanted, and none to be had for love or money.';
  else if (ratio < 50) level = `Shelves are thin: ${days} against the ${TARGET_COVER} days the town likes.`;
  else if (ratio < 90) level = `A little short, with ${days} in store.`;
  else if (ratio <= 120) level = `About ${days} on hand, which is just right.`;
  else if (ratio <= 250) level = `A comfortable ${days} in store.`;
  else level = `Heaps of it: ${days}, and buyers know it.`;
  return `${level} ${move}${capped}`;
}

/** Needs satisfaction by tier: households, average savings and each basket group's average. */
export function tierBaskets(state: WorldState): TierBasketView[] {
  const out: TierBasketView[] = [];
  for (const tier of TIERS) {
    const hs = state.households.filter((h) => h.tier === tier);
    if (hs.length === 0) continue;
    const basket = content.basketByTier.get(tier);
    let savings = 0;
    for (const h of hs) savings += h.savings;
    out.push({
      tier,
      households: hs.length,
      savings: Math.round(savings / hs.length),
      groups: (basket ? basketGroups(basket) : []).map((g, i, all) => {
        let sum = 0;
        for (const h of hs) sum += h.basket && h.basket.length === all.length ? (h.basket[i] ?? 100) : 100;
        return { id: g.id, name: g.name, satisfaction: Math.round(sum / hs.length) };
      }),
    });
  }
  return out;
}

/** Daily wage per job tier at the current wage level, pennies. */
export function wagesAt(level: number): number[] {
  return WAGES.map((w) => Math.round((w * level) / 100));
}

export function leversView(state: WorldState): LeversView {
  const l = state.levers;
  return {
    wageLevel: l.wageLevel,
    taxRate: l.taxRate,
    wages: wagesAt(l.wageLevel),
    ...(l.marketDay !== undefined && { marketDay: l.marketDay }),
    ...(l.quietHours !== undefined && { quietHours: l.quietHours }),
  };
}

/**
 * What the County Bank lends in all, pennies: 500, 1,500 or 4,000 coins by rank
 * (docs/spec/13-ledger.md, Budget), or CREDIT_PER_RESIDENT coins a resident when that is more.
 */
export function creditLimit(state: WorldState): number {
  const byRank = LOAN_LIMITS[Math.max(0, RANKS.indexOf(state.charter.rank))] ?? 0;
  const byTown = CREDIT_PER_RESIDENT * state.residents.length;
  return Math.max(byRank, byTown, CREDIT_MIN) * PENNIES_PER_COIN;
}

export function loansOwed(state: WorldState): number {
  let owed = 0;
  for (const loan of state.loans.loans) owed += loan.balance;
  return owed;
}

export function loansView(state: WorldState): LoansView {
  const owed = loansOwed(state);
  return {
    loans: state.loans.loans.map((l) => ({ ...l })),
    owed,
    available: Math.max(0, creditLimit(state) - owed),
  };
}

/** The neighbor's regional price for a good in pennies, before the post's 1.2x and 0.85x. */
export function regionalPrice(state: WorldState, neighbor: string, good: number): number | null {
  const def = content.neighborById.get(neighbor);
  const n = state.trade.neighbors.find((x) => x.id === neighbor);
  const g = content.goods[good];
  if (!def || !n || !g) return null;
  const id = g.id;
  const factor = def.sells.find(([x]) => x === id)?.[1] ?? def.buys.find(([x]) => x === id)?.[1] ?? null;
  if (factor === null) return null;
  return priceWith(def, n, g.basePrice, id, factor, good, calendar(state.tick).season);
}

/** A neighbor's seasonal swings of one good as [season, percent], in content order (content is fixed, so listed once). */
const SEASONAL = new WeakMap<object, Map<string, [number, number][]>>();
const NO_SWINGS: [number, number][] = [];

function seasonalOf(
  def: { seasonal?: readonly (readonly [string, number, number])[] },
  id: string,
): [number, number][] {
  let byGood = SEASONAL.get(def);
  if (!byGood) {
    byGood = new Map();
    for (const [x, s, p] of def.seasonal ?? []) {
      const list = byGood.get(x);
      if (list) list.push([s, p]);
      else byGood.set(x, [[s, p]]);
    }
    SEASONAL.set(def, byGood);
  }
  return byGood.get(id) ?? NO_SWINGS;
}

/** The regional price for a good the neighbor trades, in a given season (regionalPrice's formula). */
function priceWith(
  def: { seasonal?: readonly (readonly [string, number, number])[] },
  n: { drift: readonly number[]; impact: readonly number[] },
  basePrice: number,
  id: string,
  factor: number,
  good: number,
  season: number,
): number {
  let seasonal = 100;
  const list = seasonalOf(def, id);
  for (let k = 0; k < list.length; k++) if (list[k]![0] === season) seasonal = list[k]![1];
  const drift = n.drift[good] ?? 1000;
  const impact = n.impact[good] ?? 1000;
  // Integer math (exact below 2^53), so the sim can use it too: base x factor% x season% x drift‰ x impact‰.
  return Math.max(1, Math.round((basePrice * factor * seasonal * drift * impact) / 1e10));
}

/** Each neighbor's traded goods by id (sorted), with their index: content is fixed, so worked out once. */
const NEIGHBOR_GOODS = new Map<
  string,
  { good: string; i: number; sells: number | undefined; buys: number | undefined }[]
>();

function neighborGoods(n: (typeof content.neighbors)[number]) {
  let list = NEIGHBOR_GOODS.get(n.id);
  if (!list) {
    const goods = new Set([...n.sells.map(([g]) => g), ...n.buys.map(([g]) => g)]);
    list = [...goods].sort().map((good) => ({
      good,
      i: content.goodIndex.get(good)!,
      sells: n.sells.find(([g]) => g === good)?.[1],
      buys: n.buys.find(([g]) => g === good)?.[1],
    }));
    NEIGHBOR_GOODS.set(n.id, list);
  }
  return list;
}

export function tradeView(state: WorldState, known?: { post: Building | null }): TradeView {
  // Only a built post counts: a construction site is not yet a Trading Post. The carrier passes the
  // one it found on its own pass over the buildings.
  const post = known ? known.post : tradingPost(state);
  // The carrier's terms today (the peddler's, or the post's), with renown's (systems/carrier/terms.ts).
  const terms = termsFor(state, !!post);
  const season = calendar(state.tick).season;
  const renown = renownEffect(state, 'trade');
  return {
    neighbors: content.neighbors
      .filter((n) => !n.rank || RANKS.indexOf(state.charter.rank) >= RANKS.indexOf(n.rank))
      .map((n) => {
        // The neighbor's standing in the valley: no standing, no price (as regionalPrice has it).
        const ns = state.trade.neighbors.find((x) => x.id === n.id);
        return {
          id: n.id,
          name: n.name,
          blurb: n.blurb,
          prices: neighborGoods(n).map(({ good, i, sells, buys }) => {
            const g = content.goods[i]!;
            // carrierBuyPrice (what the carrier pays, where the neighbor sells) and carrierSellPrice, with one season and one renown read.
            const p = ns ? priceWith(n, ns, g.basePrice, good, (sells ?? buys)!, i, season) : null;
            return {
              good,
              buy:
                sells === undefined || p === null
                  ? null
                  : Math.max(1, Math.round((p * terms.buy * (100 - renown)) / 10000)),
              sell:
                buys === undefined || p === null
                  ? null
                  : Math.round((p * terms.sell * (100 + renown)) / 10000),
            };
          }),
        };
      }),
    log: state.trade.log.map((e) => ({ ...e, good: goodId(e.good) })),
    postId: post?.id ?? 0,
  };
}

export function nextRank(rank: RankId): RankId | null {
  const i = RANKS.indexOf(rank);
  return i >= 0 && i + 1 < RANKS.length ? RANKS[i + 1]! : null;
}

export function charterView(state: WorldState): CharterView {
  const c = state.charter;
  const def = content.charterById.get(c.charter);
  const waiting = boardWaiting(state);
  return {
    rank: c.rank,
    next: def?.rank ?? null,
    charter: c.charter,
    goals: (def?.goals ?? []).map((g, i) => {
      const value = c.progress[i] ?? 0;
      return { id: g.id, text: g.text, lane: g.lane, value, target: g.target, done: value >= g.target };
    }),
    ready: c.ready,
    history: c.history.map((h) => ({ ...h, seats: [...h.seats] })),
    // Callings earned through the Town Book, in order (R3C earns them).
    ...(state.townBook.callings.length > 0 && {
      callings: state.townBook.callings.map((id) => ({ id, name: content.callingById.get(id)?.name ?? id })),
    }),
    // The Town's lines: the Charters sealed so far, why the board is bare when it is, and what the
    // era opened once the Town's seal turned it.
    ...(c.sealed && c.sealed.length > 0 && { sealed: [...c.sealed] }),
    ...(waiting && { waiting }),
    ...(state.era.now !== 'old' && { era: eraView(state) }),
  };
}

export function innovationView(state: WorldState, id: string): InnovationView {
  const def = content.innovationById.get(id);
  const s = state.innovations.find((i) => i.id === id);
  const view: InnovationView = {
    id,
    name: def?.name ?? id,
    blurb: def?.blurb ?? '',
    progress: s ? (s.unlockedTick >= 0 ? 100 : s.progress) : 0,
    unlocked: (s?.unlockedTick ?? -1) >= 0,
  };
  if (s && s.unlockedTick >= 0) view.tick = s.unlockedTick;
  return view;
}

export function planView(p: Plan): PlanView {
  const view: PlanView = {
    id: p.id,
    name: p.name,
    by: p.by,
    tick: p.tick,
    items: p.items.map((i) => ({ cmd: i.cmd })),
    comments: p.comments.map((c) => ({ ...c })),
    seenBy: [...p.seenBy],
    status: p.status,
  };
  if (p.applied !== undefined) view.applied = p.applied;
  if (p.skipped !== undefined) view.skipped = p.skipped;
  return view;
}

/** Readable text for a request ("12 bread at the market stall by Summer day 3"). */
export function requestText(state: WorldState, r: SeatRequest): string {
  const a = r.ask;
  if (a.kind === 'text') return a.text;
  if (a.kind === 'charm') return `Charm ${a.target} ${charmPlace(state, a.x, a.z, a.radius)}`;
  const g = content.goodById.get(a.good);
  const at = a.at ? findById(state.buildings, a.at) : undefined;
  const place = at ? ` at the ${content.buildingById.get(at.def)?.name.toLowerCase() ?? 'building'}` : '';
  const c = calendar(a.byDay * TICKS_PER_DAY - START_HOUR * TICKS_PER_HOUR);
  return `${a.qty} ${g?.label ?? a.good}${place} by ${SEASON_NAMES[c.season]} day ${c.day}`;
}

/** "around the well", or "around (61, 53)" when no building stands near the spot. */
function charmPlace(state: WorldState, x: number, z: number, radius: number): string {
  let best: string | null = null;
  let bestD = (radius + 2) * (radius + 2) + 1;
  for (const b of state.buildings) {
    const def = content.buildingById.get(b.def);
    if (!def) continue;
    const dx = Math.max(0, b.x - x, x - (b.x + def.size[0] - 1));
    const dz = Math.max(0, b.z - z, z - (b.z + def.size[1] - 1));
    const d = dx * dx + dz * dz;
    if (d < bestD) {
      bestD = d;
      best = def.name.toLowerCase();
    }
  }
  return best ? `around the ${best}` : `around (${x}, ${z})`;
}

/**
 * How close a goods or charm request is: units of the good at the place (the whole town when
 * it names none), or the average charm over the area. Text requests have none.
 */
export function requestProgress(
  state: WorldState,
  r: SeatRequest,
): { value: number; target: number } | undefined {
  const a = r.ask;
  if (a.kind === 'goods') {
    const g = content.goodIndex.get(a.good);
    if (g === undefined) return { value: 0, target: a.qty };
    let value = 0;
    if (a.at) {
      const rt = findById(state.buildings, a.at)?.rt;
      value = rt ? (rt.store[g] ?? 0) + (rt.output[g] ?? 0) : 0;
    } else {
      for (const b of state.buildings) {
        if (b.rt && b.stage === 'built') value += (b.rt.store[g] ?? 0) + (b.rt.output[g] ?? 0);
      }
    }
    return { value, target: a.qty };
  }
  if (a.kind === 'charm') {
    return { value: Math.round(charmAt(state, [a.x, a.z, a.x, a.z], undefined, a.radius)), target: a.target };
  }
  return undefined;
}

export function requestView(state: WorldState, r: SeatRequest): RequestView {
  const view: RequestView = {
    id: r.id,
    from: r.from,
    ask: { ...r.ask },
    text: requestText(state, r),
    tick: r.tick,
    status: r.status,
    closedTick: r.closedTick,
  };
  const progress = r.status === 'open' ? requestProgress(state, r) : undefined;
  if (progress) view.progress = progress;
  return view;
}

export function storyView(state: WorldState, s: StoryState): StoryView {
  const arc = content.storyById.get(s.arc);
  const c = arc?.character;
  const view: StoryView = {
    arc: s.arc,
    name: c ? `${c.given} ${c.family}` : s.arc,
    species: c?.species ?? '',
    residentId: s.residentId,
    step: s.step,
    steps: arc?.steps.length ?? 0,
  };
  const step = arc && s.step >= 0 ? arc.steps[s.step] : undefined;
  // The step's own hint, or its solo one while only one seat has ever joined (stepAsk).
  if (step) view.hint = stepAsk(state, step).hint;
  // A step told in parts carries each part's words and whether it is done now.
  if (step?.parts) {
    const r = s.residentId ? findById(state.residents, s.residentId) : undefined;
    const bind = r ? bindFor(state, r) : {};
    view.parts = step.parts.map((p) => ({ lane: p.lane, text: p.text, done: evaluate(state, p.goal, bind) }));
  }
  return view;
}

/** The letter for a story's current step: the hello before step 0, each step's letter, the finale. */
export function storyLetter(state: WorldState, s: StoryState, step: number): LetterView {
  const arc = content.storyById.get(s.arc);
  const r = s.residentId ? findById(state.residents, s.residentId) : undefined;
  const from = r ? residentName(r) : arc ? `${arc.character.given} ${arc.character.family}` : '';
  const steps = arc?.steps.length ?? 0;
  const raw = !arc
    ? ''
    : step < 0
      ? arc.hello
      : step >= steps
        ? arc.finale.letter
        : (arc.steps[step]?.letter ?? '');
  return {
    arc: s.arc,
    from,
    residentId: s.residentId,
    text: raw.split('{town}').join(state.settings.townName),
    tick: state.tick,
    step,
  };
}

export function lotById(state: WorldState, id: EntityId): Lot | undefined {
  return findById(state.lots, id);
}
