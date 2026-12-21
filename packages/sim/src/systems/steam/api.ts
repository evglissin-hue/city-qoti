// The steam mill, coal and smoke (docs/build/i4-wave-notes.md, Rulings 17 to 21): what other systems
// ask of steam. I4B writes the bodies; until then nothing smokes, no mill is driven and no coal is
// bought, so the game plays as it did. Keep each cheap: charm asks for smoke tile by tile.
import type { Building, WorldState } from '../../contracts';

const NONE: readonly [good: number, units: number][] = [];

/**
 * Smoke over a tile today, 0 to 100, from the plumes of the works upwind (Building.smoke drifting
 * with windOf). Charm counts it as noise before the muffle.
 */
export function smokeAt(_state: WorldState, _x: number, _z: number): number {
  // I4 stand-in (I4B): no smoke anywhere.
  return 0;
}

/** Room a steam mill gives the windmill or sawmill it drives (bakers or carpenters); 0 when none drives it. */
export function steamRoom(_state: WorldState, _specialized: Building): number {
  // I4 stand-in (I4B): no mill is driven.
  return 0;
}

/** Fuel the works want bought today as an essential: [good index, units], the coal for a few days' burning. */
export function worksWants(_state: WorldState): readonly [good: number, units: number][] {
  // I4 stand-in (I4B): nothing is bought for the works.
  return NONE;
}

/** A Printing Press stands, built (more guests come: TourismTuning.pressMore). */
export function printingPressStands(state: WorldState): boolean {
  for (const b of state.buildings) if (b.def === 'printing-press' && b.stage === 'built') return true;
  return false;
}
