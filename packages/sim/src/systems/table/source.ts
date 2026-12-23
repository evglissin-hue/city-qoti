// How anything in town gets a line on the card (docs/spec/23-two-at-the-table.md, 1). A source reads the
// state and offers asks; the deal weighs them. Pure, cheap when it has nothing to say, and honest: an ask
// is something the two of you can do something about today, and `look` says so when it is done.
import type { Ask, AskStanding, SeatId, WorldState } from '../../contracts';

/** How a dealt line stands now. `value` and `target` refresh its count; `by` names the seats that did it. */
export interface AskLook {
  standing: AskStanding;
  value?: number;
  target?: number;
  by?: SeatId[];
}

export interface AskSource {
  /** The first part of its asks' keys (`<id>:<subject>`). */
  id: string;
  /**
   * Its asks can weigh 90 and more: it is asked every hour, not only at the deal, so that hunger or a
   * raid can turn a line out in the middle of a day. Absent for everything that can wait for morning.
   */
  urgent?: true;
  /** Days one of its asks stays away once it was done, put away or let go, when not the card's own few. */
  rest?: number;
  /**
   * What it would put on the card today, in any order. On the hour, when only what cannot wait is wanted
   * (`pressing`, an `urgent` source only), it may leave out whatever weighs less than 90.
   */
  asks(state: WorldState, pressing?: boolean): Ask[];
  /** How the line dealt under `key` stands (asked every hour, and after a seat's command). */
  look(state: WorldState, key: string): AskLook;
}

/** The part of a key after the source's id. */
export function subjectOf(key: string): string {
  return key.slice(key.indexOf(':') + 1);
}
