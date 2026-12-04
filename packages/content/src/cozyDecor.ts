import type { DecorDef } from './types';

// P5H: decor, more of it and earned (docs/build/cycle-p5h-decor.md). Three small pieces are open from
// the first day, to fill the gaps in the starting set (somewhere to put the birds' breakfast, a well
// to drop a wish in, a seat that is mostly log); sixteen more are earned, each by a feat (the
// achievement's `rewards`), the Village Charter or the Charter's first winter, spread from the first
// loaf to the Village's sealing. `earn` is the picker's one line on how. Art kits: art/kits/cozy.ts.
// The 'floor' tag marks a piece that covers its ground (a deck, a blanket, water): meadow grass skips it.

// --- Open from the first day ------------------------------------------------------------------

export const birdTable: DecorDef = {
  id: 'bird-table',
  name: 'Bird table',
  lane: 'hearth',
  radius: 32,
  onRoad: true,
  tags: ['bird-table', 'birds'],
  art: { kit: 'bird-table' },
  charm: [{ category: 'nature', value: 2, radius: 2 }],
  cost: { coins: 6, goods: [['timber', 2]] },
};

export const logSeat: DecorDef = {
  id: 'log-seat',
  seats: 2,
  name: 'Log seat',
  lane: 'hearth',
  radius: 48,
  onRoad: true,
  tags: ['seat', 'log'],
  art: { kit: 'log-seat' },
  charm: [{ category: 'comfort', value: 2, radius: 2 }],
  cost: { coins: 4, goods: [['timber', 2]] },
};

export const wishingWell: DecorDef = {
  id: 'wishing-well',
  name: 'Wishing well',
  lane: 'hearth',
  radius: 56,
  blocksWalking: true,
  tags: ['wishing-well', 'stone'],
  art: { kit: 'wishing-well' },
  charm: [{ category: 'comfort', value: 3, radius: 2 }],
  cost: { coins: 16, goods: [['stone', 4]] },
};

// --- Earned -----------------------------------------------------------------------------------

export const carvedHedgehog: DecorDef = {
  id: 'carved-hedgehog',
  name: 'Carved hedgehog',
  lane: 'hearth',
  radius: 24,
  onRoad: true,
  tags: ['carving', 'garden-figure'],
  art: { kit: 'carved-hedgehog' },
  charm: [{ category: 'comfort', value: 2, radius: 1 }],
  locked: true,
  earn: 'Welcome twenty residents. He has been carved and waiting since the tenth.',
  cost: { coins: 6, goods: [['timber', 1]] },
};

export const dovecote: DecorDef = {
  id: 'dovecote',
  name: 'Dovecote',
  lane: 'hearth',
  radius: 48,
  blocksWalking: true,
  tags: ['dovecote', 'birds', 'landmark'],
  art: { kit: 'dovecote' },
  charm: [
    { category: 'view', value: 3, radius: 3 },
    { category: 'nature', value: 2, radius: 2 },
  ],
  locked: true,
  earn: 'Comes with the Village Charter. The doves read the County news first.',
  cost: { coins: 24, goods: [['timber', 6]] },
};

export const duckPond: DecorDef = {
  id: 'duck-pond',
  name: 'Duck pond',
  lane: 'hearth',
  radius: 112,
  blocksWalking: true,
  tags: ['pond', 'water-feature', 'birds', 'floor'],
  art: { kit: 'duck-pond' },
  charm: [
    { category: 'nature', value: 5, radius: 3 },
    { category: 'comfort', value: 2, radius: 2 },
  ],
  locked: true,
  earn: 'Spot a kingfisher on the river. The ducks will hear of it.',
  cost: { coins: 20, goods: [['stone', 4]] },
};

export const foundersStatue: DecorDef = {
  id: 'founders-statue',
  name: "Founders' statue",
  lane: 'shared',
  radius: 96,
  blocksWalking: true,
  tags: ['statue', 'landmark', 'stone'],
  art: { kit: 'founders-statue' },
  charm: [
    { category: 'view', value: 6, radius: 3 },
    { category: 'comfort', value: 3, radius: 2 },
  ],
  locked: true,
  earn: 'See the Village through its first winter. The County sends a sculptor, eventually.',
  cost: { coins: 60, goods: [['stone', 12]] },
};

export const gardenBridge: DecorDef = {
  id: 'garden-bridge',
  name: 'Garden bridge',
  lane: 'hearth',
  radius: 80,
  onRoad: true,
  tags: ['bridge', 'stone', 'floor'],
  art: { kit: 'garden-bridge' },
  charm: [
    { category: 'view', value: 3, radius: 2 },
    { category: 'nature', value: 2, radius: 2 },
  ],
  locked: true,
  earn: 'Put ten species in the Field Guide. One of them likes to sit under bridges.',
  cost: { coins: 30, goods: [['stone', 8]] },
};

export const gazebo: DecorDef = {
  id: 'gazebo',
  seats: 4,
  name: 'Gazebo',
  lane: 'hearth',
  radius: 120,
  blocksWalking: true,
  tags: ['seat', 'gazebo', 'landmark', 'floor'],
  art: { kit: 'gazebo' },
  charm: [{ category: 'comfort', value: 7, radius: 3 }],
  locked: true,
  earn: 'Hold a five-star festival. The band will want somewhere to stand.',
  cost: { coins: 40, goods: [['timber', 10]] },
};

