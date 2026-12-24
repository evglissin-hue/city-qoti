// Gatherings (docs/build/cycle-p9-people-and-plenty.md, P9I): the pass, every quarter hour
// before the residents think (49, after the projects' 48). On a gathering's day at its hour the
// guests are chosen (./api.ts) and the schedule override (./override.ts) walks them to their seats;
// rain, a storm or snow, ground built on, or fewer than GATHERING.minGuests calls it off and its goods
// go back to the stores. While it runs, each guest seen in their seat is counted as having come. At
// its end those who came get the `gathering` mood lift, what it took is eaten (the day's
// consumption), and the first of each kind goes in the Chronicle; the site clears clearHours later.
// No bond, no renown, no coins: the Ledger feels a picnic only in the larder.
import { GATHERING, type GatheringDef } from '@qoti/content';
import { MAP_SIZE, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../constants';
import type { Gathering, GatheringOff, System, TickCtx, WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { gatheringsView } from '../../view/gatherings';
import { chronicle } from '../chronicle/api';
import { rememberGathering } from '../keepsakes/happenings';
import { numberWord, seatName } from '../chronicle/text';
import { dayIndex, hourOf, tickOfDay } from '../economy/time';
import { emitReports } from '../economy/emit';
import { returnReserved } from '../festivals/api';
import { addMoodModifier } from '../residents/api';
import { weatherToday } from '../seasons/api';
import { findById } from '../../state/entities';
import {
  chooseGatheringGuests,
  gatheringDef,
  gatheringRect,
  indexOfId,
  seatTile,
  setLastHeld,
  siteBlocked,
} from './api';

/** How often the pass runs: the hours on the hour, and the seats looked at between. */
export const GATHERING_EVERY = TICKS_PER_HOUR / 4;

const WET = ['rain', 'storm', 'snow'];

export function emitGatherings(state: WorldState, ctx: TickCtx): void {
  ctx.events.push({ e: 'gathering.updated', g: gatheringsView(state) });
}

function words(text: string, n: number, def: GatheringDef): string {
  return text.split('{n}').join(numberWord(n)).split('{kind}').join(def.name.toLowerCase());
}

/** A capitalized first letter: "Five neighbors". */
function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function news(ctx: TickCtx, g: Gathering, text: string): void {
  ctx.events.push({ e: 'notify', kind: 'gathering', text: sentence(text), at: [g.x, g.z] });
}

/** Gives a gathering's goods back to the stores nearest its site. */
function giveBack(state: WorldState, g: Gathering): void {
  if (g.food.length > 0) returnReserved(state, g.food, g.z * MAP_SIZE + g.x);
  g.food = [];
}

function finish(state: WorldState, g: Gathering): void {
  g.stage = 'over';
  g.clears = state.tick + GATHERING.clearHours * TICKS_PER_HOUR;
}

function callOff(state: WorldState, ctx: TickCtx, g: Gathering, def: GatheringDef, why: GatheringOff): void {
  giveBack(state, g);
  g.guests = [];
  g.came = [];
  g.off = why;
  finish(state, g);
  news(ctx, g, def.news[why]);
}

/** Its hour: called off, or the guests are asked. */
export function startGathering(state: WorldState, ctx: TickCtx, g: Gathering, def: GatheringDef): void {
  setLastHeld(state, g.kind, g.day);
  if (WET.includes(weatherToday(state))) return callOff(state, ctx, g, def, 'rain');
  if (siteBlocked(state, gatheringRect(g.x, g.z))) return callOff(state, ctx, g, def, 'site');
  const guests = chooseGatheringGuests(state, g, def);
  if (guests.length < GATHERING.minGuests) return callOff(state, ctx, g, def, 'few');
  g.stage = 'on';
  g.guests = guests;
  g.came = [];
  news(ctx, g, words(def.news.start, guests.length, def));
}

/** Guests sitting in their seats now count as having come. */
export function countSeated(state: WorldState, g: Gathering, def: GatheringDef): void {
  for (let i = 0; i < g.guests.length; i++) {
    const id = g.guests[i]!;
    if (indexOfId(g.came, id) >= 0) continue;
    const r = findById(state.residents, id);
    if (!r || r.inside || r.move || r.activity.kind !== 'leisure') continue;
    if (r.tile !== seatTile(state, g, def, i)) continue;
    g.came.push(id);
    g.came.sort((a, b) => a - b);
  }
}

/** Its end: the mood lift for those who came, the goods eaten, the first in the Chronicle. */
export function endGathering(state: WorldState, ctx: TickCtx, g: Gathering, def: GatheringDef): void {
  countSeated(state, g, def);
  const came = g.came;
  if (came.length === 0) {
    // Everyone was kept away (a raid, the bell, a work day): nothing eaten, nobody the happier.
    giveBack(state, g);
    finish(state, g);
    news(ctx, g, def.news.few);
    return;
  }
  for (const id of came)
    addMoodModifier(state, id, {
      kind: 'gathering',
      value: GATHERING.mood,
      ticks: GATHERING.moodDays * TICKS_PER_DAY,
    });
  for (const [good, qty] of g.food) state.economy.today.consumed[good]! += qty;
  g.food = [];
  finish(state, g);
  news(ctx, g, words(def.news.end, came.length, def));
  rememberGathering(state, ctx, g, def);
  const firsts = state.gatherings.firsts;
  if (!firsts.includes(g.kind)) {
    firsts.push(g.kind);
    firsts.sort();
    chronicle(state, ctx, def.firstChronicle, {
      text: [
        ['n', numberWord(came.length)],
        ['seat', seatName(state, g.by)],
      ],
      refs: [...came],
      seats: [g.by],
      snapshot: { focus: [g.x + 0.5, g.z + 0.5], radius: 4 },
    });
  }
}

/** One step of the pass. */
export function gatheringsStep(state: WorldState, ctx: TickCtx): void {
  const list = state.gatherings.list;
  if (list.length === 0) return;
  const today = dayIndex(state.tick);
  const hour = hourOf(state.tick);
  const onHour = tickOfDay(state.tick) % TICKS_PER_HOUR === 0;
  let changed = false;
  for (const g of list) {
    const def = gatheringDef(g.kind);
    if (!def) {
      giveBack(state, g);
      finish(state, g);
      changed = true;
      continue;
    }
    if (g.stage === 'set') {
      if (g.day < today || (g.day === today && hour >= def.to)) {
        // Its hour came and went without the pass (a save loaded past it): put it away quietly.
        giveBack(state, g);
        g.off = 'few';
        finish(state, g);
        changed = true;
      } else if (g.day === today && hour >= def.from) {
        startGathering(state, ctx, g, def);
        changed = true;
      }
    } else if (g.stage === 'on') {
      if (g.day < today || hour >= def.to) {
        endGathering(state, ctx, g, def);
        changed = true;
      } else if (!onHour || hour > def.from) {
        // Not on the view: the client sees who sits from the agents themselves.
        countSeated(state, g, def);
      }
    }
  }
  const kept = list.filter((g) => g.stage !== 'over' || (g.clears ?? 0) > state.tick);
  if (kept.length !== list.length) {
    state.gatherings.list = kept;
    changed = true;
  }
  if (changed) {
    emitGatherings(state, ctx);
    emitReports(state, ctx, false);
  }
}

export const gatherings: System = {
  id: 'gatherings',
  order: 49,
  every: GATHERING_EVERY,
  offset: 0,
  tick(state, ctx) {
    if (!isStandard(state)) return;
    gatheringsStep(state, ctx);
  },
};
