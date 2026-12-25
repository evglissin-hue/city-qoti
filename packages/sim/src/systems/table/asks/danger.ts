// Trouble with a date on it (docs/spec/23-two-at-the-table.md, 1; 14-challenge.md): a gang whose tracks have
// been seen, a river coming up, a frost over standing corn. For both, always, and the only things but
// hunger that may turn a line out in the middle of a day. What it asks for is what is still to be done
// about it; a town that has done all of it is told nothing.
import { TABLE } from '@qoti/content';
import type { Ask, AskRef, Building, WeatherEvent, WorldState } from '../../../contracts';
import { floodExposed } from '../../../view/bank';
import { outletName } from '../../../view/gaps';
import { dayIndex } from '../../economy/time';
import { findById } from '../../../state/entities';
import { activeTurnOut, comingDoors, frostRanking, troubles, turnOutBlocked } from '../../projects/turnout';
import { frontOf, guardedDoor, lanternLit, raidDay } from '../../threats/api';
import { ask } from '../ask';
import { laidSince, piecesOpen, roomFor, stepsFrom, tileRect, pieceToTake } from '../credit';
import { lineOf } from '../lines';
import { canSpend, PIECE_COINS } from '../means';
import { type AskLook, type AskSource, subjectOf } from '../source';
import { countWord } from '../words';

const W = TABLE.weight;
const SIDES = { n: 'the north', e: 'the east', s: 'the south', w: 'the west' } as const;

function when(day: number, today: number): string {
  const left = day - today;
  if (left <= 0) return 'this evening';
  return left === 1 ? 'tomorrow' : `in ${countWord(left)} days`;
}

/** The door a gang would make for, and what is still wanting there. */
function door(state: WorldState): { b: Building; guarded: boolean; lit: boolean } | null {
  const b = comingDoors(state)[0];
  if (!b) return null;
  const front = frontOf(b);
  const guarded = state.watch.posture.some((t) => guardedDoor(state, t) === front);
  return { b, guarded, lit: lanternLit(state, front) };
}

function raidAsk(state: WorldState, day: number): Ask | null {
  const s = state.threats.scheduled;
  const at = door(state);
  if (!s || !at) return null;
  const today = dayIndex(state.tick);
  const left = day - today;
  const front = frontOf(at.b);
  const guard = !at.guarded && state.watch.members.length > 0;
  const light =
    !at.lit &&
    canSpend(state, PIECE_COINS) &&
    piecesOpen(state, 'lantern').length > 0 &&
    roomFor(state, 'lantern', tileRect(front), 1);
  const turnOut = turnOutBlocked(state, 'raid') === null;
  if (!guard && !light && !turnOut) return null;
  const lever =
    guard && light
      ? 'raid-want-both'
      : guard
        ? 'raid-want-guard'
        : light
          ? 'raid-want-light'
          : 'raid-want-turnout';
  const target = guard && light ? 2 : 1;
  return ask(state, {
    source: 'danger',
    subject: `raid.${day}`,
    lane: 'both',
    weight: left <= 0 ? W.raid[0] : left === 1 ? W.raid[1] : W.raid[2],
    words: 'raid',
    lever,
    fills: [
      ['side', SIDES[s.side]],
      ['day', when(day, today)],
      ['shop', outletName(state, at.b)],
    ],
    ref: guard || light ? { kind: 'building', id: at.b.id } : { kind: 'panel', panel: 'turn-out' },
    // A guard point is put down with a tool of its own (the Watch book's), and before any lantern.
    ...(guard ? { take: { tool: 'guard' } } : light && { take: pieceToTake(state, 'lantern') }),
    about: 'raid',
    // Which door it was about, so that a turn-out moving the gang's mind does not undo the line.
    base: at.b.id,
    ...(target > 1 && { value: 0, target }),
  });
}

function floodEvent(state: WorldState): WeatherEvent | null {
  for (const v of state.weather.events)
    if (v.event === 'flood' && v.forecastTick <= state.tick && v.start > state.tick) return v;
  return null;
}

