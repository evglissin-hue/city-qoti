// The riddle's schedule override (registered in residents/overrides.ts): whoever is behind it goes where the
// night's errand (errand.ts) sends them. It reads the state and nothing else, so that the schedule can import
// it without the riddle's own machinery, and it costs everybody else one look.
import type { Activity, EntityId, Resident, Riddle, WorldState } from '../../contracts';

/** Above a festival's evening and the lamplighter's round, below a storm, the bell and the Watch. */
export const ERRAND_PRIORITY = 65;

/** Where whoever it is should be, or null for everybody else and every other hour. */
export function riddleErrand(state: WorldState, r: Resident): Activity | null {
  const now = state.riddle.now;
  if (!now?.out || now.culprit !== r.id || now.out.leg < 0) return null;
  const stop = now.out.legs[now.out.leg];
  return stop ? { kind: 'leisure', tile: stop[0] } : { kind: 'home' };
}

/** Whether somebody is out on it now (their card says so). */
export function outOnErrand(state: WorldState, id: EntityId): boolean {
  const now = state.riddle.now;
  return now !== null && now.culprit === id && now.out !== null && now.out.leg >= 0;
}

/** Whether the errand is still run: until somebody tells the town, or the season is out. */
export function stillRun(r: Pick<Riddle, 'stage' | 'answer'>): boolean {
  return r.stage === 'open' || r.stage === 'named' || (r.stage === 'settled' && r.answer === 'keep');
}
