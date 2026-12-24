// The Writer from the City: four modest places, one an evening, each named the evening before, and four
// things to like at each. What was found there makes the chapter.
import { handWords } from '@qoti/content';
import { RoundFlags } from '../../../constants';
import type { Asked, Place, PlaceId, WorldState } from '../../../contracts';
import { roll } from '../../../rng/roll';
import { placeState } from '../../../state/evenings';
import { fillText } from '../../../view/hamlet';
import { chronicle } from '../../chronicle/api';
import { listJoin } from '../../chronicle/text';
import { dayIndex } from '../../economy/time';
import { crowdRound, modestPlaces, placeName, placeOf, seasonNow, seatsRound, withSeats } from '../measure';
import { dayText } from '../words';
import { EVENING_OVER } from './crowd';
import type { CardRule } from './rule';

/** `data[0]` is the day index of the next visit; the rest is what was found at each place, as bits. */
const NEXT = 0;
const SEAT = 1;
const LIGHT = 2;
const TREAT = 4;
const TALK = 8;
/** Homes near a place the Writer would hear of, and folk there of an evening for it to be nothing out of the way. */
const HOMES = 10;
const FEW = 4;

function pickPlace(state: WorldState, been: readonly PlaceId[], salt: number): PlaceId | undefined {
  const list = modestPlaces(state, HOMES, FEW, been);
  return list[roll(state, 'writer', list.length, dayIndex(state.tick), salt)]?.id;
}

/** What there was to like at a place this evening, and on the seats round it. */
export function found(state: WorldState, place: Place, folk: number): number {
  const today = dayIndex(state.tick);
  const here = withSeats(state, place);
  const ids = new Set(here.map((p) => p.id));
  let sentOn = 0;
  for (const r of state.residents) {
    if (r.roundDay !== today || !r.round) continue;
    for (const s of r.round) if (ids.has(s.place) && s.flags & RoundFlags.turnedAway) sentOn++;
  }
  const n = crowdRound(state, place);
  let sold = 0;
  for (const p of here) sold += placeState(state, p.id)?.sold.at(-1) ?? 0;
  return (
    // A seat does for two of them, one early and one late.
    (n > 0 && sentOn === 0 && seatsRound(state, place) * 2 >= n ? SEAT : 0) |
    (here.some((p) => p.parts.lit > 0 || p.sheltered) ? LIGHT : 0) |
    (sold > 0 ? TREAT : 0) |
    (n >= folk ? TALK : 0)
  );
}

function bits(v: number): number {
  return (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1) + ((v >> 3) & 1);
}

/** What was found, in words. */
function liked(v: number): string {
  const W = handWords.writer;
  const out: string[] = [];
  if (v & SEAT) out.push(W.seat[0]);
  if (v & LIGHT) out.push(W.light[0]);
  if (v & TREAT) out.push(W.treat[0]);
  if (v & TALK) out.push(W.talk[0]);
  return listJoin(out);
}

/** The chapter, a sentence a place, in the order they were tried. */
export function chapter(state: WorldState, u: Asked): string {
  return (u.places ?? [])
    .slice(0, u.data.length - 1)
    .map((id, i) => {
      const v = u.data[i + 1]!;
      return fillText(handWords.chapter[bits(v)]!, [
        ['place', placeName(state, id)],
        ['found', bits(v) === 4 ? capital(liked(v)) : liked(v)],
      ]);
    })
    .join(' ');
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const writer: CardRule = {
  ask(state, def) {
    if (modestPlaces(state, HOMES, FEW).length < 5) return null;
    const place = pickPlace(state, [], 0);
    if (!place) return null;
    const { today, day } = seasonNow(state);
    return {
      target: def.n.words!,
      place,
      places: [place],
      data: [today + Math.max(1, def.n.from! - day)],
    };
  },
  begin(state, _ctx, u, def) {
    const { today, day } = seasonNow(state);
    const first = Math.max(day + 1, def.n.from!);
    u.data[NEXT] = today + first - day;
    // Laid late, there are fewer places to be kind about.
    const visits = Math.max(1, def.n.to! - first + 1);
    u.target = Math.ceil((def.n.words! * visits) / (def.n.to! - def.n.from! + 1));
  },
  hour(state, _ctx, u, def, hour) {
    if (hour !== EVENING_OVER || dayIndex(state.tick) !== u.data[NEXT]) return;
    const place = placeOf(state, u.place);
    const v = place ? found(state, place, def.n.folk!) : 0;
    u.data.push(v);
    u.value += bits(v);
    if (seasonNow(state).day >= def.n.to!) {
      delete u.place;
      return;
    }
    const next = pickPlace(state, u.places ?? [], u.data.length);
    if (!next) return;
    u.place = next;
    u.places = [...(u.places ?? []), next];
    u.data[NEXT] = dayIndex(state.tick) + 1;
  },
  words(state, u, def) {
    const today = dayIndex(state.tick);
    const when = !u.place ? 'Gone home' : u.data[NEXT] === today ? 'Tonight' : dayText(u.data[NEXT]!);
    return [
      ['when', u.data[NEXT] === today + 1 && u.place ? 'Tomorrow' : when],
      ['place', u.place ? placeName(state, u.place) : 'the chapter is being written'],
      ['folk', String(def.n.folk)],
    ];
  },
  judged(state, ctx, u) {
    const text = chapter(state, u);
    const variant = roll(state, 'writers-chapter', 3, dayIndex(state.tick));
    if (text) chronicle(state, ctx, 'writers-chapter', { text: [['chapter', text]], variant });
  },
  // The place they liked best.
  spots(_state, u) {
    let best = 0;
    for (let i = 1; i < u.data.length - 1; i++) if (bits(u.data[i + 1]!) > bits(u.data[best + 1]!)) best = i;
    const id = u.places?.[best];
    return id ? [id] : [];
  },
};