export const hammock: DecorDef = {
  id: 'hammock',
  seats: 1,
  name: 'Hammock',
  lane: 'hearth',
  radius: 72,
  blocksWalking: true,
  tags: ['seat', 'hammock'],
  art: { kit: 'hammock' },
  charm: [{ category: 'comfort', value: 4, radius: 2 }],
  locked: true,
  earn: 'Go a whole season with a seat for everyone. Then lie down.',
  cost: { coins: 12, goods: [['cloth', 2]] },
};

export const moonBench: DecorDef = {
  id: 'moon-bench',
  seats: 2,
  name: 'Moon bench',
  lane: 'hearth',
  radius: 56,
  onRoad: true,
  tags: ['seat', 'bench', 'moon'],
  art: { kit: 'moon-bench' },
  charm: [{ category: 'comfort', value: 4, radius: 2 }],
  locked: true,
  earn: 'Light a lantern walk home. Somebody will want to sit and look up.',
  cost: { coins: 14, goods: [['timber', 4]] },
};

export const picnicBlanket: DecorDef = {
  id: 'picnic-blanket',
  seats: 3,
  name: 'Picnic blanket',
  lane: 'hearth',
  radius: 64,
  tags: ['seat', 'picnic', 'floor'],
  art: { kit: 'picnic-blanket' },
  charm: [{ category: 'comfort', value: 3, radius: 2 }],
  locked: true,
  earn: 'Write the first page of the Pattern Book. Bring a basket.',
  cost: { coins: 6, goods: [['cloth', 1]] },
};

export const pumpkinPile: DecorDef = {
  id: 'pumpkin-pile',
  name: 'Pumpkin pile',
  lane: 'hearth',
  radius: 40,
  onRoad: true,
  blocksWalking: true,
  tags: ['harvest', 'pumpkin'],
  art: { kit: 'pumpkin-pile' },
  charm: [{ category: 'comfort', value: 2, radius: 1 }],
  locked: true,
  earn: 'Give every household three kinds of Food. The extra pumpkins go here.',
  cost: { coins: 4, goods: [['vegetables', 3]] },
};

export const readingNook: DecorDef = {
  id: 'reading-nook',
  seats: 2,
  name: 'Reading nook',
  lane: 'hearth',
  radius: 64,
  blocksWalking: true,
  tags: ['seat', 'books', 'reading'],
  art: { kit: 'reading-nook' },
  charm: [{ category: 'comfort', value: 5, radius: 2 }],
  locked: true,
  earn: 'Write a Town Book page together. Some pages want rereading.',
  cost: { coins: 20, goods: [['timber', 6]] },
};

export const scarecrow: DecorDef = {
  id: 'scarecrow',
  name: 'Scarecrow',
  lane: 'hearth',
  radius: 40,
  tags: ['scarecrow', 'harvest'],
  art: { kit: 'scarecrow' },
  charm: [{ category: 'comfort', value: 2, radius: 2 }],
  locked: true,
  earn: 'Bake the first loaf. The crows will want a word.',
  cost: { coins: 4, goods: [['timber', 2]] },
};

export const skepStand: DecorDef = {
  id: 'skep-stand',
  name: 'Bee skep stand',
  lane: 'hearth',
  radius: 48,
  blocksWalking: true,
  tags: ['bees', 'skep', 'flower'],
  art: { kit: 'skep-stand' },
  charm: [{ category: 'nature', value: 4, radius: 2 }],
  locked: true,
  earn: 'Grant five wishes. The bees have one of their own.',
  cost: { coins: 10, goods: [['timber', 3]] },
};

export const sundial: DecorDef = {
  id: 'sundial',
  name: 'Sundial',
  lane: 'shared',
  radius: 40,
  onRoad: true,
  tags: ['sundial', 'stone'],
  art: { kit: 'sundial' },
  charm: [{ category: 'view', value: 2, radius: 2 }],
  locked: true,
  earn: 'End a season in surplus. A town with time to spare should be able to read it.',
  cost: { coins: 12, goods: [['stone', 3]] },
};

export const swingSeat: DecorDef = {
  id: 'swing-seat',
  seats: 2,
  name: 'Swing seat',
  lane: 'hearth',
  radius: 72,
  blocksWalking: true,
  tags: ['seat', 'swing-seat'],
  art: { kit: 'swing-seat' },
  charm: [{ category: 'comfort', value: 5, radius: 2 }],
  locked: true,
  earn: 'Get every grown-up out on one fair evening. Two of them will want this.',
  cost: { coins: 18, goods: [['timber', 5]] },
};

export const topiary: DecorDef = {
  id: 'topiary',
  name: 'Topiary hare',
  lane: 'hearth',
  radius: 48,
  blocksWalking: true,
  tags: ['hedge', 'topiary'],
  art: { kit: 'topiary' },
  charm: [{ category: 'nature', value: 4, radius: 2 }],
  locked: true,
  earn: 'See a whole winter through with no cold household. Then trim something.',
  cost: { coins: 14 },
};
