import type { AchievementDef } from './types';

// The Town's five feats (docs/build/i4-wave-notes.md, Ruling 44). Cosmetic, no rewards yet.

export const aTownNow: AchievementDef = {
  id: 'a-town-now',
  name: 'A Town Now',
  description:
    'The County struck out "village" in the register and wrote "town", in ink and with some ceremony.',
  lane: 'shared',
  condition: { count: { what: 'rank', atLeast: 2 } },
};

export const contractKept: AchievementDef = {
  id: 'contract-kept',
  name: 'Contract Kept',
  description: 'Five trade contracts delivered in full. The neighbors have started to answer the door.',
  lane: 'ledger',
  condition: { count: { what: 'agreementsKept', atLeast: 5 } },
};

export const fifteenMinuteTownFeat: AchievementDef = {
  id: 'fifteen-minute-town',
  name: 'The 15-Minute Town',
  description: 'Every home within a short stroll of food, work and a bit of green. Nobody needs a map.',
  lane: 'hearth',
  condition: { code: 'fifteenMinuteTown', params: [['tiles', 10]] },
};

export const oldFriends: AchievementDef = {
  id: 'old-friends',
  name: 'Old Friends',
  description:
    "Two neighbors from different homes, best of friends and both two years in town. They finish each other's complaints.",
  lane: 'hearth',
  condition: {
    code: 'oldFriends',
    params: [
      ['days', 48],
      ['level', 5],
    ],
  },
};

export const reformed: AchievementDef = {
  id: 'reformed',
  name: 'Reformed',
  description:
    'A former bandit has come to love the town they once came to rob. The spoons are no longer counted.',
  lane: 'ledger',
  condition: { code: 'reformedAtBond', params: [['bond', 5]] },
};
