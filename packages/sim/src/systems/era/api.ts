// The era (docs/spec/18-eras.md): the valley's, and each building's. The valley keeps the Old Age
// from founding until the Town Charter is sealed, when the seal turns it (I4A). A building takes the
// valley's era when its site is laid out (state/place.ts) and keeps it unless a restyle changes it.
import type { Era } from '@qoti/content';
import type { Building, WorldState } from '../../contracts';

/** The eras in order: a later index is a later era. */
export const ERA_ORDER: readonly Era[] = ['old', 'steam', 'bright'];

/** An era's place in ERA_ORDER (0 the Old Age); -1 for an id that is no era. */
export function eraIndex(era: string): number {
  return ERA_ORDER.indexOf(era as Era);
}

/** The valley's era now. */
export function valleyEra(state: WorldState): Era {
  return state.era.now;
}

/** The era a building was raised in, or restyled to: absent reads the Old Age. */
export function buildingEra(b: Building): Era {
  return b.era ?? 'old';
}

/** The valley has reached `era`, or a later one. */
export function eraAtLeast(state: WorldState, era: Era): boolean {
  return eraIndex(state.era.now) >= eraIndex(era);
}

/** A def that lists `eras` (V1.0's field) waits for the earliest of them; one without is open in every era. */
export function eraOpen(state: WorldState, eras: readonly Era[] | undefined): boolean {
  if (!eras || eras.length === 0) return true;
  let first = ERA_ORDER.length;
  for (const e of eras) first = Math.min(first, eraIndex(e));
  return eraIndex(state.era.now) >= first;
}
