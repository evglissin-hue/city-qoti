// Somebody's letter waiting on an answer (docs/spec/23-two-at-the-table.md, 1; 12-hearth.md, Story
// characters). In the lane of whoever's tools do it, and for both where the letter asked both. Only what
// a day's work brings nearer is asked, and it is done when that is done: a letter that wants a baker is
// answered, for the card, by the mill and the plot a baker would come for. Weddings and inventions are
// waited for.
import { content, TABLE, type Condition, type StoryStep } from '@qoti/content';
import { TICKS_PER_DAY } from '../../../constants';
import type { Ask, AskRef, AskTool, Resident, StoryState, TableLane, WorldState } from '../../../contracts';
import {
  charmAt,
  countNear,
  evaluate,
  placeBuildingId,
  placeRect,
  waterWithin,
  type Binding,
} from '../../../conditions';
import { buildingRect } from '../../../conditions/geo';
import { findById } from '../../../state/entities';
import { hasTag } from '../../../state/zones';
import { residentName } from '../../../view/hamlet';
import { achievable } from '../../hearth/wishes/achievable';
import { storyBinding } from '../../stories';
import { stepAsk } from '../../stories/predicates';
import { ask } from '../ask';
import { pieceToTake, raisedSince } from '../credit';
import { lineOf } from '../lines';
import { canBuild, canRaise, canSpend, PIECE_COINS, zonedNear, zoneOpen } from '../means';
import { type AskLook, type AskSource, subjectOf } from '../source';
import { article, type Fills } from '../words';

/** Steps from a mill or a forge within which a plot is worth zoning for the trade that wants it. */
const PLOT_NEAR = 14;

/** Steps from open water that count as beside it (the conditions' own reading of `byWater`). */
const BY_WATER = 3;

/** What a goal comes to today. */
interface Task {
  lane: TableLane;
  ref?: AskRef;
  take?: AskTool | null;
  /** A row of the card's words that says what would do it, when the letter's own hint does not say enough. */
  lever?: string;
  fills?: Fills;
  /** A building the deed is done by, as soon as its site is marked out: anywhere, or by the water. */
  raises?: string;
  byWater?: true;
  /** A place to zone round, and what was zoned there when it was asked. */
  plot?: { id: number; zone: string };
  value?: number;
  target?: number;
}

/** What a day's work could do about a goal, or null when it is a matter of waiting. */
function taskFor(state: WorldState, goal: Condition, bind: Binding): Task | null {
  if ('near' in goal) {
    const n = goal.near;
    const at = placeRect(state, n.of, bind);
    if (!at || !achievable(state, goal) || !canSpend(state, PIECE_COINS)) return null;
    const home = placeBuildingId(n.of, bind);
    const task: Task = { lane: 'hearth', ref: { kind: 'building', id: home } };
    const piece = n.also ? n.also.target : n;
    if ('tag' in piece) task.take = pieceToTake(state, piece.tag);
    if ('building' in n) {
      task.raises = n.building;
      task.take = { tool: 'building', variant: n.building };
    }
    const need = n.atLeast ?? 1;
    if (need > 1 && !n.also) {
      task.value = countNear(state, n, at, n.within, need);
      task.target = need;
    }
    return task;
  }
  if ('charm' in goal) {
    const at = placeRect(state, goal.charm.of, bind);
    if (!at || goal.charm.atLeast === undefined || !canSpend(state, PIECE_COINS)) return null;
    return {
      lane: 'hearth',
      ref: { kind: 'building', id: placeBuildingId(goal.charm.of, bind) },
      lever: 'story-want-charm',
      value: Math.max(0, Math.floor(charmAt(state, at, goal.charm.layer, goal.charm.radius ?? 0))),
      target: goal.charm.atLeast,
    };
  }
  if ('code' in goal) return codeTask(state, goal);
  if (!('count' in goal)) return null;
  const { what, ref } = goal.count;
  if (what === 'togetherSites') return { lane: 'both', ref: { kind: 'panel', panel: 'patterns' } };
  if (what === 'decor' || what === 'pattern')
    return { lane: 'hearth', ref: { kind: 'panel', panel: 'patterns' } };
  const by = what === 'byWater' ? BY_WATER : 0;
  if ((what === 'buildings' || what === 'byWater') && ref !== undefined && canRaise(state, ref, by)) {
    return {
      lane: 'ledger',
      ref: { kind: 'tool', tool: 'building', variant: ref },
      raises: ref,
      ...(what === 'byWater' && { byWater: true as const }),
    };
  }
  if (what === 'businesses' && ref !== undefined) return tradeTask(state, ref);
  return null;
}

