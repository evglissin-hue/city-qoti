import type { BuildingDef } from './types';

// The Town's service and home (docs/build/i4-wave-notes.md, Rulings 16 and 18). Every number tunes.

/**
 * Health cover for 120 residents within 16 tiles, like the herbalist's but wider; the building the
 * Merchants' basket asks for (`NeedsBasket.near`). Mother Thornbury's letter about plans for a
 * clinic stays as it is.
 */
export const clinic: BuildingDef = {
  id: 'clinic',
  name: 'Clinic',
  lane: 'shared',
  category: 'service',
  size: [3, 3],
  entrance: [1, 2],
  cost: {
    coins: 90,
    goods: [
      ['timber', 24],
      ['stone', 16],
      ['brick', 16],
    ],
  },
  upkeep: 4,
  jobs: { count: 2, role: 'worker', tier: 'craftsfolk' },
  coverage: [{ kind: 'health', radius: 16, capacity: 120 }],
  work: 20,
  charm: [{ category: 'comfort', value: 3, radius: 3 }],
  tags: ['clinic', 'civic'],
  requires: { rank: 'town' },
  art: { kit: 'herbalist', params: { kit: 'clinic' } },
};

/**
 * A Merchants' home: a townhouse upgrades into one in place (brick, timber and glass brought as a
 * home upgrade's materials are), three storeys. Never placed by hand and never grown: the sandbox
 * picker aside, a household moves up into it.
 */
export const merchantHouse: BuildingDef = {
  id: 'merchant-house',
  name: "Merchants' house",
  lane: 'hearth',
  category: 'home',
  size: [2, 2],
  entrance: [1, 1],
  cost: {
    coins: 60,
    goods: [
      ['timber', 22],
      ['brick', 22],
      ['glass', 4],
    ],
  },
  upkeep: 0,
  housing: { households: 1, residents: 6 },
  work: 16,
  tags: ['home'],
  moduleSlots: [
    ['front', 1],
    ['roof', 1],
    ['side', 1],
    ['top', 1],
    ['wall', 1],
  ],
  tier: 'merchant',
  modes: ['sandbox'],
  requires: { rank: 'town' },
  art: { kit: 'townhouse', params: { storeys: 3, kit: 'merchant-house' } },
};
