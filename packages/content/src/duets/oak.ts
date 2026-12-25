// Plant the green's oak (docs/spec/23-two-at-the-table.md, 8): a hole in the grass, a young oak with its roots
// in sacking, and a chalk ring for how big it means to be. One of the two holds it, and cannot see which way
// it leans; the other fills, and can. Times are in counts, a tenth of a second each; the lean goes from -100
// (all the way off whoever holds it) through 0 (true) to 100 (all the way on to them).
import type { ChronicleTemplate, DecorDef } from '../types';
import { plate } from './plate';
import type { DuetDef, DuetMemory } from './types';

export const OAK = {
  /** Spadefuls that fill the hole, and after how many of them the two change places. */
  spades: 6,
  swap: 3,
  /** A spadeful thrown with it leaning no more than this stays where it was put; and this near, it is dead straight. */
  holds: 17,
  dead: 6,
  /** What one push moves it; how far each spadeful that goes in knocks it out of true, at least and at most. */
  push: 14,
  knock: [36, 60],
  /** It wanders after, this many in ten counts, for as many counts as the second at a time. */
  drift: [2, 5],
  keeps: [16, 34],
  /** Counts from one throw to the next, between two pushes of one hand, and to walk round and change places. */
  digs: 13,
  apart: 2,
  walk: 26,
  /** Further out than this and whoever calls says so. */
  far: 32,
  /** At the end each of them treads it in, so many times. */
  treads: 4,
  /** Tiles from the stem to the chalk: what it will stand over when it is grown. */
  ring: 1.3,
  /**
   * Clear tiles each way from the hole, and how far from the hall that is looked for: the nearest there is,
   * past the last houses if it comes to that. (A Town of four hundred has none within two dozen tiles, so
   * its oak never came and nobody was told why.)
   */
  ground: 2,
  reach: 44,
  /** Counts of nothing before anybody says so, and before everybody goes home. */
  waits: 90,
  idle: 420,
} as const;

/** What is said. {who} whoever holds it, {other} whoever fills. */
export const oakSays = {
  /** Whoever knows about trees. */
  first: ['It wants to go in straight. After that it needs nobody for two hundred years.'],
  /** To the one who holds it, and to the one with the spade. */
  hold: ['You cannot see it from there. {other} can.'],
  fill: ['Tell {who} which way it leans. When it is straight, in with a spadeful.'],
  /** What the one with the spade calls to the one who holds it, when it is a long way out and when it is nearly there. */
  off: {
    far: ['Away from you. A good bit.', 'Off you. More than that.', 'Away. It is on your hat.'],
    near: ['Away, a little.', 'Off you, a touch.'],
  },
  on: {
    far: ['Toward you. A good bit.', 'To you. More than that.', 'To you. It is off to see the river.'],
    near: ['To you, a little.', 'Toward you, a touch.'],
  },
  there: ['There.', 'That is it.', 'Hold that.'],
  /** One went in with it straight, and one did not. */
  good: ['That will hold.', 'In it goes.', 'Firm as a post.', 'Straight. Again.', 'Just so.'],
  crooked: [
    'It has a lean on it. Out with that one.',
    'It would grow like that, and people would ask. Out again.',
    'That is how you plant a walking stick. Once more.',
  ],
  swap: ['Now change places. It is only fair.'],
  waits: ['It will not fill itself.'],
  tread: ['Now tread it in, the pair of you.'],
  done: ['There. Come back in a hundred years and tell me how it looks.'],
} as const;

export const oakDuet: DuetDef = {
  id: 'oak',
  name: 'Plant the green oak',
  plaque: 'This oak was planted by',
  here: [
    'There is a hole in the grass, and a young oak by it with its roots in a sack. Somebody has chalked a ring round the two of them, to show how big it means to get.',
    'An oak, about as tall as a door. A hole, about as deep as an oak wants. A spade. And a chalk ring you could hold a dance in, which is how much of this it will want later.',
  ],
  how: 'One of you holds it straight, and cannot see that it is not. The other fills, and can. Then change places.',
  take: 'Take hold of it',
  invite: ['{who} has hold of an oak, and cannot tell if it is straight. You could.'],
  news: [
    'Somebody has dug a hole on the grass and stood a young oak next to it. It is a two-person tree.',
    'There is an oak on the grass with its roots in a sack, and a chalk ring round it. It will be the tree everybody means when they say the tree.',
  ],
  hours: [7, 19],
  seasons: [0, 1, 2],
  notNow: 'It wants daylight, and ground a spade will go into. It keeps. It is an oak.',
  ask: ['There is an oak on the grass with its roots in a sack, and a hole for it.'],
  closes: {
    pair: ['Daylight, one of you to hold it and one to fill.'],
    solo: ['Daylight, you to hold it and {helper} to fill, and then the other way about.'],
  },
  said: [
    'I went and stood in the chalk ring. That will all be shade.',
    'My great grandchildren will sit under that. I have not got any children.',
    'It is a stick, at the moment. I am very fond of it.',
  ],
};

export const plaqueOak: DecorDef = plate('oak', 'Plate for the oak');

/** The rail that goes up round it: a piece like any other, so nothing is built where it stands. */
export const oakRail: DecorDef = {
  id: 'oak-rail',
  name: 'Rail round the oak',
  lane: 'shared',
  radius: 122,
  blocksWalking: true,
  tags: ['plaque'],
  art: { kit: 'oak-rail' },
  locked: true,
};

/** {hands} "Ada and Bo", {n} the spadefuls it took. */
export const duetOak: ChronicleTemplate = {
  kind: 'duet-oak',
  text: [
    '{hands} planted an oak on the grass this {part}. One held it and one filled, and then they changed places, so that nobody will ever know whose fault it is if it leans.',
    'There is an oak on the green. {hands} put it in, {n} spadefuls, and trod it down. It is the height of a door, and has a rail round it, and everybody has been to look.',
    'An oak was planted today by {hands}. The chalk ring shows how far it will reach. It was agreed that somebody ought to be here to see that.',
  ],
  notable: true,
};

export const oakMemory: DuetMemory = {
  kind: 'duet-oak',
  weight: 10,
  keepsake: 'flower',
  leaves: 'an oak leaf, pressed flat',
  says: [
    '{who} and {other} planted this oak in {when}. It came up to your chin.',
    'In {when} this was a hole and a stick. {who} held it straight, and {other} filled, and then they changed places.',
    'There was a chalk ring on the grass here in {when}, for how big it would be. {who} and {other} stood in the middle of it, treading.',
  ],
  tells: {
    gruff: 'It is straight. I went round it twice.',
    warm: 'We all stood on the chalk with our toes on the line, like children.',
    quiet: 'I put my hand on it. It is odd to be older than a tree.',
  },
  mine: {
    gruff: 'I held it. It leaned. That was the tree.',
    warm: 'I trod on somebody. We laughed so much that it had to be trodden again.',
    quiet: 'I had never held one before. You can feel it wanting to go up.',
  },
};
