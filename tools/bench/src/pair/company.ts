// Who sits down to it (docs/spec/23-two-at-the-table.md): the two of them, one of them, or the two of them
// on different evenings. A company says which seats a valley has, who is in it on a day, whose lens is whose,
// and how each of them takes to what lies on the table.
import type { Lens } from '@qoti/sim';

export type Seat = 0 | 1;

export const COMPANIES = [
  'both',
  'season-away',
  'every-other-day',
  'solo',
  'one-lens',
  'one-ignores',
  'one-wrong',
  'nobody',
] as const;
export type CompanyId = (typeof COMPANIES)[number];

/** How somebody takes to it: does it, never touches any of it, or gets everything wrong. */
export type Manner = 'plays' | 'ignores' | 'wrong';

export interface Company {
  id: CompanyId;
  /** The seats that ever join the valley. */
  seats: readonly Seat[];
  /** The seats in the valley on a day (a day index); they come and go at five in the morning. */
  here(day: number): readonly Seat[];
  lens(seat: Seat): Lens;
  manner(seat: Seat): Manner;
}

const DAYS_PER_SEASON = 6;
const TWO: readonly Seat[] = [0, 1];
const FIRST: readonly Seat[] = [0];

/** The first seat keeps the books and the second the hearth, as the autoplayer's two do. */
const own = (seat: Seat): Lens => (seat === 0 ? 'ledger' : 'hearth');

const pair: Omit<Company, 'id'> = {
  seats: TWO,
  here: () => TWO,
  lens: own,
  manner: () => 'plays',
};

export const companies: Readonly<Record<CompanyId, Company>> = {
  both: { ...pair, id: 'both' },
  // One of the two is gone for a season in every three, from the second on.
  'season-away': {
    ...pair,
    id: 'season-away',
    here: (day) => (Math.floor(day / DAYS_PER_SEASON) % 3 === 2 ? FIRST : TWO),
  },
  // The second seat comes in every other evening.
  'every-other-day': { ...pair, id: 'every-other-day', here: (day) => (day % 2 === 1 ? FIRST : TWO) },
  solo: { ...pair, id: 'solo', seats: FIRST, here: () => FIRST },
  // Both look through the hearth's window, all the time.
  'one-lens': { ...pair, id: 'one-lens', lens: () => 'hearth' },
  'one-ignores': { ...pair, id: 'one-ignores', manner: (seat) => (seat === 1 ? 'ignores' : 'plays') },
  'one-wrong': { ...pair, id: 'one-wrong', manner: (seat) => (seat === 1 ? 'wrong' : 'plays') },
  // Two who are there and never touch any of it: what the wave does to a town by itself.
  nobody: { ...pair, id: 'nobody', manner: () => 'ignores' },
};
