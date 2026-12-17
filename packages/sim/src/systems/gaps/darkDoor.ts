// P12B's gap, the dark door (docs/build/cycle-p12-one-valley.md, Danger in both lenses): one of the
// town's richest stores has a door front nobody will watch tonight, two evenings running while the
// bandits' interest is rising or high. A lit lantern by the door is the plain fix. The helpers the
// rule (rules.ts), its placement check (view/health.ts gapClosable) and its credit share. Pure: reads
// saved state and the derived watched ground.
import { content } from '@qoti/content';
import { MAP_SIZE, TILE_FP, WATCHED_TONIGHT } from '../../constants';
import type { Building, SeatId, WorldState } from '../../contracts';
import { decorTileX, decorTileZ } from '../../conditions/geo';
import { canPlaceDecor } from '../../rules/decor';
import { isStandard } from '../../state/hamlet';
import { findById } from '../../state/entities';
import { worldIndex } from '../../state/worldIndex';
import { decorLitTonight } from '../supplies/api';
import { frontOf, heldValue, valuables } from '../threats/api';
import { raidsPossible } from '../threats/pressure';
import { watchedTiles } from '../threats/watched';
import { pressureBand } from '../../view/season/threat';

const S = MAP_SIZE;

/** The gap's subject for a store. */
export function darkDoorSubject(b: Building): string {
  return `building:${b.id}`;
}

/** The store a dark-door subject names, if it still stands. */
export function darkDoorStore(state: WorldState, subject: string): Building | undefined {
  return findById(state.buildings, Number(subject.slice('building:'.length)));
}

/** The gap may open: raids can come and the bandits' interest is rising or high. */
export function darkDoorSeason(state: WorldState): boolean {
  return raidsPossible(state) && pressureBand(state) !== 'calm';
}

/**
 * The `n` richest stores raiders would go for (systems/threats/api.ts `valuables`), most goods value
 * first, ties by id. A store with nothing in it is worth nobody's night.
 */
export function richestStores(state: WorldState, n: number): Building[] {
  const rich: [Building, number][] = [];
  for (const b of valuables(state)) {
    const v = heldValue(b);
    if (v > 0) rich.push([b, v]);
  }
  rich.sort((a, b) => b[1] - a[1] || a[0].id - b[0].id);
  return rich.slice(0, n).map(([b]) => b);
}

/** The door front is watched tonight (WATCHED_TONIGHT: light, a usual crowd, the Watch, a tower). */
export function doorWatched(state: WorldState, front: number): boolean {
  return front >= 0 && front < S * S && (watchedTiles(state)[front]! & WATCHED_TONIGHT) !== 0;
}

/** Seats who laid the lit lanterns lighting the door front (a lantern lights its own tile and the eight about it), sorted. */
export function doorLanternSeats(state: WorldState, front: number): SeatId[] {
  const fx = front % S;
  const fz = (front - fx) / S;
  const out: SeatId[] = [];
  for (const d of state.decor) {
    if (!content.decorById.get(d.def)?.tags.includes('lantern') || !decorLitTonight(state, d)) continue;
    if (Math.abs(decorTileX(d) - fx) > 1 || Math.abs(decorTileZ(d) - fz) > 1) continue;
    if (!out.includes(d.builtBy)) out.push(d.builtBy);
  }
  return out.sort((a, b) => a - b);
}

/** True when some lantern the town has could stand close enough to light the door front. */
export function lanternFitsBy(state: WorldState, front: number): boolean {
  const lanterns = content.decor.filter(
    (d) =>
      d.tags.includes('lantern') && (!d.locked || !isStandard(state) || state.hearth.unlocked.includes(d.id)),
  );
  if (lanterns.length === 0) return false;
  const reader = worldIndex(state).reader;
  const fx = front % S;
  const fz = (front - fx) / S;
  for (const def of lanterns)
    for (let z = fz - 1; z <= fz + 1; z++)
      for (let x = fx - 1; x <= fx + 1; x++) {
        if (x < 0 || z < 0 || x >= S || z >= S) continue;
        if (canPlaceDecor(reader, def, x * TILE_FP + TILE_FP / 2, z * TILE_FP + TILE_FP / 2, 0).ok)
          return true;
      }
  return false;
}

/** The door front of a store as the gap reads it. */
export function darkDoorFront(b: Building): number {
  return frontOf(b);
}
