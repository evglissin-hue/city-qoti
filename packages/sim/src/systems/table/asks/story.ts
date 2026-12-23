// Somebody's letter waiting on an answer (docs/spec/23-two-at-the-table.md, 1; 12-hearth.md, Story
// characters). In the lane of whoever's tools do it, and for both where the letter asked both. Only steps
// that a day's work can bring nearer: a wedding, or three innovations, are waited for.
import { content, TABLE, type Condition } from '@qoti/content';
import { TICKS_PER_DAY } from '../../../constants';
import type { Ask, Resident, StoryState, TableLane, WorldState } from '../../../contracts';
import { evaluate } from '../../../conditions';
import { findById } from '../../../state/entities';
import { residentName } from '../../../view/hamlet';
import { achievable } from '../../hearth/wishes/achievable';
import { storyBinding } from '../../stories';
import { stepAsk } from '../../stories/predicates';
import { ask } from '../ask';
import { canBuild, zoneOpen } from '../means';
import { type AskLook, type AskSource, subjectOf } from '../source';

/** Code goals that two pairs of hands can see to. */
const BY_HAND: ReadonlySet<string> = new Set([
  'bridgeBuilt',
  'decorBy',
  'dressedWall',
  'fitted',
  'innByRiver',
  'watchPosted',
]);

/** What a goal asks and whose tools do it, or null when it is a matter of waiting. */
function laneOf(state: WorldState, goal: Condition): TableLane | null {
  if ('near' in goal) return achievable(state, goal) ? 'hearth' : null;
  if ('charm' in goal) return 'hearth';
  if ('code' in goal) {
    if (goal.code === 'dressedWall' || goal.code === 'decorBy' || goal.code === 'fitted') return 'hearth';
    return BY_HAND.has(goal.code) ? 'ledger' : null;
  }
  if ('count' in goal) {
    const { what, ref } = goal.count;
    if (what === 'buildings') return ref !== undefined && canBuild(state, ref) ? 'ledger' : null;
    if (what === 'byWater') return ref !== undefined && canBuild(state, ref) ? 'ledger' : null;
    if (what === 'businesses' || what === 'businessTrades')
      return zoneOpen(state, 'crafts') ? 'ledger' : null;
    if (what === 'decor' || what === 'pattern') return 'hearth';
    if (what === 'togetherSites') return 'both';
    return null;
  }
  return null;
}

/** What folk call a story's own: by the first name, but for the ones nobody would (Mother Thornbury). */
function called(r: Resident): string {
  return r.given === 'Mother' ? residentName(r) : r.given;
}

interface Open {
  s: StoryState;
  r: Resident;
  lane: TableLane;
  hint: string;
  goal: Condition;
}

function sentence(s: string): string {
  const cut = s.replace(/\s*\([^)]*\)/g, '').replace(/\.\s.*$/, '.');
  const out = cut.length > 0 ? cut[0]!.toUpperCase() + cut.slice(1) : cut;
  return /[.?]$/.test(out) ? out : `${out}.`;
}

/** The step an arc waits on, when the town could do something about it today. */
function openStep(state: WorldState, s: StoryState): Open | null {
  const arc = content.storyById.get(s.arc);
  const step = arc?.steps[s.step];
  const r = findById(state.residents, s.residentId);
  if (!arc || !step || !r) return null;
  const bind = storyBinding(state, r);
  const { goal, hint } = stepAsk(state, step);
  if (step.parts && goal === step.goal) {
    // Written for two: the parts still open, each in its own lane.
    const left = step.parts.filter((p) => !evaluate(state, p.goal, bind));
    const first = left[0];
    if (!first || left.some((p) => laneOf(state, p.goal) === null)) return null;
    const both = left.length > 1;
    const lane: TableLane = both ? 'both' : first.lane === 'either' ? 'hearth' : first.lane;
    const all = sentence(left.map((p) => p.text).join(', and '));
    return { s, r, lane, goal, hint: all.length <= TABLE.most ? all : sentence(first.text) };
  }
  if (evaluate(state, goal, bind)) return null;
  const lane = laneOf(state, goal);
  return lane === null ? null : { s, r, lane, goal, hint: sentence(hint) };
}

export const storyAsks: AskSource = {
  id: 'story',
  asks(state) {
    const W = TABLE.weight;
    const out: Ask[] = [];
    for (const s of state.stories) {
      if (!s.residentId || s.step < 0) continue;
      const one = openStep(state, s);
      if (!one || one.hint.length > TABLE.most) continue;
      const waited = Math.floor((state.tick - s.stepTick) / TICKS_PER_DAY);
      out.push(
        ask(state, {
          source: 'story',
          subject: `${s.arc}.${s.step}`,
          lane: one.lane,
          weight: W.story + Math.min(W.storyMost, waited),
          words: 'story',
          fills: [
            ['name', called(one.r)],
            ['hint', one.hint],
          ],
          ref: { kind: 'resident', id: one.r.id },
        }),
      );
    }
    return out;
  },
  look(state, key): AskLook {
    const [arc, step] = subjectOf(key).split('.');
    const s = state.stories.find((x) => x.arc === arc);
    if (!s || !s.residentId) return { standing: 'gone' };
    if (s.step > Number(step)) return { standing: 'done' };
    const r = findById(state.residents, s.residentId);
    const def = content.storyById.get(s.arc)?.steps[s.step];
    if (!r || !def) return { standing: 'gone' };
    return { standing: evaluate(state, stepAsk(state, def).goal, storyBinding(state, r)) ? 'done' : 'open' };
  },
};
