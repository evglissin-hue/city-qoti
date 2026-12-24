// What a season is called for the two cards that were laid (docs/spec/23-two-at-the-table.md, 6). Two
// that share a suit belong together and make one name, "The Dry Summer of the Traveling Players"; any
// other two stand side by side, "The Dry Summer and the Wager". Which of them leads is a roll of the seed,
// so the same two cards are not the same season in another valley.
import type { Suit, UndertakingDef } from '@qoti/content';
import { SEASON_NAMES } from '../../constants';
import type { WorldState } from '../../contracts';
import { roll } from '../../rng/roll';

/** The suit two cards share, or null. */
export function pairingOf(a: UndertakingDef, b: UndertakingDef): Suit | null {
  for (const s of a.suits) if (b.suits.includes(s)) return s;
  return null;
}

/** The name of a season (its absolute index) with these two on the table. */
export function seasonName(
  state: Pick<WorldState, 'seed'>,
  season: number,
  a: UndertakingDef,
  b: UndertakingDef,
): string {
  const [first, second] = roll(state, 'hand-name', 2, season) === 0 ? [a, b] : [b, a];
  const lead = first.lead.split('{Season}').join(SEASON_NAMES[season % 4]!);
  return pairingOf(a, b) ? `${lead} ${second.tail}` : `${lead} and ${second.thing}`;
}
