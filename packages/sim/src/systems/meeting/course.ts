// A meeting's course (docs/spec/23-two-at-the-table.md, 5): it goes up, the hall opens, hands are laid,
// it is settled, or it is taken in until next season. The hourly pass (index.ts) keeps its clock; the
// command (commands/meeting.ts) lays the hands, and the hand that brings them together seals it there
// and then, clock stopped or not.
import { customById, MEETING, meetingWords, petitionById } from '@qoti/content';
import { MAP_SIZE, SEASON_NAMES, TICKS_PER_DAY } from '../../constants';
import type { Meeting, MeetingSide, SeatId, SettledCustom, TickCtx, WorldState } from '../../contracts';
import { roll } from '../../rng/roll';
import { findById } from '../../state/entities';
import { residentName } from '../../view/hamlet';
import { meetingView } from '../../view/meeting';
import { chronicle } from '../chronicle/api';
import { dayIndex } from '../economy/time';
import { effectsChanged } from '../effects/api';
import { soloValley } from '../guide/tasks';
import { remember } from '../keepsakes/api';
import { addMoodModifier } from '../residents/api';
import { otherHand } from '../table/standIn';
import { type Choice, temperOf } from './choose';
import { spotWords } from './facts';
import { dayOfSeason, deals, lender, seasonIndex } from './rules';
import { fellLaneTree } from './spots';
import type { Town } from './town';
import { fillWords } from './words';

/** Where the board stands: the Town Hall's door, as a place on the map for a letter to point at. */
function hallAt(state: WorldState): [number, number] | undefined {
  const hall = state.buildings.find((b) => b.def === 'town-hall' && b.stage === 'built');
  return hall && [hall.x, hall.z];
}

export function changed(state: WorldState, ctx: TickCtx): void {
  ctx.events.push({ e: 'meeting.updated', m: meetingView(state) });
}

/** Says it in the town's news, from the hall. */
export function tell(state: WorldState, ctx: TickCtx, text: string, kind = 'meeting'): void {
  const at = hallAt(state);
  ctx.events.push(at ? { e: 'notify', kind, text, at } : { e: 'notify', kind, text });
}

/** Writes down any side not dealt yet. True when there was one. */
export function dealHands(state: WorldState, m: Meeting): boolean {
  const dealt = deals(state, m);
  if (dealt.length === m.dealt.length) return false;
  m.dealt = dealt;
  return true;
}

// --- Going up ----------------------------------------------------------------------------------------

function sideOf(t: Town, c: Choice, i: 0 | 1, words: Meeting['words']): MeetingSide {
  const def = c.def.sides[i];
  const r = c.pair.people[i];
  const temper = temperOf(r);
  return {
    custom: def.custom,
    by: r.id,
    name: residentName(r),
    temper,
    asks: fillWords(def.asks[temper], words, [['town', t.state.settings.townName]]),
    facts: c.briefs[i],
  };
}

export function post(state: WorldState, ctx: TickCtx, t: Town, c: Choice): void {
  const day = t.today;
  const first = day - (dayOfSeason(day) - 1);
  const words = spotWords(t, c.spot);
  const back = state.meeting.back?.petition === c.def.id ? state.meeting.back : null;
  const opens = Math.max(first + MEETING.openDay - 1, day);
  const m: Meeting = {
    petition: c.def.id,
    season: seasonIndex(day),
    posted: day,
    opens,
    closes: first + MEETING.closeDay - 1,
    sides: [sideOf(t, c, 0, words), sideOf(t, c, 1, words)],
    dealt: [],
    hands: [],
    words,
  };
  if (c.spot) m.tile = c.spot.tile;
  if (c.pair.between) m.between = c.pair.between;
  if (back) m.again = { times: back.times, since: back.since };
  m.dealt = deals(state, m);
  state.meeting.now = m;
  state.meeting.back = null;
  delete state.meeting.last;
  const fresh = state.meeting.heard.length === 0 && !back;
  if (fresh) introduce(state, ctx, opens === day);
  const list = back ? meetingWords.postedAgain : meetingWords.posted;
  tell(state, ctx, sayOf(state, m, list, 'posted'));
  changed(state, ctx);
}

/** The letter that comes with the first petition a town ever has, from whoever found the table. */
function introduce(state: WorldState, ctx: TickCtx, today: boolean): void {
  const w = meetingWords.letter;
  const who = otherHand(state);
  tell(
    state,
    ctx,
    fillWords(soloValley(state) ? w.solo : w.pair, [
      ['when', today ? w.today : w.later],
      ['name', who ? residentName(who) : w.nobody],
    ]),
    'letter',
  );
}

