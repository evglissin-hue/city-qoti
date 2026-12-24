// The lines the feed has about the valley's turn, twice a year at the most: on the day of the night itself,
// who goes when, so that anybody who wants to can be up for it; and in the morning, what there is to go and
// look at. (That they have made up their minds at all, in autumn, is on the table and on the card.)
import { hourOfTurn, type Lens, tickOfTurn, WILD_HOUR, type WildsView } from '@qoti/sim';
import type { Mirror } from '../../state/mirror';
import type { Alert } from '../alerts';
import { hourOfDay, today } from '../seasons';
import { named, POWER_NAMES, TURN_PAGE } from './words';

const S = 192;
/** From this hour of the day before it is spoken of; and the hour it has been found by, the morning after. */
const SPOKEN_OF = 15;
const FOUND = 7;
const HOURS = [
  'midnight',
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
];

/** "a", "a and b", "a, b and c". */
function listed(words: readonly string[]): string {
  return words.length < 2
    ? words.join('')
    : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

const clock = (hour: number): string => HOURS[hour % 12]!;

/** What the feed says of it at a tick, if anything. */
export function turnLine(
  moves: WildsView['moves'],
  tick: number,
): Pick<Alert, 'key' | 'text' | 'short' | 'action' | 'tone'> | null {
  const day = today(tick);
  const hour = hourOfDay(tick);
  const due = moves[0]?.due;
  if (due === undefined) return null;
  const key = `turn-${due}`;
  const place = (tile: number) => ({ kind: 'place' as const, x: tile % S, z: Math.floor(tile / S) });
  // The morning after, and that day.
  if ((day === due && hour >= FOUND) || day === due + 1) {
    const made = moves.filter((m) => m.standing === 'made');
    const action = { kind: 'panel' as const, panel: 'field-guide', page: TURN_PAGE };
    if (made.length === 0)
      return {
        key: `${key}-after`,
        tone: 'quiet',
        text: 'The night went by and nothing moved. The Field Guide says who thought better of it.',
        short: 'Nothing moved in the night',
        action,
      };
    return {
      key: `${key}-after`,
      tone: 'news',
      text: `${named(made[0]!.power)}${made.length > 1 ? ' and company' : ''} took ${made.length > 1 ? 'their turns' : 'its turn'} in the night: ${listed(made.map((m) => m.name ?? POWER_NAMES[m.power]))}. The Field Guide has it before and after.`,
      short: `In the night: ${listed(made.map((m) => m.name ?? POWER_NAMES[m.power]))}`,
      action,
    };
  }
  if (day < due - 1 || (day === due - 1 && hour < SPOKEN_OF) || day > due) return null;
  // The night itself. Whoever is at it now, or whoever is next.
  const at = moves.findIndex(
    (m, k) => m.standing !== 'stayed' && Math.abs(tick - tickOfTurn(moves, k)) < WILD_HOUR,
  );
  if (at >= 0)
    return {
      key: `${key}-${at}`,
      tone: 'news',
      text: `${named(moves[at]!.power)} is at it now. Best seen from a little way off.`,
      action: place(moves[at]!.tile),
    };
  const left = moves.flatMap((m, k) => (m.standing === 'foretold' && tick < tickOfTurn(moves, k) ? [k] : []));
  if (left.length === 0) return null;
  const who = left.map((k) => `${POWER_NAMES[moves[k]!.power]} at ${clock(hourOfTurn(k))}`);
  return {
    key: `${key}-tonight`,
    tone: 'news',
    text: `Tonight: ${listed(who)}. Bring a lantern.`,
    short: `Tonight: ${listed(who)}`,
    action: place(moves[left[0]!]!.tile),
  };
}

/** The same line for both lenses: whichever of you is up. */
export function turnAlerts(m: Mirror): Alert[] {
  const line = turnLine(m.wilds.value?.moves ?? [], m.tick.value);
  if (!line) return [];
  return (['ledger', 'hearth'] as const satisfies readonly Lens[]).map((lens) => ({
    ...line,
    lens,
    icon: 'fieldguide',
    news: true,
  }));
}
