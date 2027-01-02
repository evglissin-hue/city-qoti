// The first days guide's lists: which tasks a valley has, in what order, which are ticked, which are left
// off, and whether the guide finished; and what the founding families asked for, which stands at the head of
// them. Pure reads, shared by the guide system and its view.
import { content, type FirstAskDef } from '@qoti/content';
import type { FirstAsk, GuideState, WorldState } from '../../contracts';

/** The task left off the lists in a valley with one seat: it needs a partner to answer. */
export const TOGETHER_STEP = 'together';

/** The kind of valley a list is for, by its lean: the lean itself where it has one, else 'ordinary'. */
export function guideKind(lean: string | undefined): string {
  return lean !== undefined && content.guide.lists?.[lean] ? lean : 'ordinary';
}

/** The step ids on a valley's lists, in the order they are taken up. */
export function guideOrder(lean: string | undefined): readonly string[] {
  return content.guide.lists?.[guideKind(lean)] ?? content.guide.steps.map((s) => s.id);
}

/** What an ask says and is called: its row in content, by the kind of valley. */
export function askDef(state: WorldState, a: FirstAsk): FirstAskDef | undefined {
  return content.guide.asks?.[guideKind(state.settings.lean)]?.[a.lens].find((d) => d.wish === a.wish);
}

/** Somebody is still waiting for it, or has it. One that was let go of is nobody's any more. */
export const askStands = (a: FirstAsk): boolean => a.wishId !== 0 || a.had >= 0;

/** What the family asked of this lens, while it stands. */
export function askOf(state: WorldState, lens: FirstAsk['lens']): FirstAsk | undefined {
  return state.guide.asks.find((a) => a.lens === lens && askStands(a));
}

/** Whether a family has asked for the very thing the surveyor's own task would: then theirs is the one. */
function isAskedFor(state: WorldState, id: string): boolean {
  return state.guide.asks.some((a) => askStands(a) && askDef(state, a)?.covers === id);
}

/** The place of the task at `index` on this valley's lists, or -1 when it is another kind of valley's. */
export function taskPlace(state: WorldState, index: number): number {
  const id = content.guide.steps[index]?.id;
  return id === undefined ? -1 : guideOrder(state.settings.lean).indexOf(id);
}

/** A valley only one seat has ever joined (a solo valley, or a partner who never came). */
export function soloValley(state: WorldState): boolean {
  return state.seats.length < 2;
}

/** Whether the task at `index` is ticked (or was left out when the guide finished). */
export function taskTicked(g: GuideState, index: number): boolean {
  return (g.doneTicks[index] ?? 0) !== 0;
}

/**
 * Whether the task at `index` is off the lists for now: another kind of valley's, one that somebody has asked for
 * themselves, or the together task in a valley of one seat.
 */
export function taskSkipped(state: WorldState, index: number): boolean {
  if (taskPlace(state, index) < 0) return true;
  const id = content.guide.steps[index]!.id;
  return isAskedFor(state, id) || (id === TOGETHER_STEP && soloValley(state));
}

/**
 * Every task is ticked or was left out: the guide finished (it did not time out). Finishing marks every task there is,
 * so a guide that finished before there were as many has fewer marks and no gap in them.
 */
export function guideFinished(g: GuideState): boolean {
  const first = content.guide.steps.findIndex((s) => s.id === TOGETHER_STEP) + 1;
  if (first === 0 || g.doneTicks.length < first) return false;
  if (!g.over && g.doneTicks.length < content.guide.steps.length) return false;
  return g.doneTicks.every((t) => t !== 0);
}
