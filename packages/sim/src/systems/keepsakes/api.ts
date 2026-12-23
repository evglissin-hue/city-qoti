// How anything leaves a memory at a place (docs/spec/23-two-at-the-table.md, 2). A feature says what
// happened, where and to whom; the kind's row in content says what it weighs and how it is told. A place
// keeps its heaviest five, one of a kind a season, and they go with the spot.
import type { EntityId, PlaceId, TickCtx, WorldState } from '../../contracts';

/** What a memory's sentence can name: '{who}', '{other}', '{thing}', '{n}'. */
export interface MemoryWords {
  who?: string;
  other?: string;
  thing?: string;
  n?: number;
}

/**
 * Something of `kind` (a content memory kind) happened at a place, to `who`: the place remembers it if it
 * weighs enough. `where` is a place's id, or a tile (the nearest place within `KEEPSAKES.reach`).
 * Returns whether it was written.
 */
export function remember(
  _state: WorldState,
  _ctx: TickCtx,
  _where: PlaceId | number,
  _kind: string,
  _who: readonly EntityId[],
  _words: MemoryWords = {},
): boolean {
  return false;
}