/** Code goals that two pairs of hands can see to, and where. */
function codeTask(state: WorldState, goal: Extract<Condition, { code: string }>): Task | null {
  switch (goal.code) {
    case 'decorBy':
    case 'fitted': {
      const [piece = '', host = ''] = goal.ref?.split(':') ?? [];
      const b = state.buildings.find((x) => x.stage === 'built' && hasTag(x, host));
      if (!b) return null;
      const known = goal.code === 'decorBy' && content.decorById.has(piece);
      const take = known ? { tool: 'decor', variant: piece } : pieceToTake(state, piece);
      return { lane: 'hearth', ref: { kind: 'building', id: b.id }, take };
    }
    case 'dressedWall':
      return { lane: 'hearth' };
    case 'bridgeBuilt':
      return { lane: 'ledger', ref: { kind: 'tool', tool: 'lane' } };
    case 'watchPosted':
      return { lane: 'ledger', ref: { kind: 'panel', panel: 'watch' } };
    case 'innByRiver':
      return canBuild(state, 'inn')
        ? { lane: 'ledger', ref: { kind: 'tool', tool: 'building', variant: 'inn' }, raises: 'inn' }
        : null;
    default:
      return null;
  }
}

/** A trade that has not come: the building it will not open without, else a plot within reach of it. */
function tradeTask(state: WorldState, id: string): Task | null {
  const trade = content.tradeById.get(id);
  if (!trade || !zoneOpen(state, trade.zone)) return null;
  const reach = trade.wants.reach;
  const name = trade.name.toLowerCase();
  const mill = reach === undefined ? undefined : state.buildings.find((b) => b.def === reach);
  if (reach !== undefined && !mill) {
    const def = content.buildingById.get(reach);
    if (!def || !canBuild(state, reach)) return null;
    return {
      lane: 'ledger',
      ref: { kind: 'tool', tool: 'building', variant: reach },
      lever: 'story-want-reach',
      fills: [
        ['a', article(def.name)],
        ['building', def.name.toLowerCase()],
        ['trade', name],
      ],
      raises: reach,
    };
  }
  if (!mill) return null;
  // A plot by it already waits for whoever comes: so do we.
  const free = state.lots.some(
    (l) =>
      !l.buildingId &&
      l.zone === content.zoneById.get(trade.zone)?.layerValue &&
      Math.abs(l.x - mill.x) + Math.abs(l.z - mill.z) <= PLOT_NEAR,
  );
  if (free) return null;
  return {
    lane: 'ledger',
    ref: { kind: 'building', id: mill.id },
    lever: 'story-want-land',
    fills: [
      ['thing', `the ${(content.buildingById.get(mill.def)?.name ?? 'mill').toLowerCase()}`],
      ['trade', name],
    ],
    take: { tool: 'zone', variant: trade.zone },
    plot: { id: mill.id, zone: trade.zone },
  };
}

function sentence(s: string): string {
  const cut = s.replace(/\s*\([^)]*\)/g, '').replace(/\.\s.*$/, '.');
  const out = cut.length > 0 ? cut[0]!.toUpperCase() + cut.slice(1) : cut;
  return /[.?]$/.test(out) ? out : `${out}.`;
}

interface Open {
  task: Task;
  hint: string;
  /** The goals this line is about: the step's, or those of its parts it asks for. */
  goals: Condition[];
}

/** What an open step comes to today: its goal, or as many of its parts as somebody could see to. */
function openStep(state: WorldState, step: StoryStep, bind: Binding): Open | null {
  const { goal, hint } = stepAsk(state, step);
  if (!step.parts || goal !== step.goal) {
    if (evaluate(state, goal, bind)) return null;
    const task = taskFor(state, goal, bind);
    return task && { task, hint: sentence(hint), goals: [goal] };
  }
  // Written for two: each part in its own lane, and one line for both while both have a part to do.
  const left = step.parts
    .filter((p) => !evaluate(state, p.goal, bind))
    .map((p) => ({ p, task: taskFor(state, p.goal, bind) }))
    .filter((x) => x.task !== null);
  const first = left[0];
  if (!first) return null;
  const { task, p } = first;
  if (left.length === 1) {
    const lane = p.lane === 'either' ? task!.lane : p.lane;
    return { task: { ...task!, lane }, hint: sentence(p.text), goals: [p.goal] };
  }
  const all = sentence(left.map((x) => x.p.text).join(', and '));
  return {
    task: { lane: 'both', value: 0, target: left.length, ...(task!.ref && { ref: task!.ref }) },
    hint: all.length <= TABLE.mostCloses ? all : sentence(p.text),
    goals: left.map((x) => x.p.goal),
  };
}

