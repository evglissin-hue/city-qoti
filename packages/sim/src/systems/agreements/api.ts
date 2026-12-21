// Trade contracts (agreements in code; docs/build/i4-wave-notes.md, Rulings 32 to 34): what other
// systems ask of them. I4D writes the bodies.
import type { WorldState } from '../../contracts';

/** Contracts the valley has kept, ever (the Contract Kept feat counts them). */
export function agreementsKept(state: WorldState): number {
  // I4 stand-in (I4D): reads the saved tally, which nothing writes until contracts are offered.
  return state.agreements.kept;
}

/** A post office stands, built: neighbors send contract offers only then. */
export function postOfficeStands(_state: WorldState): boolean {
  // I4 stand-in (I4D): no offers, so none is looked for.
  return false;
}
