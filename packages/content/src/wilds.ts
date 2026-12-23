// The valley takes a turn (docs/spec/23-two-at-the-table.md, 7): what the river, the wood and the hill
// mind and like, what each may do about it at midwinter, and every word they are given. The sim counts the
// deeds where they are done (systems/wilds/deeds.ts), looks at how things stand when a month turns
// (looks.ts), chooses in autumn (foretell.ts) and moves at midwinter (night.ts); every number and sentence
// is here.
//
// Placeholders are filled by the sim: {n} and {N} a count in words, {since} a month, {where} a place the
// two of you would know it by, {want} how much more it asks. The three are spoken of, never to: nobody in
// town claims to know what a river thinks, but everybody has a view.
import type { TownEffect } from './effects';
import type { AskWords } from './table';
import type { ChronicleTemplate } from './types';

export type WildPowerId = 'river' | 'wood' | 'hill';

/** The three, in the order everything of theirs is kept in. */
export const WILD_POWERS: readonly WildPowerId[] = ['river', 'wood', 'hill'];

/** How the year goes, and what regard is made of. Whole numbers, all of them for tuning. */
export const WILDS = {
  /** Each makes up its mind on this day of autumn, at this hour. */
  toldDay: 2,
  toldHour: 6,
  /** What they do is found on the morning of this day of winter. */
  madeDay: 4,
  /** The hours of the night before it, in the order they move: before midnight, and after. */
  nightHours: [23, 1, 3],
  /** Days in a month: a regard is made up when one turns. */
  monthDays: 2,
  /** A month's drift toward no opinion at all, in hundredths of the regard, and at the least. */
  drift: 9,
  /** The most a month's deeds can move a regard, either way. */
  monthMost: 22,
  /** The most tiles a move changes. */
  mostTiles: 12,
  /** Percent of choosing something that takes, at no regard either way; a point of regard moves it so many hundredths. */
  takes: 42,
  leans: 55,
  takesLeast: 10,
  takesMost: 78,
  /** What it comes to, once it has had its say; and when it was talked out of it. */
  spent: 24,
  heard: 8,
  /** Percent that one of the three (never two) lets a year go by, when it has no strong opinion. */
  content: 14,
  contentUnder: 25,
  /** Tiles within which the two of you would have to be looking: a move is made nearer the town than this. */
  near: 34,
  /** What a move weighs on the day's card: one that takes, one that gives, and more in the last days before it. */
  card: { takes: 54, gives: 34, last: 16, lastDays: 3 },
  /** Years before one of them comes back to the same ground, and the tiles that count as the same. */
  sameYears: 2,
  sameGround: 7,
} as const;

/** How one of them is with the town, from the worst to the best: from this regard up. */
export interface WildMood {
  from: number;
  /** One word for the eye (the portrait's mood): 'black', 'sulking', 'cool', 'even', 'easy', 'fond', 'glad'. */
  face: string;
  /** What follows its name and "is": "muttering". */
  word: string;
  /** What people say of it. */
  says: string;
}