/** What folk call a story's own: by the first name, but for the one nobody would. */
function called(r: Resident): string {
  return r.given === 'Mother' ? residentName(r) : r.given;
}

function stepOf(s: StoryState): StoryStep | undefined {
  return content.storyById.get(s.arc)?.steps[s.step];
}

export const storyAsks: AskSource = {
  id: 'story',
  asks(state) {
    const W = TABLE.weight;
    const out: Ask[] = [];
    for (const s of state.stories) {
      const r = s.residentId ? findById(state.residents, s.residentId) : undefined;
      const step = s.step >= 0 ? stepOf(s) : undefined;
      const one = r && step && openStep(state, step, storyBinding(state, r));
      if (!r || !one || one.hint.length > TABLE.mostCloses) continue;
      const { task } = one;
      const waited = Math.floor((state.tick - s.stepTick) / TICKS_PER_DAY);
      const plot = task.plot && findById(state.buildings, task.plot.id);
      out.push(
        ask(state, {
          source: 'story',
          subject: `${s.arc}.${s.step}`,
          lane: task.lane,
          weight: W.story + Math.min(W.storyMost, waited),
          words: 'story',
          ...(task.lever !== undefined && { lever: task.lever }),
          fills: [['name', called(r)], ['hint', one.hint], ...(task.fills ?? [])],
          ref: task.ref ?? { kind: 'resident', id: r.id },
          ...(task.take && { take: task.take }),
          ...(task.target !== undefined && { value: task.value ?? 0, target: task.target }),
          ...(plot && { base: zonedNear(state, task.plot!.zone, buildingRect(plot), PLOT_NEAR) }),
        }),
      );
    }
    return out;
  },
  look(state, key): AskLook {
    const [arc, number] = subjectOf(key).split('.');
    const s = state.stories.find((x) => x.arc === arc);
    if (!s || !s.residentId) return { standing: 'gone' };
    if (s.step > Number(number)) return { standing: 'done' };
    const r = findById(state.residents, s.residentId);
    const step = stepOf(s);
    if (!r || !step) return { standing: 'gone' };
    const bind = storyBinding(state, r);
    if (evaluate(state, stepAsk(state, step).goal, bind)) return { standing: 'done' };
    const line = lineOf(state, key);
    const one = openStep(state, step, bind);
    // Nothing left of it that anybody could do: what was asked has been done, and the rest will come.
    if (!one) return { standing: 'done' };
    const { task } = one;
    // The building the line asked for, which may be only the first of what the letter comes to.
    const asked = line?.ref?.kind === 'tool' && line.ref.tool === 'building' ? line.ref.variant : task.raises;
    if (asked !== undefined && line) {
      const raised = raisedSince(
        state,
        line.from,
        (b, def) => hasTag(b, asked) && (!task.byWater || waterWithin(state, buildingRect(b, def), BY_WATER)),
      );
      if (raised.n > 0) return { standing: 'done', by: raised.by };
    }
    if (task.plot && line?.base !== undefined) {
      const b = findById(state.buildings, task.plot.id);
      if (b && zonedNear(state, task.plot.zone, buildingRect(b), PLOT_NEAR) > line.base + 3)
        return { standing: 'done' };
    }
    if (line?.lane === 'both' && step.parts) {
      const value = step.parts.filter((p) => evaluate(state, p.goal, bind)).length;
      return { standing: task.lane === 'both' ? 'open' : 'done', value, target: step.parts.length };
    }
    if (line && task.lane !== line.lane) return { standing: 'done' };
    return task.target === undefined
      ? { standing: 'open' }
      : { standing: 'open', value: Math.min(task.value ?? 0, task.target), target: task.target };
  },
};
