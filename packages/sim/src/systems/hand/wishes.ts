// How wishes go in a season of asking nicely (systems/hearth/wishes): more of them, kept a shorter while, a
// heart more for one granted; and one let go is a sulk that everybody near hears about.
import { undertakingById } from '@qoti/content';
import { TICKS_PER_DAY } from '../../constants';
import type { Resident, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { addMoodModifier } from '../residents/api';
import { doorOf, manhattan } from '../residents/places';
import { seasonTerm } from './api';

const N = undertakingById.get('ask-nicely')!.n;

export interface WishTerms {
  /** New wishes a morning, the days one is kept, and what a granted one is worth beside its own heart. */
  morning: number;
  days: number;
  heart: number;
}

const TERMS: WishTerms = { morning: N.morning!, days: N.days!, heart: 1 };

/** The season's terms for wishes, or null when they go as they always do. */
export function wishTerms(state: WorldState): WishTerms | null {
  return seasonTerm(state, 'many-wishes') ? TERMS : null;
}

/** A wish of this resident's is let go: in such a season the street hears about it. */
export function letGo(state: WorldState, r: Resident): void {
  if (!seasonTerm(state, 'many-wishes')) return;
  const door = homeOf(state, r);
  if (door < 0) return;
  for (const o of state.residents) {
    const at = homeOf(state, o);
    if (at >= 0 && manhattan(at, door) <= N.street!)
      addMoodModifier(state, o.id, { kind: 'sulk', value: N.sulk!, ticks: N.sulkDays! * TICKS_PER_DAY });
  }
}

function homeOf(state: WorldState, r: Resident): number {
  return doorOf(state, findById(state.households, r.householdId)?.homeId ?? 0);
}
