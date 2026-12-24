// The errand (docs/spec/23-two-at-the-table.md, 4): on the riddle's nights whoever it is gets up in the small
// hours, goes and does it, and comes home, on the streets where anybody may see them. A schedule override
// (residents/overrides.ts) walks them; this keeps the clock of it and does the deed when they stand there.
// A night with a storm, wolves or raiders in it, or with nothing left to do it to, is missed, and the clues
// know which nights those were.
import { riddleById, type RiddleDef } from '@qoti/content';
import { START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../constants';
import type {
  Resident,
  Riddle,
  RiddleErrand,
  RiddleNight,
  RiddleSkip,
  TickCtx,
  WorldState,
} from '../../contracts';
import { findById } from '../../state/entities';
import { riddleView } from '../../view/riddle';
import { dayIndex, tickOfDay } from '../economy/time';
import { setInside } from '../movement/api';
import { walkTicks } from '../movement';
import { pathBetween } from '../movement/paths';
import { doorOf } from '../residents/places';
import { raidDay } from '../threats/api';
import { deliverLoaf, perform, tonight } from './deeds';
import { stillRun } from './override';
import { readFolk, sleepsHere } from './people';

/** The errand is worked out from this hour of the night, and nobody sets out after this one. */
const PLAN_HOUR = 1;
const LAST_HOUR = 5;
/** The longest one may take, door to door: past it they give up and go home. */
const LONGEST = 5 * TICKS_PER_HOUR;

/** The tick of `hour`:`minute` in the small hours after day index `night`'s evening. */
function smallHours(night: number, hour: number, minute: number): number {
  return (
    (night + 1) * TICKS_PER_DAY +
    (hour - START_HOUR) * TICKS_PER_HOUR +
    Math.floor((minute * TICKS_PER_HOUR) / 60)
  );
}

export function emitRiddle(state: WorldState, ctx: TickCtx): void {
  ctx.events.push({ e: 'riddle.updated', r: riddleView(state) });
}

/** Why a night will not do, or null when it will. */
function against(state: WorldState, r: Resident, night: number): RiddleSkip | null {
  const day = night + 1;
  if (state.weather.today === 'storm') return 'weather';
  const raid = state.threats.scheduled;
  if (state.raid || (raid && raidDay(raid) === day) || state.threats.wolves.includes(night)) return 'trouble';
  if (!sleepsHere(r) || r.inside === 0) return 'asleep';
  return null;
}

/** Works out tonight's errand, or writes down why there is none. */
function planNight(state: WorldState, def: RiddleDef, now: Riddle, night: number): void {
  const r = findById(state.residents, now.culprit);
  const missed = (skipped: RiddleSkip): void => {
    now.been.push({ night, out: -1, did: -1, home: -1, skipped });
  };
  if (!r) return missed('asleep');
  const no = against(state, r, night);
  if (no) return missed(no);
  const site = tonight(state, readFolk(state, null), def, now);
  if (!site) return missed('nothing');
  // Every stop must have a way to it, and the last a way home, before anybody puts their boots on.
  let from = doorOf(state, r.inside);
  let walk = 0;
  for (const [i, [tile, stay]] of site.stops.entries()) {
    const path = pathBetween(state, from, tile);
    if (!path) return missed('way');
    if (i <= site.at) walk += walkTicks(state, r, path) + (i < site.at ? stay : 0);
    from = tile;
  }
  if (!pathBetween(state, from, doorOf(state, r.inside))) return missed('way');
  const [hour, minute] = def.at;
  now.out = {
    night,
    // A little in hand: boots, and the gate.
    start: Math.max(state.tick, smallHours(night, hour, minute) - walk - 10),
    legs: site.stops,
    at: site.at,
    leg: -1,
    since: -1,
  };
}

function finish(now: Riddle): void {
  now.out = null;
}

const beenOn = (now: Riddle, night: number): RiddleNight | undefined =>
  now.been.find((b) => b.night === night);

/** The errand's clock, every few ticks of the night. */
export function errandTick(state: WorldState, ctx: TickCtx): void {
  const now = state.riddle.now;
  if (!now) return;
  const def = riddleById.get(now.id);
  if (!def) return;
  if (now.out) {
    step(state, ctx, def, now, now.out);
    return;
  }
  const hour = Math.floor(tickOfDay(state.tick) / TICKS_PER_HOUR);
  if (hour < PLAN_HOUR || hour >= LAST_HOUR) return;
  const night = dayIndex(state.tick) - 1;
  if (!now.nights.includes(night) || beenOn(now, night) || !stillRun(now)) return;
  planNight(state, def, now, night);
  emitRiddle(state, ctx);
}

function step(state: WorldState, ctx: TickCtx, def: RiddleDef, now: Riddle, e: RiddleErrand): void {
  const r = findById(state.residents, now.culprit);
  if (!r) return finish(now);
  if (e.leg < 0) {
    if (state.tick < e.start) return;
    // The night may have turned since it was planned.
    const no = against(state, r, e.night);
    if (no) {
      now.been.push({ night: e.night, out: -1, did: -1, home: -1, skipped: no });
      finish(now);
      return emitRiddle(state, ctx);
    }
    e.leg = 0;
    now.been.push({ night: e.night, out: state.tick, did: -1, home: -1 });
    return emitRiddle(state, ctx);
  }
  const night = beenOn(now, e.night);
  if (!night) return finish(now);
  const giveUp = (why: RiddleSkip): void => {
    if (r.inside === now.thing && now.thing !== 0) setInside(state, r, 0);
    if (night.did < 0) night.skipped = why;
    e.leg = e.legs.length;
    e.since = -1;
  };
  if (e.leg < e.legs.length && (state.raid || state.tick - e.start > LONGEST))
    giveUp(state.raid ? 'trouble' : 'way');
  const stop = e.legs[e.leg];
  if (!stop) {
    const h = findById(state.households, r.householdId);
    if ((h && r.inside === h.homeId) || state.tick - e.start > LONGEST + TICKS_PER_HOUR * 2) {
      night.home = state.tick;
      finish(now);
      emitRiddle(state, ctx);
    }
    return;
  }
  const [tile, stay] = stop;
  if (r.move || r.tile !== tile || (r.inside !== 0 && r.inside !== now.thing)) return;
  const doing = e.leg === e.at;
  if (e.since < 0) {
    e.since = state.tick;
    // The empty house is gone into: the light in it is theirs.
    if (doing && def.deed === 'light') setInside(state, r, now.thing);
    if (doing) emitRiddle(state, ctx);
    return;
  }
  const [hour, minute] = def.at;
  if (state.tick < e.since + stay || (doing && state.tick < smallHours(e.night, hour, minute))) return;
  if (doing) {
    if (def.deed === 'light') setInside(state, r, 0);
    if (perform(state, ctx, def, now)) night.did = state.tick;
    else {
      night.skipped = 'nothing';
      e.leg = e.legs.length;
      e.since = -1;
      return emitRiddle(state, ctx);
    }
    emitRiddle(state, ctx);
  }
  if (def.deed === 'loaf' && e.leg === e.legs.length - 1 && night.did >= 0) {
    deliverLoaf(state, now);
    night.left = state.tick;
    emitRiddle(state, ctx);
  }
  e.leg += 1;
  e.since = -1;
  // On from a stop on the way there with something in hand.
  if (!doing && e.leg <= e.at) emitRiddle(state, ctx);
}
