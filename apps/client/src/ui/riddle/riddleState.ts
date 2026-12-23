// The season's riddle as this seat may read it (docs/spec/23-two-at-the-table.md, 4), from the Mirror. Both
// Mirrors hold every clue; which half is whose is kept here, in the interface, since the two of you are
// friends and not opponents. What is mine to find, where it lies, what is on the board, and the page.
import { signal } from '@preact/signals';
import { reasonOf, riddleById } from '@qoti/content';
import {
  type AskRef,
  DAYS_PER_SEASON,
  MAP_SIZE,
  type Riddle,
  type RiddleClue,
  type RiddleHalf,
  type RiddleRecord,
  type RiddleView,
} from '@qoti/sim';
import type { Session } from '../../app/session';
import { audio } from '../../audio/api';
import { dayOf } from '../meeting/meetingState';

export const today = (session: Session): number => dayOf(session.mirror.tick.value);

/** A riddle on the board: its question is up, and it is this season's (or the page of it still waits to be read). */
export function liveRiddle(session: Session): Riddle | null {
  return session.mirror.riddle.value?.now ?? null;
}

/** One founder, or the other one not here just now: then a half that is not mine is read to me by somebody. */
export function onMyOwn(session: Session): boolean {
  const seats = session.mirror.seats.value;
  return seats.length < 2 || seats.filter((s) => s.connected).length < 2;
}

export function myHalves(session: Session, r: Riddle): RiddleHalf[] {
  return r.halves.filter(([seat]) => seat === session.seat).map(([, half]) => half);
}

/** Dealt: its morning has come and it says something. */
export function isDealt(c: RiddleClue, day: number): boolean {
  return c.from <= day && c.text !== '' && c.ref !== undefined;
}

/** The clues this seat may read on its board: its own half as found, and the other's when nobody is there to say. */
export function readable(session: Session, r: Riddle): RiddleClue[] {
  const mine = myHalves(session, r);
  const lone = onMyOwn(session);
  return r.clues.filter((c) => c.found && (mine.includes(c.half) || lone));
}

/** This seat's clues still out there to find today, or none once somebody has been named. */
export function unfound(session: Session, r: Riddle | null = liveRiddle(session)): RiddleClue[] {
  if (!r || r.stage !== 'open') return [];
  const mine = myHalves(session, r);
  const day = today(session);
  return r.clues.filter((c) => !c.found && isDealt(c, day) && mine.includes(c.half));
}

/** Where a clue lies, as a key: 'building:12', 'place:...', 'tile:4031', 'panel:purse', 'panel:balances:wares'. */
export function refKey(ref: AskRef | undefined): string {
  if (!ref) return '';
  switch (ref.kind) {
    case 'building':
    case 'place':
    case 'resident':
      return `${ref.kind}:${ref.id}`;
    case 'tile':
      return `tile:${ref.tile}`;
    case 'panel':
      return ref.page ? `panel:${ref.panel}:${ref.page}` : `panel:${ref.panel}`;
    default:
      return '';
  }
}

export function tileSpot(tile: number): { x: number; z: number } {
  return { x: (tile % MAP_SIZE) + 0.5, z: Math.floor(tile / MAP_SIZE) + 0.5 };
}

/** What this screen has just unfolded in a book or on the ground, so it can be read where it was found. */
const opened = signal<ReadonlySet<string>>(new Set());

const openKey = (session: Session, r: Riddle, c: RiddleClue): string =>
  `${session.target.valleyId}.${session.seat}.${r.season}.${c.id}`;

export function justOpened(session: Session, r: Riddle, c: RiddleClue): boolean {
  return opened.value.has(openKey(session, r, c));
}

/** Picks up a clue: it is pinned to the board, and read where it was found. */
export function findClue(session: Session, r: Riddle, c: RiddleClue): void {
  opened.value = new Set([...opened.value, openKey(session, r, c)]);
  audio().cue('pin');
  void session.submit({ t: 'riddle.find', clue: c.id });
}

/** Who a riddle was, and why: the page of one that is over. */
export function recordPage(r: RiddleRecord): { title: string; reason: ReturnType<typeof reasonOf> } | null {
  const def = riddleById.get(r.id);
  return def ? { title: def.title, reason: reasonOf(def, r.reason) } : null;
}

export function titleOf(view: RiddleView | null): string {
  return view?.now ? (riddleById.get(view.now.id)?.title ?? '') : '';
}

/** Days of the season a riddle may still be puzzled at. */
export function daysLeft(session: Session, r: Riddle): number {
  return (r.season + 1) * DAYS_PER_SEASON - 1 - today(session);
}

/** Whether somebody has been asked today, by either of you. */
export function askedToday(session: Session, r: Riddle): boolean {
  const day = today(session);
  return r.asked.some((a) => a.day === day);
}

// --- The end, seen by this seat ---------------------------------------------------------------------

const KEY = 'qoti.riddle.seen';

const seen = signal<ReadonlySet<string> | null>(null);

function seenEnds(): ReadonlySet<string> {
  if (seen.value) return seen.value;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return new Set(Array.isArray(raw) ? raw.filter((k): k is string => typeof k === 'string') : []);
  } catch {
    return new Set();
  }
}

const endKey = (session: Session, r: Riddle): string =>
  `${session.target.valleyId}.${session.seat}.${r.season}.${r.stage}`;

/** Whether this seat has seen how it ended (told, kept or stopped). */
export function endSeen(session: Session, r: Riddle): boolean {
  return seenEnds().has(endKey(session, r));
}

export function markEndSeen(session: Session, r: Riddle): void {
  const had = seenEnds();
  if (had.has(endKey(session, r))) return;
  const now = [...had, endKey(session, r)].slice(-24);
  seen.value = new Set(now);
  try {
    localStorage.setItem(KEY, JSON.stringify(now));
  } catch {
    // Optional storage: the note may lie on the table again next visit.
  }
}
