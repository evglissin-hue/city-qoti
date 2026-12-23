// The season's undertakings, as the rest of the town reads them (docs/spec/23-two-at-the-table.md, 6). A
// card bends the town's numbers through `systems/effects/api.ts`; where it needs more, it puts a term in
// force (content `SeasonTerm`) and the system whose rule that is asks here, in one place. Nothing here
// imports a system, so any of them may.
import type { SeasonTerm } from '@qoti/content';
import type { PlaceId, Undertaken, WorldState } from '../../contracts';

/** Whether a rule of the season's own is in force now. */
export function seasonTerm(state: WorldState, term: SeasonTerm): boolean {
  const season = state.hand.season;
  return season !== null && season.terms.includes(term);
}

const NOWHERE: readonly PlaceId[] = [];

/** The places out past the last house, on a night when the sky has something on; none on any other. */
export function underTheStars(state: WorldState): readonly PlaceId[] {
  return seasonTerm(state, 'star-gazing') ? (undertaking(state, 'lanterns-out')?.places ?? NOWHERE) : NOWHERE;
}

/** The season's undertaking of this card, or undefined when it is not one of the two. */
export function undertaking(state: WorldState, card: string): Undertaken | undefined {
  const season = state.hand.season;
  return season ? season.cards.find((u) => u.card === card) : undefined;
}
