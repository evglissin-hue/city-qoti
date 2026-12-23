// The table as it stands (docs/spec/23-two-at-the-table.md, 5), read from the Mirror: whether the hall is
// open, whose hands lie where, what the line at the table's edge says, and the seal that came down while
// this screen was looking. The sim keeps no meeting once it is settled, so what was on the table is kept
// here, for the rest of the season, so that a seat who comes back finds how it went.
import { signal } from '@preact/signals';
import { BETWEEN, content, customById, petitionById } from '@qoti/content';
import {
  DAYS_PER_SEASON,
  type Meeting,
  type MeetingSide,
  type MeetingView,
  type SeatView,
  type SettledCustom,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
} from '@qoti/sim';
import type { Session } from '../../app/session';

/** What happened at the table while this browser watched: the petition as it lay, and what it became. */
export interface Sealed {
  meeting: Meeting;
  row: SettledCustom;
  side: 0 | 1;
}

/** The last petition on this table and, once it is settled, how; by valley, so two valleys never mix. */
const kept = signal<{ valley: string; meeting: Meeting | null; sealed: Sealed | null }>({
  valley: '',
  meeting: null,
  sealed: null,
});

/**
 * Notes what the Mirror says of the meeting (the panel calls it whenever that changes): the petition on
 * the table, and the row it left when it was settled.
 */
export function watchTable(valley: string, view: MeetingView | null): void {
  const was = kept.peek().valley === valley ? kept.peek() : { valley, meeting: null, sealed: null };
  const now = view?.now ?? null;
  if (now) {
    kept.value = { valley, meeting: now, sealed: null };
    return;
  }
  const { meeting } = was;
  const row = view?.settled[view.settled.length - 1];
  if (!meeting || was.sealed || !row || row.petition !== meeting.petition) {
    if (was !== kept.peek()) kept.value = was;
    return;
  }
  const side = meeting.sides[0].custom === row.id ? 0 : 1;
  // The hand that brought them together never reached this screen as a hand: it is on the seal.
  const hands = row.seats.map((seat): [typeof seat, 0 | 1] => [seat, side]);
  kept.value = { valley, meeting: null, sealed: { meeting: { ...meeting, hands }, row, side } };
}

/** What was sealed at this table this season, or null. */
export function sealedAt(session: Session): Sealed | null {
  const { valley, sealed } = kept.value;
  if (valley !== session.target.valleyId || !sealed) return null;
  return seasonOf(session.mirror.tick.value) === sealed.meeting.season ? sealed : null;
}

/** A test's, and a debug page's, way to start over. */
export function clearTable(): void {
  kept.value = { valley: '', meeting: null, sealed: null };
}

const OFFSET = 6 * TICKS_PER_HOUR;
export const dayOf = (tick: number): number => Math.floor((tick + OFFSET) / TICKS_PER_DAY);
const seasonOf = (tick: number): number => Math.floor(dayOf(tick) / DAYS_PER_SEASON);

/** One seat at the table. */
export interface Chair {
  seat: number;
  name: string;
  color: number;
  /** This screen's own. */
  mine: boolean;
  /** In town now. */
  here: boolean;
  /** The side its hand lies on, or null while it is off the table. */
  hand: 0 | 1 | null;
  /** The side it was dealt to argue, or null in a valley of one. */
  argues: 0 | 1 | null;
}

/** The seats, lowest first, as they sit: the same way round on both screens. */
export function chairs(m: Meeting, seats: readonly SeatView[], me: number): Chair[] {
  return [...seats]
    .sort((a, b) => a.seat - b.seat)
    .map((s) => ({
      seat: s.seat,
      name: s.name || `Player ${s.seat + 1}`,
      color: s.color,
      mine: s.seat === me,
      here: s.connected,
      hand: m.hands.find(([seat]) => seat === s.seat)?.[1] ?? null,
      argues: m.dealt.find(([seat]) => seat === s.seat)?.[1] ?? null,
    }));
}

/** A sentence of the petition's with its words in ("the old oak" on "Mill Lane"). */
export function filled(text: string, words: Meeting['words'], town: string): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const small = name.charAt(0).toLowerCase() + name.slice(1);
    const value = small === 'town' ? town : words.find(([k]) => k === small)?.[1];
    if (value === undefined) return whole;
    return small === name ? value : value.charAt(0).toUpperCase() + value.slice(1);
  });
}

/** Everything a sheet on the board says about its side beyond what the sim keeps. */
export interface SideWords {
  name: string;
  gives: string;
  costs: string;
  seen: string;
  won: string;
  lost: string;
}

