import type { AchievementDef } from './types';

// The I1 achievements, and R1D's zones-first feats at the end (docs/spec/15-progression.md): feats
// and stories, checked hourly. The description is the plaque's inscription and is quoted in the
// Chronicle.

export const balancedBooks: AchievementDef = {
  id: 'balanced-books',
  name: 'Balanced Books',
  description: 'A whole season ended with more coming in than going out.',
  lane: 'ledger',
  condition: { count: { what: 'seasonsInSurplus', atLeast: 1 } },
  // P5H: a piece for the shelf.
  rewards: ['sundial'],
};

export const breadOnTheTable: AchievementDef = {
  id: 'bread-on-the-table',
  name: 'Bread on the Table',
  description: 'The first loaf came out of the oven, and nobody waited for it to cool.',
  lane: 'ledger',
  condition: { count: { what: 'goodProduced', ref: 'bread', atLeast: 1 } },
  // P5H: a piece for the shelf.
  rewards: ['scarecrow'],
};

export const builtTogether: AchievementDef = {
  id: 'built-together',
  name: 'Built Together',
  description: 'A pattern site holds pieces placed by both of you.',
  lane: 'shared',
  condition: {
    any: [{ count: { what: 'builtTogether', atLeast: 1 } }, { count: { what: 'togetherSites', atLeast: 1 } }],
  },
};

export const everyDoorAName: AchievementDef = {
  id: 'every-door-a-name',
  name: 'Every Door a Name',
  description: 'Twenty residents call the valley home, and everyone knows whose door is whose.',
  lane: 'shared',
  condition: { count: { what: 'residents', atLeast: 20 } },
  // P5H: a piece for the shelf.
  rewards: ['carved-hedgehog'],
};

export const firstFootsteps: AchievementDef = {
  id: 'first-footsteps',
  name: 'First Footsteps',
  description: 'The first household walked in through the valley gate.',
  lane: 'shared',
  condition: { count: { what: 'households', atLeast: 1 } },
};

export const hearthAndHome: AchievementDef = {
  id: 'hearth-and-home',
  name: 'Hearth and Home',
  description: 'The first page of the Pattern Book was written.',
  lane: 'hearth',
  condition: { count: { what: 'patternsDiscovered', atLeast: 1 } },
  // P5H: a piece for the shelf.
  rewards: ['picnic-blanket'],
};

export const plankByPlank: AchievementDef = {
  id: 'plank-by-plank',
  name: 'Plank by Plank',
  description: 'The first timber was cut, measured twice and cut once.',
  lane: 'ledger',
  condition: { count: { what: 'goodProduced', ref: 'timber', atLeast: 1 } },
};

export const theLongWalkHome: AchievementDef = {
  id: 'the-long-walk-home',
  name: 'The Long Walk Home',
  description: 'A Lantern Walk lights someone home.',
  lane: 'hearth',
  condition: { count: { what: 'pattern', ref: 'lantern-walk', atLeast: 1 } },
  // P5H: a piece for the shelf.
  rewards: ['moon-bench'],
};

export const wellMet: AchievementDef = {
  id: 'well-met',
  name: 'Well Met',
  description: 'The well became a gathering place.',
  lane: 'hearth',
  condition: { count: { what: 'pattern', ref: 'well-gathering-place', atLeast: 1 } },
};

export const wishesGranted: AchievementDef = {
  id: 'wishes-granted',
  name: 'Wishes Granted',
  description: 'Five wishes came true, and five thank-you letters were pinned up.',
  lane: 'hearth',
  condition: { count: { what: 'wishesGranted', atLeast: 5 } },
  // P5H: a piece for the shelf.
  rewards: ['skep-stand'],
};

// R1 (R1D): the zones-first feats (docs/spec/15-progression.md, Achievements, the [R1] note).

export const aTownThatBuildsItself: AchievementDef = {
  id: 'a-town-that-builds-itself',
  name: 'A Town That Builds Itself',
  description: 'Ten businesses opened that nobody drew. The town has started making its own arrangements.',
  lane: 'ledger',
  condition: { count: { what: 'businesses', atLeast: 10 } },
};

export const marketDay: AchievementDef = {
  id: 'market-day',
  name: 'Market Day',
  description: 'Grain, vegetables, fruit, fish and cheese on the stalls at once, and a queue at every one.',
  lane: 'ledger',
  condition: { code: 'marketDay' },
};

export const porridgeNoMore: AchievementDef = {
  id: 'porridge-no-more',
  name: 'Porridge No More',
  description: 'Every household had three kinds of Food within reach. Porridge is now a choice.',
  lane: 'shared',
  condition: { code: 'porridgeNoMore' },
  // P5H: a piece for the shelf.
  rewards: ['pumpkin-pile'],
};

// R2.0: the evening feats (docs/spec/15-progression.md).

export const outOfAnEvening: AchievementDef = {
  id: 'out-of-an-evening',
  name: 'Out of an Evening',
  description: 'Every grown-up in town went out on one fair evening. The lamps were left on for them.',
  lane: 'hearth',
  condition: { count: { what: 'eveningsAllOut', atLeast: 1 } },
  // P5H: a piece for the shelf.
  rewards: ['swing-seat'],
};

export const aSeatForEveryone: AchievementDef = {
  id: 'a-seat-for-everyone',
  name: 'A Seat for Everyone',
  description: 'A whole season went by and nobody stood for want of a seat.',
  lane: 'hearth',
  condition: { count: { what: 'seatedSeasons', atLeast: 1 } },
  // P5H: a piece for the shelf.
  rewards: ['hammock'],
};

// R3.0: the lamps, the masters and the Town Book (docs/spec/19-evenings.md).

export const lamplightersRound: AchievementDef = {
  id: 'lamplighters-round',
  name: "The Lamplighter's Round",
  description: 'Every lantern in town was lit, every night of a season, and nobody had to ask twice.',
  lane: 'shared',
  condition: { count: { what: 'lampSeasons', atLeast: 1 } },
};

export const madeTogether: AchievementDef = {
  id: 'made-together',
  name: 'Made Together',
  description: 'A page of the Town Book that neither of you could have written alone.',
  lane: 'shared',
  condition: { count: { what: 'pagesTogether', atLeast: 1 } },
  // P5H: a piece for the shelf.
  rewards: ['reading-nook'],
};

export const masterOfTheHouse: AchievementDef = {
  id: 'master-of-the-house',
  name: 'Master of the House',
  description: 'The first master took up the trade, and the apprentices began to stand a little straighter.',
  lane: 'shared',
  condition: { count: { what: 'mastersMade', atLeast: 1 } },
};

export const mindTheGap: AchievementDef = {
  id: 'mind-the-gap',
  name: 'Mind the Gap',
  description: 'Ten gaps closed, and no single seat did all the mending.',
  lane: 'shared',
  condition: {
    all: [
      { count: { what: 'gapsClosed', atLeast: 10 } },
      { count: { what: 'gapsClosedEachSeat', atLeast: 3 } },
    ],
  },
};
