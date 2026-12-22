import type { BuildingDef } from './types';

// The Town's evenings (docs/build/i4-wave-notes.md, Ruling 37): four hosts that open at Town rank and
// the Lighthouse a story raises. Every number tunes.

/** A quiet sheltered sitting place; Bookish folk favor it. */
export const library: BuildingDef = {
  id: 'library',
  host: {
    seats: 10,
    standing: 0,
    kinds: ['sit'],
    sheltered: true,
    warm: true,
    favoredBy: { traits: ['bookish'], bonus: 6 },
  },
  name: 'Library',
  lane: 'hearth',
  category: 'service',
  size: [3, 3],
  entrance: [1, 2],
  cost: {
    coins: 80,
    goods: [
      ['timber', 26],
      ['stone', 14],
      ['brick', 12],
    ],
  },
  upkeep: 3,
  jobs: { count: 1, role: 'worker', tier: 'craftsfolk' },
  work: 20,
  charm: [{ category: 'comfort', value: 4, radius: 3 }],
  tags: ['library', 'civic'],
  requires: { rank: 'town' },
  art: { kit: 'school', params: { kit: 'library' } },
};

/** A sheltered hall for shows; two show nights a season add to its draw. */
export const theater: BuildingDef = {
  id: 'theater',
  host: { seats: 24, standing: 0, kinds: ['view', 'sit'], sheltered: true, warm: true },
  name: 'Theater',
  lane: 'hearth',
  category: 'service',
  size: [4, 3],
  entrance: [2, 2],
  cost: {
    coins: 120,
    goods: [
      ['timber', 32],
      ['stone', 20],
      ['brick', 20],
    ],
  },
  upkeep: 4,
  jobs: { count: 2, role: 'worker', tier: 'craftsfolk' },
  work: 24,
  charm: [
    { category: 'comfort', value: 3, radius: 3 },
    { category: 'light', value: 1, radius: 3, nightValue: 5 },
  ],
  tags: ['theater', 'civic'],
  requires: { rank: 'town' },
  art: { kit: 'town-hall', params: { kit: 'theater' } },
};

/**
 * A common room with rooms above, pouring Treats from its own input as the tavern does (so it
 * carries the tavern's tag). Guests take its rooms.
 */
export const inn: BuildingDef = {
  id: 'inn',
  host: { seats: 12, standing: 0, kinds: ['sit', 'eat', 'meet'], sheltered: true, warm: true, rooms: 8 },
  name: 'Inn',
  lane: 'shared',
  category: 'service',
  size: [3, 3],
  entrance: [1, 2],
  cost: {
    coins: 90,
    goods: [
      ['timber', 28],
      ['stone', 14],
      ['brick', 12],
    ],
  },
  upkeep: 3,
  jobs: { count: 2, role: 'worker', tier: 'craftsfolk' },
  methods: [
    {
      id: 'pour-cider',
      name: 'Pour cider',
      kind: 'craft',
      inputs: [['cider', 1]],
      outputs: [],
      hours: 4,
      workers: 2,
    },
  ],
  work: 18,
  charm: [
    { category: 'comfort', value: 4, radius: 3 },
    { category: 'light', value: 1, radius: 3, nightValue: 5 },
  ],
  tags: ['inn', 'tavern', 'cafe'],
  requires: { rank: 'town' },
  art: { kit: 'tavern', params: { kit: 'inn' } },
};

/** A sheltered meeting host where trade contracts are offered. */
export const postOffice: BuildingDef = {
  id: 'post-office',
  host: { seats: 4, standing: 6, kinds: ['meet'], sheltered: true },
  name: 'Post office',
  lane: 'ledger',
  category: 'service',
  size: [2, 2],
  entrance: [1, 1],
  cost: {
    coins: 60,
    goods: [
      ['timber', 18],
      ['stone', 8],
      ['brick', 8],
    ],
  },
  upkeep: 2,
  jobs: { count: 1, role: 'worker', tier: 'craftsfolk' },
  work: 12,
  charm: [{ category: 'comfort', value: 2, radius: 2 }],
  tags: ['post-office', 'civic'],
  requires: { rank: 'town' },
  art: { kit: 'shop', params: { kit: 'post-office' } },
};

/** A landmark raised by hand once Captain Rook's story unlocks it, as Barnaby's Stone Bridge is. */
export const lighthouse: BuildingDef = {
  id: 'lighthouse',
  name: 'Lighthouse',
  lane: 'shared',
  category: 'landmark',
  size: [2, 2],
  entrance: [1, 1],
  placement: [{ kind: 'waterEdge' }],
  cost: {
    coins: 120,
    goods: [
      ['stone', 40],
      ['brick', 12],
    ],
  },
  work: 24,
  // A radius past 5 would widen every charm recompute in every valley (CHARM_REACH, the sim's
  // hearth/charm/sources.ts): keep it within 5 (tune).
  charm: [{ category: 'view', value: 10, radius: 5 }],
  tags: ['landmark', 'lighthouse'],
  requires: { story: true },
  art: { kit: 'shed', params: { kit: 'lighthouse' } },
};