function floodAsk(state: WorldState, day: number): Ask | null {
  const v = floodEvent(state);
  if (!v) return null;
  const wet = floodExposed(state, v);
  if (wet.length === 0) return null;
  const today = dayIndex(state.tick);
  const turnOut = turnOutBlocked(state, 'flood') === null;
  const reeds = canSpend(state, PIECE_COINS) && piecesOpen(state, 'reeds').length > 0;
  if (!turnOut && !reeds) return null;
  const ref: AskRef = turnOut ? { kind: 'panel', panel: 'turn-out' } : { kind: 'building', id: wet[0]!.id };
  return ask(state, {
    source: 'danger',
    subject: `flood.${day}`,
    lane: 'both',
    weight: day - today <= 1 ? W.flood[0] : W.flood[1],
    words: 'flood',
    lever: turnOut && reeds ? 'flood' : turnOut ? 'flood-want-turnout' : 'flood-want-reeds',
    fills: [
      ['day', when(day, today)],
      ['shop', wet[0]!.name],
      ['n', wet.length],
      ['s', wet.length === 1 ? '' : 's'],
      ['stand', wet.length === 1 ? 'stands' : 'stand'],
    ],
    ref,
    ...(!turnOut && { take: pieceToTake(state, 'reeds') }),
    about: 'flood',
    base: wet.length,
  });
}

function frostAsk(state: WorldState, day: number): Ask | null {
  if (frostRanking(state).length === 0 || turnOutBlocked(state, 'frost') !== null) return null;
  const today = dayIndex(state.tick);
  return ask(state, {
    source: 'danger',
    subject: `frost.${day}`,
    lane: 'both',
    weight: day - today <= 1 ? W.frost[0] : W.frost[1],
    words: 'frost',
    fills: [['day', when(day, today)]],
    ref: { kind: 'panel', panel: 'turn-out' },
    about: 'frost',
  });
}

export const dangerAsks: AskSource = {
  id: 'danger',
  urgent: true,
  asks(state) {
    const out: Ask[] = [];
    for (const t of troubles(state)) {
      const one =
        t.kind === 'raid'
          ? raidAsk(state, t.troubleDay)
          : t.kind === 'flood'
            ? floodAsk(state, t.troubleDay)
            : frostAsk(state, t.troubleDay);
      if (one) out.push(one);
    }
    return out;
  },
  look(state, key): AskLook {
    const [kind, on] = subjectOf(key).split('.') as ['raid' | 'flood' | 'frost', string];
    const day = Number(on);
    const line = lineOf(state, key);
    const called = activeTurnOut(state);
    if (called?.kind === kind) return { standing: 'done', by: [called.calledBy] };
    const coming = troubles(state).find((t) => t.kind === kind && t.troubleDay === day);
    if (kind === 'raid') {
      const s = state.threats.scheduled;
      if (!s || raidDay(s) !== day || !coming) return { standing: 'gone' };
      const b = findById(state.buildings, line?.base ?? 0);
      if (!b) return { standing: 'gone' };
      const front = frontOf(b);
      const guarded = state.watch.posture.some((t) => guardedDoor(state, t) === front);
      const lit =
        lanternLit(state, front) ||
        laidSince(
          state,
          line?.from ?? state.nextId,
          (d, def) => def.tags.includes('lantern') && stepsFrom(d, front) <= 2,
        ).n > 0;
      if (line?.target === 2) {
        const value = (guarded ? 1 : 0) + (lit ? 1 : 0);
        return { standing: value >= 2 ? 'done' : 'open', value, target: 2 };
      }
      return { standing: guarded || lit ? 'done' : 'open' };
    }
    if (!coming) return { standing: 'gone' };
    if (kind === 'flood') {
      const v = floodEvent(state);
      const wet = v ? floodExposed(state, v).length : 0;
      // Reeds along the bank take a building out of the water's way: one spared is the deed begun and done.
      return { standing: line?.base !== undefined && wet < line.base ? 'done' : 'open' };
    }
    return { standing: frostRanking(state).length > 0 ? 'open' : 'done' };
  },
};
