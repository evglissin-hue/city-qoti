// What the interface says of the things that take two (docs/spec/23-two-at-the-table.md, 8): content's own
// lines, filled with who is on the ropes and what it is they are raising. Pure, for the tests.
import { duetById, type DuetDef, frameCalls, frameSays } from '@qoti/content';
import type { Duet, DuetReady, DuetsView, SeatView } from '@qoti/sim';
import { content } from '@qoti/content';
import type { Mirror } from '../../state/mirror';
import { callFrom, FRAME_DATA } from '../../render/duets/frame/scene';

export const upper = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

export function fill(text: string, words: Readonly<Record<string, string>>): string {
  return upper(text.replace(/\{(\w+)\}/g, (all, k: string) => words[k] ?? all));
}

/** What an act is done to, in words: "the village sign". */
export function thingOf(m: Mirror, act: string, subject: number): string {
  const b = m.buildings.get(subject);
  const name = b && content.buildingById.get(b.def)?.name;
  return act === 'frame' && name ? `the ${name.toLowerCase()}` : 'it';
}

/** The name a hand goes by: a founder's, or the given name of whoever lent one. */
export function nameOf(m: Mirror, d: Duet, hand: 0 | 1): string {
  const h = d.hands[hand];
  if (h === null) return '';
  if (h === -1) return m.residents.get(d.helper)?.given ?? 'Somebody';
  return seatNameOf(m.seats.value, h);
}

export function seatNameOf(seats: readonly Pick<SeatView, 'seat' | 'name'>[], seat: number): string {
  return seats.find((s) => s.seat === seat)?.name.trim() || `Player ${seat + 1}`;
}

/** Whether this valley has only ever had one founder: then nothing speaks of a second. */
export const alone = (seats: readonly unknown[]): boolean => seats.length < 2;

/** The founder across the table, and whether they are here. */
export function partnerOf(m: Mirror, seat: number): { name: string; here: boolean } | null {
  const s = m.seats.value.find((x) => x.seat !== seat);
  return s ? { name: seatNameOf(m.seats.value, s.seat), here: s.connected } : null;
}

export interface TagWords {
  def: DuetDef;
  title: string;
  here: string;
  how: string;
  /** It can be done now; at any other hour or season `def.notNow` says when. */
  open: boolean;
  /** Who would take the other end, if it came to that. */
  helper: string | null;
  partner: { name: string; here: boolean } | null;
}

/** Whether an act can be begun at the hour and in the season it is (the sim's own rule: systems/duets/act.ts). */
export function isOpen(m: Pick<Mirror, 'clock'>, def: DuetDef): boolean {
  const { hour, season } = m.clock.value;
  return hour >= def.hours[0] && hour < def.hours[1] && (def.seasons?.includes(season) ?? true);
}

const pick = (list: readonly string[], n: number): string => list[n % list.length] ?? '';

export function tagWords(m: Mirror, v: DuetsView, row: DuetReady, seat: number): TagWords | null {
  const def = duetById.get(row[0]);
  if (!def) return null;
  const words = {
    thing: thingOf(m, row[0], row[3]),
    town: m.settings.value.townName,
    helper: v.lender?.name ?? '',
  };
  return {
    def,
    title: def.name,
    here: fill(pick(def.here, row[2]), words),
    how: def.how,
    open: isOpen(m, def),
    helper: v.lender?.name ?? null,
    partner: partnerOf(m, seat),
  };
}

export function inviteWords(m: Mirror, d: Duet): string {
  const def = duetById.get(d.act);
  const by = d.hands[0] === null ? 1 : 0;
  return def
    ? fill(pick(def.invite, d.tile), { who: nameOf(m, d, by), thing: thingOf(m, d.act, d.subject) })
    : '';
}

/** The name of whoever has dropped with a hand on it. */
export function quietName(m: Mirror, d: Duet): string {
  const i = d.hands.findIndex(
    (h) => h !== null && h !== -1 && !m.seats.value.find((s) => s.seat === h)?.connected,
  );
  return nameOf(m, d, i === 1 ? 1 : 0);
}

// --- The foreman ---------------------------------------------------------------------------------------------

/** A word of the call as it hangs in the air. */
export interface Said {
  text: string;
  /** The beat's own word: it lands. */
  beat: boolean;
  /** Not said yet, but on its way: the breath before it. */
  coming: boolean;
}

/** Counts before its time that the beat's word begins to show. */
const BREATH = 5;

/** What has been said of the present call at `count`, in order. */
export function callWords(d: Duet, count: number): Said[] {
  if (d.call < 0) return [];
  const { say } = frameCalls[d.data[FRAME_DATA.call]!] ?? frameCalls[0]!;
  const from = callFrom(d);
  const out: Said[] = [];
  say.forEach(([text, at], i) => {
    const beat = i === say.length - 1;
    const due = from + at;
    if (count >= due) out.push({ text, beat, coming: false });
    else if (beat && count >= due - BREATH) out.push({ text, beat, coming: true });
  });
  return out;
}

/** What the foreman has to say about the last heave, or before the first. */
export function remark(m: Mirror, d: Duet): string {
  const helper = m.residents.get(d.helper);
  const words = {
    who: d.struck?.hand === 0 || d.struck?.hand === 1 ? nameOf(m, d, d.struck.hand) : '',
    helper: helper ? helper.given : '',
  };
  const n = d.data[FRAME_DATA.says] ?? 0;
  if (d.beats > 0 && d.beat >= d.beats) return fill(pick(frameSays.up, n), words);
  const s = d.struck;
  if (!s) return fill(pick(d.helper ? frameSays.firstSolo : frameSays.first, 0), words);
  if (s.why === 'none') return pick(frameSays.none, n);
  if (s.why === 'true' || s.why === 'good') return pick(frameSays[s.why], n);
  return fill(pick(s.hand === 2 ? frameSays.both : frameSays[s.why], n), words);
}
