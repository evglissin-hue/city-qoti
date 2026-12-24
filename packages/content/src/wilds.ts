// The valley takes a turn (docs/spec/23-two-at-the-table.md, 7): what the river, the wood and the hill
// mind and like, what each may do about it at midwinter, and every word they are given. The sim counts the
// deeds where they are done (systems/wilds/deeds.ts), looks at how things stand when a month turns
// (looks.ts), chooses in autumn (foretell.ts) and moves at midwinter (night.ts); every number and sentence
// is here.
//
// Placeholders are filled by the sim: {n} and {N} a count in words, {since} a month, {where} a place the
// two of you would know it by, {want} how much more it asks. The three are spoken of, never to: nobody in
// town claims to know what a river thinks, but everybody has a view.
import type { MemoryKindDef } from './keepsakeTypes';
import type { TownEffect } from './effects';
import type { AskWords } from './table';
import type { ChronicleTemplate, DecorDef } from './types';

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
  /** A drift lies until this day of spring: the first of May. */
  meltDay: 5,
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
    points: -1,
    per: 2,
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
    points: 1,
    per: 2,
    most: 30,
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
      one: ['A run of sheep on the grass. It had missed being mown.'],
      many: ['{N} runs of sheep on the grass. It had missed being mown.'],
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
  // --- The river
  {
    id: 'backwater',
    power: 'river',
    gift: true,
    name: 'A backwater',
    weight: 9,
    want: 3,
    told: [
      'It has been looking for somewhere to sit down, and has settled on the low ground {where}.',
      'It means to open a side room {where}: still water, reeds down one wall, and no hurry in it.',
    ],
    answer: [
      '{Want} trees or beds of reeds about the place by winter, and it will make a proper room of it.',
      'It likes a bit of company at its elbow: {want} trees or beds of reeds round where it is marked.',
    ],
    answered: ['It has seen what you planted round it, and is planning on more reeds than it first said.'],
    made: [
      'There is a room of still water {where} this morning, with reeds in it, and two ducks who say they booked.',
      'The river has put in a backwater {where}. It is the first time anybody has known it to stop.',
    ],
    stayed: ['It looked in at the low ground {where}, found somebody there before it, and went home to bed.'],
    names: ['The Still End', "{Who}'s Backwater", 'The Duck Parlor', 'The Quiet Room', '{Who} Slack'],
    card: {
      text: [
        'The river would like a side room, and has marked one out.',
        'There is a backwater coming at midwinter.',
      ],
      closes: ['{N} trees or beds of reeds round the place, and it will do the thing properly.'],
    },
    tool: { tool: 'tree', variant: 'willow' },
  },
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
    id: 'island',
    power: 'river',
    gift: true,
    name: 'An island',
    weight: 8,
    want: 3,
    told: [
      'It has been saving up gravel {where}, and means to have an island out of it by midwinter.',
      'It is going to go round both sides of something {where}. It has not said of what.',
    ],
    answer: [
      '{Want} more trees along the banks there, and the willow on it will come up grown.',
      'It likes to be looked at through something: {want} more trees on the banks there.',
    ],
    answered: ['It approves of the trees. The willow it has in mind is a good deal bigger than it was.'],
    made: [
      'There is an island {where}, with a willow on it. Nobody can get to it, and everybody has somewhere they would put a bench.',
      'The river goes round both sides of something {where} this morning. It is gravel, mostly, and one willow, and it is dry.',
    ],
    stayed: ['It had the gravel ready {where}, and then nowhere to put it down.'],
    names: ['The Ait', "{Who}'s Island", 'Willow Ait', 'Little Norway', 'The {who} Isles'],
    card: {
      text: [
        'The river is planning an island.',
        'There is an island coming, and the river is choosing its willow.',
      ],
      closes: ['{N} more trees on the banks there, and the willow on it comes up grown.'],
    },
    tool: { tool: 'tree', variant: 'willow' },
  },
  {
    id: 'silt',
    power: 'river',
    gift: true,
    name: 'A night of silt',
    weight: 9,
    want: 4,
    told: [
      'It means to come up over the low ground {where} for one night, and to leave something behind when it goes.',
      'It has a present for the soil {where}. It is mud, but it is very good mud.',
    ],
    answer: [
      '{Want} lengths of hedge or fence round it by winter would catch the best of it.',
      'It comes and goes in a night: {want} lengths of hedge or fence there, and more of it stays.',
    ],
    answered: ['There is something there to catch it now. It is bringing the good stuff.'],
    made: [
      'The river was up over the ground {where} in the night and home before breakfast. The soil is black, and as deep as a spade.',
      'It has been and gone. There is a hand of new earth {where}, laid as flat as a tablecloth.',
    ],
    stayed: ['It came to the edge of the ground {where} with its arms full, and took it all home again.'],
    names: ['The Black Acre', "{Who}'s Best", 'The Good End', 'Pudding Field', 'The {who} Loam'],
    card: {
      text: ['The river means to leave a night of good silt on the low ground.'],
      closes: ['{N} lengths of hedge or fence round it would catch the best of it.'],
    },
    tool: { tool: 'fence', variant: 'hedge' },
  },
  {
    id: 'stones',
    power: 'river',
    gift: true,
    name: 'Stepping stones',
    weight: 9,
    want: 2,
    told: [
      'It means to move its shoal {where}, so that anybody with dry nerves could walk across.',
      'It has been putting stones by {where}, about a stride apart. That is not how stones fall.',
    ],
    answer: [
      'A path to the water there, {want} more steps of it, and it will be a way to somewhere.',
      'Bring a path down to it: {want} more steps, within three of where it is marked.',
    ],
    answered: ['The path is down to the water. It is only waiting for the night.'],
    made: [
      'There is a line of flat stones across the river {where}. The children were over it before anybody had said not to.',
      'You can cross {where} now, in good shoes, one at a time. The river has left the stones about a stride apart.',
    ],
    stayed: ['It counted the stones {where}, found somebody was using the place, and put them back.'],
    names: ["{Who}'s Strides", 'The Dry Crossing', 'The Ten Steps', 'Tiptoe', 'The {who} Stones'],
    card: {
      text: ['The river is putting stepping stones across at midwinter.'],
      closes: ['A path down to the water there: {n} more steps of it, and it will be a way over.'],
    },
    tool: { tool: 'path' },
  },
  // --- The wood
  {
    id: 'corner',
    power: 'wood',
    gift: false,
    name: 'A corner of a field',
    weight: 10,
    want: 4,
    told: [
      'It wants a corner of the field {where}. It says it was the wood before it was the field.',
      'It has been looking over the edge of the field {where} since the spring, and at midwinter it means to step in.',
    ],
    answer: [
      '{Want} lengths of hedge or fence along that corner by winter would settle it.',
      'It respects a hedge: {want} lengths of hedge or fence along that corner.',
    ],
    answered: ['There is a hedge there now. It has decided the field was a field all along.'],
    made: [
      'The wood has taken the corner of the field {where}. There are young trees standing in the furrows, looking as if they had paid.',
      'A corner of the field {where} is wood again. It will be a copse in two years, and there are worse things to have at the end of a field.',
    ],
    stayed: [
      'It got as far as the hedge {where}, and stood there most of the night.',
      'It was going to have the corner {where}, and found it had been fenced. It is telling people it never wanted it.',
    ],
    names: ["{Who}'s Copse", 'The Rent', 'Back Corner', 'The {who} Copse', 'The Wood Again'],
    card: {
      text: [
        'The wood wants a corner of a field back.',
        'A corner of a field has been marked, and the wood did the marking.',
      ],
      closes: ['{N} lengths of hedge or fence along it would settle the matter.'],
    },
    tool: { tool: 'fence', variant: 'hedge' },
  },
  {
    id: 'deer',
    power: 'wood',
    gift: true,
    name: 'Deer for the winter',
    weight: 9,
    want: 3,
    told: [
      'It means to send its deer down for the winter, to the grass {where}. They have been to look at it already.',
      'There are slots in the grass {where}: small neat feet, coming and going. It is thinking of letting them stay.',
    ],
    answer: [
      'Deer like something to stand behind: {want} lengths of hedge or trees about the place by winter.',
      '{Want} lengths of hedge or trees round that grass, and they will be there the first morning.',
    ],
    answered: ['They have something to stand behind. They are as good as here.'],
    made: [
      'There were deer on the grass {where} at first light. They looked at the town for some time and decided to stay.',
      'The deer have come down {where} for the winter. They do not mind being looked at, if it is done quietly.',
    ],
    stayed: ['The deer came down as far as {where} in the night, saw a light, and went home.'],
    names: ['The Deer Lawn', "{Who}'s Lawn", 'Soft Feet', 'The Looking Grass', 'Quiet Side'],
    card: {
      text: ['The wood is thinking of sending its deer down for the winter.'],
      closes: ['{N} lengths of hedge or trees about the place, and they will be there at first light.'],
    },
    tool: { tool: 'fence', variant: 'hedge' },
  },
  {
    id: 'giant',
    power: 'wood',
    gift: true,
    name: 'A fallen giant',
    weight: 8,
    want: 3,
    told: [
      'It means to give up one of its old ones, {where}. It has been standing there with its hand on the wall for years.',
      'One of the great trees {where} is going to lie down at midwinter. The wood has given its permission.',
    ],
    answer: [
      '{Want} young trees set about it by winter, and it will leave one of its own in the hole.',
      'It would like to see who comes next: {want} young trees near it.',
    ],
    answered: ['There are young ones round its feet. It can go easily now.'],
    made: [
      'The old tree {where} came down in the night, all three lengths of it. It is timber, or it is a seat. Nobody has to decide today.',
      'It was the wood you heard. One of the great trees {where} is lying in the grass, and the beetles have been told.',
    ],
    stayed: ['It was going to lie down {where}, and has decided on another year.'],
    names: ["{Who}'s Bench", 'The Old Fellow', 'The Long Seat', 'Where It Fell', 'The Lie-Down'],
    card: {
      text: ["One of the wood's great trees means to lie down at midwinter."],
      closes: ['{N} young trees near it, and it will leave one of its own in the hole.'],
    },
    tool: { tool: 'tree', variant: 'oak' },
  },
  {
    id: 'overgrown',
    power: 'wood',
    gift: false,
    name: 'A path nobody walked',
    weight: 9,
    want: 1,
    told: [
      'It has counted the feet on the path {where}, and it did not take long. At midwinter it means to have it back.',
      'Nobody has walked the path {where} since it can remember. It is going to put something on it.',
    ],
    answer: [
      'A path with a seat on it is a path somebody walks. One would do, or a lantern.',
      'Put a seat or a lantern along it, and it will take the hint.',
    ],
    answered: ['There is something along it now. It is prepared to believe that people are coming.'],
    made: [
      'The path {where} is gone. There are ferns on it to the knee, and brambles over the lot, which are at least in fruit.',
      'The wood has closed the path {where}. It has left the brambles by way of an apology, and they are very good ones.',
    ],
    stayed: ['It was about to close the path {where} when it noticed somebody had furnished it.'],
    names: ['The Lost Path', "{Who}'s Long Way Round", 'Formerly', 'Bramble End', 'Nobody Walk'],
    card: {
      text: ['The wood is about to close a path nobody walks.'],
      closes: ['A seat or a lantern along it would show that somebody means to.'],
    },
    tool: { tool: 'decor', variant: 'bench' },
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
  // --- The hill
  {
    id: 'drift',
    power: 'hill',
    gift: false,
    name: 'A drift till May',
    weight: 9,
    want: 4,
    told: [
      'It means to put all its snow down in one place this winter, {where}, and to leave it there till May.',
      'There is a cold patch {where} that was not there last week. It is saving the place.',
    ],
    answer: [
      'Snow lies where the wind drops it: {want} lengths of hedge or fence near there would drop it elsewhere.',
      '{Want} lengths of hedge or fence about the place by winter, and it will blow over.',
    ],
    answered: [
      'The wind breaks before it gets there now. The hill will have to put its snow away as other hills do.',
    ],
    made: [
      'There is a drift {where} as high as a gate. It will be there till May, and there is already a queue of children at the top.',
      'All of it is in one place, {where}. The hill has done it on purpose, and the children would like it thanked.',
    ],
    stayed: ['The wind got up {where} in the night, met the hedge, and lost interest.'],
    names: ['The Cold Shoulder', "{Who}'s Drift", 'May Bank', 'The Long White', 'Last to Go'],
    card: {
      text: ['The hill is saving a place for a drift, and means to leave it till May.'],
      closes: ['{N} lengths of hedge or fence near there, and the snow drops somewhere else.'],
    },
    tool: { tool: 'fence', variant: 'hedge' },
  },
  {
    id: 'ledge',
    power: 'hill',
    gift: true,
    name: 'A ledge of good stone',
    weight: 9,
    want: 1,
    told: [
      'It means to take its coat off {where}. There is stone under it, and it thinks you should have some.',
      'There is a crack in the turf {where}, as straight as a drawer. It is going to open it.',
    ],
    answer: [
      'A path up to it by winter, and it will have some of it lying loose for you.',
      'It would rather not have to shout: bring a path to within two steps of it.',
    ],
    answered: ['There is a way up to it. It is getting the good pieces to the front.'],
    made: [
      'The turf has slid off the hill {where} like a blanket. There is a ledge of good stone under it, laid in courses.',
      'The hill has bared a ledge {where}. It is as large as a quarry, by what is certainly a coincidence.',
    ],
    stayed: ['It had one arm out of its coat {where}, and thought better of it with people about.'],
    names: ["{Who}'s Ledge", 'The Pantry Shelf', 'The Stone Drawer', 'Cold Shelf', 'The {who} Courses'],
    card: {
      text: ['The hill has some good stone it would like you to have.'],
      closes: ['A path up to within two steps of it, and some of it will be lying loose.'],
    },
    tool: { tool: 'path' },
  },
  {
    id: 'menhir',
    power: 'hill',
    gift: true,
    name: 'A standing stone',
    weight: 8,
    want: 1,
    told: [
      'It means to stand something up {where}. It has been lying down for some thousands of years and would like to stretch.',
      'The grass has gone round in a ring {where}, and nothing will settle on it. Something is coming up.',
    ],
    answer: [
      'Somewhere to sit within four steps of it by winter, and it will not come alone.',
      'It would like to be sat with: a seat, within four steps of the ring.',
    ],
    answered: ['There is somewhere to sit. It is bringing a friend.'],
    made: [
      'There is a stone standing {where}, twice as tall as anybody, and it has been there a very long time. It was not there yesterday.',
      'Nobody remembers the stone {where}, and everybody has started saying they do.',
    ],
    stayed: ['It stood up {where} in the night, saw that the place was taken, and lay down again.'],
    names: ['The Old Uncle', "{Who}'s Stone", 'The Odd One', 'The Long Thinker', 'Him Up There'],
    card: {
      text: ['The hill means to stand something up, and would like it sat with.'],
      closes: ['A seat within four steps of the ring in the grass.'],
    },
    tool: { tool: 'decor', variant: 'bench' },
  },
  {
    id: 'slip',
    power: 'hill',
    gift: false,
    name: 'A slip across a path',
    weight: 10,
    want: 4,
    told: [
      'It is tired of holding up the slope {where}, and at midwinter it means to put it down. There is a path in the way.',
      'There is a crack in the turf above the path {where}, and it is wider than it was on Monday.',
    ],
    answer: [
      '{Want} more trees on that slope by winter, and there will be something to hold it with.',
      'It has nothing to hold on by: {want} more trees on the slope above the path.',
    ],
    answered: ['There are roots in the slope. It finds it can manage after all.'],
    made: [
      'The slope {where} has come down across the path. There is a way round, and in the way there are some tons of good stone.',
      'The hill put its slope down in the night, {where}. The path is under it. So is nobody, and the stone is yours for the asking.',
    ],
    stayed: [
      'It let go of the slope {where} in the night, and the slope stayed where it was. It was very surprised.',
    ],
    names: ['The Slip', "{Who}'s Landing", 'The Shrug', 'Where It Let Go', 'The {who} Slip'],
    card: {
      text: ['The hill means to let a slope go, across a path.'],
      closes: ['{N} more trees on the slope above it would give it something to hold on by.'],
    },
    tool: { tool: 'tree', variant: 'pine' },
  },
  {
    id: 'spring',
    power: 'hill',
    gift: true,
    name: 'A spring',
    weight: 9,
    want: 1,
    told: [
      'The turf has gone soft {where}. It has some water it was keeping, and it means to let you have it.',
      'It has been listening to something {where} all summer, and at midwinter it means to let it out.',
    ],
    answer: [
      'Somewhere to sit and listen to it by winter, within three steps, and it will run all the better.',
      'A spring likes an audience: a seat within three steps of the soft place.',
    ],
    answered: ['There is somewhere to sit and hear it. It has been practicing.'],
    made: [
      'There is a spring {where}, coming up in a bowl of stone as clear as nothing at all. The homes near it have been to fetch some.',
      'The hill has opened a spring {where}. It has not stopped to breathe since, and nobody has asked it to.',
    ],
    stayed: ['It had its hand on the tap {where}, and then found somebody standing on it.'],
    names: ["{Who}'s Spring", 'The Cold Tap', 'Clear Spring', "The Hill's Kettle", 'The {who} Rill'],
    card: {
      text: ['The hill has a spring it means to open, and would like an audience.'],
      closes: ['A seat within three steps of the soft place in the turf.'],
    },
    tool: { tool: 'decor', variant: 'bench' },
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
  /** An island of gravel, and the tile of it the willow stands on. */
  isle: 3,
  willow: 4,
  /** Soil the river laid down. */
  silt: 5,
  /** Still water, and still water with reeds in it. */
  pond: 6,
  reeds: 7,
  /** A stone to step on, and where one steps off. */
  stone: 8,
  landing: 9,
  /** Grass the deer keep short. */
  lawn: 10,
  /** The fallen tree: its roots, its trunk and its crown. */
  roots: 11,
  trunk: 12,
  crown: 13,
  /** Field gone back to the wood. */
  copse: 14,
  /** Path gone back to it, and the tile with the brambles on. */
  overgrown: 15,
  bramble: 16,
  /** Where the water comes up, and the ground it keeps green. */
  spring: 17,
  damp: 18,
  /** Stone laid bare. */
  ledge: 19,
  /** The stone nobody remembers, and the ring of short grass round it. */
  menhir: 20,
  ring: 21,
  /** Where a slope came from, and where it came to. */
  scar: 22,
  spill: 23,
  /** Snow that means to stay. */
  drift: 24,
} as const;

/** What the nearest bench remembers of it (keepsakes.ts joins it to the rest): who came out first, and saw. */
export const valleyTurnMemory: MemoryKindDef = {
  kind: 'valley-turn',
  weight: 5,
  keepsake: 'feather',
  leaves: 'a feather, picked up the same morning',
  says: [
    '{who} saw it from here before anybody, in {when}: {thing}, where there had been nothing of the kind the night before.',
    'The morning of {thing}, in {when}. {who} stood here in slippers and a coat, and went to fetch the others.',
    'This is where {who} stopped, in {when}, the morning they found {thing}. The tea went cold.',
  ],
  tells: {
    gruff: 'It was there in the morning. I had nothing to do with it.',
    warm: 'Everybody came out to look, and nobody had thought to put the porridge on.',
    quiet: 'I heard it, in the night. I took it for weather.',
  },
  mine: {
    gruff: 'I saw it first. Somebody had to.',
    warm: 'I stood right here, in my slippers. I would not have missed it for a hat.',
    quiet: 'I looked at it for a while before I told anybody.',
  },
};

/** What a turn puts in force from the night it is made until the thaw, by its id (systems/wilds/effects.ts). */
export const wildEffects: Readonly<Record<string, readonly TownEffect[]>> = {
  // Somebody is always out at the edge of the grass with a flask, looking.
  deer: [{ key: 'wildlife', n: 25 }],
  // There is a hill to go down on a tray.
  drift: [{ key: 'mood', n: 2 }],
};

// --- What stands there afterward -------------------------------------------------------------------
// Locked and never unlocked: the valley puts them there, and the picker never lists them ('valley-own'). What
// can be used is had by taking it away, as with anything else of the town's: the Erase tool gives back what a
// piece is made of, and these are made of timber, fruit and stone. The stones and the spring stay.

const own = (
  id: string,
  name: string,
  over: Omit<DecorDef, 'id' | 'name' | 'lane' | 'art' | 'locked' | 'tags'> & { tags?: string[] },
): DecorDef => ({
  id,
  name,
  lane: 'hearth',
  art: { kit: id },
  locked: true,
  ...over,
  tags: ['valley-own', ...(over.tags ?? [])],
});

export const brambleHeap = own('bramble-heap', 'Brambles, in fruit', {
  radius: 88,
  cost: { goods: [['fruit', 10]] },
  charm: [{ category: 'nature', value: 3, radius: 2 }],
  earn: 'The wood puts them where a path was. They are better than most paths.',
});

export const giantCrown = own('giant-crown', "The giant's crown", {
  radius: 96,
  tags: ['deadwood'],
  cost: { goods: [['firewood', 8]] },
  charm: [{ category: 'nature', value: 3, radius: 2 }],
  earn: 'It fell this way round, which was considerate.',
});

export const giantRoots = own('giant-roots', "The giant's roots", {
  radius: 100,
  blocksWalking: true,
  tags: ['deadwood'],
  cost: { goods: [['firewood', 6]] },
  charm: [{ category: 'nature', value: 3, radius: 2 }],
  earn: 'Four hundred years of holding on, and then not.',
});

export const giantTrunk = own('giant-trunk', 'The fallen giant', {
  radius: 80,
  blocksWalking: true,
  tags: ['seat', 'deadwood'],
  seats: 3,
  cost: { goods: [['timber', 12]] },
  charm: [
    { category: 'nature', value: 4, radius: 3 },
    { category: 'comfort', value: 3, radius: 2 },
  ],
  earn: 'Timber, or a seat for three. Nobody has to decide today.',
});

export const gravelHeap = own('gravel-heap', 'Heap of river gravel', {
  radius: 90,
  tags: ['stone'],
  cost: { goods: [['stone', 10]] },
  earn: 'The river washed it, sorted it and left it. It has not sent a bill.',
});

export const leaningStone = own('leaning-stone', 'Leaning stone', {
  radius: 60,
  tags: ['lean-landmark', 'stone'],
  charm: [{ category: 'view', value: 2, radius: 2 }],
  earn: 'It came with the other one.',
});

export const looseStone = own('loose-stone', 'Fallen stone', {
  radius: 104,
  tags: ['stone'],
  cost: { goods: [['stone', 12]] },
  earn: 'The hill let go of it. It is good stone, and yours for the asking.',
});

export const lowSnowdrift = own('low-snowdrift', 'The end of the drift', {
  radius: 120,
  blocksWalking: true,
  tags: ['snowdrift'],
  earn: 'Till May.',
});

export const snowdrift = own('snowdrift', 'The drift', {
  radius: 124,
  blocksWalking: true,
  tags: ['snowdrift'],
  charm: [{ category: 'view', value: 1, radius: 2 }],
  earn: 'Till May.',
});

export const cuppedStone = own('cupped-stone', 'Standing stone', {
  radius: 72,
  blocksWalking: true,
  tags: ['lean-landmark', 'stone'],
  charm: [
    { category: 'view', value: 5, radius: 4 },
    { category: 'nature', value: 2, radius: 3 },
  ],
  earn: 'Nobody remembers putting it there.',
});

export const valleySpring = own('valley-spring', 'Spring', {
  radius: 104,
  blocksWalking: true,
  tags: ['lean-landmark', 'water-feature'],
  charm: [
    { category: 'nature', value: 5, radius: 4 },
    { category: 'comfort', value: 3, radius: 3 },
  ],
  earn: 'The hill had been keeping it.',
});

/** Homes a spring is water for: a small well's worth, that nobody had to dig. */
export const SPRING = { piece: 'valley-spring', radius: 13, capacity: 24 } as const;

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