export const wildMoods: Readonly<Record<WildPowerId, readonly WildMood[]>> = {
  river: [
    { from: -100, face: 'black', word: 'in a black temper', says: 'You can hear it from the square.' },
    {
      from: -55,
      face: 'sulking',
      word: 'muttering',
      says: 'It says the same thing all night, and it is about you.',
    },
    { from: -20, face: 'cool', word: 'keeping its distance', says: 'Polite, and no more than polite.' },
    {
      from: -7,
      face: 'even',
      word: 'minding its own business',
      says: 'It was here first and sees no need to mention it.',
    },
    { from: 8, face: 'easy', word: 'easy with you', says: 'It goes by at a walk these days.' },
    {
      from: 25,
      face: 'fond',
      word: 'fond of you',
      says: 'It has been seen to slow down as it passes the benches.',
    },
    {
      from: 55,
      face: 'glad',
      word: 'yours, more or less',
      says: 'It would still like it understood that it is a river.',
    },
  ],
  wood: [
    {
      from: -100,
      face: 'black',
      word: 'not speaking to you',
      says: 'Nobody has heard a bird in there for a week.',
    },
    { from: -55, face: 'sulking', word: 'sulking', says: 'People come out of it sooner than they went in.' },
    { from: -20, face: 'cool', word: 'reserved', says: 'It lets you by. It does not wave.' },
    {
      from: -7,
      face: 'even',
      word: 'thinking it over',
      says: 'It has been thinking it over for four hundred years.',
    },
    { from: 8, face: 'easy', word: 'civil', says: 'The paths have been staying where they were left.' },
    {
      from: 25,
      face: 'fond',
      word: 'glad of you',
      says: 'The pigeons have started to finish their sentences.',
    },
    {
      from: 55,
      face: 'glad',
      word: 'telling everybody about you',
      says: 'In leaves, mostly, but the sense is clear.',
    },
  ],
  hill: [
    {
      from: -100,
      face: 'black',
      word: 'bearing a grudge',
      says: 'It has all the time there is, and it is using it.',
    },
    {
      from: -55,
      face: 'sulking',
      word: 'turned to the wall',
      says: 'Which is hard to do, for a hill, and has been noticed.',
    },
    { from: -20, face: 'cool', word: 'unmoved', says: 'So far.' },
    {
      from: -7,
      face: 'even',
      word: 'taking the long view',
      says: 'It can see three parishes from there and has not picked one.',
    },
    { from: 8, face: 'easy', word: 'comfortable', says: 'It has been letting the sun stay a little later.' },
    { from: 25, face: 'fond', word: 'on your side', says: 'That is the west side, for anybody asking.' },
    {
      from: 55,
      face: 'glad',
      word: 'standing up for you',
      says: 'It was doing that before, but now it means it.',
    },
  ],
};

/** What a deed is called when the page gives its reasons. */
export interface DeedWords {
  /** For one of it. */
  one: readonly string[];
  /** For {n} of it. */
  many: readonly string[];
  /** For either, when the deed that answers it was done as well, {m} times. */
  met?: readonly string[];
}

/** One kind of thing the town does, and what one of the three makes of it. */
export interface WildDeedDef {
  id: string;
  power: WildPowerId;
  /** Points of regard for one: below 0 it minds. */
  points: number;
  /** A point's worth takes this many (a step of road is a small thing). */
  per?: number;
  /** The most it comes to in a year, either way. */
  most: number;
  /** Looked at when a month turns, as things stand then, and not counted as it is done. */
  look?: true;
  /** The deed that makes up for it: the two are weighed together and told in one breath. */
  against?: string;
  because: DeedWords;
}

