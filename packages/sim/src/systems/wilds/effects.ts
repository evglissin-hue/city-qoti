// What the valley's turn bends in the town's rules while it lasts (systems/effects/sources.ts reads it): from
// the night it is made until the thaw. The ground itself is the lasting part, and the systems that read ground
// do the rest.
import { wildEffects, type TownEffect } from '@qoti/content';
import type { WorldState } from '../../contracts';

const NONE: readonly TownEffect[] = [];

/** One list a set of moves, so that a sum made from it stands for as long as they do. */
const lists = new Map<string, readonly TownEffect[]>();

/** What a set of made moves puts in force. */
export function effectsOf(turns: readonly string[]): readonly TownEffect[] {
  const held = turns.filter((t) => wildEffects[t]);
  if (held.length === 0) return NONE;
  const key = held.join();
  let list = lists.get(key);
  if (!list) lists.set(key, (list = held.flatMap((t) => wildEffects[t]!)));
  return list;
}

/** The effects in force from what the valley's turn did this winter. */
export function wildsEffects(state: WorldState): readonly TownEffect[] {
  const moves = state.wilds.moves;
  if (moves.length === 0) return NONE;
  return effectsOf(moves.filter((m) => m.standing === 'made').map((m) => m.turn));
}
