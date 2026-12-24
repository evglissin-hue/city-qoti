// Everything the card table says that is not printed on a card: the line at its edge, what time there is
// left, who is across from you and what they are up to, and the slips beside the season's two. A valley of
// one reads of whoever sits across, and never of a partner. Plain functions, so every line can be read in
// a test.
import { suitById, undertakingById } from '@qoti/content';
import {
  DAYS_PER_SEASON,
  type DraftRound,
  type DraftView,
  type HandView,
  SEASON_NAMES,
  type SeasonHandView,
  type SeatId,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type UndertakenView,
} from '@qoti/sim';
import { sideOf, tableOf, type Table } from './tableState';

/** Whoever is across the table. */
export interface Other {
  /** In full ("Marigold Fenwick"), and as you would call them. */
  name: string;
  short: string;
  /** Another founder, one of the town's in a valley of one, or one of the town's in the founder's chair. */
  kind: 'founder' | 'neighbor' | 'lent';
  /** A founder who is in town now. The town's own always are. */
  here: boolean;
  /** Whose chair it is, when it is lent. */
  chairOf?: string;
  color?: number;
}

const shortOf = (name: string): string => name.split(' ')[0] ?? name;

interface Seated {
  seat: SeatId;
  name: string;
  color: number;
  connected: boolean;
}

/** Who that is, for the seat looking. */
export function otherAt(d: DraftView, seat: SeatId, seats: readonly Seated[]): Other {
  const there = d.sits[sideOf(d.sits, seat) === 0 ? 1 : 0];
  const helper = d.helper?.name ?? 'A neighbor';
  if (there === -1) return { name: helper, short: shortOf(helper), kind: 'neighbor', here: true };
  const s = seats.find((x) => x.seat === there);
  const name = s?.name || `Player ${there + 1}`;
  if (d.lent.includes(there))
    return { name: helper, short: shortOf(helper), kind: 'lent', here: true, chairOf: name };
  return { name, short: name, kind: 'founder', here: s?.connected ?? false, color: s?.color };
}

/** Who would sit in for a founder who is away. */
function standIn(d: DraftView): string {
  return d.helper?.name ?? 'somebody from the lane';
}

/** "First time round": what the slip in the middle of the table says. */
export const ROUND_WORDS: Readonly<Record<DraftRound, string>> = {
  1: 'First time round',
  2: 'Second time round',
  3: 'Last time round',
  4: 'Lay one down',
};

const TO_DO: Readonly<Record<DraftRound, string>> = {
  1: 'Keep one. The other three go across the table.',
  2: 'These three came across. Keep one and pass two.',
  3: 'Keep one of the two. The other goes back in the drawer.',
  4: 'Lay one of your three face down. That and the one across from it are the season.',
};

/** Both have chosen, and the cards are about to move. */
const BOTH = [
  'Both chosen, and across they go.',
  'Both chosen, and across they go again.',
  'Both chosen. The rest go in the drawer.',
];

const dayOf = (tick: number): number => Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);

/** "at six tomorrow", "at noon": an hour of today or the next day. */
function whenWords(at: number, now: number, hour: string): string {
  return dayOf(at) > dayOf(now) ? `${hour} tomorrow` : hour;
}

/** The line at the table's edge: what is wanted now, and of whom. */
export function edgeWords(d: DraftView, seat: SeatId, other: Other, tick: number): string {
  const t = tableOf(d, seat);
  if (t.mine.picked === null) {
    const todo = TO_DO[t.round];
    if (d.lent.includes(seat))
      return `${standIn(d)} has been keeping your chair warm, and gets up when you choose. ${todo}`;
    if (t.theirs.picked !== null && other.kind === 'founder')
      return `${todo} ${other.short} has ${t.round === 4 ? 'laid one down' : 'chosen'}.`;
    return todo;
  }
  if (t.theirs.picked !== null) return t.round === 4 ? 'Both are down. Over they go.' : BOTH[t.round - 1]!;
  const what = t.round === 4 ? 'It is down.' : 'Put by.';
  if (!other.here)
    return `${what} ${other.name} is away, and the cards will keep. ${standIn(d)} sits in for them ${whenWords(d.sitsIn, tick, 'at six')}.`;
  return `${what} ${other.short} is still choosing, so you may think again.`;
}

/** How long the cards lie there. */
export function untilWords(d: DraftView, tick: number): string {
  return `They lie here until ${whenWords(d.closes, tick, 'noon')}.`;
}

/** What whoever is across is up to, on the plate before them. */
export function doingWords(t: Table, other: Other, lifting: boolean): string {
  if (other.kind === 'lent') return `in ${other.chairOf ?? 'the other'}'s chair`;
  if (!other.here) return 'is away';
  if (t.theirs.picked !== null) return t.round === 4 ? 'has laid one down' : 'has chosen';
  return lifting ? 'has one up' : 'is choosing';
}

