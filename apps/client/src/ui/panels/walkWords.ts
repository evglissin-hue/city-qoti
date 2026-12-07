// P7F: the walk's words: where a villager is going next on their evening round, for the card's
// small line (docs/build/cycle-p7f-evening-walk.md). Pure, for tests.
import { RoundFlags, type RoundStopView } from '@qoti/sim';

/** The round's hours: the line shows from the planning at 17:00 until the evening is scored at 21:00. */
const ROUND_FROM = 17;
const ROUND_TO = 21;

/**
 * The next stop still ahead of them tonight, or null (no round, last evening's round, outside the
 * round's hours, every stop reached, or rain kept them in).
 */
export function nextStop(
  round: readonly RoundStopView[] | undefined,
  earlier: boolean,
  hour: number,
): RoundStopView | null {
  if (!round || earlier || hour < ROUND_FROM || hour >= ROUND_TO) return null;
  for (const s of round) {
    if (s.flags & (RoundFlags.rained | RoundFlags.turnedAway)) continue;
    if (s.arrived < 0 && !(s.flags & RoundFlags.arrived)) return s;
  }
  return null;
}