export const wildDeeds: readonly WildDeedDef[] = [
  // --- The river
  {
    id: 'bank-bared',
    power: 'river',
    points: -2,
    most: 22,
    against: 'bank-planted',
    because: {
      one: ['A tree gone from its bank since {since}, and it knows which one.'],
      many: [
        '{N} trees gone from its banks since {since}. It had been using the shade.',
        '{N} trees taken from its banks since {since}, and not one put back.',
      ],
      met: ['{N} gone from its banks since {since}, and {m} put back.'],
    },
  },
  {
    id: 'bank-built',
    power: 'river',
    points: -6,
    most: 24,
    because: {
      one: ['A building put up in {since} with its feet in the water.'],
      many: ['{N} buildings with their feet in the water, all since {since}.'],
    },
  },
  {
    id: 'bank-paved',
    power: 'river',
    points: -1,
    per: 2,
    most: 14,
    because: {
      one: ['A step of its bank made hard and straight, in {since}.'],
      many: [
        '{N} steps of its bank made hard and straight since {since}.',
        '{N} steps of road along its edge since {since}, where there had been an edge.',
      ],
    },
  },
  {
    id: 'bank-planted',
    power: 'river',
    points: 2,
    most: 22,
    against: 'bank-bared',
    because: {
      one: ['A tree planted on its bank in {since}. It has been leaning on it.'],
      many: ['{N} trees planted along it since {since}. It has started to hum.'],
      met: ['{N} trees planted along it since {since}, to {m} taken away.'],
    },
  },
  {
    id: 'bank-soft',
    power: 'river',
    points: 2,
    most: 14,
    look: true,
    because: {
      one: ['Its bank by the town still goes where it wants to.'],
      many: ['Its bank by the town still goes where it wants to.', 'Most of its edge has been left to it.'],
    },
  },
  {
    id: 'bridges',
    power: 'river',
    points: -1,
    most: 12,
    look: true,
    because: {
      one: ['A bridge over it that nobody can explain.'],
      many: ['More bridges over it than there are reasons to cross: {n} too many, it says.'],
    },
  },
  {
    id: 'nets',
    power: 'river',
    points: -1,
    most: 14,
    look: true,
    because: {
      one: ['One pair of hands too many at the nets, every day since {since}.'],
      many: ['{N} pairs of hands too many at the nets, every day since {since}.'],
    },
  },
  {
    id: 'pond-dug',
    power: 'river',
    points: 1,
    per: 2,
    most: 10,
    because: {
      one: ['A pond dug in {since}. It is flattered.'],
      many: ['{N} squares of pond dug since {since}. It is flattered.'],
    },
  },
  {
    id: 'reeds',
    power: 'river',
    points: 3,
    most: 18,
    because: {
      one: ['A bed of reeds put in, in {since}, where a bed of reeds should be.'],
      many: ['{N} beds of reeds put in since {since}, where reeds should be.'],
    },
  },
  // --- The wood
  {
    id: 'cut-through',
    power: 'wood',
    points: -1,
    per: 2,
    most: 14,
    because: {
      one: ['A step of road laid through it in {since}, instead of round it.'],
      many: ['{N} steps of road laid through it since {since}, instead of round it.'],
    },
  },
  {
    id: 'felled',
    power: 'wood',
    points: -2,
    most: 44,
    against: 'planted',
    because: {
      one: ['One tree felled since {since}. It remembers the one.'],
      many: ['{N} trees felled since {since}, and not one put back.'],
      met: ['{N} trees felled since {since}, and only {m} put back.'],
    },
  },
  {
    id: 'hedge-grubbed',
    power: 'wood',
    points: -4,
    most: 16,
    because: {
      one: ['A length of hedge grubbed up in {since}. Somebody had been living there.'],
      many: ['{N} lengths of hedge grubbed up since {since}, wrens and all.'],
    },
  },
  {
    id: 'hedge-laid',
    power: 'wood',
    points: 1,
    most: 12,
    because: {
      one: ['A length of hedge laid in {since}, and already let.'],
      many: ['{N} lengths of hedge laid since {since}, most of them already let.'],
    },
  },
  {
    id: 'hives',
    power: 'wood',
    points: 1,
    most: 12,
    look: true,
    because: {
      one: ['A hive in the town. The bees speak well of you.'],
      many: ['{N} hives in the town. The bees speak well of you.'],
    },
  },
  {
    id: 'old-trees',
    power: 'wood',
    points: 1,
    most: 16,
    look: true,
    because: {
      one: ['A few old trees left standing among the houses.'],
      many: ['Old trees left standing among the houses, where somebody could have had a shed.'],
    },
  },
  {
    id: 'planted',
    power: 'wood',
    points: 2,
    most: 44,
    against: 'felled',
    because: {
      one: ['A tree planted in {since}. It has been counted.'],
      many: ['{N} trees planted since {since}. They have been counted.'],
      met: ['{N} trees planted since {since}, to {m} felled.'],
    },
  },
  // --- The hill
  {
    id: 'high-seat',
    power: 'hill',
    points: 3,
    most: 12,
    because: {
      one: ['Somewhere to sit, put up on it in {since}, facing the right way.'],
      many: ['{N} places to sit put up on it since {since}, facing the right way.'],
    },
  },
  {
    id: 'leveled',
    power: 'hill',
    points: -1,
    per: 2,
    most: 36,
    because: {
      one: ['A square of it shaved off in {since}, as if it had been a draft.'],
      many: ['{N} squares of it moved about since {since}, as if it had been a draft.'],
    },
  },
  {
    id: 'quarries',
    power: 'hill',
    points: -2,
    most: 24,
    look: true,
    because: {
      one: ['A quarry in its side, every day since {since}.'],
      many: ['{N} quarries in its side, every day since {since}.'],
    },
  },
  {
    id: 'sheep',
    power: 'hill',
    points: 2,
    most: 20,
    look: true,
    because: {
      one: ['A run of sheep on the grass. It had missed being nibbled.'],
      many: ['{N} runs of sheep on the grass. It had missed being nibbled.'],
    },
  },
  {
    id: 'slope-bared',
    power: 'hill',
    points: -1,
    most: 14,
    against: 'slope-planted',
    because: {
      one: ['A tree gone from its slopes since {since}. It feels the wind there.'],
      many: ['{N} trees gone from its slopes since {since}. It feels the wind there.'],
      met: ['{N} trees gone from its slopes since {since}, and {m} put back.'],
    },
  },
  {
    id: 'slope-planted',
    power: 'hill',
    points: 1,
    most: 14,
    against: 'slope-bared',
    because: {
      one: ['A tree set on its slopes in {since}.'],
      many: ['{N} trees set on its slopes since {since}. It had been feeling the wind there.'],
      met: ['{N} trees set on its slopes since {since}, to {m} taken away.'],
    },
  },
  {
    id: 'walked',
    power: 'hill',
    points: 1,
    most: 18,
    look: true,
    because: {
      one: ['Somebody walks up it of an evening, to look at things.'],
      many: [
        'People walk up it of an evening, to look at things. It likes to be stood on for the right reasons.',
      ],
    },
  },
];

