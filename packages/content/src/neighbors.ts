import type { NeighborDef } from './types';

// Neighbor towns (docs/spec/13-ledger.md, The carrier and trade). The carrier buys from what they
// sell and sells to what they buy; what no neighbor sells, it cannot bring. Price factors are percent
// of base, with drift and impact on top. R1.0 rewrote the lists in the sixteen goods so every family
// has a seller: Millhaven is farm country downstream (grain and wool, the boat's port), Stonecross a
// hill town of quarries and chimneys (stone and firewood). Deals are the seasonal family offers the
// carrier can take. The numbers tune in R1X.

export const millhaven: NeighborDef = {
  id: 'millhaven',
  name: 'Millhaven',
  blurb: 'A farm town downstream: sacks of grain, bales of wool, and a soft spot for good timber.',
  character:
    "Farm country: cheap grain and wool, and it pays well for timber and brick, and has taken a liking to the town's toys, soap and mead.",
  sells: [
    ['grain', 85],
    ['wool', 90],
    ['vegetables', 95],
    ['fruit', 90],
    ['cheese', 100],
    ['cloth', 115],
    ['honey', 110],
    ['cider', 110],
  ],
  buys: [
    ['timber', 115],
    ['brick', 110],
    ['stone', 90],
    ['furniture', 115],
    ['candles', 100],
    ['fish', 105],
    ['toys', 125],
    ['soap', 120],
    ['mead', 120],
    ['smoked-fish', 115],
    ['cordial', 120],
  ],
  seasonal: [
    ['grain', 1, 80],
    ['grain', 3, 120],
    ['fruit', 2, 75],
  ],
  deals: [
    ['food', 'buy', 110],
    ['wares', 'buy', 110],
    ['materials', 'sell', 95],
  ],
  days: 2,
};

export const stonecross: NeighborDef = {
  id: 'stonecross',
  name: 'Stonecross',
  blurb: 'A hill town of quarries and chimneys, always short of bread and warm cloth.',
  character:
    'Quarry country: cheap stone and firewood, and it pays well for bread, cloth and cheese, and will pay a premium for a good coat, a pie or a jar of mead from a town that makes them well.',
  sells: [
    ['stone', 80],
    ['firewood', 95],
    ['timber', 115],
    ['brick', 110],
    ['candles', 110],
  ],
  buys: [
    ['bread', 120],
    ['cloth', 125],
    ['cheese', 115],
    ['fish', 110],
    ['vegetables', 100],
    ['grain', 95],
    ['wool', 100],
    ['honey', 105],
    ['cider', 105],
    ['coats', 130],
    ['pies', 125],
    ['mead', 125],
    ['butter', 120],
    ['jam', 120],
    ['smoked-fish', 120],
    ['cordial', 115],
  ],
  seasonal: [
    ['firewood', 3, 130],
    ['cloth', 3, 120],
  ],
  deals: [
    ['fuel', 'buy', 110],
    ['materials', 'buy', 110],
    ['wares', 'sell', 95],
  ],
  days: 3,
};

/**
 * The coast town (docs/build/i4-wave-notes.md, Ruling 35): reached by the cart from Town rank, never
 * the boat. It sells sea coal, tea and glass, and pays well for the masters' goods and the town's
 * specialties. Appended last in the registry: a neighbor's content index seeds its price drift.
 */
export const portAmberly: NeighborDef = {
  id: 'port-amberly',
  name: 'Port Amberly',
  blurb:
    'A harbor town on the coast: sea coal by the sack, tea by the chest, and glass that arrived in one piece.',
  character:
    "Harbor country: it sells sea coal, tea and glass, and pays well for a master's pies, mead, coats and cordial, and for anything a town is known for.",
  sells: [
    ['coal', 90],
    ['tea', 100],
    ['glass', 105],
  ],
  buys: [
    ['pies', 140],
    ['butter', 135],
    ['jam', 135],
    ['cordial', 140],
    ['mead', 140],
    ['coats', 145],
    ['toys', 140],
    ['soap', 135],
    ['smoked-fish', 135],
    ['honey', 115],
    ['cider', 115],
    ['cheese', 120],
    ['furniture', 120],
  ],
  seasonal: [
    ['coal', 3, 115],
    ['tea', 0, 90],
  ],
  deals: [
    ['treats', 'buy', 105],
    ['wares', 'sell', 100],
  ],
  days: 4,
  rank: 'town',
};
