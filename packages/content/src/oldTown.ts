import type { DecorDef, PatternDef } from './types';

// Old Town (docs/build/i4-wave-notes.md, Ruling 30): the Town Book's eighth Town page, and the two
// pieces it unlocks. Its detector is not registered yet, so no town finds it. Every number tunes.

export const oldTown: PatternDef = {
  id: 'old-town',
  name: 'Old Town',
  flavor: 'The old streets stayed as they were, and now people come to look at them on purpose.',
  hint: 'Six or more buildings of an earlier age within six tiles of a gathering place, none of them restyled. Only an age that has passed leaves anything old.',
  rank: 'town',
  detector: 'oldTown',
  params: [
    ['buildings', 6],
    ['reach', 6],
  ],
  siteBonus: { charm: 6, radius: 4, category: 'comfort' },
  unlocks: ['heritage-plaque', 'old-town-lantern'],
  hintOrder: 28,
};

// An enamel plaque on a stone plinth, facing the road.
export const heritagePlaque: DecorDef = {
  id: 'heritage-plaque',
  name: 'Heritage plaque',
  lane: 'hearth',
  radius: 32,
  onRoad: true,
  tags: ['sign', 'plaque'],
  art: { kit: 'heritage-plaque' },
  charm: [{ category: 'comfort', value: 2, radius: 2 }],
  locked: true,
  earn: 'Find Old Town. The plaque says so, at length.',
  cost: { coins: 12, goods: [['stone', 1]] },
};

// A horn lantern on an oak post, on the hanging lantern's candle supply.
export const oldTownLantern: DecorDef = {
  id: 'old-town-lantern',
  name: 'Old town lantern',
  lane: 'hearth',
  radius: 32,
  onRoad: true,
  tags: ['lantern', 'light'],
  art: { kit: 'old-town-lantern' },
  charm: [{ category: 'light', value: 3, radius: 3, nightValue: 7 }],
  locked: true,
  earn: 'Find Old Town. Its lamplighters still know the old rounds.',
  cost: { coins: 14, goods: [['timber', 1]] },
  supply: { kind: 'nightly', good: 'candles', qty: 1, per: 8, rests: 'unlit' },
};
