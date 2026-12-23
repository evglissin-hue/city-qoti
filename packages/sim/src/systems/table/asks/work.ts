// People with nothing to do all day (docs/spec/23-two-at-the-table.md, 1). The Ledger's: land for a trade
// to open on is what puts them to work.
import { TABLE } from '@qoti/content';
import type { WorldState } from '../../../contracts';
import { jobsOf } from '../../../state/zones';
import { openJobCount } from '../../residents/jobs';
import { ask } from '../ask';
import { raisedSince } from '../credit';
import { lineOf } from '../lines';
import { canBuild, zonedTiles, zoneOpen } from '../means';
import type { AskSource } from '../source';

const LOT_TILES = 6;

/** Grown-ups with no job, over and above the jobs that are going begging. */
function idle(state: WorldState): number {
  let n = 0;
  for (const r of state.residents) if (!r.jobId && (r.stage === 'adult' || r.stage === 'young')) n++;
  return n - openJobCount(state);
}

export const workAsks: AskSource = {
  id: 'work',
  asks(state) {
    const n = idle(state);
    const crafts = zoneOpen(state, 'crafts');
    if (n < TABLE.idleHands || (!crafts && !canBuild(state, 'fishery'))) return [];
    return [
      ask(state, {
        source: 'work',
        subject: 'idle',
        lane: 'ledger',
        weight: TABLE.weight.work + Math.min(TABLE.weight.workMost, n),
        words: 'work',
        fills: [['n', n]],
        ref: crafts
          ? { kind: 'tool', tool: 'zone', variant: 'crafts' }
          : { kind: 'tool', tool: 'building', variant: 'fishery' },
        about: 'land',
        base: zonedTiles(state, 'crafts'),
      }),
    ];
  },
  look(state, key) {
    const line = lineOf(state, key);
    const raised = raisedSince(state, line?.from ?? state.nextId, (b) => jobsOf(b) > 0);
    if (raised.n > 0) return { standing: 'done', by: raised.by };
    if (line?.base !== undefined && zonedTiles(state, 'crafts') >= line.base + LOT_TILES)
      return { standing: 'done' };
    return idle(state) >= TABLE.idleHands / 2 ? { standing: 'open' } : { standing: 'done', by: [] };
  },
};