export function sideWords(side: MeetingSide, words: Meeting['words'], town: string): SideWords {
  const def = customById.get(side.custom)?.def;
  const say = (t: string | undefined) => filled(t ?? '', words, town);
  return {
    name: say(def?.name),
    gives: say(def?.gives),
    costs: say(def?.costs),
    seen: say(def?.seen),
    won: say(def?.won),
    lost: say(def?.lost[side.temper]),
  };
}

export function titleOf(m: Pick<Meeting, 'petition' | 'words'>, town: string): string {
  return filled(petitionById.get(m.petition)?.title ?? m.petition, m.words, town);
}

/** "today", "tomorrow", "in two days": a day of the season from another. */
function dayWord(day: number, today: number): string {
  const n = day - today;
  return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n === 2 ? 'two' : n === 3 ? 'three' : n} days`;
}

/** Until when it can be settled: "until the end of tomorrow", or the last day's own words. */
export function untilWords(m: Meeting, tick: number): string {
  const n = m.closes - dayOf(tick);
  if (n <= 0) return 'The hall shuts at midnight. Then the papers come in until next season.';
  return `The hall is open until the end of ${n === 1 ? 'tomorrow' : 'the fifth day'}.`;
}

/** The line at the table's edge: what is wanted next, and of whom. */
export function edgeWords(o: {
  meeting: Meeting;
  open: boolean;
  seats: readonly Chair[];
  names: readonly [string, string];
  tick: number;
  /** In a valley of one: both have been heard. */
  heard: boolean;
  lender?: string;
}): string {
  const { meeting: m, seats, names } = o;
  const me = seats.find((s) => s.mine);
  const them = seats.find((s) => !s.mine);
  if (!o.open) {
    const when = dayWord(m.opens, dayOf(o.tick));
    return them
      ? `The hall opens at two ${when}. Read your brief, and think of something to say.`
      : `The hall opens at two ${when}. They will both be here.`;
  }
  if (!them || m.dealt.length === 0) {
    if (!o.heard) return 'Hear them both first. Each has left you a card.';
    return 'Lay your hand on a side. It is for good.';
  }
  const mine = me?.hand ?? null;
  if (them.hand !== null && mine === null) return `${them.name} has laid a hand on ${names[them.hand]}.`;
  if (them.hand !== null && mine !== null && mine !== them.hand)
    return 'A hand on each. Somebody had better say something.';
  if (mine !== null) {
    if (o.lender) return `${o.lender} is reaching for the other side of the table.`;
    if (!them.here) return `${them.name} is away. Your hand keeps until they are back.`;
    return `Your hand is on ${names[mine]}. Now talk ${them.name} round.`;
  }
  if (o.lender)
    return `${them.name} has not been by since it went up, so ${o.lender} will lay the other hand.`;
  if (!them.here) return `${them.name} is away. You can lay your hand and leave it.`;
  return 'Argue it out. When you are agreed, lay both your hands on one side.';
}

const FEW = 'no one two three four five six seven eight nine ten eleven twelve'.split(' ');
const DAYS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

/** How the two who bring it stand to each other, in a line. */
export function betweenWords(m: Meeting): string {
  if (!m.between) return '';
  const lines = BETWEEN[m.between.kind];
  return lines[m.season % lines.length]!.replace('{n}', FEW[m.between.n] ?? String(m.between.n));
}

/** When a brief's facts were counted: "Counted on the first day of autumn, before breakfast." */
export function countedWords(m: Meeting): string {
  const day = DAYS[m.posted % DAYS_PER_SEASON] ?? 'first';
  return `Counted on the ${day} day of ${SEASONS[m.season % 4]!}, before breakfast.`;
}

/** What somebody is known for: "Artistic, Romantic, Night Owl". */
export function traitWords(traits: readonly string[]): string {
  return traits
    .map((id) => content.traits.find((t) => t.id === id)?.name)
    .filter((n): n is string => !!n)
    .join(', ');
}

/** What a paper that has been up before says for itself, or nothing on its first time. */
export function againWords(m: Meeting): string {
  if (!m.again) return '';
  const { times, since } = m.again;
  const season = SEASONS[Math.floor(since / DAYS_PER_SEASON) % 4]!;
  if (times === 1) return `Put off in ${season}. Same papers, same nails.`;
  const often = times === 2 ? 'twice' : `${FEW[times] ?? times} times`;
  return `Put off ${often} since ${season}. The nails are used to it by now.`;
}