/** One of the hall's lines, filled with what this meeting is about. */
export function sayOf(
  state: WorldState,
  m: Pick<Meeting, 'petition' | 'sides' | 'words' | 'season'>,
  list: readonly string[],
  name: string,
): string {
  const title = fillWords(petitionById.get(m.petition)?.title ?? m.petition, m.words);
  return fillWords(
    list[roll(state, `hall-${name}`, list.length, m.season)]!,
    [
      ['title', title],
      ['who', m.sides[0].name],
      ['other', m.sides[1].name],
      ['season', SEASON_NAMES[(m.season + 1) % 4]!.toLowerCase()],
    ],
    m.words,
  );
}

// --- Taken in ----------------------------------------------------------------------------------------

/** Nobody settled it by the end of its last day: it comes back next season, and the hall says so. */
export function putOff(state: WorldState, ctx: TickCtx, m: Meeting): void {
  state.meeting.back = {
    petition: m.petition,
    people: [m.sides[0].by, m.sides[1].by],
    times: (m.again?.times ?? 0) + 1,
    since: m.again?.since ?? m.posted,
    ...(m.tile !== undefined && { tile: m.tile }),
  };
  state.meeting.now = null;
  tell(state, ctx, sayOf(state, m, meetingWords.putOff, 'putOff'));
  chronicle(state, ctx, 'petition-put-off', {
    text: [
      ['title', fillWords(petitionById.get(m.petition)?.title ?? '', m.words)],
      ['season', SEASON_NAMES[(m.season + 1) % 4]!.toLowerCase()],
    ],
    refs: [m.sides[0].by, m.sides[1].by],
    variant: roll(state, 'chronicle-put-off', 97, m.season),
  });
  changed(state, ctx);
}

// --- The seal ----------------------------------------------------------------------------------------

export function layHand(m: Meeting, seat: SeatId, side: 0 | 1 | null): void {
  m.hands = m.hands.filter(([s]) => s !== seat);
  if (side !== null) m.hands.push([seat, side]);
  m.hands.sort((a, b) => a[0] - b[0]);
}

/** It is settled: the custom is in force from this tick, for good. */
export function seal(state: WorldState, ctx: TickCtx, m: Meeting, side: 0 | 1): void {
  const won = m.sides[side];
  const lost = m.sides[side === 0 ? 1 : 0];
  const helper = m.hands.length < state.seats.length ? lender(state, m) : null;
  const row: SettledCustom = {
    id: won.custom,
    petition: m.petition,
    day: dayIndex(state.tick),
    by: won.name,
    against: lost.name,
    people: [won.by, lost.by],
    seats: m.hands.map(([seat]) => seat),
    words: m.words,
  };
  if (helper) row.lent = residentName(helper);
  if (m.tile !== undefined) row.tile = m.tile;
  state.meeting.settled.push(row);
  state.meeting.heard = [...state.meeting.heard, m.petition].sort();
  state.meeting.last = m;
  state.meeting.now = null;
  effectsChanged(state, customById.get(won.custom)?.def.effects);
  if (won.custom === 'lane-widened' && m.tile !== undefined) fellLaneTree(state, ctx, m.tile);
  if (findById(state.residents, won.by))
    addMoodModifier(state, won.by, {
      kind: 'meeting-won',
      value: MEETING.pleased,
      ticks: MEETING.pleasedDays * TICKS_PER_DAY,
    });
  if (findById(state.residents, lost.by))
    addMoodModifier(state, lost.by, {
      kind: 'meeting-lost',
      value: MEETING.put,
      ticks: MEETING.putDays * TICKS_PER_DAY,
    });
  const name = fillWords(customById.get(won.custom)?.def.name ?? won.custom, m.words);
  const hall = state.buildings.find((b) => b.def === 'town-hall' && b.stage === 'built');
  if (hall)
    remember(state, ctx, hall.z * MAP_SIZE + hall.x, 'meeting', [won.by, lost.by], {
      who: won.name,
      other: lost.name,
      thing: name,
    });
  chronicle(state, ctx, 'custom-settled', {
    text: [
      ['custom', name],
      ['who', won.name],
      ['other', lost.name],
    ],
    refs: [won.by, lost.by],
    seats: row.seats,
    variant: roll(state, 'chronicle-settled', 97, m.season),
    ...(hall && { snapshot: { focus: [hall.x, hall.z] as [number, number], radius: 10 } }),
  });
  changed(state, ctx);
}
