import { STEAM } from './steam';
import type { BuildingDef } from './types';

// The Age of Steam's works (docs/spec/18-eras.md; docs/build/i4-wave-notes.md, Rulings 19, 23 and
// 24). Each waits for the era (`eras`), Town rank and its innovation. Every number tunes.

/**
 * An engine house beside a mill: it drives the nearest windmill or sawmill within its reach, giving
 * it room for two more hands, and burns coal a day of work (`STEAM.coalPerDay`, one stoking of six
 * hours, at most one a day). A burn-only method, as the Bath House burns firewood; without coal it
 * rests and the mill falls back to its own count.
 */
export const steamMill: BuildingDef = {
  id: 'steam-mill',
  name: 'Steam mill',
  lane: 'ledger',
  category: 'production',
  size: [2, 3],
  entrance: [1, 2],
  cost: {
    coins: 90,
    goods: [
      ['timber', 14],
      ['stone', 20],
      ['brick', 24],
    ],
  },
  upkeep: 3,
  // Stokers: Settlers' work (Craftsfolk take it too), so a young Town can man its engine.
  jobs: { count: 2, role: 'worker' },
  methods: [
    {
      id: 'stoke-boiler',
      name: 'Stoke the boiler',
      kind: 'craft',
      inputs: [['coal', STEAM.coalPerDay]],
      outputs: [],
      hours: 6,
      workers: 2,
    },
  ],
  work: 18,
  charm: [{ category: 'noise', value: -8, radius: 4 }],
  placement: [{ kind: 'road' }, { kind: 'mill', within: STEAM.driveRadius }],
  tags: ['steam-mill', 'works'],
  requires: { rank: 'town', innovation: 'steam-engine' },
  eras: ['steam'],
  specialized: true,
  art: { kit: 'brick-kiln', params: { kit: 'steam-mill' } },
};

/**
 * Glass from the river's sand and a good deal of firewood, on the river's edge as the Sawmill is.
 * Port Amberly sells glass too, so nothing waits on it.
 */
export const glassworks: BuildingDef = {
  id: 'glassworks',
  name: 'Glassworks',
  lane: 'ledger',
  category: 'production',
  size: [3, 2],
  entrance: [1, 1],
  placement: [{ kind: 'river' }],
  cost: {
    coins: 80,
    goods: [
      ['timber', 16],
      ['stone', 18],
      ['brick', 24],
    ],
  },
  upkeep: 3,
  jobs: { count: 2, role: 'worker', tier: 'craftsfolk' },
  methods: [
    {
      id: 'blow-glass',
      name: 'Blow glass',
      kind: 'craft',
      inputs: [['firewood', 2]],
      outputs: [['glass', 4]],
      hours: 4,
      workers: 2,
    },
  ],
  work: 16,
  charm: [{ category: 'noise', value: -5, radius: 3 }],
  tags: ['glassworks', 'works'],
  requires: { rank: 'town', innovation: 'glassworks', built: [['brickworks', 1]] },
  eras: ['steam'],
  specialized: true,
  art: { kit: 'sawpit', params: { kit: 'glassworks' } },
};

/** The town paper: once one stands guests come more, and the evening edition carries the town's name. */
export const printingPress: BuildingDef = {
  id: 'printing-press',
  name: 'Printing press',
  lane: 'shared',
  category: 'production',
  size: [3, 2],
  entrance: [1, 1],
  cost: {
    coins: 70,
    goods: [
      ['timber', 20],
      ['stone', 10],
      ['brick', 10],
    ],
  },
  upkeep: 3,
  jobs: { count: 2, role: 'worker', tier: 'craftsfolk' },
  work: 14,
  charm: [{ category: 'noise', value: -3, radius: 3 }],
  tags: ['printing-press', 'works'],
  requires: {
    rank: 'town',
    innovation: 'printing-press',
    built: [
      ['library', 1],
      ['sawmill', 1],
    ],
  },
  eras: ['steam'],
  art: { kit: 'workshop', params: { kit: 'printing-press' } },
};
