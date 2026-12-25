// The draft (docs/spec/23-two-at-the-table.md, 6). Four cards a side; keep one and pass the rest across,
// three times round (the last goes back in the drawer), then each lays one of their three face down and
// they are turned over together. Each side chooses in its own time and may change its mind until the other
// has chosen; the command that brings the second choice moves the table on, so it all works while the
// clock is stopped. A resident plays the other hand for a founder on their own, takes the chair of a seat
// that is not here when the second morning comes (or as soon as whoever is here asks them to), and by noon
// has played whatever is still unplayed. A seat that comes back finds its hand as it stands, and plays on.
import { HAND, type UndertakingDef, undertakingById, undertakings } from '@qoti/content';
import type { DealtCard, Draft, RejectReason, Resident, SeatId, TickCtx, WorldState } from '../../contracts';
import { rollOrder } from '../../rng/roll';
import { findById } from '../../state/entities';
import { soloValley } from '../guide/tasks';
import { otherHand } from '../table/standIn';
import { emitHand } from './emit';
import { introLetter } from './letter';
import { seasonNow } from './measure';
import { ruleOf } from './rules';
import { layDown } from './season';
import { closesAt, helped, type Side, sideOf, SIDES, sitsInAt } from './sides';
import { likesLeast, prefers } from './taste';

// --- The deal ------------------------------------------------------------------------------------

/** Every card of the season this town can be asked for now, printed for it, in the deck's order. */
export function dealable(state: WorldState): DealtCard[] {
  const { season } = seasonNow(state);
  const out: DealtCard[] = [];
  for (const def of undertakings) {
    if (!def.seasons.includes(season)) continue;
    const asked = ruleOf(def.id)?.ask(state, def);
    if (asked) out.push({ card: def.id, ...asked });
  }
  return out;
}

/**
 * The eight cards of a deal, or fewer when the town has fewer to be asked for: never one played in the
 * last `HAND.rest` seasons or dealt last time while there are enough without, two at the least for
 * either lane, and otherwise as the seed has it.
 */
export function drawCards(state: WorldState, from: readonly DealtCard[] = dealable(state)): DealtCard[] {
  const now = seasonNow(state).index;
  const played = new Set<string>();
  for (const p of state.hand.past)
    if (now - p.season <= HAND.rest) for (const [id] of p.cards) played.add(id);
  const back = (id: string) => (played.has(id) ? 2 : state.hand.seen.includes(id) ? 1 : 0);
  const order = rollOrder(state, 'hand-deal', from, now);
  order.sort((a, b) => back(a.card) - back(b.card));
  const want = 2 * HAND.cards;
  const out: DealtCard[] = [];
  for (const lane of ['hearth', 'ledger'] as const) {
    for (const c of order) {
      if (out.filter((x) => laneOf(x) === lane).length >= SIDES.length) break;
      if (laneOf(c) === lane) out.push(c);
    }
  }
  for (const c of order) if (out.length < want && !out.includes(c)) out.push(c);
  return out;
}

function laneOf(c: DealtCard): UndertakingDef['lane'] {
  return undertakingById.get(c.card)!.lane;
}

/** The deal shared out: a card for either lane to each side, and the rest turn about. */
function share(cards: readonly DealtCard[]): [string[], string[]] {
  const hands: [string[], string[]] = [[], []];
  let turn = 0;
  for (const c of cards) {
    hands[turn as Side].push(c.card);
    turn = 1 - turn;
  }
  return hands;
}

/** The first morning of a season: deals the hand. False when the town has too few cards to be asked for. */
export function openDraft(state: WorldState, ctx: TickCtx): boolean {
  const cards = drawCards(state);
  if (cards.length < 2 * HAND.cards) return false;
  const now = seasonNow(state);
  const seats = state.seats.map((s) => s.seat).sort((a, b) => a - b);
  const first = seats[0];
  if (first === undefined) return false;
  const helper = otherHand(state);
  const d: Draft = {
    season: now.index,
    opened: now.today,
    round: 1,
    sits: [first, soloValley(state) ? -1 : (seats[1] ?? -1)],
    helper: helper?.id ?? 0,
    hands: share(cards),
    kept: [[], []],
    picked: [null, null],
    lent: [],
    dealt: cards.map((c) => ({ ...c })).sort((a, b) => (a.card < b.card ? -1 : 1)),
  };
  if (state.hand.past.length === 0 && state.hand.seen.length === 0) introLetter(state, ctx, d);
  state.hand.draft = d;
  state.hand.seen = d.dealt.map((c) => c.card);
  helperPlays(state, d);
  emitHand(state, ctx);
  return true;
}

// --- The table -----------------------------------------------------------------------------------

/** Why a seat may not keep this card now, or null. */
export function keepBlocked(state: WorldState, seat: SeatId, card: unknown): RejectReason | null {
  const d = state.hand.draft;
  if (typeof card !== 'string') return 'INVALID';
  if (!d) return 'TOO_LATE';
  const side = sideOf(d, seat);
  if (side < 0) return 'NOT_ALLOWED';
  if (d.round === 4) return 'TOO_LATE';
  return d.hands[side as Side].includes(card) ? null : 'NOT_FOUND';
}

