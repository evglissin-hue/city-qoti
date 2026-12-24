import type { RejectReason } from '@qoti/sim';

/** Gentle, dry explanations for rejected actions (warm, never babyish, no em dashes). */
export const REJECT_TEXT: Record<RejectReason, string> = {
  OUT_OF_BOUNDS: 'That is off the edge of the map.',
  LOCKED_PARCEL: 'That land is not open yet.',
  WATER: 'That spot is mostly river.',
  OCCUPIED: 'Something is already there.',
  TOO_STEEP: 'Too steep. Even the goats would complain.',
  NEEDS_DEPOSIT: 'This wants to sit on a deposit.',
  NEEDS_WATER_EDGE: 'This wants to be by the water.',
  NEEDS_FERTILITY: 'The soil here is too thin for that.',
  CANNOT_AFFORD: 'The treasury says no.',
  NOT_FOUND: 'Nothing there to remove.',
  NOT_ALLOWED: 'That does not belong there.',
  TOGETHER_ONLY: 'This valley waits until you are both here.',
  TOO_MANY: 'That is a lot at once. Try a little less.',
  INVALID: 'That did not quite work.',
  LEAN_TIMES: 'Lean times. New building waits until the books are back above zero.',
  LOCKED: 'Not yet. The Pattern Book has to find this one first.',
  OUT_OF_RANGE: 'Too far from the grain farm to tend.',
  CHANGED: 'Things have moved on since then, so there is nothing to undo.',
  CREDIT_LIMIT: 'The County Bank has lent all it cares to for now. Pay some back first.',
  NOT_READY: 'Not every goal on the Charter is met yet. Close, though.',
  WOULD_ENCLOSE: 'That wall would shut someone in. They would notice.',
  FROZEN: 'The river is frozen. It will thaw in spring, as rivers do.',
  NO_RAID: 'There is no raid on. The bell can rest.',
  // Playtest round three
  CUT_OFF:
    'Somebody would be left with no way to a door: a cliff, the river, a hedge or a neighbor in the way. Turn it, leave a gap, or build where a path can reach.',
  // P1 (playtest)
  HALL_STAYS:
    'The town hall stays. Its builders raise everything else, and nobody wants to learn who would raise a new one.',
  TOO_LATE: 'Too late for that. The evening has begun, so the plans will have to wait for next season.',
  // The site rules of specialized buildings
  NEEDS_WOODS: 'A forester needs woods to work in. Find a spot with more grown trees about.',
  NEEDS_RIVER: 'This one wants its door on the river. A pond will not do; it has tried.',
  NEEDS_OPEN_GROUND: 'A windmill needs elbow room. Move it clear of the neighbors and their washing.',
  NEEDS_ROAD: 'This wants a proper road at the door. Carts do not do footpaths.',
  NEEDS_VALLEY_ROAD: 'Too far from the valley road. The traders will not come looking.',
  // Gatherings
  ALREADY_SET: 'One of those is already laid out. Folk can only eat so many sandwiches.',
  HELD_TODAY: 'There was one of those today. Save the good china for tomorrow.',
  TOO_COLD: 'Not in winter. Nobody wants a picnic they have to chip off the blanket.',
  LARDER_SHORT: 'The stores cannot spare it. The town would rather eat supper than a picnic.',
  // Turn-out days
  SEASON_SPENT: 'The town has turned out once this season. Goodwill is a crop too, and it wants resting.',
  NOTHING_TO_SPARE: 'There is nothing a turn-out could save, or nobody free to save it.',
  // The Age of Steam's works
  NEEDS_MILL: 'An engine wants a mill to drive. Set it close beside a windmill or a sawmill.',
  NOT_YET: 'Not yet. It has its hour.',
  HAD_YOURS: 'You have had your share of these.',
  ASKED_TODAY: 'One question a day. Folk talk.',
  NO_WAY: 'There is no way to walk between those.',
  TOO_FAR: 'That is further than one evening goes.',
  NOT_TONIGHT: 'Not tonight. It is no night to be out in.',
};

export function rejectText(reason: RejectReason | undefined): string {
  return reason ? REJECT_TEXT[reason] : REJECT_TEXT.INVALID;
}

/**
 * A refusal's words for the kind of command refused, where the general line would mislead: a
 * district or a contract refused as LOCKED has nothing to do with the Pattern Book, and a contract
 * that is no longer on offer is not "nothing there to remove". Keyed by the command's family (the
 * part of its type before the dot).
 */
const FAMILY_REJECT_TEXT: Record<string, Partial<Record<RejectReason, string>>> = {
  district: {
    LOCKED: 'Districts come with the Town Charter. Until then the town is all one neighborhood.',
    NOT_FOUND: 'That district is gone. Somebody has redrawn the map.',
    TOO_MANY: 'The town has all the districts it can keep straight. Remove one before drawing another.',
  },
  agreement: {
    LOCKED: 'Contracts come with the Town Charter. The neighbors do not write to villages.',
    NOT_FOUND: 'That offer is no longer on the table. The post does not wait.',
    TOO_MANY: 'The town has all the contracts it can carry. See one through first.',
  },
  walk: {
    NOT_YET: 'The light is better later. A way is laid from four, and walked from five.',
    NOT_FOUND: 'It has gone from there. Something else will turn up.',
    TOO_LATE: 'It is late to set off now. Tomorrow, at five.',
    TOO_MANY: 'Eight lanterns make a way. Any more and it is an expedition.',
    HAD_YOURS: 'You have noticed your three. The rest will keep.',
  },
};

/** `rejectText`, worded for the command that was refused (its type, like 'district.paint'). */
export function rejectTextFor(type: string | undefined, reason: RejectReason | undefined): string {
  const family = type?.slice(0, type.indexOf('.'));
  return (reason && family && FAMILY_REJECT_TEXT[family]?.[reason]) || rejectText(reason);
}

/** Undo toasts (Ctrl+Z). */
export const undoText = {
  done: (label: string) => `Undid ${label}.`,
  empty: 'Nothing left to undo. Everything here is on purpose now.',
  refused: (reason: RejectReason, type?: string) =>
    reason === 'CHANGED' ? REJECT_TEXT.CHANGED : `Could not undo that. ${rejectTextFor(type, reason)}`,
  /** Ctrl+Z while sketching takes back the last blueprint piece. */
  sketch: 'Rubbed out the last bit of the sketch.',
};
