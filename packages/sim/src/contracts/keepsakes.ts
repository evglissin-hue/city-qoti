// Contracts: places that remember (docs/spec/23-two-at-the-table.md, 2). A memory is something that
// happened at a place, kept as it was written that day; at most five a place, each worth a little draw,
// and gone with the spot. Kept on the place's row (`PlaceState.memories`); this slice holds only what a
// place taken down since dawn leaves for whatever is put there next. Every number is in content
// (`KEEPSAKES`, `memories`). Save version 15 adds it, empty.
import type { EntityId } from './ids';

/** Something that happened at a place. */
export interface PlaceMemory {
  /** A content memory kind. */
  kind: string;
  /** Day index. */
  day: number;
  /** Who was in it, sorted by id (they may have moved away since). */
  who: EntityId[];
  /** One sentence, written that day. */
  text: string;
}

/** The memories of a place that was taken down, waiting till morning for something to be put there. */
export interface OrphanMemories {
  /** The spot (a tile). */
  tile: number;
  /** Day index they go at 06:00 of, unless a place takes them on. */
  until: number;
  memories: PlaceMemory[];
  regulars: [id: EntityId, visits: number][];
}

export interface KeepsakesState {
  /** Sorted by tile. */
  orphans: OrphanMemories[];
  /** Memories ever written, and ever lost. */
  written: number;
  lost: number;
}