/** Why a seat may not lay this card now, or null. */
export function layBlocked(state: WorldState, seat: SeatId, card: unknown): RejectReason | null {
  const d = state.hand.draft;
  if (typeof card !== 'string') return 'INVALID';
  if (!d) return 'TOO_LATE';
  const side = sideOf(d, seat);
  if (side < 0) return 'NOT_ALLOWED';
  if (d.round !== 4) return 'NOT_READY';
  return d.kept[side as Side].includes(card) ? null : 'NOT_FOUND';
}

/** A seat's choice for the round, kept or laid (it may be made again until the other side has chosen). */
export function choose(state: WorldState, ctx: TickCtx, seat: SeatId, card: string): void {
  const d = state.hand.draft!;
  const side = sideOf(d, seat) as Side;
  // Whoever has been playing for them gets up.
  d.lent = d.lent.filter((s) => s !== seat);
  d.picked[side] = card;
  advance(state, ctx, d);
  emitHand(state, ctx);
}

/** Why the helper may not be asked to the other chair, or null. */
export function sitBlocked(state: WorldState, seat: SeatId): RejectReason | null {
  const d = state.hand.draft;
  if (!d) return 'TOO_LATE';
  const side = sideOf(d, seat);
  if (side < 0) return 'NOT_ALLOWED';
  const other = d.sits[1 - side]!;
  if (other === -1 || d.lent.includes(other)) return 'ALREADY_SET';
  return state.time.connected.includes(other) ? 'NOT_ALLOWED' : null;
}

/** The helper takes a seat's chair until it comes back to the table. */
export function sitIn(state: WorldState, ctx: TickCtx, seat: SeatId): void {
  const d = state.hand.draft!;
  lend(state, d, seat);
  advance(state, ctx, d);
  emitHand(state, ctx);
}

function lend(state: WorldState, d: Draft, seat: SeatId): void {
  if (!d.lent.includes(seat)) d.lent = [...d.lent, seat].sort((a, b) => a - b);
  if (!helperOf(state, d)) d.helper = otherHand(state)?.id ?? 0;
  helperPlays(state, d);
}

function helperOf(state: WorldState, d: Draft): Resident | undefined {
  return d.helper ? findById(state.residents, d.helper) : undefined;
}

/**
 * The helper chooses at whichever side is theirs to play. In somebody else's chair they play gently, and
 * on both sides of a table nobody has come to.
 */
function helperPlays(state: WorldState, d: Draft): void {
  const r = helperOf(state, d);
  for (const side of SIDES) {
    if (d.picked[side] !== null || !helped(d, side)) continue;
    const cards = d.round === 4 ? d.kept[side] : d.hands[side];
    d.picked[side] = prefers(
      state,
      r,
      cards,
      d.kept[side],
      d.season * 4 + d.round,
      d.sits[side] !== -1 || d.lent.length > 0,
    );
  }
}

/** Moves the table on while both sides have chosen. */
function advance(state: WorldState, ctx: TickCtx, d: Draft): void {
  while (d.picked[0] !== null && d.picked[1] !== null) {
    if (d.round === 4) {
      layDown(state, ctx, d);
      return;
    }
    const left = SIDES.map((side) => d.hands[side].filter((c) => c !== d.picked[side]));
    // What the helper passes, they have a word to say about, to whoever is about to read it.
    delete d.says;
    const theirs = SIDES.filter((side) => helped(d, side));
    if (theirs.length === 1 && d.round < HAND.rounds) {
      const said = likesLeast(helperOf(state, d), left[theirs[0]!]!);
      if (said) d.says = said;
    }
    for (const side of SIDES) d.kept[side].push(d.picked[side]!);
    d.hands = d.round < HAND.rounds ? [left[1]!, left[0]!] : [[], []];
    d.picked = [null, null];
    d.round = (d.round + 1) as Draft['round'];
    helperPlays(state, d);
  }
}

// --- Waiting -------------------------------------------------------------------------------------

/** Every hour a hand is on the table: the helper sits in for whoever is not here, and in the end plays it out. */
export function waitAtTable(state: WorldState, ctx: TickCtx): void {
  const d = state.hand.draft;
  if (!d) return;
  if (state.tick >= closesAt(d)) {
    while (state.hand.draft === d) {
      for (const side of SIDES) {
        const who = d.sits[side];
        if (d.picked[side] === null && who !== -1) lend(state, d, who);
      }
      advance(state, ctx, d);
    }
    emitHand(state, ctx);
    return;
  }
  if (state.tick < sitsInAt(d)) return;
  for (const who of d.sits)
    if (who !== -1 && !d.lent.includes(who) && !state.time.connected.includes(who)) {
      sitIn(state, ctx, who);
      if (state.hand.draft !== d) return;
    }
}
