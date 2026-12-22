import type { PatternDef } from './types';

// The Town's seven Pattern Book pages (docs/build/i4-wave-notes.md, Rulings 42 and 43). Looked for and
// hinted from Town rank, each a place on the evening round (content places' walk and meet lists).
// Old Town, the eighth, is in oldTown.ts. Every number tunes.

export const allotments: PatternDef = {
  id: 'allotments',
  name: 'Allotments',
  flavor: 'Four beds, one rain barrel and a long argument about whose marrows are whose.',
  hint: 'Four garden beds within six tiles of one another, a path touching two of them, and a tool rack, a rain barrel and a bench close by.',
  rank: 'town',
  detector: 'allotments',
  params: [
    ['beds', 4],
    ['spread', 6],
    ['pathBeds', 2],
    ['reach', 3],
  ],
  siteBonus: { charm: 6, radius: 3, category: 'nature' },
  unlocks: ['cold-frame'],
  hintOrder: 24,
  layout: [
    { building: 'garden-bed', dx: 0, dz: 0 },
    { building: 'garden-bed', dx: 3, dz: 0 },
    { building: 'garden-bed', dx: 0, dz: 3 },
    { building: 'garden-bed', dx: 3, dz: 3 },
    { road: 'path', dx: -1, dz: 2, tx: 5, tz: 2 },
    { decor: 'tool-rack', dx: 6, dz: 1 },
    { decor: 'rain-barrel', dx: 6, dz: 4 },
    { decor: 'bench', dx: -2, dz: 1 },
  ],
};

export const arcadeStreet: PatternDef = {
  id: 'arcade-street',
  name: 'Arcade Street',
  flavor: 'Dry feet in a downpour, and a shopfront for every umbrella you did not bring.',
  hint: 'Three or more buildings side by side on one street, fronts in a line, each with an arcade, and two lanterns or lamp posts along them.',
  rank: 'town',
  detector: 'arcadeStreet',
  params: [
    ['buildings', 3],
    ['gap', 1],
    ['lights', 2],
  ],
  siteBonus: { charm: 7, radius: 3, category: 'comfort' },
  unlocks: ['hanging-basket'],
  hintOrder: 21,
};

export const bandstandOnGreen: PatternDef = {
  id: 'bandstand-on-green',
  name: 'Bandstand on the Green',
  flavor: 'Brass on a Sunday, and every deck chair in the valley suddenly spoken for.',
  hint: 'The bandstand on open lawn with nothing built or paved near it, six or more seats around it, and two grown trees for shade.',
  rank: 'town',
  detector: 'bandstandOnGreen',
  params: [
    ['clear', 2],
    ['seats', 6],
    ['seatReach', 5],
    ['trees', 2],
    ['treeReach', 6],
  ],
  siteBonus: { charm: 8, radius: 4, category: 'comfort' },
  unlocks: ['deck-chairs'],
  hintOrder: 26,
};

export const festivalGround: PatternDef = {
  id: 'festival-ground',
  name: 'Festival Ground',
  flavor: 'A lawn that knows what it is for, and sits patiently through the other three seasons.',
  hint: 'An open lawn six tiles square, with two festival pieces kept on it and four seats on it or at its edge.',
  rank: 'town',
  detector: 'festivalGround',
  params: [
    ['lawn', 6],
    ['maxLawn', 10],
    ['kept', 2],
    ['seats', 4],
  ],
  siteBonus: { charm: 8, radius: 4, category: 'comfort' },
  unlocks: ['festival-pole'],
  hintOrder: 23,
};

export const oldTreeSanctuary: PatternDef = {
  id: 'old-tree-sanctuary',
  name: 'Old Tree Sanctuary',
  flavor: 'Nobody planned it, and everyone agrees nobody should touch it.',
  hint: 'Three grown trees close together with nothing built within four tiles, two seats and three patches of wildflowers beneath them.',
  rank: 'town',
  detector: 'oldTreeSanctuary',
  params: [
    ['trees', 3],
    ['spread', 3],
    ['clear', 4],
    ['seats', 2],
    ['flowers', 3],
  ],
  siteBonus: { charm: 8, radius: 4, category: 'nature' },
  unlocks: ['owl-box'],
  hintOrder: 27,
  // The trees go in as saplings: the sanctuary is found once they are grown.
  layout: [
    { tree: 'oak', dx: 0, dz: 0 },
    { tree: 'oak', dx: 2, dz: 0 },
    { tree: 'oak', dx: 1, dz: 2 },
    { decor: 'wildflowers', dx: -1, dz: 1 },
    { decor: 'wildflowers', dx: 3, dz: 1 },
    { decor: 'wildflowers', dx: 1, dz: 4 },
    { decor: 'bench', dx: 0, dz: 3 },
    { decor: 'log-seat', dx: 3, dz: 3 },
  ],
};

export const quietLane: PatternDef = {
  id: 'quiet-lane',
  name: 'Quiet Lane',
  flavor: 'A street where the loudest sound is somebody else watering their geraniums.',
  hint: 'A lane or path eight tiles long with four front doors facing it, no noise along it, and two seats to enjoy the peace.',
  rank: 'town',
  detector: 'quietLane',
  params: [
    ['length', 8],
    ['doors', 4],
    ['maxNoise', 1],
    ['seats', 2],
  ],
  siteBonus: { charm: 6, radius: 2, category: 'comfort' },
  unlocks: ['garden-gate'],
  hintOrder: 22,
};

export const riversideSteps: PatternDef = {
  id: 'riverside-steps',
  name: 'Riverside Steps',
  flavor: 'Somewhere to dangle your feet, and a lantern for finding them again.',
  hint: 'A path that runs down to the river with stairs on it, and a seat and a lantern where it meets the water. Flat banks need the ground raised a level first.',
  rank: 'town',
  detector: 'riversideSteps',
  params: [
    ['stairReach', 5],
    ['seatReach', 2],
  ],
  siteBonus: { charm: 7, radius: 3, category: 'view' },
  unlocks: ['rowing-boat'],
  hintOrder: 25,
};
