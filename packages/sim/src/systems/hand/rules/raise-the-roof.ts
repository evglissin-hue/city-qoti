// Raise the Roof: stages of a village project done between now and the last evening.
import { content } from '@qoti/content';
import type { WorldState } from '../../../contracts';
import { projectDef, startBlocked } from '../../projects/api';
import type { CardRule } from './rule';

const BEFORE = 0;

/** Every stage the town has ever finished. */
function stagesDone(state: WorldState): number {
  let n = state.projects.active?.stage ?? 0;
  for (const d of state.projects.done) n += projectDef(d.def)?.stages.length ?? 0;
  return n;
}

/** Stages still to do on what is under way, or on the longest thing that could be begun. */
function stagesAhead(state: WorldState): number {
  const p = state.projects.active;
  if (p) return (projectDef(p.def)?.stages.length ?? 0) - p.stage;
  let most = 0;
  for (const d of content.projects)
    if (startBlocked(state, d.id) === null && d.stages.length > most) most = d.stages.length;
  return most;
}

export const raiseTheRoof: CardRule = {
  ask: (state, def) =>
    stagesAhead(state) < def.n.stages! ? null : { target: def.n.stages!, data: [stagesDone(state)], who: [] },
  begin(state, _ctx, u) {
    u.data[BEFORE] = stagesDone(state);
  },
  hour(state, _ctx, u) {
    const came = state.projects.active?.volunteers ?? [];
    if (came.length > 0) u.who = [...new Set([...(u.who ?? []), ...came])].sort((a, b) => a - b);
  },
  count: (state, u) => stagesDone(state) - u.data[BEFORE]!,
  hearts: (_state, u) => u.who ?? [],
};
