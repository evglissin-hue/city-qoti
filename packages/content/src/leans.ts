import type { DecorDef, LeanDef } from './types';

// P12H: a valley with a lean, picked (docs/build/cycle-p12-one-valley.md, P12H). Five leans, each an
// abundance the generator turns up and an invitation, never a lock: every valley can do everything,
// and what it lacks it can import. One row for each of the sim's LEAN_IDS. Every number tunes.
//
// No new goods this cycle (the owner's question 1, settled by default): the Works lean is known for
// furniture, cloth, brick and toys; tools do not exist.

// --- The landmarks -----------------------------------------------------------------------------
// Pieces the valley is founded with. Locked and never unlocked: nobody places, moves or removes them
// (commands/decor.ts refuses a piece tagged 'lean-landmark'), and the picker never lists them.

export const oldShrine: DecorDef = {
  id: 'old-shrine',
  name: 'Old shrine',
  lane: 'hearth',
  radius: 36,
  tags: ['lean-landmark', 'shrine'],
  art: { kit: 'wayside-shrine' },
  charm: [
    { category: 'comfort', value: 4, radius: 3 },
    { category: 'view', value: 3, radius: 3 },
  ],
  locked: true,
  earn: 'The valley came with it. Nobody remembers who to thank.',
};

export const oldSummerhouse: DecorDef = {
  id: 'old-summerhouse',
  name: 'Old summerhouse',
  lane: 'hearth',
  radius: 150,
  blocksWalking: true,
  tags: ['lean-landmark', 'gazebo'],
  art: { kit: 'gazebo' },
  charm: [
    { category: 'comfort', value: 5, radius: 3 },
    { category: 'view', value: 3, radius: 3 },
  ],
  locked: true,
  earn: 'It came with the lake. The lake is not saying where from.',
};

// --- The five leans ----------------------------------------------------------------------------

export const river: LeanDef = {
  id: 'river',
  name: 'River',
  line: '{valley}: a broad, slow river, and more fish than sense',
  knownFor: 'Known for fish, and for knowing what to do with smoke.',
  goods: ['fish', 'smoked-fish'],
  worldgen: { riverWidth: 6, lowBank: 7 },
};

export const plain: LeanDef = {
  id: 'plain',
  name: 'Plain',
  line: '{valley}: deep loam from bank to hill, and nothing between the wheat and the sky',
  knownFor: 'Known for grain, bread and cheese, in that order of a morning.',
  goods: ['grain', 'bread', 'cheese'],
  worldgen: { fertilityFloor: 80, floorHeight: 7 },
};

export const works: LeanDef = {
  id: 'works',
  name: 'Works',
  line: '{valley}: stone underfoot, clay in the banks, and woods older than the County',
  knownFor: 'Known for furniture, cloth, brick and toys, and the noise of all four.',
  goods: ['furniture', 'cloth', 'brick', 'toys'],
  worldgen: { deposits: 2, oldWood: 0.5 },
};

export const garden: LeanDef = {
  id: 'garden',
  name: 'Garden',
  line: '{valley}: a still lake, old trees, and meadows that bloom without being asked',
  knownFor: 'Known for honey, cider, jam and cordial, and for visitors who stay for all four.',
  goods: ['honey', 'cider', 'jam', 'cordial'],
  worldgen: { lake: 48, oldWood: 0.35, meadow: 0.42, meadowHeight: 5 },
  landmark: {
    decor: 'old-summerhouse',
    visitorsPermille: 500,
    visitorsLine:
      "This week's walkers round the lake left about {coins} behind in {town}, most of it on tea.",
  },
};

export const shrine: LeanDef = {
  id: 'shrine',
  name: 'Shrine',
  line: '{valley}: an old shrine on the hill, and a spring the County has lost the paperwork for',
  knownFor: 'Known for candles and mead, which the pilgrims buy in that order.',
  goods: ['candles', 'mead'],
  worldgen: { shrineSpring: 6 },
  landmark: {
    decor: 'old-shrine',
    visitorsPermille: 500,
    visitorsLine:
      "This week's pilgrims left about {coins} behind in {town}, and a candle or two at the shrine.",
  },
};
