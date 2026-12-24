// Ring them in (docs/spec/23-two-at-the-table.md, 8): three bells low in a frame on the grass, two sets of
// ropes, and a phrase that one of them makes up and the other gives back. Times are in counts, a tenth of a
// second each.
import type { ChronicleTemplate, DecorDef } from '../types';
import { plate } from './plate';
import type { DuetDef, DuetMemory } from './types';

export const BELLS = {
  /** Notes in each phrase, one after another; they take it in turns to begin. */
  phrases: [3, 4, 5],
  /** Counts between two strokes of one hand, at least. */
  apart: 2,
  /** From a phrase given back to the next one, from one that was not to hearing it again, and to the peal. */
  rest: 24,
  again: 16,
  /** Everything at once, for this long. */
  peal: 66,
  /** Counts of nothing before the one who has the ropes is reminded, and before everybody goes home. */
  waits: 70,
  idle: 330,
  /** The tower keeps the last phrase of it, no nearer and no further apart than this between two notes, and rings it at this hour. */
  keeps: [2, 12],
  rings: 19,
  /** Clear tiles each way from the middle of the frame, and how far from the tower that is looked for. */
  ground: 2,
  reach: 24,
} as const;

/** Phrases a neighbor would begin with, by how many notes: the bell (1 the big one) and when, in counts. */
export const bellTunes: Readonly<
  Record<number, readonly (readonly (readonly [bell: number, at: number])[])[]>
> = {
  3: [
    [
      [3, 0],
      [2, 5],
      [1, 10],
    ],
    [
      [2, 0],
      [1, 5],
      [2, 10],
    ],
    [
      [2, 0],
      [3, 3],
      [1, 10],
    ],
  ],
  4: [
    [
      [2, 0],
      [3, 5],
      [2, 10],
      [1, 15],
    ],
    [
      [2, 0],
      [2, 4],
      [3, 8],
      [1, 16],
    ],
    [
      [3, 0],
      [1, 6],
      [2, 9],
      [1, 15],
    ],
  ],
  5: [
    [
      [2, 0],
      [3, 4],
      [2, 8],
      [3, 12],
      [1, 20],
    ],
    [
      [3, 0],
      [2, 4],
      [1, 8],
      [3, 14],
      [2, 20],
    ],
    [
      [1, 0],
      [2, 6],
      [3, 9],
      [3, 12],
      [2, 20],
    ],
  ],
};

/** What whoever keeps the tower says. {who} the one with the ropes, {n} how many notes, in words. */
export const bellsSays = {
  first: ['Three bells. One end makes a tune of them, and the other end gives it back.'],
  /** To the one who begins a phrase, and to the one who listens. */
  yours: ['Any {n} you like.', '{n}, this time. Whatever comes.', '{n} notes. Make it a good one.'],
  theirs: ['{who} has it. Listen.', 'Hush. This is {who}.'],
  /** To the one who gives it back, and to the one who made it. */
  back: ['And back.', 'Now the same from you.', 'You heard. In that order.'],
  backTheirs: ['Now {who}.', '{who} has it now.'],
  right: ['The very same.', 'You could not tell one end from the other.', 'As if it had been written down.'],
  wrong: [
    'That was a different tune, and quite a good one. Once more.',
    'Nearly. Hear it again.',
    'The middle of it went somewhere else. Again.',
  ],
  waits: ['Whenever you like. They have waited longer than this.'],
  peal: ['And now everything at once. Never mind the order.'],
  done: [
    "They will do. Up they go in the morning, and that last tune with them. Seven o'clock, every evening.",
  ],
} as const;

export const bellCounts: Readonly<Record<number, string>> = { 3: 'three', 4: 'four', 5: 'five' };

export const bellsDuet: DuetDef = {
  id: 'bells',
  name: 'Ring them in',
  plaque: 'The bells were rung in by',
  here: [
    'The three bells of the tower are hanging in a frame on the grass, where people can get at them. They do not go up until they have been rung in.',
    'Three bells, low in a frame, with ropes to both ends of it. Nobody has rung them yet but the children, who were seen.',
  ],
  how: 'One of you makes up a phrase. The other gives it back.',
  take: 'Take the ropes',
  invite: ['{who} has the ropes at one end of the bells. There is another end.'],
  news: [
    'The bells of the tower are down in a frame on the grass, with ropes to both ends of it. They want ringing in.',
    'There are three bells out on the grass, at the height of a hat. Two people could make a good deal of noise with those, and are asked to.',
  ],
  hours: [17, 22],
  notNow: 'Half the town is at work and the other half is in bed. It keeps till the evening.',
  ask: ['The three bells of the tower are down on the grass, and nobody has rung them in.'],
  closes: {
    pair: ['One of you at each end of the ropes, and a phrase to pass between you.'],
    solo: ['You at one end of the ropes, {helper} at the other, and a phrase to pass between you.'],
  },
  said: [
    'It was not a tune, exactly. I have been humming it ever since.',
    'I had soup on. I let it burn.',
    'You can hear them from the ford. I went and checked.',
  ],
};

export const plaqueBells: DecorDef = plate('bells', 'Plate for the bells');

/** {hands} "Ada and Bo". */
export const duetBells: ChronicleTemplate = {
  kind: 'duet-bells',
  text: [
    '{hands} rang in the bells of {thing} this {part}, a phrase from one end and the same phrase from the other. At the end they rang everything they had, and nobody in town got any work done.',
    'The bells of {thing} were rung in today. {hands} had the ropes. It is thought that one of them made most of it up.',
    'Three bells, two sets of ropes, and {hands} on the ends of them. The town stood in the street with its hands over its ears, very pleased.',
  ],
  notable: true,
};

export const bellsMemory: DuetMemory = {
  kind: 'duet-bells',
  weight: 9,
  keepsake: 'braid',
  leaves: 'a tuft of red wool, off a bell rope',
  says: [
    'The bells hung here on the grass in {when}, and {who} and {other} rang them in. You could not hear yourself for a quarter of an hour.',
    '{who} made up a tune on three bells here in {when}, and {other} gave it back, note for note.',
    'In {when} the whole town came out and stood here to be deafened by {who} and {other}.',
  ],
  tells: {
    gruff: 'Loud. I will say that for it.',
    warm: 'My little one danced. There was no tune to dance to, and that was no trouble at all.',
    quiet: 'When they stopped, it went on for a while. In the air, I mean.',
  },
  mine: {
    gruff: 'I got one of them wrong. It was an improvement.',
    warm: 'I did not know that you could laugh and ring a bell. You can.',
    quiet: 'I only had to give back what I was given. It was the best evening I have had.',
  },
};
