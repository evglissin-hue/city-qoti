// What a command would cost (docs/spec/23-two-at-the-table.md, 2: The guardrail). Every tool asks before it
// takes away the last thing that holds a spot where something happened, and it has to be right about it: a
// warning that cries wolf is clicked away the third time, and the third time is the one that mattered.
//
// So nothing here guesses at what a road does to a green. The commands are carried out on a copy of the
// valley, by the same handlers that would carry them out in earnest; the pattern pass that would find the
// green broken at half past the hour finds it broken now; and what is left with nowhere to be is the
// answer. The copy is thrown away. It costs a few hundredths of a second in a village, and the client
// only asks when a command comes near a place that remembers.
import type { Command, CommandType, PlaceId, PlaceMemory, SeatId, WorldState } from '../../contracts';
import { placeState, shownName } from '../../state/evenings';
import { createTickCtx, executeCommand } from '../../turn';
import { runPatterns } from '../hearth/patterns/engine';
import { placeIndex, recheckPlaces } from '../places/index';
import { settleMemories } from './spots';

/** In every browser, worker and Node; the sim's types name only the language, which it is not part of. */
declare function structuredClone<T>(value: T): T;

/** What one place would lose. */
export interface MemoriesAtStake {
  place: PlaceId;
  /** As the card calls it. */
  name: string;
  /** What stands there: a pattern's id, or a piece's or a building's. */
  def: string;
  memories: PlaceMemory[];
}

/**
 * The commands that can take away what holds a spot: whatever moves, takes down, builds or digs. Laying a
 * path of flowers breaks no pattern and takes up nobody's seat. A test keeps every other command on the
 * other side of the line, so a new one has to be put on one of them.
 */
export const COSTLY_COMMANDS: ReadonlySet<CommandType> = new Set<CommandType>([
  'build.move',
  'build.place',
  'build.remove',
  'build.setModule',
  'decor.move',
  'decor.remove',
  'field.paint',
  'field.remove',
  'plan.approve',
  'project.cancel',
  'project.start',
  'road.paint',
  'road.remove',
  'terrain.fill',
  'terrain.lower',
  'terrain.pond',
  'terrain.raise',
  'tree.plant',
  'tree.remove',
  'wall.paint',
  'wall.remove',
]);

/** The memories a seat's commands would leave with nowhere to be, by the place that keeps them now. */
export function memoriesAtStake(
  state: WorldState,
  seat: SeatId,
  cmds: readonly Command[],
): MemoriesAtStake[] {
  if (!state.places.some((p) => p.memories)) return [];
  const copy = structuredClone(state);
  const ctx = createTickCtx(copy);
  for (const cmd of cmds) executeCommand(copy, { seat, seq: 0, cmd }, ctx);
  runPatterns(copy, ctx);
  recheckPlaces(copy);
  settleMemories(copy);
  const loose = new Set(copy.keepsakes.orphans.flatMap((o) => o.memories.map(keyOf)));
  for (const o of state.keepsakes.orphans) for (const m of o.memories) loose.delete(keyOf(m));
  if (loose.size === 0) return [];
  const out: MemoriesAtStake[] = [];
  for (const row of state.places) {
    const memories = (row.memories ?? []).filter((m) => loose.has(keyOf(m)));
    if (memories.length === 0) continue;
    const def = placeIndex(state).byId.get(row.id)?.def ?? '';
    out.push({ place: row.id, name: shownName(placeState(state, row.id)!), def, memories });
  }
  return out;
}

function keyOf(m: PlaceMemory): string {
  return `${m.tile}:${m.day}:${m.kind}:${m.text}`;
}
