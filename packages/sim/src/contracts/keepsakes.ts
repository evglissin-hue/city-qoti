// Contracts: places that remember (docs/spec/23-two-at-the-table.md, 2). A memory is something that
// happened at a place, kept as it was written that day; at most five a place, each worth a little draw,
// and gone with the spot. Kept on the place's row (`PlaceState.memories`); this slice holds what a place
// taken down leaves for whatever is put there next, and when each kind was last kept anywhere. Every
// number is in content (`KEEPSAKES`, `memoryKinds`). Save version 15 adds it, empty.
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
  /**
   * Its spot, a tile of the place's own ground: the very bench, of a green with six. It is this that a
   * memory belongs to, so when a green comes apart each of its benches keeps what happened there.
   */
  tile: number;
}

/** The memories of a place that was taken down, waiting till morning for something to be put there. */
export interface OrphanMemories {
  /** The spot (a tile): the memories' own. */
  tile: number;
  /** The place they were last kept at, whose they are again as soon as it stands there again. */
  from: string;
  /** Day index they go at 06:00 of, unless a place takes them on. */
  until: number;
  /** Oldest first. */
  memories: PlaceMemory[];
  regulars: [id: EntityId, visits: number][];
}

export interface KeepsakesState {
  /** Sorted by tile. */
  orphans: OrphanMemories[];
  /** Memories ever written, and ever lost. */
  written: number;
  lost: number;
  /**
   * The day each kind was last kept anywhere in town (`MemoryKindDef.rest`), and how often it has been,
   * so that every wording of it is used before one comes round again. Sorted by kind.
   */
  lately: [kind: string, day: number, times: number][];
}
