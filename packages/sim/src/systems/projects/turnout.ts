// Turn-out days (P12D; docs/build/cycle-p12-one-valley.md). P12.0 declares the saved shape
// (`projects.turnOut`) and the one reader the flood needs; P12D writes the command, the day's work
// and the rest.
import type { Building, RaidHeld, TurnOut, WeatherEvent, WorldState } from '../../contracts';

/** The turn-out called and not yet past its trouble, or null. */
export function activeTurnOut(state: WorldState): TurnOut | null {
  return state.projects.turnOut.active;
}

/** True when a turn-out's hands sandbagged the building against the flood coming (the `spared` hook). */
export function sandbagged(state: WorldState, b: Building, _v: WeatherEvent): boolean {
  const t = state.projects.turnOut.active;
  if (!t || t.kind !== 'flood') return false;
  for (const id of t.buildings) if (id === b.id) return true;
  return false;
}

/**
 * The door a turn-out keeps on a raid night, as a held spot (`door:<building id>`, the tiles before
 * the door, the hands who stand there), or null when no turn-out answers tonight's raid. P12A's raid
 * start asks it and adds it to `LiveRaid.held`; P12.0 declares it and P12D writes it.
 */
export function keptDoor(_state: WorldState): RaidHeld | null {
  return null;
}
