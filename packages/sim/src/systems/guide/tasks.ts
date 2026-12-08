// The first days guide's lists (P8): which tasks are ticked, which are left off, and whether the
// guide finished. Pure reads, shared by the guide system and its view.
import { content } from '@qoti/content';
import type { GuideState, WorldState } from '../../contracts';

/** The task left off the lists in a valley with one seat: it needs a partner to answer. */
export const TOGETHER_STEP = 'together';

/** A valley only one seat has ever joined (a solo valley, or a partner who never came). */
export function soloValley(state: WorldState): boolean {
  return state.seats.length < 2;
}

/** Whether the task at `index` is ticked (or was left out when the guide finished). */
export function taskTicked(g: GuideState, index: number): boolean {
  return (g.doneTicks[index] ?? 0) !== 0;
}

/** Whether the task at `index` is off the lists for now: the together task in a valley of one seat. */
export function taskSkipped(state: WorldState, index: number): boolean {
  return content.guide.steps[index]?.id === TOGETHER_STEP && soloValley(state);
}

/** Every task is ticked or was left out: the guide finished (it did not time out). */
export function guideFinished(g: GuideState): boolean {
  const n = content.guide.steps.length;
  if (n === 0) return false;
  for (let i = 0; i < n; i++) if (!taskTicked(g, i)) return false;
  return true;
}
