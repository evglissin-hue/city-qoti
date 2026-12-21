import type { DecorDef } from './types';

// The Town's pieces: the Age of Steam's three (`eras: ['steam']`, open once the valley's era reaches
// it) and the seven Town Book pages' unlock pieces (locked until their page unlocks them). Each
// borrows an existing art kit, named in the comment above it. Prices and charm follow the nearest
// piece. Every number tunes.

// A cast iron gas lamp. Still burns candles: gas light is a look, not a supply.
export const gasLamp: DecorDef = {
  id: 'gas-lamp',
  name: 'Gas lamp',
  lane: 'hearth',
  radius: 32,
  onRoad: true,
  tags: ['lantern', 'light'],
  art: { kit: 'gas-lamp' },
  charm: [{ category: 'light', value: 3, radius: 3, nightValue: 8 }],
  eras: ['steam'],
  cost: { coins: 16, goods: [['stone', 1]] },
  supply: { kind: 'nightly', good: 'candles', qty: 1, per: 4, rests: 'unlit' },
};

// A park bench on cast iron scroll frames, slats painted park green.
export const ironBench: DecorDef = {
  id: 'iron-bench',
  seats: 2,
  name: 'Iron bench',
  lane: 'hearth',
  radius: 48,
  onRoad: true,
  tags: ['bench', 'seat'],
  art: { kit: 'iron-bench' },
  charm: [{ category: 'comfort', value: 3, radius: 2 }],
  eras: ['steam'],
  cost: { coins: 14, goods: [['stone', 2]] },
};

// Cast iron railings on a low stone kerb.
export const ironRailing: DecorDef = {
  id: 'iron-railing',
  name: 'Iron railing',
  lane: 'hearth',
  radius: 24,
  linear: true,
  blocksWalking: true,
  tags: ['fence'],
  art: { kit: 'iron-railing' },
  slows: 20,
  eras: ['steam'],
  cost: { coins: 3, goods: [['stone', 1]] },
};

// A wicker basket of geraniums hung from an iron bracket.
export const hangingBasket: DecorDef = {
  id: 'hanging-basket',
  name: 'Hanging basket',
  lane: 'hearth',
  radius: 32,
  onRoad: true,
  tags: ['basket'],
  art: { kit: 'hanging-basket' },
  charm: [{ category: 'nature', value: 3, radius: 2 }],
  locked: true,
  cost: { coins: 8, goods: [['timber', 1]] },
};

// A picket gate standing ajar under a rose arch.
export const gardenGate: DecorDef = {
  id: 'garden-gate',
  name: 'Garden gate',
  lane: 'hearth',
  radius: 24,
  onRoad: true,
  tags: ['gate'],
  art: { kit: 'garden-gate' },
  charm: [{ category: 'comfort', value: 2, radius: 1 }],
  locked: true,
  cost: { coins: 8, goods: [['timber', 2]] },
};

// A striped pole with a gilded ball and pennant strings out to pegs.
export const festivalPole: DecorDef = {
  id: 'festival-pole',
  name: 'Festival pole',
  lane: 'hearth',
  radius: 48,
  blocksWalking: true,
  tags: ['pole'],
  art: { kit: 'festival-pole' },
  charm: [{ category: 'comfort', value: 5, radius: 3 }],
  locked: true,
  cost: { coins: 16, goods: [['timber', 4]] },
};

// A timber frame of seedlings under glazed lights, one propped open.
export const coldFrame: DecorDef = {
  id: 'cold-frame',
  name: 'Cold frame',
  lane: 'hearth',
  radius: 40,
  tags: ['frame'],
  art: { kit: 'cold-frame' },
  charm: [{ category: 'nature', value: 3, radius: 2 }],
  locked: true,
  cost: { coins: 10, goods: [['timber', 3]] },
};

// A clinker-built rowing boat with its oars shipped.
export const rowingBoat: DecorDef = {
  id: 'rowing-boat',
  name: 'Rowing boat',
  lane: 'hearth',
  radius: 64,
  onWater: true,
  tags: ['boat'],
  art: { kit: 'rowing-boat' },
  charm: [{ category: 'view', value: 4, radius: 3 }],
  locked: true,
  cost: { coins: 18, goods: [['timber', 4]] },
};

// Two striped folding deck chairs, angled for a chat.
export const deckChairs: DecorDef = {
  id: 'deck-chairs',
  seats: 2,
  name: 'Deck chairs',
  lane: 'hearth',
  radius: 48,
  tags: ['seat', 'deck-chairs'],
  art: { kit: 'deck-chairs' },
  charm: [{ category: 'comfort', value: 3, radius: 2 }],
  locked: true,
  cost: { coins: 10, goods: [['timber', 2]] },
};

// A deep nest box on a rough pole, with a sloped lid and someone inside.
export const owlBox: DecorDef = {
  id: 'owl-box',
  name: 'Owl box',
  lane: 'hearth',
  radius: 32,
  tags: ['birds', 'owl-box'],
  art: { kit: 'owl-box' },
  charm: [{ category: 'nature', value: 4, radius: 3 }],
  locked: true,
  cost: { coins: 10, goods: [['timber', 2]] },
};
