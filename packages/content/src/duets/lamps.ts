// Light the walk from either end (docs/spec/23-two-at-the-table.md, 8): a street of lamps left dark for one
// evening, a taper at each end of it, and the wind. Times are in counts, a tenth of a second each.
import type { ChronicleTemplate, DecorDef } from '../types';
import { plate } from './plate';
import type { DuetDef, DuetMemory } from './types';

export const LAMPS = {
  /** Lamps in it: always an odd number, so that the last of them is nobody's in particular. */
  least: 5,
  most: 11,
  /** Tiles from one lamp to the next, along the road; nearer than the first, two lamps are one. */
  nearest: 1.4,
  farthest: 6.5,
  /** How far from the middle of the road a lamp may stand and still be one of the road's. */
  beside: 1.7,
  /** Counts a flame is held to a wick before it takes, and that two are held to the last one together. */
  takes: 6,
  together: 9,
  /** Counts to go back to the last lamp and take a light from it. */
  again: 9,
  /** Counts a tile of road at a careful walk; no two lamps are nearer than the least, or farther than the most. */
  pace: 5,
  walk: [9, 24],
  /**
   * The wind: the count its first gust comes, how many between one and the next, how long one blows, how long
   * before it anybody would know, and how long before the end of it a hand may come away.
   */
  gust: { first: 62, every: [44, 74], lasts: 11, warned: 13, early: 3 },
  /** Counts in which nobody lights anything before everybody goes home. */
  idle: 450,
} as const;

/** What the lamplighter says, who has brought a chair. {who} a hand, {n} the lamps. */
export const lampsSays = {
  first: ['Slowly. It is a flame, not a message.', 'Take your time. They have been dark before.'],
  /** A gust is on its way. */
  wind: [
    'Wind. Put a hand round it.',
    'Here it comes. Hands.',
    'Mind the flame.',
    'That is weather. Shelter it.',
  ],
  /** It has gone by, and both flames with it. */
  held: [
    'Still lit, the pair of them.',
    'Nicely done. You may have your hands back.',
    'It has gone to bother the washing.',
  ],
  /** And here it did not. */
  blown: [
    '{who} is in the dark. The last lamp will oblige.',
    'Out goes {who}. Back a lamp, and take a light from it.',
    'The wind has that one. {who} knows the way back.',
  ],
  bothBlown: ['Well, now it is dark at both ends.', 'Both of them. I shall say nothing.'],
  /** One of them has come to the last lamp, and the other has not. */
  waits: ['{who} has got to the last one. It has two wicks. It will want two flames.'],
  /** Both of them have. */
  meet: ['There are two wicks in that one. Together, now.'],
  /** Lit from end to end. */
  done: ['There. All the way along.'],
} as const;

export const lampsDuet: DuetDef = {
  id: 'lamps',
  name: 'Light the walk from both ends',
  plaque: 'Lit from both ends by',
  here: [
    'Somebody has left the lamps of {thing} dark, and stood a taper in a jar at either end. The lamplighter says it is not an oversight.',
    'There is a taper in a jar at each end of {thing}, and not a lamp lit between them. People have begun to come to their doors.',
  ],
  how: 'Hold your flame to a lamp until it takes. When the wind gets up, put a hand round it.',
  take: 'Take a taper',
  invite: ['{who} has a taper at one end of {thing}. The other end of it is yours.'],
  news: [
    'The lamplighter has left {thing} dark, with a taper in a jar at each end, and gone to sit down.',
    'Not a lamp is lit along {thing}. There is a taper at each end of it, and the lamplighter is pretending to read.',
  ],
  hours: [17, 22],
  notNow: 'Nobody would see it by daylight. It keeps till five, when the lamps are wanted.',
  ask: ['The lamps of {thing} have been left dark, with a taper in a jar at each end.'],
  closes: {
    pair: ['An evening, one of you at each end, and no hurry at all.'],
    solo: ['An evening, you at one end of it, {helper} at the other, and no hurry at all.'],
  },
  said: [
    'I stood at my own door and was lit. It is not a thing I had thought about before.',
    'They came from both ends. I live in the middle. I had the best of it.',
    'It is only lamps. I do not know why I had to sit down.',
  ],
};

export const plaqueLamps: DecorDef = plate('lamps', 'Plate for the lamps');

/** {hands} "Ada and Bo", {n} the lamps. */
export const duetLamps: ChronicleTemplate = {
  kind: 'duet-lamps',
  text: [
    '{hands} lit {thing} from both ends this {part}, {n} lamps of it, and met at the last one, which has two wicks. Everybody who lives along it had come out to be lit.',
    'The lamps of {thing} were lit from both ends tonight. {hands} had a taper each and the wind had opinions. It has never taken so long, and nobody has ever minded less.',
    'Tonight {thing} came on a lamp at a time, from either end toward the middle. {hands} had the tapers. The lamplighter held the chair.',
  ],
  notable: true,
};

export const lampsMemory: DuetMemory = {
  kind: 'duet-lamps',
  weight: 9,
  keepsake: 'cork',
  leaves: 'the cork out of a jar of tapers',
  says: [
    '{who} and {other} lit this street from both ends in {when}, and met here, under this lamp.',
    'In {when} every lamp along here was lit by hand, one at a time. {who} came from the one end and {other} from the other. This is where they ran out of lamps.',
    'There are two wicks in this lamp. {who} lit the one, in {when}, and {other} the other, and they had to do it at the same time or it would not take.',
  ],
  tells: {
    gruff: 'It would have been quicker with the lamplighter. I said so. Then I stopped saying so.',
    warm: 'We all stood in our doors with the candles out, so as not to spoil it.',
    quiet: "It went very quiet. Then the lamp by me came on, and I could see everybody's face.",
  },
  mine: {
    gruff: 'I burned my thumb. I did not mention it at the time.',
    warm: 'My hand shook so much. The flame did not seem to mind.',
    quiet: 'I could see the other one coming, all that way off. It was a very small light.',
  },
};