export const wildDeedById: ReadonlyMap<string, WildDeedDef> = new Map(wildDeeds.map((d) => [d.id, d]));

/** What the page says of one that has nothing to go on yet. */
export const wildNothing: Readonly<Record<WildPowerId, string>> = {
  river: 'You have not done anything to it, or for it, that it has cared to mention.',
  wood: 'Nothing has gone out of it and nothing has gone in. It is waiting to see.',
  hill: 'Nobody has asked anything of it this year. It has not asked anything either.',
};

/** The months, for "since June": two days each, from the first of spring. */
export const MONTHS: readonly string[] =
  'March April May June July August September October November December January February'.split(' ');

/** What one of the three may do at midwinter. */
export interface WildTurnDef {
  id: string;
  power: WildPowerId;
  /** It gives, and takes nothing. The others take, and leave something for it. */
  gift: boolean;
  /** As it would stand in a list. */
  name: string;
  /** How often it comes to mind beside its power's others. */
  weight: number;
  /** How much more the answer wants, counted from the day it was foretold. */
  want: number;
  /** What is coming, where, in a sentence. */
  told: readonly string[];
  /** The one thing that would change its mind; for a gift, that would make more of it. */
  answer: readonly string[];
  /** The same, once it has been done. */
  answered: readonly string[];
  /** What is found in the morning. */
  made: readonly string[];
  /** What is said when it was talked out of it. */
  stayed: readonly string[];
  /** What the place is called from then on. {who} is a family that lives near it, {n} a count. */
  names: readonly string[];
  /** Its line on the day's card while it is still to come: what is meant, and what would answer it ({n} more). */
  card: AskWords;
  /** What to have in hand to answer it. */
  tool?: { tool: string; variant?: string };
}

