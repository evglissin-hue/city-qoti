// What a memory is made of (docs/spec/23-two-at-the-table.md, 2; the rows are in `keepsakes.ts`). A feature
// that leaves memories of its own writes its rows as `MemoryKindDef` in its own content file and joins
// them to the list in `keepsakes.ts`: one line, and `remember(state, ctx, where, kind, who, words)`.
import type { Sayings } from './petitionTypes';

/**
 * The small thing a memory leaves on the spot (`packages/art/src/kits/keepsakes.ts` makes each of them,
 * and the place card's page draws it).
 */
export type KeepsakeShape =
  /** A plaited cord round the arm of a seat. */
  | 'braid'
  /** A working cap on a peg. */
  | 'cap'
  /** A chalk line, with the date beside it. */
  | 'chalk'
  /** A cork on a string. */
  | 'cork'
  /** A feather in a crack. */
  | 'feather'
  /** A pressed flower behind glass. */
  | 'flower'
  /** A horseshoe, nailed up. */
  | 'horseshoe'
  /** Two initials, cut in the wood. */
  | 'initials'
  /** A corner of paper under a bent nail. */
  | 'paper'
  /** A painted pebble. */
  | 'pebble'
  /** A ribbon in a bow. */
  | 'ribbon'
  /** A knotted end of rope. */
  | 'rope'
  /** A teaspoon. */
  | 'spoon'
  /** A paper star. */
  | 'star';

/**
 * One kind of thing a place can remember. In its words `{who}`, `{other}`, `{thing}` and `{n}` are what
 * the caller gave; `{when}` is "the autumn of the second year", `{season}` "autumn" and `{year}` "the
 * second year".
 */
export interface MemoryKindDef {
  /** Stable forever: saves keep it. */
  kind: string;
  /** From 1 to 10: a place keeps its heaviest five, and of equals the newest. */
  weight: number;
  /**
   * Days, over the whole town, before another of the kind is kept: what happens to everybody sooner or
   * later is only a memory now and then. Absent: it is rare enough by itself.
   */
  rest?: number;
  keepsake: KeepsakeShape;
  /** What it left, as a label on it would say: "two initials, cut in the seat". */
  leaves: string;
  /** How it is written that day, and kept, because people move away and sentences should not. */
  says: readonly string[];
  /** How a regular who was not in it tells it, by temper. */
  tells: Sayings;
  /** How somebody who was in it tells it; absent, they tell it as anybody would. */
  mine?: Sayings;
  /** It gets a line in the Chronicle as well. */
  chronicle?: true;
}
