// The schedule hook: one registry of overrides read before the day table, so no I3 track
// edits the schedule. Each override names a priority and returns what a resident should be doing
// this hour (an Activity) or null to leave them to the day table; the highest priority that has
// something wins. The festival evening; C5D: the bell (indoors), Watch duty and turn-out;
// Skating and staying in during storms. The bell beats the festival. The lamplighter's round
// (`supplies/lamplighter.ts`, priority 60: above the festival, below the storm); it returns at once for
// anyone not on `supplies.lamplighters`, since every override costs every resident a call. The
// County muster (`trials/muster.ts`, priority 45) returns at once for anyone not in the Watch.
import type { Activity, Resident, WorldState } from '../../contracts';
import { lamplighterRound } from '../supplies/lamplighter';
import {
  BARN_DANCE_PRIORITY,
  barnDance,
  PROJECT_PRIORITY,
  TURN_OUT_PRIORITY,
  turnOutHand,
  volunteerAtSite,
} from '../projects/override';
import { FESTIVAL_PRIORITY, festivalGuest } from '../festivals/override';
import { GATHERING_PRIORITY, gatheringGuest } from '../gatherings/override';
import { FIRST_ASK_PRIORITY, firstAsker } from '../guide/asking';
import { LIE_IN_PRIORITY, lieIn } from '../hand/lieIn';
import { ERRAND_PRIORITY, riddleErrand } from '../riddle/override';
import { skating } from '../seasons/river';
import { MUSTER_PRIORITY, watchMuster } from '../trials/muster';
import { WALK_PRIORITY, walkCompanion } from '../walk/companion';
import { bellIndoors, watchDuty, watchTurnOut } from '../watch/overrides';
import { rainIndoors, stormIndoors } from '../weather/effects';

export interface ScheduleOverride {
  id: string;
  /** Higher wins. Proposed: bell 100, Watch turn-out 90, a turn-out's hands 85, storm 80, the riddle's errand 65, lamplighter 60, an evening walk's company 55, festival 50, Watch duty 40, barn dance 38 and project 35, gathering 30, skating 20, rain 15, whoever asked first 12, a lie-in 10. */
  priority: number;
  /** Activity kinds acted on: home and sleep go home, work goes in at `at`, leisure walks to `tile`. */
  pick: (state: WorldState, r: Resident, hour: number) => Activity | null;
}

// Registry: one line per override, alphabetical by id.
// prettier-ignore
export const scheduleOverrides: readonly ScheduleOverride[] = [
  { id: 'barn-dance', priority: BARN_DANCE_PRIORITY, pick: barnDance },
  { id: 'bell', priority: 100, pick: bellIndoors },
  { id: 'festival', priority: FESTIVAL_PRIORITY, pick: festivalGuest },
  { id: 'first-ask', priority: FIRST_ASK_PRIORITY, pick: firstAsker },
  { id: 'gathering', priority: GATHERING_PRIORITY, pick: gatheringGuest },
  { id: 'lamplighter', priority: 60, pick: lamplighterRound },
  { id: 'lie-in', priority: LIE_IN_PRIORITY, pick: lieIn },
  { id: 'muster', priority: MUSTER_PRIORITY, pick: watchMuster },
  { id: 'project', priority: PROJECT_PRIORITY, pick: volunteerAtSite },
  { id: 'rain', priority: 15, pick: rainIndoors },
  { id: 'riddle', priority: ERRAND_PRIORITY, pick: riddleErrand },
  { id: 'skating', priority: 20, pick: skating },
  { id: 'storm', priority: 80, pick: stormIndoors },
  { id: 'turn-out', priority: TURN_OUT_PRIORITY, pick: turnOutHand },
  { id: 'walk', priority: WALK_PRIORITY, pick: walkCompanion },
  { id: 'watch-duty', priority: 40, pick: watchDuty },
  { id: 'watch-turn-out', priority: 90, pick: watchTurnOut },
];

let extra: readonly ScheduleOverride[] = [];

/** Tests only: runs `fn` with extra overrides registered beside the real ones. */
export function withScheduleOverrides<T>(list: readonly ScheduleOverride[], fn: () => T): T {
  const before = extra;
  extra = [...before, ...list];
  try {
    return fn();
  } finally {
    extra = before;
  }
}

/** What the highest-priority override wants of `r` this hour, or null for the day table. */
export function scheduleOverride(state: WorldState, r: Resident, hour: number): Activity | null {
  if (scheduleOverrides.length === 0 && extra.length === 0) return null;
  let best: Activity | null = null;
  let bestPriority = -Infinity;
  for (const list of [scheduleOverrides, extra]) {
    for (const o of list) {
      if (o.priority <= bestPriority) continue;
      const a = o.pick(state, r, hour);
      if (a) {
        best = a;
        bestPriority = o.priority;
      }
    }
  }
  return best;
}

/**
 * scheduleOverride without the overrides named in `skip`. A resident on the evening round
 * already weighs rain (the rain-shy plan sheltered places only) and the ice (a place like any other),
 * so the round asks without 'rain' and 'skating'.
 */
export function scheduleOverrideExcept(
  state: WorldState,
  r: Resident,
  hour: number,
  skip: readonly string[],
): Activity | null {
  let best: Activity | null = null;
  let bestPriority = -Infinity;
  for (const list of [scheduleOverrides, extra]) {
    for (const o of list) {
      if (o.priority <= bestPriority || skip.includes(o.id)) continue;
      const a = o.pick(state, r, hour);
      if (a) {
        best = a;
        bestPriority = o.priority;
      }
    }
  }
  return best;
}
