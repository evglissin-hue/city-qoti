// What the customs settled at the meeting bend in the town's rules (systems/effects/sources.ts reads it).
// A custom holds from the tick it is sealed; some of what it bends holds only on a day of the season or in
// a season of the year. The list is the same object until a custom or the day changes it, which is how the
// sum knows it still stands.
import { customById, type TownEffect } from '@qoti/content';
import { DAYS_PER_SEASON } from '../../constants';
import type { WorldState } from '../../contracts';
import { dayIndex } from '../economy/time';

const NONE: readonly TownEffect[] = [];

interface Held {
  settled: number;
  day: number;
  list: readonly TownEffect[];
}

const held = new WeakMap<WorldState, Held>();

/** The effects in force from the customs settled at the meeting. */
export function meetingEffects(state: WorldState): readonly TownEffect[] {
  const { settled } = state.meeting;
  if (settled.length === 0) return NONE;
  const day = dayIndex(state.tick);
  const kept = held.get(state);
  if (kept && kept.settled === settled.length && kept.day === day) return kept.list;
  const ofSeason = (day % DAYS_PER_SEASON) + 1;
  const season = Math.floor(day / DAYS_PER_SEASON) % 4;
  const list: TownEffect[] = [];
  for (const { id } of settled)
    for (const e of customById.get(id)?.def.effects ?? [])
      if ((e.day === undefined || e.day === ofSeason) && (e.season === undefined || e.season === season))
        list.push(e);
  // Most days are like the day before: the same effects are the same list, and nothing is added up again.
  const same = kept && kept.list.length === list.length && kept.list.every((e, i) => e === list[i]);
  held.set(state, { settled: settled.length, day, list: same ? kept.list : list });
  return held.get(state)!.list;
}
