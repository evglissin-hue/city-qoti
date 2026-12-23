// Raise the frame (docs/spec/23-two-at-the-table.md, 8): the calls, what the foreman says of a heave, and what
// it is called. Times are in counts, a tenth of a second each.
import type { ChronicleTemplate, DecorDef } from '../types';
import { plate } from './plate';
import type { DuetDef, DuetMemory } from './types';

/** The stage of each project whose timber is a frame to be raised: the project, the stage, how it stands. */
export const FRAME_RAISING: readonly (readonly [project: string, stage: number])[] = [
  ['bandstand', 1],
  ['barn-raising', 2],
  ['beacon', 1],
  ['village-sign', 1],
];

export const FRAME = {
  heaves: 8,
  /** Counts between a heave judged and the first word of the next call. */
  rest: 13,
  /** And after one that slipped: long enough to laugh. */
  restSlipped: 20,
} as const;

/** One call: what is said and when, in counts from its first word. The last word is the beat. */
export interface DuetCall {
  say: readonly (readonly [words: string, at: number])[];
}

/**
 * The foreman's calls. The first is always the first, and the last is kept for the last heave; the rest
 * come in an order of the day's own. Some of them wait.
 */
export const frameCalls: readonly DuetCall[] = [
  {
    say: [
      ['Take the strain.', 0],
      ['And', 13],
      ['Heave.', 21],
    ],
  },
  {
    say: [
      ['On three.', 0],
      ['One.', 9],
      ['Two.', 16],
      ['Three.', 23],
    ],
  },
  {
    say: [
      ['Steady.', 0],
      ['Steady.', 9],
      ['Now.', 18],
    ],
  },
  {
    say: [
      ['And', 0],
      ['wait for it', 8],
      ['wait for it', 19],
      ['Up.', 30],
    ],
  },
  {
    say: [
      ['Backs into it.', 0],
      ['Heave.', 13],
    ],
  },
  {
    say: [
      ['Mind the cat.', 0],
      ['Thank you.', 11],
      ['And heave.', 21],
    ],
  },
  {
    say: [
      ['Breathe in.', 0],
      ['Out.', 9],
      ['In.', 16],
      ['Pull.', 24],
    ],
  },
  {
    say: [
      ['Not yet.', 0],
      ['Not yet.', 9],
      ['Not', 17],
      ['Yes.', 26],
    ],
  },
  {
    say: [
      ['People are watching.', 0],
      ['Look strong.', 12],
      ['Heave.', 23],
    ],
  },
  {
    say: [
      ['Same again.', 0],
      ['Only higher.', 10],
      ['Up.', 20],
    ],
  },
  {
    say: [
      ['Last one.', 0],
      ['There is tea in this.', 11],
      ['And', 23],
      ['heave.', 30],
    ],
  },
];

/** What the foreman says of a heave. */
export const frameSays = {
  /** With both hands on, before the first call. */
  first: ['Two ropes and two of you. When I say, and not when you feel like it.'],
  firstSolo: ['Two ropes, you and {helper}. When I say, and not when you feel like it.'],
  /** Both dead on it. */
  true: [
    'Like one person.',
    'That is how it is done.',
    'Again, exactly like that.',
    'Beautiful. Do not talk to me.',
  ],
  /** Both near enough. */
  good: ['Up she comes.', 'That will do.', 'There. She felt that.', 'Good. Hold her.'],
  /** One of them went too soon. */
  early: [
    'That was {who}, being keen.',
    '{who} has an appointment, apparently.',
    'I had not finished the sentence, {who}.',
  ],
  /** One of them was late, or never pulled. */
  late: [
    '{who} was admiring the view.',
    'Whenever {who} is ready.',
    'And there is {who}, a little after the event.',
  ],
  /** Both of them, on different days. */
  both: ['One of you is on Tuesday.', 'Two heaves. I asked for one.', 'We will call that a rehearsal.'],
  /** Nobody pulled at all. */
  none: ['Whenever you like.', 'I can wait. The timber is in no hurry.', 'Shall I say it again?'],
  /** Up. */
  up: ['Pegs. Quickly, before it changes its mind.'],
} as const;

export const frameDuet: DuetDef = {
  id: 'frame',
  name: 'Raise the frame',
  plaque: 'This frame was raised by',
  here: [
    'The frame for {thing} is cut, pegged and lying on the grass. It will not get up by itself.',
    'The timber for {thing} is on the ground in the shape it means to be. It wants to be the other way up.',
  ],
  how: 'Two ropes, eight heaves. Pull on the word, and pull as one.',
  take: 'Take a rope',
  invite: ['{who} has one of the ropes at {thing}. The other one is yours.'],
  news: [
    'The frame for {thing} is lying on the grass with two ropes tied to it. Two is how many it takes.',
    'Somebody has coiled two ropes round a peg by {thing} and gone to put the kettle on. It is a hint.',
  ],
  hours: [7, 20],
  notNow: 'Nobody raises a frame in the dark. It keeps till morning.',
  ask: ['The frame for {thing} is lying on the grass, with two ropes on it.'],
  closes: {
    pair: ['A rope each, eight heaves, and somebody to say when.'],
    solo: ['You on one rope, {helper} on the other, and eight heaves.'],
  },
  said: [
    'I was there when it went up. It leaned a bit. We all agreed not to say.',
    'Two people and a lot of rope. I held a coat.',
    'They let me hammer one of the pegs. I could not tell you which. It was that one.',
  ],
};

export const plaqueFrame: DecorDef = plate('frame', 'Plate for the raising');

/** {hands} "Ada and Bo", {n} the heaves it took. */
export const duetFrame: ChronicleTemplate = {
  kind: 'duet-frame',
  text: [
    'The frame of {thing} went up this {part}, on two ropes, with {hands} on the ends of them. It took {n} heaves. The foreman says eight.',
    '{hands} raised the frame of {thing} today, with the whole street telling them how. There is a plate on it now with their names, in case anybody asks who to thank.',
    'Up went the frame of {thing}. {hands} pulled, {foreman} shouted, and nobody was standing under it, which was the main thing.',
  ],
  notable: true,
};

export const frameMemory: DuetMemory = {
  kind: 'duet-frame',
  weight: 9,
  keepsake: 'rope',
  leaves: 'an end of one of the two ropes',
  says: [
    '{who} and {other} raised {thing} here in {when}, a rope each. You could hear it from the river.',
    'In {when} the frame of {thing} was lying flat on this grass. It took {who}, {other} and {n} heaves to change its mind.',
    'This is where {who} said heave, in {when}, and {other} already had.',
  ],
  tells: {
    gruff: 'It leaned a bit. We all agreed not to say.',
    warm: 'The whole street said the word with them, by the end. I had no voice for two days.',
    quiet: "I held somebody's coat. It was a good place to see from.",
  },
  mine: {
    gruff: 'They let me have a rope. I had a blister I was proud of for a month.',
    warm: 'I have never pulled on anything with anybody like that. I would do it again tomorrow.',
    quiet: 'I counted under my breath. I still do it when I pass.',
  },
};
