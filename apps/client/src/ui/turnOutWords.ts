// The turn-out's words (docs/build/cycle-p12-one-valley.md, Turn-out days). What a turn-out
// would do, shown before the button is pressed (who would come, which workplaces lose the day, what
// would be spared), why it cannot be called, and how the day is going once it is. Pure: the alert,
// the panel and the tests read the same lines. Every line reads right in a solo valley.
import type { BuildingView, RejectReason, TurnOut, TurnOutKind, TurnOutOffer } from '@qoti/sim';
import { TURN_OUT_DOOR_FROM } from '@qoti/sim';
import { dayDate, placeName } from './format';

/** "the flood", "the frost", "the raid". */
export const TROUBLE_WORD: Record<TurnOutKind, string> = {
  flood: 'the flood',
  frost: 'the frost',
  raid: 'the raiders',
};

const UNITS = [
  'no',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** "one", "eight", "ninety-six", "140" (the sim's own number words). */
export function countWord(n: number): string {
  if (n < 0) return String(n);
  if (n < 20) return UNITS[n]!;
  if (n < 100)
    return n % 10 === 0 ? TENS[Math.floor(n / 10)]! : `${TENS[Math.floor(n / 10)]}-${UNITS[n % 10]}`;
  return String(n);
}

function cap(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** "the storehouse": a building as running text names it. */
export function buildingWord(b: { def: string; trade?: string } | undefined): string {
  return b ? `the ${placeName(b).toLowerCase()}` : 'a building';
}

/** "today", "tomorrow", or the date. */
export function dayWord(day: number, today: number): string {
  if (day === today) return 'today';
  if (day === today + 1) return 'tomorrow';
  return dayDate(day);
}

/** "the storehouse, the market stall and the bakery". */
export function listWords(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

type Lookup = (id: number) => BuildingView | undefined;

/** "tonight", "tomorrow evening", "on the evening of Summer 4". */
export function eveningWord(day: number, today: number): string {
  if (day === today) return 'tonight';
  if (day === today + 1) return 'tomorrow evening';
  return `on the evening of ${dayDate(day)}`;
}

/** Who would come, and when. */
export function whoLine(o: TurnOutOffer, today: number): string {
  const n = o.volunteers.length;
  if (n === 0) return 'Nobody would come. A happier town turns out more readily.';
  const hands = n === 1 ? 'One pair of hands' : `${cap(countWord(n))} hands`;
  if (o.kind === 'raid') return `${hands} would keep the door from dusk ${eveningWord(o.day, today)}.`;
  if (o.hours >= 7) return `${hands} would turn out ${dayWord(o.day, today)}, from nine to four.`;
  if (o.hours <= 0) return `${hands} would turn out now, for the last half hour before four.`;
  return `${hands} would turn out now, for the ${countWord(o.hours)} ${o.hours === 1 ? 'hour' : 'hours'} or so left before four.`;
}

/** Which workplaces lose the day. */
export function losingLine(o: TurnOutOffer, building: Lookup): string {
  if (o.kind === 'raid') return 'No workplace loses an hour: the door is kept after the shops shut.';
  if (o.losing.length === 0) return 'No workplace loses a hand: everyone coming was free anyway.';
  const named = o.losing.map(([id, n]) => `${buildingWord(building(id))} (${n})`);
  return `Losing hands for the day: ${listWords(named)}. Food never loses more than half its hands.`;
}

/** What would be spared, and what would not. */
export function sparedLine(o: TurnOutOffer, building: Lookup): string {
  if (o.kind === 'raid') {
    const store = o.buildings[0] !== undefined ? building(o.buildings[0]) : undefined;
    return store
      ? `${cap(buildingWord(store))}'s door would hold: raiders do not care for a doorway with a crowd in it.`
      : 'There is no door worth keeping.';
  }
  if (o.kind === 'flood') {
    const n = o.buildings.length;
    if (n === 0) return 'Not one building would be sandbagged in time.';
    const names = o.buildings.slice(0, 4).map((id) => buildingWord(building(id)));
    const more = n > 4 ? ` and ${countWord(n - 4)} more` : '';
    const rest =
      o.left > 0
        ? ` ${cap(countWord(o.left))} more on the floodplain would take ${o.left === 1 ? 'its' : 'their'} chances.`
        : ' Nothing else on the floodplain would get wet feet.';
    return `Sandbagged and dry: ${listWords(names)}${more}.${rest}`;
  }
  if (o.tiles === 0) return 'Not one patch of wheat would be covered in time.';
  const rest =
    o.left > 0 ? ` The other ${countWord(o.left)} would lose half of what they have.` : ' That is all of it.';
  return `Straw over ${countWord(o.tiles)} ${o.tiles === 1 ? 'patch' : 'patches'} of wheat, the ripest first.${rest}`;
}

/** Why the button is not offered, in the turn-out's own words. */
export function blockedLine(o: TurnOutOffer): string | null {
  const r: RejectReason | undefined = o.blocked;
  if (!r) return null;
  switch (r) {
    case 'ALREADY_SET':
      return 'A turn-out is already under way.';
    case 'SEASON_SPENT':
      return 'The town has turned out once this season. Goodwill is a crop too, and it wants resting.';
    case 'TOO_LATE':
      return o.kind === 'raid'
        ? 'Too late to ask: by four on the day folk have made their evening plans.'
        : 'Too late: the work day ended at four, and the hands have gone home to their suppers.';
    case 'NOTHING_TO_SPARE':
      if (o.volunteers.length === 0)
        return 'Nobody is in the mood to turn out. A happier town is a readier one.';
      return o.kind === 'flood'
        ? 'Nothing on the floodplain that a sandbag could save in the time left.'
        : o.kind === 'frost'
          ? 'No wheat a little straw could save in the time left.'
          : 'No store worth keeping a door for.';
    default:
      return 'Not now.';
  }
}

/** The feed's one line for an offer: the question and the gist. */
export function offerAlertText(o: TurnOutOffer): string {
  const n = o.volunteers.length;
  const hands = `${countWord(n)} ${n === 1 ? 'pair of hands' : 'hands'}`;
  if (o.kind === 'flood')
    return `Call a turn-out against the flood? ${cap(hands)} could sandbag ${countWord(o.buildings.length)} ${o.buildings.length === 1 ? 'building' : 'buildings'}.`;
  if (o.kind === 'frost')
    return `Call a turn-out against the frost? ${cap(hands)} could cover ${countWord(o.tiles)} ${o.tiles === 1 ? 'patch' : 'patches'} of wheat.`;
  return `Call a turn-out against the raiders? ${cap(hands)} could keep the richest door the Watch has not taken.`;
}

/** How the day goes once called. */
export function underWayLine(t: TurnOut, today: number, hour: number, building: Lookup): string {
  const n = t.volunteers.length;
  const hands = n === 1 ? 'One pair of hands' : `${cap(countWord(n))} hands`;
  if (t.kind === 'raid') {
    if (n === 0)
      return today < t.day || hour < 16
        ? `A turn-out is called. The hands are named at four, and keep the door from dusk ${eveningWord(t.day, today)}.`
        : 'A turn-out was called, and nobody came.';
    const store = t.buildings[0] !== undefined ? building(t.buildings[0]) : undefined;
    return hour >= TURN_OUT_DOOR_FROM && today === t.day
      ? `${hands} ${n === 1 ? 'is' : 'are'} keeping the door of ${buildingWord(store)}.`
      : `${hands} will keep the door of ${buildingWord(store)} from dusk.`;
  }
  if (n === 0)
    return today < t.day || (today === t.day && hour < 9)
      ? `A turn-out is called for ${dayWord(t.day, today)}, from nine.`
      : today === t.day && hour < 16
        ? 'A turn-out was called, and nobody came.'
        : `${cap(TROUBLE_WORD[t.kind])} is on its way, and nobody turned out.`;
  const done =
    t.kind === 'flood'
      ? `${countWord(t.buildings.length)} ${t.buildings.length === 1 ? 'building' : 'buildings'} sandbagged`
      : `${countWord(t.tiles.length)} ${t.tiles.length === 1 ? 'patch' : 'patches'} of wheat under straw`;
  if (today === t.day && hour < 16) return `${hands} ${n === 1 ? 'is' : 'are'} out: ${done} so far.`;
  return `${hands} turned out: ${done}.`;
}
