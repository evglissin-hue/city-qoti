// Who else is in it (docs/spec/23-two-at-the-table.md, 8): somebody to say when, or to say nothing.
import type { Duet, Resident, WorldState } from '../../contracts';
import { ResidentFlags } from '../../constants';
import { rollBits } from '../../rng/roll';
import { findById } from '../../state/entities';
import { defOf } from '../logistics/stores';

function about(r: Resident): boolean {
  return r.stage !== 'child' && (r.flags & ResidentFlags.leaving) === 0 && r.activity.kind !== 'arrive';
}

/**
 * Who calls the heaves: a builder, the one who thinks best of the town, or failing one any grown-up who is
 * not already on a rope. Null in a valley with nobody to spare.
 */
export function foremanOf(state: WorldState, d: Pick<Duet, 'helper'>): Resident | null {
  let best: Resident | null = null;
  let most = -1;
  for (const r of state.residents) {
    if (r.id === d.helper || !about(r)) continue;
    const job = r.jobId ? findById(state.buildings, r.jobId) : undefined;
    const builds = job !== undefined && defOf(job)?.jobs?.role === 'builder';
    const score = (builds ? 1000 : 0) + r.bond * 10 + (rollBits(state, 'duet-foreman', r.id) % 10);
    if (score > most) {
      most = score;
      best = r;
    }
  }
  return best;
}

/** Whose lamps they are: the lamplighter with the evening off, or whoever would do for one. */
export function lamplighterOf(state: WorldState, d: Pick<Duet, 'helper'>): Resident | null {
  for (const id of state.supplies.lamplighters) {
    const r = id === d.helper ? undefined : findById(state.residents, id);
    if (r && about(r)) return r;
  }
  return foremanOf(state, d);
}
