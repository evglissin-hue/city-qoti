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

/** How far along the task at `index` is, while it is open and on this valley's lists. */
export function taskCount(state: WorldState, index: number): [number, number] | undefined {
  if (taskTicked(state.guide, index) || taskSkipped(state, index)) return undefined;
  const step = content.guide.steps[index];
  return step && goalCount(state, step.goal);
}

/** Every count as one string, to tell whether anything has moved. */
export function countsKey(state: WorldState): string {
  return content.guide.steps.map((_, i) => taskCount(state, i)?.[0] ?? '').join();
}
