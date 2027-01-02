// The first days guide (docs/build/cycle-05h-first-days.md), reworked in P8
// (docs/build/cycle-p8-first-hour.md): two short task lists, the Hearth's and the Ledger's, done in
// any order. Which tasks a valley has goes by its lean (`content.guide.lists`). After every turn in which
// somebody did something, the clock stopped or not, and every couple of seconds besides, in standard
// valleys whose guide is open, every open task on its lists whose goal holds is ticked, all in one
// guide.step event; between ticks an event goes out when a count has moved. The together task is left
// off the lists while only one seat has ever joined. Once every task that counts is done a Chronicle
// line is written and the surveyor's farewell goes out; on GUIDE_LAST_DAY the guide closes quietly
// wherever it stands.
//
// It never pays coins or goods, never draws from an RNG stream and never takes an entity id, so a
// valley plays out exactly as it would without it (the autoplayer's numbers do not move). What the two
// founding families ask for (./asks.ts) is another matter: those are wishes like any other, made only where
// the valley's founder asked to be shown round.
import { content } from '@qoti/content';
import { GUIDE_LAST_DAY } from '../../constants';
import type { GuideState, System, TickCtx, WorldState } from '../../contracts';
import { evaluate } from '../../conditions';
import { isStandard } from '../../state/hamlet';
import { guideView } from '../../view/seasons';
import { chronicle } from '../chronicle/api';
import { dayIndex } from '../economy/time';
import { readAsks } from './asks';
import { recount } from './counts';
import { soloValley, taskSkipped, taskTicked } from './tasks';

export { askFirst } from './asks';
export { shownRound } from './asking';
export {
  guideFinished,
  guideKind,
  guideOrder,
  soloValley,
  taskPlace,
  taskSkipped,
  taskTicked,
  TOGETHER_STEP,
} from './tasks';

/** Ticks between two checks: two seconds at the ordinary speed. */
export const GUIDE_EVERY = 20;

export const guide: System = {
  id: 'guide',
  order: 99,
  every: GUIDE_EVERY,
  offset: 10,
  tick: guideAfter,
};

/** A look round: what holds is ticked, and a count that has moved is said. After a turn's commands, and on the tick. */
export function guideAfter(state: WorldState, ctx: TickCtx): void {
  if (!isStandard(state) || state.guide.over) return;
  const asked = readAsks(state, ctx);
  const counted = recount(state);
  if (!advanceGuide(state, ctx) && (asked || counted))
    ctx.events.push({ e: 'guide.step', g: guideView(state) });
}

/**
 * One check of the lists: closes the guide on GUIDE_LAST_DAY, else ticks every open task whose goal
 * holds; when every task that counts is done, the guide finishes with its farewell. Returns whether
 * anything moved.
 */
export function advanceGuide(state: WorldState, ctx: TickCtx): boolean {
  const g = state.guide;
  if (g.over) return false;
  const steps = content.guide.steps;
  if (dayIndex(state.tick) >= GUIDE_LAST_DAY) {
    g.over = true;
    ctx.events.push({ e: 'guide.step', g: guideView(state) });
    return true;
  }
  const fresh: string[] = [];
  let open = 0;
  for (let i = 0; i < steps.length; i++) {
    if (taskTicked(g, i) || taskSkipped(state, i)) continue;
    if (!evaluate(state, steps[i]!.goal)) {
      open += 1;
      continue;
    }
    mark(g, i, Math.max(1, state.tick));
    g.step += 1;
    fresh.push(steps[i]!.id);
  }
  const finished = open === 0 && steps.length > 0;
  if (fresh.length === 0 && !finished) return false;
  if (finished) {
    // What was left off the lists is closed with the guide, so a finished guide reads as finished.
    for (let i = 0; i < steps.length; i++) if (!taskTicked(g, i)) mark(g, i, -1);
    g.over = true;
    farewellLine(state, ctx);
  }
  ctx.events.push({ e: 'guide.step', g: { ...guideView(state), ...(fresh.length > 0 && { fresh }) } });
  return true;
}

/** Writes a task's tick at its own index, with zeros (open) before it, never a hole. */
function mark(g: GuideState, index: number, value: number): void {
  while (g.doneTicks.length <= index) g.doneTicks.push(0);
  g.doneTicks[index] = value;
}

/** Whether the task at `index` counts as done now (its goal holds, or it is left off the lists). */
export function stepDone(state: WorldState, index: number): boolean {
  const step = content.guide.steps[index];
  if (!step) return false;
  if (taskSkipped(state, index)) return true;
  return evaluate(state, step.goal);
}

/**
 * The Chronicle line for the guide's end. The variant goes by the day (no RNG draw), and the entry
 * takes the half step below the next id instead of an id of its own: unique (every entity id is
 * whole), in order among the entries (loading sorts them by id), and every id after it is what it
 * would have been without the guide. A valley of one seat gets its own kind, `guide-done-solo`,
 * which never credits a partnership. A guide can now finish in any hour, so in the valley's
 * first hour the Chronicle may write its founding line first in the same call; that line keeps the
 * whole id it would have taken at the next entry anyway, and the guide's is the last one written.
 */
function farewellLine(state: WorldState, ctx: TickCtx): void {
  const next = state.nextId;
  const entries = state.chronicle.length;
  const events = ctx.events.length;
  chronicle(state, ctx, soloValley(state) ? 'guide-done-solo' : 'guide-done', {
    text: [['surveyor', `${content.guide.from.given} ${content.guide.from.family}`]],
    seats: [...state.time.connected],
    variant: dayIndex(state.tick),
  });
  const added = state.chronicle.length - entries;
  if (added < 1 || state.nextId !== next + added) return;
  const own = state.chronicle[state.chronicle.length - 1]!;
  const whole = own.id;
  const id = whole - 0.5;
  state.nextId = whole;
  own.id = id;
  for (let i = events; i < ctx.events.length; i++) {
    const e = ctx.events[i]!;
    if (e.e === 'chronicle.added' && e.c.id === whole) e.c = { ...e.c, id };
  }
}
