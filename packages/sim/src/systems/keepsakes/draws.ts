// What a place's memories are worth in its draw (docs/spec/19-evenings.md, Draw): `KEEPSAKES.draw` each,
// for as many as a place keeps. The draw pass asks every tick, for every place, so the count is worked out
// again only when a memory came or went: every writer calls `memoriesChanged`.
import { KEEPSAKES } from '@qoti/content';
import type { PlaceId, WorldState } from '../../contracts';
import { bumpPlaceInputs } from '../places/inputs';

interface Memo {
  stamp: number;
  /** By place id, null while nowhere remembers anything. */
  by: Map<PlaceId, number> | null;
}

const stamps = new WeakMap<WorldState, number>();
const memos = new WeakMap<WorldState, Memo>();

/** Call after a memory came to a place or left one: the place draws by it at once, in this very tick. */
export function memoriesChanged(state: WorldState): void {
  stamps.set(state, memoryStamp(state) + 1);
  bumpPlaceInputs(state);
}

/** Moves whenever a memory does (from 1: a place never asked for reads 0). */
export function memoryStamp(state: WorldState): number {
  return stamps.get(state) ?? 1;
}

/** The points of draw a place's memories give it. */
export function memoryDraw(state: WorldState, id: PlaceId): number {
  const stamp = memoryStamp(state);
  let m = memos.get(state);
  if (!m || m.stamp !== stamp) {
    let by: Memo['by'] = null;
    for (const row of state.places) {
      if (!row.memories) continue;
      by ??= new Map();
      by.set(row.id, Math.min(KEEPSAKES.most, row.memories.length) * KEEPSAKES.draw);
    }
    m = { stamp, by };
    memos.set(state, m);
  }
  return m.by?.get(id) ?? 0;
}
