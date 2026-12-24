// The course of an act (docs/spec/23-two-at-the-table.md, 8): a hand on it, the other hand, the counts going
// by, and the end of it, with a plate, a page and a date. The commands (commands/duet.ts) lay and lift the
// hands, the turn's own hook (turn.ts) lets the counts go by, and each act keeps what is its own.
//
// Nobody is ever stuck in one. A founder who drops is held for a few seconds, then somebody takes the hand
// (and gives it back when asked); calls nobody answers send everybody home; a bell, or the thing itself
// gone, lets it down gently. It keeps, every time: `ready` stays as it was until the last beat has landed.
import { DUETS, duetWords } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { Duet, DuetDone, SeatId, TickCtx, WorldState } from '../../contracts';
import { roll } from '../../rng/roll';
import { fillText, residentName } from '../../view/hamlet';
import { duetsView } from '../../view/duets';
import { seatView } from '../../view';
import { chronicle } from '../chronicle/api';
import { listJoin } from '../chronicle/text';
import { dayIndex, hourOf } from '../economy/time';
import { soloValley } from '../guide/tasks';
import { remember } from '../keepsakes/api';
import { otherHand } from '../table/standIn';
import { isRaidActive } from '../threats/api';
import { actById } from './acts';
import { closing, dropped, HANDS, handName, helperName, helperOf, seatsOn } from './hands';
import { putPlaque } from './plaque';
import { sentence } from './words';

export function changed(state: WorldState, ctx: TickCtx): void {
  ctx.events.push({ e: 'duets.updated', d: duetsView(state) });
}

/** A line of the town's news about it, at its spot. */
function tell(
  state: WorldState,
  ctx: TickCtx,
  d: Duet,
  list: readonly string[],
  words: [string, string][] = [],
): void {
  const text = list[roll(state, 'duet-tells', list.length, d.tile, state.lastTurn)]!;
  ctx.events.push({
    e: 'notify',
    kind: 'duet',
    text: sentence(fillText(text, words)),
    at: [d.tile % MAP_SIZE, Math.floor(d.tile / MAP_SIZE)],
  });
}

// --- Hands on -----------------------------------------------------------------------------------------

/** A seat takes the first hand; with `helped` a resident takes the other there and then. */
export function begin(state: WorldState, ctx: TickCtx, act: string, seat: SeatId, helped: boolean): void {
  const row = state.duets.ready.find((r) => r[0] === act)!;
  const d: Duet = {
    act,
    tile: row[2],
    subject: row[3],
    hands: [seat, null],
    helper: 0,
    count: -1,
    turn: state.lastTurn,
    beat: 0,
    beats: 0,
    missed: 0,
    call: -1,
    said: [null, null],
    struck: null,
    slack: 0,
    idle: 0,
    data: [],
    things: [],
  };
  state.duets.now = d;
  state.duets.over = null;
  if (helped) lend(state, d);
  start(state, ctx, d);
}

/** A resident takes whichever hand is free. False when there is nobody to. */
export function lend(state: WorldState, d: Duet): boolean {
  const i = d.hands.indexOf(null);
  const who = otherHand(state);
  if (i < 0 || !who) return false;
  d.hands[i] = -1;
  d.helper = who.id;
  return true;
}

/** A seat takes the free hand, or its own back from whoever stood in for it. */
export function join(state: WorldState, ctx: TickCtx, d: Duet, seat: SeatId): void {
  const free = d.hands.indexOf(null);
  const i = free >= 0 ? free : d.hands.indexOf(-1);
  if (d.hands[i] === -1) d.helper = 0;
  d.hands[i as 0 | 1] = seat;
  d.said[i as 0 | 1] = null;
  start(state, ctx, d);
}

/** Once both hands are on, the act begins, and the clock with it: two people pulling are not waiting. */
function start(state: WorldState, ctx: TickCtx, d: Duet): void {
  if (d.count < 0 && d.hands[0] !== null && d.hands[1] !== null) {
    d.count = 0;
    d.turn = state.lastTurn;
    actById.get(d.act)!.begin(state, d);
    let woke = false;
    for (let s = 0; s < state.time.desired.length; s++) {
      if (state.time.desired[s] !== 0) continue;
      state.time.desired[s] = 1;
      woke = true;
    }
    if (woke)
      for (const s of state.time.connected) ctx.events.push({ e: 'seat.updated', s: seatView(state, s) });
  }
  changed(state, ctx);
}

/** A seat lets go: the act is put down for both, unless its last beat has landed, which nobody can undo. */
export function letGo(state: WorldState, ctx: TickCtx, d: Duet, seat: SeatId): void {
  if (d.count >= 0 && closing(d)) return finish(state, ctx, d);
  const other = d.hands.some((h) => h !== null && h !== seat && h !== -1);
  const name = handName(state, d, seat);
  state.duets.now = null;
  if (other) tell(state, ctx, d, duetWords.letGo, [['who', name]]);
  changed(state, ctx);
}