export const wildTurns: readonly WildTurnDef[] = [
  {
    id: 'bank',
    power: 'river',
    gift: false,
    name: 'A bite of the bank',
    weight: 10,
    want: 5,
    told: [
      'It means to come through the bank {where}, and has marked out how far.',
      'It has been leaning on the bank {where} all summer. At midwinter it means to go through.',
      'It wants the corner {where}. It does not say what for.',
    ],
    answer: [
      '{Want} more trees or beds of reeds on that bank by winter would hold it.',
      'It will not pull up roots: {want} more trees or beds of reeds there, and it goes round.',
    ],
    answered: [
      'There are roots all along that bank now. It has thought better of it.',
      'It has felt the roots, and has gone back to going past.',
    ],
    made: [
      'It came through in the night. There is water where the bank was {where}, and a long clean shoal of gravel across from it.',
      'The river has moved over {where}. It took the corner it wanted, and left a beach on the other side by way of a receipt.',
    ],
    stayed: [
      'It went by {where} in the night, felt along the bank for a way in, and found roots.',
      'It was going to have the bank {where}. It has been talked out of it, by trees.',
    ],
    names: ["{Who}'s Elbow", 'The {who} Bite', "{Who}'s Corner", 'New Elbow', 'The Long Bite'],
    card: {
      text: [
        'The river means to have a corner of the bank at midwinter.',
        'There is a corner of the bank the river has its eye on.',
      ],
      closes: [
        '{N} more trees or beds of reeds along it, and the river will go round.',
        'Roots would hold it: {n} more trees or beds of reeds where it is marked.',
      ],
    },
    tool: { tool: 'tree', variant: 'willow' },
  },
  {
    id: 'saplings',
    power: 'wood',
    gift: true,
    name: 'A scatter of saplings',
    weight: 10,
    want: 3,
    told: [
      'It has been letting seed go on the wind all summer, and most of it came down {where}. It means to keep some.',
      'It likes the look of the grass {where}, and means to send some of the family out to it.',
    ],
    answer: [
      '{Want} trees of your own set among them by winter, and it will send bigger ones.',
      'Keep them company: {want} trees of your own beside them, and they will come up a year older.',
    ],
    answered: [
      'They have company already. It is sending the tall ones.',
      'It has seen what you planted there, and has gone back in for its best.',
    ],
    made: [
      'There are {n} young trees standing in the grass {where} this morning, none of them planted by anybody.',
      'The wood has come out as far as {where}. {N} saplings, well spread, and very pleased with themselves.',
    ],
    stayed: ['The seed came down {where} and found somebody there before it. It is not offended.'],
    names: ['The Nursery', "{Who}'s Saplings", 'The New Trees', 'Little Wood', 'The {who} Dozen'],
    card: {
      text: [
        'The wood is sending saplings out into the grass at midwinter.',
        'The wood would like to know if its saplings will have company.',
      ],
      closes: ['{N} trees of your own set among them, and it will send its tallest.'],
    },
    tool: { tool: 'tree', variant: 'birch' },
  },
];

export const wildTurnById: ReadonlyMap<string, WildTurnDef> = new Map(wildTurns.map((t) => [t.id, t]));

/** The kinds of ground a move makes of a tile (`WildMove.parts`), by number: append-only. */
export const WILD_PARTS = {
  /** The river has it. */
  river: 0,
  /** Gravel the river left. */
  shoal: 1,
  /** A tree comes up. */
  sapling: 2,
} as const;

/** What a turn puts in force while it lasts, by its id (systems/wilds/effects.ts). */
export const wildEffects: Readonly<Record<string, readonly TownEffect[]>> = {};

/** What the town did, as a name for where it was answered. {n} is how many. */
export const wildReasonNames: Readonly<Record<string, readonly string[]>> = {
  'bank-bared': ['{n} Stumps', 'Bare Bank'],
  'bank-built': ['Wet Doorstep'],
  'bank-paved': ['The Straight Bit'],
  felled: ['{n} Stumps', 'The Last Straw'],
  'hedge-grubbed': ["Wren's Revenge"],
  leveled: ['The Correction', 'The Hill Remembers'],
  nets: ["The Fishes' Share"],
  quarries: ['Paid Back'],
};

/** How a new name gets about. */
export const wildCalled: readonly string[] = [
  'It is being called {name}.',
  'Somebody has called it {name}, and it has stuck.',
  '{Name}, people are calling it, as if it had always been there.',
];

/** The letter with the first of it, from the oldest person in town. */
export const wildLetter = {
  pair: "I have lived by four rivers, two woods and a hill, and I will tell you both what nobody told me. They notice. In autumn they make up their minds, and they are not sly about it: walk out and you will find it marked on the ground. At midwinter they do it, in the night. The first year they only ever give. After that it depends on the year you have had, and there is always one thing that would change their minds. It is in the Field Guide, at the back, under The valley's turn. {name}",
  solo: "I have lived by four rivers, two woods and a hill, and I will tell you what nobody told me. They notice. In autumn they make up their minds, and they are not sly about it: walk out and you will find it marked on the ground. At midwinter they do it, in the night. The first year they only ever give. After that it depends on the year you have had, and there is always one thing that would change their minds. It is in the Field Guide, at the back, under The valley's turn. {name}",
  nobody: 'Somebody older than the hall',
} as const;

/** The morning after. The turn's own words are the page; these are for one with none. */
export const valleyTurn: ChronicleTemplate = {
  kind: 'valley-turn',
  text: [
    'The valley round {town} moved in the night, and had put itself back together by breakfast.',
    'Something out there was different this morning. {town} went to have a look at it.',
    'It was a long night, and there was more of the valley at the end of it, or less.',
  ],
  notable: true,
};
