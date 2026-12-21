// The trade contracts system (docs/build/i4-wave-notes.md, Rulings 32 to 34; The order of a day):
// hourly at 54 minutes past, with work at two hours only.
// - 09:54, every day from Town rank: offers left unanswered for `waitDays` lapse. Then, on the
//   season's offer days with a post office standing, the neighbors write: up to `openMax` offers
//   open at once, one a neighbor that trades with the town, each for a good the town made last
//   season that the neighbor buys and the carrier sells (never wool or coal, never a good kept), not
//   already under contract. Who writes and for what is chosen by a hash of the seed, the day and the
//   neighbor (no RNG stream). The amount is a share of last season's making, and no more than the
//   town could send by the deadline (`sendable`); the price a unit is above what the cart would get,
//   and the fee a unit short a share of the price; the deadline falls in the next season.
// - 10:00, the carrier (systems/carrier): a contract's goods go first on the cart's room out, from
//   stock above the family's reserve and winter mark, paid on delivery.
// - 23:54: a contract fully sent, or at its deadline, is judged. Kept: renown and the count. Short:
//   the fee for each unit missing, from coins in hand only (the rest is waived), and a little renown.
//   Both send a letter. Closed contracts stay on the list for CLOSED_KEEP_DAYS, then go.
import { content } from '@qoti/content';
import { DAYS_PER_SEASON, TICKS_PER_HOUR } from '../../constants';
import type { Agreement, System, TickCtx, WorldState } from '../../contracts';
import { cyrb128 } from '../../rng/cyrb128';
import { isStandard } from '../../state/hamlet';
import { goodOpen, rankAtLeast } from '../../state/village';
import { regionalPrice } from '../../view/village';
import { agreementViews, contractSpare } from '../../view/agreements';
import { siteTotal } from '../../view/tradePage';
import { balanceStock, familyUses } from '../market/balances';
import { keptReason } from '../carrier/first';
import { carrierSellPrice, neighborTrades } from '../carrier/terms';
import { coinsText } from '../economy';
import { book } from '../economy/api';
import { emitMoney } from '../economy/emit';
import { dayIndex, hourOf } from '../economy/time';
import { addRenown } from '../renown/api';
import { owed, postOfficeStands } from './api';
import { dayText, winterDay } from './time';

/** The hour offers come (before the cart at 10:00) and the hour deadlines are judged. */
export const OFFER_HOUR = 9;
export const JUDGE_HOUR = 23;
/** Days a closed contract stays on the list (for the trade page and the post office). */
export const CLOSED_KEEP_DAYS = DAYS_PER_SEASON;

const isOpen = (a: Agreement): boolean => a.status === 'offered' || a.status === 'accepted';

/** The day a closed contract closed: its deadline, or the day its offer lapsed or was turned down. */
function closedOn(a: Agreement): number {
  return a.status === 'kept' || a.status === 'short'
    ? a.deadline
    : a.offeredDay + content.agreements.waitDays;
}

/** The good a neighbor would ask for today (an index), or -1, with its hash for the order of asking. */
function askOf(
  state: WorldState,
  day: number,
  neighbor: string,
  taken: readonly number[],
  canSend: (good: number) => number,
): { good: number; amount: number; order: number } | null {
  const def = content.neighborById.get(neighbor);
  const made = state.economy.lastSeason?.produced;
  if (!def || !made) return null;
  const tuning = content.agreements;
  const goods: [good: number, amount: number][] = [];
  for (const [id] of def.buys) {
    const g = content.goodIndex.get(id);
    if (g === undefined || taken.includes(g) || !goodOpen(state, g)) continue;
    // The carrier must sell it: wool and coal are inputs, and a family kept back stays kept.
    if (keptReason(state, g) !== null) continue;
    // A share of last season's making, and no more than the town could send by the deadline.
    const amount = Math.min(Math.floor(((made[g] ?? 0) * tuning.amountPermille) / 1000), canSend(g));
    if (amount >= tuning.amountMin) goods.push([g, amount]);
  }
  if (goods.length === 0) return null;
  // In goods order, so the hash picks the same good whatever order the neighbor lists them in.
  goods.sort((a, b) => a[0] - b[0]);
  const h = cyrb128(`${state.seed}:agreement:${day}:${neighbor}`);
  const [good, amount] = goods[(h[0]! >>> 0) % goods.length]!;
  return { good, amount, order: h[1]! >>> 0 };
}

