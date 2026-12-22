import type { FlavorLike, NeedsBasket } from './types';

// What each tier wants, by family (docs/spec/13-ledger.md, Households: amount and variety, and
// Population tiers), written in R1.0. Amounts are a resident's a day unless `perHousehold`; Fuel is
// a household's on a winter day (the warmth pass at 07:30 buys it). Variety is the number of a
// family's flavors a household wants on offer over the last three days. No tier names a single good,
// so a town with no windmill reaches Craftsfolk on porridge, fish and cheese. Every number tunes in
// R1X. The Merchants arrive with the Town; Patrons come with the Market Town.

export const craftsfolk: NeedsBasket = {
  tier: 'craftsfolk',
  wants: [
    { family: 'food', amount: 1, variety: 3 },
    { family: 'fuel', amount: 1, perHousehold: true, season: 3, variety: 0 },
    { family: 'wares', amount: 0.2, perHousehold: true, variety: 1 },
    { family: 'treats', amount: 0.2, variety: 1 },
  ],
  // Good evenings out stand in for the tavern and the street's charm (charm at the door still
  // feeds desirability, arrivals and the dressing ladder).
  services: ['health'],
  charm: 0,
  evenings: 50,
  // 12 (was 20): households spend most of what they earn on their baskets, and twenty coins
  // put by kept nearly every household from moving up at day 70 on every seed. 6 (it was the
  // one thing missing for most households on every seed once evenings and Wares opened the tier).
  savings: 6,
};

/**
 * The Merchants (docs/build/i4-wave-notes.md, Rulings 15 and 57). Up after three days running, down after
 * four failing, as built for Craftsfolk. Cover is asked by `near` (a clinic and a school within 16
 * tiles, standing at all, so a childless household is not failed by the school's children-only cover)
 * and `watched` (the door within 6 tiles of ground watched tonight), not by `services`. A town's own
 * Wares are three kinds in all, and at three of them no household on any bench seed ever moved up, so
 * they ask for two; the third Treat is a master's good, or tea by the cart.
 */
export const merchant: NeedsBasket = {
  tier: 'merchant',
  wants: [
    { family: 'food', amount: 1, variety: 5 },
    { family: 'fuel', amount: 1, perHousehold: true, season: 3, variety: 0 },
    { family: 'wares', amount: 0.4, perHousehold: true, variety: 2 },
    { family: 'treats', amount: 0.3, variety: 3 },
  ],
  services: [],
  charm: 0,
  evenings: 65,
  savings: 10,
  near: [
    ['clinic', 16],
    ['school', 16],
  ],
  watched: 6,
};

export const settler: NeedsBasket = {
  tier: 'settler',
  wants: [
    { family: 'food', amount: 1, variety: 1 },
    { family: 'fuel', amount: 1, perHousehold: true, season: 3, variety: 0 },
    { family: 'wares', amount: 0, perHousehold: true, variety: 0 },
    { family: 'treats', amount: 0.1, variety: 0 },
  ],
  services: [],
  charm: 0,
  savings: 0,
};

/**
 * Favorite flavors: a household with a member of the species or trait likes the good twice as
 * much as a plain flavor, so it pays a little more for it and buys it first at an even price. Sorted
 * by `who`, then `good`. Every number tunes in R1X.
 */
export const flavorLikes: readonly FlavorLike[] = [
  { who: 'badger', good: 'bread', weight: 2 },
  { who: 'fox', good: 'cheese', weight: 2 },
  { who: 'hedgehog', good: 'fruit', weight: 2 },
  { who: 'mouse', good: 'cheese', weight: 2 },
  { who: 'otter', good: 'fish', weight: 2 },
  { who: 'rabbit', good: 'vegetables', weight: 2 },
  { who: 'squirrel', good: 'fruit', weight: 2 },
  { who: 'sweet-tooth', good: 'cider', weight: 2 },
  { who: 'sweet-tooth', good: 'honey', weight: 2 },
];
