// Small words of the evening walk that the interface makes itself: who a seat is, what picture a kind of
// sight has, where one is, how long a way is. What there is to notice is worded by the sim, once, for both.
import { WALK } from '@qoti/content';
import { calendar, walkArrives, walkStep, type SeatId, type SeatView, type Walk } from '@qoti/sim';
import type { Session } from '../../app/session';

export const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

export function seatOf(session: Session, seat: SeatId): SeatView | undefined {
  return session.mirror.seats.value.find((s) => s.seat === seat);
}

/** The other seat that has ever joined, or undefined in a valley of one. */
export function partnerOf(session: Session): SeatView | undefined {
  return session.mirror.seats.value.find((s) => s.seat !== session.seat);
}

const GLYPHS: ReadonlyMap<string, string> = new Map([
  ['alone', 'person'],
  ['bare', 'flowers'],
  ['cold', 'warmth'],
  ['dark', 'lantern'],
  ['empty', 'home'],
  ['idle', 'building'],
  ['loud', 'bell'],
  ['quiet', 'bench'],
  ['shortcut', 'path'],
  ['shut', 'trade'],
  ['stood', 'people'],
  ['view', 'eye'],
]);

/** The pictogram of a kind of sight. */
export function sightGlyph(kind: string): string {
  return GLYPHS.get(kind) ?? 'eye';
}

const two = (n: number): string => String(n).padStart(2, '0');

/** "18:20", at a tick. */
export function clockWords(tick: number): string {
  const { hour, minute } = calendar(Math.max(0, Math.round(tick)));
  return `${two(hour)}:${two(Math.floor(minute / 5) * 5)}`;
}

const capital = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** Longest a place's name may be beside a line or along the foot of a picture. */
const PLACE_CHARS = 26;

/** A place's name without the "by the Crabtree cottage" that tells it from its like, where that makes it long. */
export function shortPlace(name: string): string {
  const by = name.lastIndexOf(' by the ');
  return name.length > PLACE_CHARS && by > 0 ? name.slice(0, by) : name;
}

/** Where the walk is: the place it goes by, or where it has sat down. */
export function whereNow(session: Session, w: Walk): string {
  const v = session.mirror.walk.value;
  if (w.stage === 'sat') return w.end && v?.endName ? capital(shortPlace(v.endName)) : 'The end of the way';
  const step = walkStep(w, session.mirror.tick.value);
  if (session.mirror.tick.value < w.since)
    return w.walkers.length > 1 || w.companion !== undefined ? 'Off we go' : 'Out on the step';
  let best: string | null = null;
  let near = 3.5;
  for (const p of v?.passes ?? []) {
    const d = Math.abs(p.at - step);
    if (d >= near) continue;
    near = d;
    best = p.name;
  }
  return best ? capital(shortPlace(best)) : clockWords(session.mirror.tick.value);
}

/** What is said once the two of you have sat down, by how much was noticed on the way. */
export function tomorrowWords(noticed: number, lap: boolean): string {
  if (noticed > 0) return noticed === 1 ? 'That is tomorrow, then. Just the one.' : 'That is tomorrow, then.';
  return lap
    ? 'All of it put right, and the street knows it. Tomorrow can look after itself.'
    : 'You could find nothing to put right. The street takes it as a compliment.';
}

/** How long a way takes at a stroll, as somebody would say it: "an hour and a half". */
export function longWords(tiles: number): string {
  const quarters = Math.max(1, Math.round((tiles * WALK.pace) / 50));
  const hours = Math.floor(quarters / 4);
  const rest = ['', 'a quarter', 'a half', 'three quarters'][quarters % 4]!;
  if (hours === 0)
    return ['', 'a quarter of an hour', 'half an hour', 'three quarters of an hour'][quarters]!;
  const whole = hours === 1 ? 'an hour' : `${['', '', 'two', 'three', 'four'][hours] ?? hours} hours`;
  return rest ? `${whole} and ${rest}` : whole;
}

/** The hour a way would end at, were one to set off on it now, or at five while it is not five yet. */
export function endsAt(way: readonly number[], tick: number): string {
  const { hour, minute } = calendar(tick);
  const wait = hour < WALK.fromHour ? (WALK.fromHour - hour) * 200 - Math.round((minute * 200) / 60) : 0;
  return clockWords(walkArrives({ since: tick + wait + WALK.coatsAlone, way: [...way] }));
}
