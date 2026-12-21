// Districts: the four policies and the numbers (docs/spec/13-ledger.md, Districts;
// docs/build/i4-wave-notes.md, Rulings 26 to 31). I4C owns them; the numbers are (tune).
import type { DistrictPolicyDef, DistrictTuning } from './types';

export const garden: DistrictPolicyDef = {
  id: 'garden',
  name: 'Garden quarter',
  line: 'No workshops grow here, and homes here are sought after.',
};

export const market: DistrictPolicyDef = {
  id: 'market',
  name: 'Market quarter',
  line: 'Its streets are for strolling of an evening, and shops open here first.',
};

export const mill: DistrictPolicyDef = {
  id: 'mill',
  name: 'Mill quarter',
  line: 'Workshops here work on until seven, and the porters call here first.',
};

export const oldTown: DistrictPolicyDef = {
  id: 'old-town',
  name: 'Old town',
  line: 'New building here keeps the old ways, and nothing here is restyled.',
};

export const DISTRICTS: DistrictTuning = {
  max: 15,
  restylesPerDay: 1,
  paintCoins: 3,
  restyleGoods: [
    {
      era: 'old',
      goods: [
        ['timber', 2],
        ['stone', 1],
      ],
    },
    {
      era: 'steam',
      goods: [
        ['brick', 3],
        ['glass', 1],
      ],
    },
  ],
  marketShops: 20,
  gardenHomes: 10,
  millLateHour: 19,
  nameSuffix: 'Quarter',
  restyleWork: 4,
};
