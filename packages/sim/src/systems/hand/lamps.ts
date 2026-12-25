// Which lamps stay dark tonight (systems/supplies/settle.ts asks at 17:30). In the season the lamplighter
// is away a household lights the ones by its own door, and a lamp by nobody's is not lit; on a night kept
// dark for the stars none is.
import { content, undertakingById } from '@qoti/content';
import { MAP_SIZE, TILE_FP } from '../../constants';
import type { WorldState } from '../../contracts';
import { doorOf } from '../residents/places';
import { decorLitTonight } from '../supplies/api';
import { seasonTerm } from './api';

/** Whether the lamp on a tile stays dark tonight. */
export function lampStaysDark(state: WorldState): (tile: number) => boolean {
  if (seasonTerm(state, 'no-lamps')) return () => true;
  if (!seasonTerm(state, 'own-lamps')) return () => false;
  const near = byADoor(state, undertakingById.get('lamplighters-holiday')!.n.near!);
  return (tile) => near[tile] === 0;
}

/** Tiles within `reach` steps of an occupied home's door. */
export function byADoor(state: WorldState, reach: number): Uint8Array {
  const out = new Uint8Array(MAP_SIZE * MAP_SIZE);
  for (const h of state.households) {
    const door = doorOf(state, h.homeId);
    if (door < 0) continue;
    const x = door % MAP_SIZE;
    const z = (door - x) / MAP_SIZE;
    for (let dz = -reach; dz <= reach; dz++) {
      const span = reach - Math.abs(dz);
      for (let dx = -span; dx <= span; dx++) {
        const tx = x + dx;
        const tz = z + dz;
        if (tx >= 0 && tz >= 0 && tx < MAP_SIZE && tz < MAP_SIZE) out[tz * MAP_SIZE + tx] = 1;
      }
    }
  }
  return out;
}

/** The town's lamps by whose they are: how many are by nobody's door, and how many by somebody's burned last night. */
export function lampsOfTown(state: WorldState, reach: number): { away: number; lit: number } {
  const near = byADoor(state, reach);
  let [away, lit] = [0, 0];
  for (const d of state.decor) {
    if (!content.decorById.get(d.def)?.tags.includes('lantern')) continue;
    if (!near[Math.floor(d.fz / TILE_FP) * MAP_SIZE + Math.floor(d.fx / TILE_FP)]) away++;
    else if (decorLitTonight(state, d)) lit++;
  }
  return { away, lit };
}
