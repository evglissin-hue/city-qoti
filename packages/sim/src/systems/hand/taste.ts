// How a resident plays the other hand (docs/spec/23-two-at-the-table.md, 6): by a taste of their own. A
// trait leans them to some suits and away from others, a card that goes with one they hold is worth a
// little more, and the rest is the mood of the morning. They say why they passed the one they least
// wanted. Playing for somebody who is not there, they never lay what would be hard on a town that is
// not looking (`rough`).
import { type Suit, type UndertakingDef, undertakingById } from '@qoti/content';
import type { Resident, WorldState } from '../../contracts';
import { roll } from '../../rng/roll';
import { pairingOf } from './names';

/** What each trait leans toward and away from. */
const TASTES: ReadonlyMap<string, readonly [suit: Suit, n: number][]> = new Map<
  string,
  readonly [Suit, number][]
>([
  [
    'artistic',
    [
      ['fiddle', 2],
      ['kite', 1],
      ['penny', -1],
    ],
  ],
  [
    'bookish',
    [
      ['moon', 1],
      ['feather', 2],
      ['fiddle', -1],
    ],
  ],
  [
    'cheerful',
    [
      ['fiddle', 2],
      ['key', 1],
    ],
  ],
  [
    'curious',
    [
      ['road', 2],
      ['leaf', 1],
      ['feather', -1],
    ],
  ],
  [
    'early-bird',
    [
      ['hammer', 1],
      ['leaf', 1],
      ['moon', -2],
    ],
  ],
  [
    'generous',
    [
      ['spoon', 2],
      ['key', 1],
      ['penny', -2],
    ],
  ],
  ['green-fingered', [['leaf', 3]]],
  [
    'grumpy',
    [
      ['feather', 2],
      ['penny', 1],
      ['fiddle', -2],
      ['kite', -2],
    ],
  ],
  [
    'homebody',
    [
      ['key', 1],
      ['feather', 2],
      ['road', -2],
    ],
  ],
  [
    'night-owl',
    [
      ['moon', 3],
      ['hammer', -1],
    ],
  ],
  [
    'practical',
    [
      ['hammer', 2],
      ['penny', 1],
      ['kite', -1],
    ],
  ],
  [
    'reformed',
    [
      ['hammer', 1],
      ['road', 1],
    ],
  ],
  [
    'romantic',
    [
      ['moon', 2],
      ['fiddle', 1],
      ['hammer', -1],
    ],
  ],
  [
    'shy',
    [
      ['feather', 2],
      ['key', -2],
      ['road', -1],
    ],
  ],
  [
    'sporty',
    [
      ['drop', 2],
      ['leaf', 1],
      ['spoon', -1],
    ],
  ],
  ['sweet-tooth', [['spoon', 3]]],
  [
    'thrifty',
    [
      ['penny', 3],
      ['spoon', -1],
    ],
  ],
]);

/** How well a resident likes a card, by its suits: about -4 to 4. */
export function likes(r: Pick<Resident, 'traits'> | undefined, def: UndertakingDef): number {
  if (!r) return 0;
  let n = 0;
  for (const trait of r.traits)
    for (const [suit, by] of TASTES.get(trait) ?? []) if (def.suits.includes(suit)) n += by;
  return n;
}

/** What a taste, a match and the mood of the morning are worth against each other. */
const TASTE = 10;
const MATCH = 8;
const MOOD = 12;
const ROUGH = 200;

/** Which of `cards` they would have, holding `held`, on a morning of season `season` (`lent`: in somebody else's chair). */
export function prefers(
  state: WorldState,
  r: Resident | undefined,
  cards: readonly string[],
  held: readonly string[],
  season: number,
  lent: boolean,
): string {
  let best = cards[0]!;
  let most = -Infinity;
  for (let i = 0; i < cards.length; i++) {
    const def = undertakingById.get(cards[i]!);
    if (!def) continue;
    let n = TASTE * likes(r, def) + roll(state, 'hand-mood', MOOD, season, r?.id ?? 0, saltOf(def.id));
    if (held.some((id) => id !== def.id && matches(id, def))) n += MATCH;
    if (lent && def.rough) n -= ROUGH;
    if (n > most) {
      most = n;
      best = def.id;
    }
  }
  return best;
}

function matches(id: string, def: UndertakingDef): boolean {
  const other = undertakingById.get(id);
  return !!other && pairingOf(other, def) !== null;
}

/** Of the cards they are passing across, the one they would least have kept (what they have a word to say about). */
export function likesLeast(r: Resident | undefined, cards: readonly string[]): string | undefined {
  let worst: string | undefined;
  let least = Infinity;
  for (const id of cards) {
    const def = undertakingById.get(id);
    if (!def) continue;
    const n = likes(r, def);
    if (n < least) {
      least = n;
      worst = id;
    }
  }
  return worst;
}

/** A card's own number for a roll: its place in the alphabet of ids, which never changes with the deck. */
export function saltOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) | 0;
  return h;
}