/**
 * Units of a good the town could send by a deadline `days` off, as the offers read it (cached per
 * good for the call): what it holds now above the family's reserve and winter mark, and what the cart
 * carried out of it a day over the carrier's record, for each day to come. So a neighbor never asks a
 * town for the bread it eats.
 */
export function sendable(state: WorldState, days: number): (good: number) => number {
  const sites = siteTotal(state);
  const stock = balanceStock(state);
  const uses = familyUses(state, sites);
  const rows = state.carrier.sold;
  const memo = new Map<number, number>();
  return (good) => {
    let n = memo.get(good);
    if (n === undefined) {
      let sold = 0;
      for (const row of rows) sold += row[good] ?? 0;
      const coming = rows.length > 0 ? Math.floor((sold * days) / rows.length) : 0;
      n = contractSpare(state, good, stock, uses, sites) + coming;
      memo.set(good, n);
    }
    return n;
  };
}

/** The price a unit a neighbor offers for a good: a share of its regional price, and above the cart's. */
export function offerPrice(state: WorldState, neighbor: string, good: number): number {
  const regional = regionalPrice(state, neighbor, good) ?? content.goods[good]!.basePrice;
  const cart = carrierSellPrice(state, neighbor, good) ?? 0;
  return Math.max(cart + 1, Math.round((regional * content.agreements.pricePermille) / 1000));
}

/** The neighbors' offers for today, when it is an offer day. Returns the offers made. */
export function offerAgreements(state: WorldState, ctx: TickCtx): Agreement[] {
  const tuning = content.agreements;
  const day = dayIndex(state.tick);
  if (!tuning.offerDays.includes((day % DAYS_PER_SEASON) + 1)) return [];
  if (!rankAtLeast(state, 'town') || !postOfficeStands(state)) return [];
  const list = state.agreements.list;
  let slots = tuning.openMax;
  const taken: number[] = [];
  const writing = new Set<string>();
  for (const a of list) {
    if (a.status === 'offered') slots--;
    if (isOpen(a)) {
      taken.push(a.good);
      writing.add(a.neighbor);
    }
  }
  if (slots <= 0) return [];
  const canSend = sendable(state, tuning.deadlineDays);
  const asks: { neighbor: string; good: number; amount: number; order: number }[] = [];
  for (const def of content.neighbors) {
    // A neighbor with a contract open waits for it to close before it writes again.
    if (writing.has(def.id) || !neighborTrades(state, def.id)) continue;
    const ask = askOf(state, day, def.id, taken, canSend);
    if (ask) asks.push({ neighbor: def.id, ...ask });
  }
  asks.sort((a, b) => a.order - b.order || (a.neighbor < b.neighbor ? -1 : 1));
  const made: Agreement[] = [];
  for (const ask of asks) {
    if (made.length >= slots) break;
    if (taken.includes(ask.good)) continue;
    taken.push(ask.good);
    const price = offerPrice(state, ask.neighbor, ask.good);
    const a: Agreement = {
      id: state.agreements.next++,
      neighbor: ask.neighbor,
      good: ask.good,
      amount: ask.amount,
      price,
      fee: Math.max(1, Math.round((price * tuning.feePermille) / 1000)),
      offeredDay: day,
      deadline: day + tuning.deadlineDays,
      status: 'offered',
      delivered: 0,
    };
    list.push(a);
    made.push(a);
    ctx.events.push({ e: 'notify', kind: 'letter', text: offerLetter(a) });
  }
  return made;
}

