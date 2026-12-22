import * as T from './trees';
import type { StreetNamesTuning } from './types';

// Words and numbers for generated street names (docs/spec/10-world-and-building.md, Roads).
// Order matters in the building and trade lists: the first one standing along a run names it.

// prettier-ignore
export const STREET_NAMES: StreetNamesTuning = {
  minTiles: 4,
  reach: 2,
  homeMin: 2,
  rowShare: 50,
  treeMin: 4,
  orchardMin: 2,
  maxLength: 30,
  homeDefs: ['cottage', 'house', 'merchant-house', 'townhouse'],
  buildingWords: [
    ['town-hall', 'Hall'],
    ['tavern', 'Tavern'],
    ['bell-tower', 'Bell'],
    ['windmill', 'Mill'],
    ['market-square', 'Market'],
    ['market-stall', 'Market'],
    ['school', 'Schoolhouse'],
    ['well', 'Well'],
    ['sawmill', 'Sawmill'],
    ['quarry', 'Quarry'],
    ['brickworks', 'Brickyard'],
    ['workshop', 'Forge'],
    ['herbalist', 'Physic'],
    ['herbalists-cottage', 'Physic'],
    ['bath-house', 'Bath'],
    ['fishery', 'Fisher'],
    ['river-dock', 'Dock'],
    ['granary', 'Granary'],
    ['farmstead', 'Farm'],
    ['foresters-lodge', 'Forester'],
    ['apiary', 'Hive'],
    ['trading-post', 'Trader'],
    ['corner-shop', 'Shop'],
    ['cart-shed', 'Cartwright'],
    ['builders-yard', 'Builder'],
    ['watchtower', 'Watch'],
    ['watch-house', 'Watch'],
    ['storehouse', 'Storehouse'],
  ],
  tradeWords: [
    ['baker', 'Bakehouse'],
    ['cider-maker', 'Cider'],
    ['chandler', 'Chandler'],
    ['weaver', 'Weaver'],
    ['carpenter', 'Joiner'],
    ['dairy', 'Dairy'],
    ['hives', 'Hive'],
    ['sheep-run', 'Shepherd'],
  ],
  waterWords: [
    [1, ['River', 'Brook']],
    [2, ['River']],
    [3, ['Pond', 'Duck']],
    [4, ['Canal', 'Towpath']],
  ],
  orchardDecor: ['apple-tree', 'cherry-tree', 'pear-tree'],
  orchardWord: 'Orchard',
  // Read from the tree table, in species order (a tie goes to the lower species, as before).
  treeWords: Object.values(T)
    .slice()
    .sort((a, b) => a.species - b.species)
    .map((t) => [t.species, t.streetWord] as const),
  fallbackWords: [
    'Crooked', 'Green', 'Long', 'Meadow', 'Middle', 'Narrow', 'Quiet', 'Sunny', 'Thistle', 'Winding',
  ],
  prefixes: ['Upper', 'Lower', 'Little', 'Old', 'New'],
  suffixes: [
    [1, ['Path', 'Walk']],
    [2, ['Lane']],
    [3, ['Street']],
    [4, ['Avenue']],
  ],
  rowSuffix: 'Row',
};
