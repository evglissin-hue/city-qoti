// Things that take two (docs/spec/23-two-at-the-table.md, 8): the numbers every act is judged by and every
// word that is said while hands are on it, before and after. Times are in counts, a tenth of a second each
// (the act keeps its own clock: contracts/duets.ts).
//
// Placeholders: {who} and {other} the two whose hands they are (a founder's name, or the given name of the
// resident who lent one), {helper} that resident's whole name, {thing} what it is done to ("the village
// sign"), {foreman} who calls it, {town}, {n} a number. A line that would speak of two founders to a
// founder alone has a `solo` wording. Nobody's kind is named, and nobody shouts.
import type { ChronicleTemplate, DecorDef } from './types';

export const DUETS = {
  /** A hand is on the beat this many counts either side of it: a second and a bit from end to end. */
  window: 6,
  /** And dead on it this near. */
  true: 2,
  /** A hand's word is judged by the count on its own screen, this far back at most: the longest wire. */
  lag: 12,
  /** From the second hand on it to the first word of the first call: the camera comes down. */
  settle: 36,
  /** From the last beat to the end of it: everybody stands back and looks. */
  close: 46,
  /** Turns everything holds for a founder who has dropped, before somebody takes the hand. */
  slack: 60,
  /** Calls in a row nobody answers before everybody goes home. It keeps. */
  idle: 5,
  /** The hand a resident lends is late one time in this many. */
  late: 8,
  /** Days between one moment and the next, but for a moment that passes by itself. */
  apart: 2,
  /** Tiles round the spot a plaque looks for room in. */
  plaqueReach: 4,
  /** Days the card leaves it alone once it was put away: it keeps, so it can be asked again. */
  askRest: 4,
} as const;

/** One call: what is said and when, in counts from its first word. The last word is the beat. */
export interface DuetCall {
  say: readonly (readonly [words: string, at: number])[];
}

/** What an act is called, how it is offered, and what is said of it after. */
export interface DuetDef {
  id: string;
  /** On its tag and its plaque: "Raise the frame". */
  name: string;
  /** The plaque's own line, over the names: "This frame was raised by". */
  plaque: string;
  /** On the tag at the spot: what is lying there, in a line, and what it asks. */
  here: readonly string[];
  /** How one goes about it, in a line. */
  how: string;
  /** The hand's button: "Take a rope". */
  take: string;
  /** What the partner reads when a hand is on it already. */
  invite: readonly string[];
  /** The town's news when its moment comes, and when it comes to a town where that moment is long past. */
  news: readonly string[];
  late?: readonly string[];
  /** When it cannot be done at this hour. */
  notNow: string;
  /** The card's line: what is there, and what would do it. */
  ask: readonly string[];
  closes: { pair: readonly string[]; solo: readonly string[] };
  /** What people say about it afterward, for the plaque and the round. {years}: "three years". */
  said: readonly string[];
}

// --- Raise the frame ---------------------------------------------------------------------------------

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
  how: 'Two ropes, eight heaves. Pull on the word, both of you together.',
  take: 'Take a rope',
  invite: ['{who} has one of the ropes at {thing}. The other one is yours.'],
  news: [
    'The frame for {thing} is lying on the grass with two ropes tied to it. Two is how many it takes.',
    'Somebody has coiled two ropes round a peg by {thing} and gone to put the kettle on. It is a hint.',
  ],
  notNow: 'Nobody raises a frame in the dark. Come back in the morning.',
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

// --- All of them -----------------------------------------------------------------------------------------

// prettier-ignore
export const duets: readonly DuetDef[] = [
  frameDuet,
];

export const duetById: ReadonlyMap<string, DuetDef> = new Map(duets.map((d) => [d.id, d]));

/** What is said of any of them. */
export const duetWords = {
  /** The letter with the first moment a valley ever has. */
  letter: {
    pair: 'There are a few things in the life of a town that one pair of hands cannot do. You will know them when you see them: there will be two of something lying about. Take one, and the other will be told. It keeps, so nobody need run. When it is done we put up a small plate with the names on it, and then for some years people lean on it. {name}',
    solo: 'There are a few things in the life of a town that one pair of hands cannot do. You will know them when you see them: there will be two of something lying about. Take one, and I or somebody like me will take the other. It keeps, so nobody need run. When it is done we put up a small plate with the names on it, and then for some years people lean on it. {name}',
    nobody: 'The Town Hall',
  },
  /** One of them let go. */
  letGo: ['{who} let go. It keeps.', '{who} put it down for now. It will still be here.'],
  /** Everybody went home. */
  idle: ['Everybody has gone home for their supper. It keeps.'],
  /** Something else came up: the bell, a flood, the thing itself gone. */
  broken: ['That will have to wait. It keeps.'],
  /** A founder dropped, and somebody took the hand. */
  stoodIn: ['{helper} has taken the other end.'],
} as const;

// --- The plates ---------------------------------------------------------------------------------------------
// One an act, put up by the town when it is done (systems/duets/plaque.ts), never from the shelf. A plate is
// a piece like any other and may be moved; the names on it are drawn from the valley's own record.

function plaque(act: string, name: string, radius: number): DecorDef {
  return {
    id: `plaque-${act}`,
    name,
    lane: 'shared',
    radius,
    onRoad: true,
    tags: ['plaque'],
    art: { kit: `plaque-${act}` },
    charm: [{ category: 'view', value: 2, radius: 2 }],
    locked: true,
  };
}

export const plaqueFrame: DecorDef = plaque('frame', 'Plate for the raising', 30);

// --- What is written down ----------------------------------------------------------------------------------

/** A Chronicle page each: {hands} "Ada and Bo", {thing}, {town}, {n} the heaves it took. */
export const duetFrame: ChronicleTemplate = {
  kind: 'duet-frame',
  text: [
    'The frame of {thing} went up this {part}, on two ropes, with {hands} on the ends of them. It took {n} heaves. The foreman says eight.',
    '{hands} raised the frame of {thing} today, with the whole street telling them how. There is a plate on it now with their names, in case anybody asks who to thank.',
    'Up went the frame of {thing}. {hands} pulled, {foreman} shouted, and nobody was standing under it, which was the main thing.',
  ],
  notable: true,
};

/** What a place remembers of them, a kind each (docs/spec/23-two-at-the-table.md, 2). */
export const duetMemories = [
  {
    kind: 'duet-frame',
    weight: 9,
    says: [
      '{who} and {other} raised {thing} here, a rope each. You could hear it from the river.',
      'It took two of them, {who} and {other}, and {n} heaves. It was lying flat when they started.',
      'This is where {who} said heave and {other} already had.',
    ],
  },
] as const;
