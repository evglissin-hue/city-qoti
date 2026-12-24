// The other hand (docs/spec/23-two-at-the-table.md, Solo is first class). Where two hands are wanted and
// one seat is here, a resident lends theirs, and it is somebody: a grown-up with the most hearts for the
// town, by name, never the same one two days running when there is another. Chosen from the state and the
// day alone, so every feature that asks on one day gets the same person.
import type { Resident, SeatId, WorldState } from '../../contracts';
import { ResidentFlags } from '../../constants';
import { rollBits } from '../../rng/roll';
import { dayIndex } from '../economy/time';
import { soloValley } from '../guide/tasks';

/** True while one seat is here to do what takes two: a solo valley, or a partner away. */
export function alone(state: WorldState): boolean {
  return soloValley(state) || state.time.connected.length < 2;
}

/** The seat across the table from `seat`: the other one that has ever joined, or null in a solo valley. */
export function otherSeat(state: WorldState, seat: SeatId): SeatId | null {
  for (const s of state.seats) if (s.seat !== seat) return s.seat;
  return null;
}

function standsIn(r: Resident): boolean {
  return r.stage !== 'child' && (r.flags & ResidentFlags.leaving) === 0 && r.activity.kind !== 'arrive';
}

/** How many take it in turns, day by day. */
const TURNS = 3;

/**
 * Who lends the other hand today, or null when there is nobody to. The three with the most hearts (of
 * equals, by a roll of the seed that never changes) take it in turns by the day.
 */
export function otherHand(state: WorldState): Resident | null {
  const best: { r: Resident; roll: number }[] = [];
  for (const r of state.residents) {
    if (!standsIn(r)) continue;
    const one = { r, roll: rollBits(state, 'other-hand', r.id) };
    let at = best.length;
    while (at > 0 && before(one, best[at - 1]!)) at--;
    if (at < TURNS) {
      best.splice(at, 0, one);
      if (best.length > TURNS) best.pop();
    }
  }
  return best.length === 0 ? null : best[dayIndex(state.tick) % best.length]!.r;
}

function before(a: { r: Resident; roll: number }, b: { r: Resident; roll: number }): boolean {
  return a.r.bond > b.r.bond || (a.r.bond === b.r.bond && a.roll < b.roll);
}
