// How anything leaves a memory at a place (docs/spec/23-two-at-the-table.md, 2). A feature says what
// happened, where and to whom; the kind's row in content (`memoryKinds`) says what it weighs, how it is
// written and what it leaves on the spot. A place keeps its heaviest five, one of a kind a season, and
// they go with the spot.
import type { EntityId, PlaceId, TickCtx, WorldState } from '../../contracts';
import { write } from './write';

/** What a memory's sentence can name: '{who}', '{other}', '{thing}', '{n}'. */
export interface MemoryWords {
  /** Absent: the first of `who`, by name. */
  who?: string;
  /** Absent: the second. */
  other?: string;
  thing?: string;
  n?: number;
}

/**
 * Something of `kind` (a content memory kind) happened at a place, to `who`, the one it is mostly about
 * first: the place remembers it if it weighs enough. `where` is a place's id, or a tile (the nearest
 * place within `KEEPSAKES.reach`, never a family's porch). The ice and a festival's ground hand it to
 * the nearest place that will still be there tomorrow. `exactly`: the tile of the place it happened on,
 * and the day, if it was not today. Returns whether it was written.
 */
export function remember(
  state: WorldState,
  ctx: TickCtx,
  where: PlaceId | number,
  kind: string,
  who: readonly EntityId[],
  words: MemoryWords = {},
  exactly: { tile?: number; day?: number } = {},
): boolean {
  return write(state, ctx, where, kind, who, words, exactly);
}
