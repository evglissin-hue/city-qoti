// The table as it stands (docs/spec/23-two-at-the-table.md, 5), read from the Mirror: whether the hall is
// open, whose hands lie where, what the line at the table's edge says, and the seal, once it has come
// down. The sim keeps the petition it settled until the next one goes up, so a seat who was away finds it
// on the table with both hands on it; which seals this browser has watched come down is remembered here.
import { signal } from '@preact/signals';
import { BETWEEN, content, customById, petitionById } from '@qoti/content';
import {
  DAYS_PER_SEASON,
  type Meeting,
  type MeetingSide,
  type SeatView,
  type SettledCustom,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
} from '@qoti/sim';
import type { Session } from '../../app/session';

/** How this season's petition was settled: as it lay on the table, and what it became. */
export interface Sealed {
  meeting: Meeting;
  row: SettledCustom;
  side: 0 | 1;
}

/** What was sealed at this table this season, or null. */
export function sealedAt(session: Session): Sealed | null {
  const view = session.mirror.meeting.value;
  const last = view?.last;
  if (!last || view.now || seasonOf(session.mirror.tick.value) !== last.season) return null;
  const row = view.settled.find((r) => r.petition === last.petition);
  return row ? { meeting: last, row, side: last.sides[0].custom === row.id ? 0 : 1 } : null;
}

// --- The seals this browser has watched come down --------------------------------------------------

const KEY = 'qoti.meeting.seen';

const seen = signal<ReadonlySet<string> | null>(null);

function seals(): ReadonlySet<string> {
  if (seen.value) return seen.value;
  let kept: unknown = null;
  try {
    kept = JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    // Optional storage: the stamp may come down again next visit.
  }
  return new Set(Array.isArray(kept) ? kept.filter((k): k is string => typeof k === 'string') : []);
}

/** One seat's look at one petition's seal. */
const sealKey = (session: Session, m: Meeting): string =>
  `${session.target.valleyId}.${session.seat}.${m.season}`;

/** Whether this seat has watched the stamp come down on what was sealed this season. */
export function stampSeen(session: Session): boolean {
  const sealed = sealedAt(session);
  return !!sealed && seals().has(sealKey(session, sealed.meeting));
}

export function markStampSeen(session: Session, m: Meeting): void {
  const had = seals();
  if (had.has(sealKey(session, m))) return;
  // The last few are plenty: a seal is news for a season.
  const now = [...had, sealKey(session, m)].slice(-24);
  seen.value = new Set(now);
  try {
    localStorage.setItem(KEY, JSON.stringify(now));
  } catch {
    // Optional storage.
  }
}

/** The custom the Town Book opens at next, when it is opened from the table. */
export const bookOpensAt = signal<string | null>(null);

/** A test's, and a debug page's, way to start over. */
export function clearTable(): void {
  seen.value = new Set();
  bookOpensAt.value = null;
}

const OFFSET = 6 * TICKS_PER_HOUR;
export const dayOf = (tick: number): number => Math.floor((tick + OFFSET) / TICKS_PER_DAY);
const seasonOf = (tick: number): number => Math.floor(dayOf(tick) / DAYS_PER_SEASON);

/** One seat at the table. */
export interface Chair {
  /** -1 for somebody of the town's, lending a hand in a partner's place. */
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

/** The color of a sleeve that is no seat's. */
const HOMESPUN = 0x8c8468;

/**
 * The seats, lowest first, as they sit: the same way round on both screens. Once it is settled, whoever
 * lent a hand sits where the one who was away would have.
 */
export function chairs(m: Meeting, seats: readonly SeatView[], me: number, lent?: string): Chair[] {
  const at = [...seats]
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
  if (!lent) return at;
  const side = m.hands[0]?.[1] ?? null;
  return at.map((c) =>
    c.hand === null
      ? { ...c, seat: -1, name: lent.split(' ')[0]!, color: HOMESPUN, mine: false, here: true, hand: side }
      : c,
  );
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
export function whenWords(day: number, today: number): string {
  const n = day - today;
  return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n === 2 ? 'two' : n === 3 ? 'three' : n} days`;
}

/** When the hall opens: "The hall opens at two today", "The hall opens in two days, at two". */
export function opensWords(day: number, today: number): string {
  const when = whenWords(day, today);
  return `The hall opens ${day - today > 1 ? `${when}, at two` : `at two ${when}`}`;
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
    const opens = opensWords(m.opens, dayOf(o.tick));
    return them
      ? `${opens}. Read your brief, and think of something to say.`
      : `${opens}. They will both be here.`;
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