/** The front half of a season's name, as a card gives it. */
export function leadOf(card: string, season: number): string {
  return (undertakingById.get(card)?.lead ?? '').split('{Season}').join(SEASON_NAMES[season % 4]!);
}

/** "Two Moons. They belong together, and leave half as much again." */
export function pairingWords(suit: string | undefined): string | null {
  const def = suit ? suitById.get(suit) : undefined;
  return def ? `Two ${def.many}: they belong together, and leave half as much again.` : null;
}

// --- The season's two ------------------------------------------------------------------------------

/** Who laid it, for the seat looking. */
export function laidBy(
  u: Pick<UndertakenView, 'by'>,
  s: Pick<SeasonHandView, 'helper'>,
  seat: SeatId,
  seats: readonly Pick<Seated, 'seat' | 'name'>[],
): string {
  if (u.by === seat) return 'You laid this';
  if (u.by === -1) return s.helper ? `${s.helper} laid this` : 'The town laid this';
  return `${seats.find((x) => x.seat === u.by)?.name || `Player ${u.by + 1}`} laid this`;
}

/** The word on an undertaking's slip about how it stands, or null while it is simply under way. */
export function standingWords(u: UndertakenView): string | null {
  if (u.kept === true) return 'Brought off';
  if (u.kept === false) return 'Not this time';
  if (u.broken) return 'Past saving';
  if (u.met) return u.fewer ? 'As it stands, it will do' : 'As it stands, it is done';
  return null;
}

/** What a gift toward it is called on its button. */
export function giveWords(what: Gift, n: number): string {
  if (what === 'basket') return 'Send a basket round';
  return what === 'coins' ? `Put in ${n} coins` : `Send ${n} of food`;
}

type Gift = NonNullable<UndertakenView['give']>['what'];

/** Why there is nothing to give. */
export function nothingToGive(what: Gift): string {
  if (what === 'basket') return 'No more baskets today.';
  return what === 'coins' ? 'The purse has nothing to spare.' : 'The larder has nothing to spare.';
}

const FEW = ['no', 'one', 'two', 'three', 'four', 'five', 'six'] as const;

/** The line at the table's edge once the season is laid. */
export function seasonWords(s: SeasonHandView, tick: number): string {
  if (s.cards.every((u) => u.kept !== undefined))
    return 'Judged, and written in the Chronicle. The cards go back in the drawer at midnight.';
  const days = dayOf(s.judged) - dayOf(tick);
  const when = days <= 0 ? 'tonight' : days === 1 ? 'tomorrow night' : `in ${FEW[days] ?? days} nights' time`;
  return `It is judged at eleven on the last evening, ${when}.`;
}

// --- The thing on the table that opens it ----------------------------------------------------------

/** What it says when the pointer rests on it. */
export function objectTitle(h: HandView | null, seat: SeatId, seats: readonly Seated[]): string {
  if (h?.draft) {
    const t = tableOf(h.draft, seat);
    const other = otherAt(h.draft, seat, seats);
    if (t.mine.picked !== null)
      return other.here
        ? `The cards are on the table. You have chosen, and ${other.short} is thinking.`
        : `The cards are on the table. You have chosen, and ${other.short} is away.`;
    if (t.theirs.picked !== null && other.kind === 'founder')
      return `The cards are on the table, and ${other.short} is waiting for you.`;
    return t.round === 1
      ? 'The cards are on the table, four each. The season wants a shape.'
      : `The cards are on the table. ${ROUND_WORDS[t.round]}.`;
  }
  const s = h?.season;
  if (!s) return 'The cards';
  return [`${s.name}.`, ...s.cards.map((u) => `${nameOf(u.card)}: ${u.count}`)].join('\n');
}

export function nameOf(card: string): string {
  return undertakingById.get(card)?.name ?? card;
}

/**
 * What would make it worth picking up again: a hand dealt, cards come across, the other side waiting, the
 * season laid, one brought off or lost, the judging. Counts that tick are not news.
 */
export function objectNews(h: HandView | null, seat: SeatId): string {
  if (h?.draft) {
    const t = tableOf(h.draft, seat);
    return `deal:${t.season}:${t.round}${t.theirs.picked !== null && t.theirs.sits !== -1 ? ':waiting' : ''}`;
  }
  const s = h?.season;
  if (!s) return '';
  return `season:${s.season}:${s.cards.map((u) => (u.kept !== undefined ? 'judged' : u.broken ? 'lost' : '')).join()}`;
}

/** The day of the season a tick is in, 1 to 6, for the season card's words. */
export function seasonDay(tick: number): number {
  return (dayOf(tick) % DAYS_PER_SEASON) + 1;
}