/** The letter that brings an offer. */
export function offerLetter(a: Agreement): string {
  const name = content.neighborById.get(a.neighbor)?.name ?? a.neighbor;
  const good = content.goods[a.good]!.name.toLowerCase();
  const winter = winterDay(a.deadline)
    ? ' Mind the calendar: snow can shut the pass in winter, and the cart with it.'
    : '';
  return (
    `${name} offers a contract: ${a.amount} ${good} by ${dayText(a.deadline)}, at ${coinsText(a.price)} each. ` +
    `Fall short and it is ${coinsText(a.fee)} for each one missing.${winter}`
  );
}

/** Offers left unanswered for `waitDays` lapse. True when any did. */
export function lapseOffers(state: WorldState): boolean {
  const day = dayIndex(state.tick);
  let changed = false;
  for (const a of state.agreements.list) {
    if (a.status === 'offered' && day - a.offeredDay >= content.agreements.waitDays) {
      a.status = 'lapsed';
      changed = true;
    }
  }
  return changed;
}

/** Judges each contract sent in full, or at its deadline today. True when any was judged. */
export function judgeAgreements(state: WorldState, ctx: TickCtx): boolean {
  const day = dayIndex(state.tick);
  const tuning = content.agreements;
  let changed = false;
  let paid = false;
  for (const a of state.agreements.list) {
    if (a.status !== 'accepted') continue;
    const short = owed(a);
    if (short > 0 && day < a.deadline) continue;
    changed = true;
    const name = content.neighborById.get(a.neighbor)?.name ?? a.neighbor;
    const good = content.goods[a.good]!.name.toLowerCase();
    if (short === 0) {
      a.status = 'kept';
      state.agreements.kept++;
      addRenown(state, ctx, tuning.renownKept, 'agreement');
      ctx.events.push({
        e: 'notify',
        kind: 'letter',
        text: `${name} writes that all ${a.amount} ${good} arrived as agreed, and that it will remember the town kindly.`,
      });
      continue;
    }
    a.status = 'short';
    state.agreements.short++;
    // The fee from coins in hand only: what the treasury cannot pay is waived, never borrowed.
    const fee = Math.min(short * a.fee, Math.max(0, state.economy.treasury));
    if (fee > 0) {
      book(state, 'forfeits', fee);
      paid = true;
    }
    addRenown(state, ctx, -tuning.renownShort, 'agreement');
    const owes =
      fee === 0
        ? `It waives the fee for the ${short} that never came, having seen the state of the books.`
        : fee < short * a.fee
          ? `It takes ${coinsText(fee)} for the ${short} that never came, and waives the rest, having seen the state of the books.`
          : `It takes ${coinsText(fee)} for the ${short} that never came.`;
    ctx.events.push({
      e: 'notify',
      kind: 'letter',
      text: `${name} counted ${a.delivered} ${good} of the ${a.amount} agreed. ${owes}`,
    });
  }
  if (paid) emitMoney(state, ctx);
  return changed;
}

/** Drops closed contracts older than CLOSED_KEEP_DAYS. */
function prune(state: WorldState): void {
  const day = dayIndex(state.tick);
  const list = state.agreements.list;
  for (let i = list.length - 1; i >= 0; i--) {
    const a = list[i]!;
    if (!isOpen(a) && day - closedOn(a) > CLOSED_KEEP_DAYS) list.splice(i, 1);
  }
}

export const agreements: System = {
  id: 'agreements',
  order: 47,
  every: TICKS_PER_HOUR,
  // 54 minutes past the hour.
  offset: Math.floor((TICKS_PER_HOUR * 54) / 60),
  tick(state, ctx) {
    const hour = hourOf(state.tick);
    if (hour !== OFFER_HOUR && hour !== JUDGE_HOUR) return;
    if (!isStandard(state) || !rankAtLeast(state, 'town')) return;
    let changed = false;
    if (hour === OFFER_HOUR) {
      const before = state.agreements.list.length;
      prune(state);
      changed = state.agreements.list.length !== before;
      if (lapseOffers(state)) changed = true;
      if (offerAgreements(state, ctx).length > 0) changed = true;
    } else if (judgeAgreements(state, ctx)) changed = true;
    if (changed) ctx.events.push({ e: 'agreements.updated', a: agreementViews(state) });
  },
};
