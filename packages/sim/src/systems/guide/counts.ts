// How far along the first days guide's tasks are, for the ones that are a number of something: six paces of
// path, three plantings, two homes, three days of food. Pure reads, for the card on the table; whether a
// task is done is its goal's business (goals.ts, conditions).
import { content, type Condition } from '@qoti/content';
import type { WorldState } from '../../contracts';
import { countOf } from '../../conditions';
import { countedGoal } from './goals';
import { taskSkipped, taskTicked } from './tasks';

/** [so far, wanted] for a goal that is a number of something greater than one, else undefined. */
export function goalCount(state: WorldState, goal: Condition): [number, number] | undefined {
  if ('all' in goal) {
    for (const g of goal.all) {
      const n = goalCount(state, g);
      if (n) return n;
    }
    return undefined;
  }
  if ('code' in goal) return countedGoal(state, goal.code, goal.params ?? []);
  if (!('count' in goal)) return undefined;
  const of = goal.count.atLeast ?? 0;
  if (of < 2) return undefined;
  return [Math.min(of, Math.floor(countOf(state, goal.count.what, goal.count.ref))), of];
}

const off = (state: WorldState, index: number): boolean =>
  taskTicked(state.guide, index) || taskSkipped(state, index);

/** The counts as the surveyor last made them, by valley: what is on a screen, so no part of the state. */
const kept = new WeakMap<WorldState, readonly ([number, number] | undefined)[]>();

/**
 * Counts everything over again, and says whether any of it has moved since the last time. Some of it walks the whole
 * map, so it is for when he looks round (index.ts), and not for every view of the town that goes out.
 */
export function recount(state: WorldState): boolean {
  const was = kept.get(state);
  const now = content.guide.steps.map((step, i) => (off(state, i) ? undefined : goalCount(state, step.goal)));
  kept.set(state, now);
  return !was || now.some((c, i) => !!c && c[0] !== was[i]?.[0]);
}

/** How far along the task at `index` was when he last looked, while it is open and on this valley's lists. */
export function taskCount(state: WorldState, index: number): [number, number] | undefined {
  if (off(state, index)) return undefined;
  if (!kept.has(state)) recount(state);
  return kept.get(state)![index];
}