/** It is put down by something other than a hand. */
function putDown(state: WorldState, ctx: TickCtx, d: Duet, list: readonly string[]): void {
  state.duets.now = null;
  tell(state, ctx, d, list);
  changed(state, ctx);
}

// --- The counts -----------------------------------------------------------------------------------------

/** A turn has gone by with the clock running and an act on (turn.ts calls it once a turn, whatever the hour). */
export function duetTurn(state: WorldState, ctx: TickCtx): void {
  const d = state.duets.now;
  if (!d || d.count < 0) return;
  const act = actById.get(d.act);
  if (!act || (!closing(d) && (!act.stands(state, d) || isRaidActive(state))))
    return putDown(state, ctx, d, duetWords.broken);
  const gone = dropped(state, d);
  if (gone !== null) {
    // Everything holds: whoever it is may only be changing trains.
    d.slack++;
    if (d.slack === 1) changed(state, ctx);
    if (d.slack <= DUETS.slack) return;
    d.hands[gone] = null;
    d.said[gone] = null;
    if (!lend(state, d)) return putDown(state, ctx, d, duetWords.broken);
    tell(state, ctx, d, duetWords.stoodIn, [['helper', helperName(state, d)]]);
  } else if (d.helper !== 0 && !helperOf(state, d)) {
    // The resident on the other end has left town, of all moments: somebody else steps up.
    d.hands[d.hands.indexOf(-1) as 0 | 1] = null;
    if (!lend(state, d)) return putDown(state, ctx, d, duetWords.broken);
  }
  // The clock stood still for a while, or everything was held: the screens need to be told where they are.
  let news = d.slack > 0 || state.lastTurn !== d.turn + 1;
  d.slack = 0;
  d.turn = state.lastTurn;
  d.count++;
  if (closing(d)) {
    if (d.count >= d.call) return finish(state, ctx, d);
  } else {
    if (act.tick(state, ctx, d)) news = true;
    if (closing(d)) d.call = d.count + DUETS.close;
    else if (d.idle >= DUETS.idle) return putDown(state, ctx, d, duetWords.idle);
  }
  if (news) changed(state, ctx);
}

// --- Done -------------------------------------------------------------------------------------------------

const PARTS: readonly (readonly [until: number, part: string])[] = [
  [12, 'morning'],
  [17, 'afternoon'],
  [24, 'evening'],
];

/** The end of it, once in a valley's life: it is true in the town, and there is a plate to say so. */
export function finish(state: WorldState, ctx: TickCtx, d: Duet): void {
  const act = actById.get(d.act)!;
  const s = state.duets;
  s.now = null;
  s.over = d;
  s.ready = s.ready.filter(([id]) => id !== d.act);
  if (!act.stands(state, d)) return changed(state, ctx);
  const left = act.finish(state, ctx, d);
  const seats = seatsOn(d);
  const helper = helperOf(state, d);
  const row: DuetDone = {
    act: d.act,
    day: dayIndex(state.tick),
    seats,
    tile: d.tile,
    subject: d.subject,
    missed: d.missed,
    took: d.count,
  };
  if (helper) row.helper = residentName(helper);
  if (left.thing) row.thing = left.thing;
  if (left.tune) row.tune = left.tune;
  const plaque = putPlaque(state, ctx, d.act, left.plaque, seats[0] ?? 0);
  if (plaque) row.plaque = plaque;
  s.done.push(row);

  const names = HANDS.map((i) => handName(state, d, d.hands[i]));
  const hour = hourOf(state.tick);
  const words: [string, string][] = [
    ['hands', listJoin(helper ? [...seats.map((x) => handName(state, d, x)), row.helper!] : names)],
    ['thing', left.thing ?? ''],
    ['part', PARTS.find(([until]) => hour < until)![1]],
    ...(left.words ?? []),
  ];
  const [fx, fz] = left.picture.focus;
  row.entry = state.nextId;
  chronicle(state, ctx, `duet-${d.act}`, {
    text: words,
    refs: [...(helper ? [helper.id] : []), ...(left.refs ?? [])],
    seats,
    variant: roll(state, 'chronicle-duet', 97, row.day),
    snapshot: { focus: [fx, fz], radius: left.picture.radius },
  });
  remember(state, ctx, left.at ?? d.tile, `duet-${d.act}`, helper ? [helper.id] : [], {
    who: names[0]!,
    other: names[1]!,
    ...(left.thing && { thing: left.thing }),
    n: d.beat + d.missed,
  });
  changed(state, ctx);
}

/** Whether a founder alone is what the valley has, for the words (never a partner's name to one). */
export const alone = soloValley;
