// The petitions (docs/spec/23-two-at-the-table.md, 5): one goes up a season, two people each want their
// own way of it, and the two of you settle it for good. The first side of each warms the Hearth and is
// argued by the seat with the Ledger's lens; the second suits the Ledger and is argued by the Hearth's.
//
// How they are written. Both sides are right about something, both cost something a player will feel, and
// neither is the good one. People talk in short true sentences and do not explain their jokes. A line is
// said by somebody of that temper (`TEMPERS`), so none may claim a trade or an hour its bringers might not
// keep; the loser's line answers what they asked for. A fact is what the reading says and one dry thought
// about it, and never puts words in the mouth of anybody it names. The Town Book's page is how the town
// tells it a year on. Ids are in saves and never change.
import { hens, orchard, swimming } from './petitionsOfTheLand';
import { bell, lamps, lateTavern, nightCall } from './petitionsOfTheNight';
import { benches, carts, oakOrLane, snow, washing } from './petitionsOfTheStreet';
import { bread, gate, sixthDay, strangers } from './petitionsOfTheTown';
import type { MeetingTuning, PetitionDef, Temper } from './petitionTypes';
import type { ChronicleTemplate } from './types';

/** The meeting's numbers, all (tune). */
export const MEETING: MeetingTuning = {
  openDay: 3,
  openHour: 14,
  closeDay: 5,
  postLatest: 4,
  first: ['late-tavern', 'hens', 'washing', 'oak-or-lane'],
  hearts: 2,
  facts: 3,
  among: 5,
  put: -8,
  putDays: 3,
  pleased: 5,
  pleasedDays: 2,
  bench: { day: 2, hour: 8, within: 8 },
};

/** How each trait talks. Two traits that pull different ways: the first has it. */
export const TEMPERS: readonly (readonly [trait: string, temper: Temper])[] = [
  ['artistic', 'quiet'],
  ['bookish', 'quiet'],
  ['cheerful', 'warm'],
  ['curious', 'quiet'],
  ['early-bird', 'gruff'],
  ['generous', 'warm'],
  ['green-fingered', 'quiet'],
  ['grumpy', 'gruff'],
  ['homebody', 'quiet'],
  ['night-owl', 'quiet'],
  ['practical', 'gruff'],
  ['reformed', 'gruff'],
  ['romantic', 'warm'],
  ['shy', 'quiet'],
  ['sporty', 'warm'],
  ['sweet-tooth', 'warm'],
  ['thrifty', 'gruff'],
];

/** How two people who want opposite things stand to each other, under their names on the board. */
export const BETWEEN = {
  married: [
    'They are married to each other. Supper has been quiet.',
    'They are married to each other, and have agreed to let you do it.',
  ],
  couple: [
    'They are walking out together. This week they have been walking quite fast.',
    'They are a couple, and have not brought it up since Tuesday.',
  ],
  house: [
    'They live under one roof. There has been some talk of a chalk line down the kitchen.',
    'They are family, and have each told you so separately.',
  ],
  friends: [
    'They are old friends. They have stopped discussing it, which is how you can tell.',
    'They are friends, and mean to go on being friends. They would like it settled by you.',
  ],
  work: [
    'They work under the same roof, and have both been very polite all week.',
    'They work together. There has been a good deal of putting things down carefully.',
  ],
  neighbors: [
    'They live {n} steps apart. The walk has been taking longer than it did.',
    'They are neighbors, {n} steps from door to door, and have each been out sweeping a good deal.',
  ],
} as const satisfies Record<string, readonly string[]>;

export type BetweenId = keyof typeof BETWEEN;

/**
 * What the hall says for itself. `{title}` and `{custom}` are the petition's and the custom's own names;
 * `{who}` brought the winning side and `{other}` the other; `{season}` is the season a petition comes back in.
 */
export const meetingWords = {
  /** The first petition's letter, from whoever found the table: to the pair of you, to one. */
  letter: {
    pair: 'The big room at the Town Hall has been swept, and there turned out to be a table in it. Two people have each nailed something to the board outside, and they cannot both have it. They ask whether the pair of you would sit down to it {when}, after two. {name}, who found the broom.',
    solo: 'The big room at the Town Hall has been swept, and there turned out to be a table in it. Two people have each nailed something to the board outside, and they cannot both have it. They ask whether you would hear them {when}, after two. {name}, who found the broom.',
    today: 'this afternoon',
    later: 'on the third day',
    nobody: 'The caretaker',
  },
  /** The morning a petition goes up. */
  posted: [
    '{Who} and {other} both came to borrow the hammer this morning. There are two papers on the board: {title}.',
    'Two papers went up on the board by the Town Hall this morning, side by side, in different ink: {title}.',
    '{Who} has nailed something to the board by the Town Hall. {Other} has nailed something next to it. {Title}.',
    'There is a petition on the board: {title}. {Who} and {other} each used their own nail.',
  ],
  /** One that was put off, up again. */
  postedAgain: [
    'The papers are back on the board, a little more creased: {title}. {Who} and {other} would like it settled this time.',
    '{Who} and {other} have put their papers up again, in the same two holes: {title}.',
  ],
  /** The hour the hall opens. */
  open: [
    'The table is laid at the Town Hall. {Who} and {other} are on the bench outside, one at each end.',
    "It is two o'clock at the Town Hall. {Who} has arrived. {Other} had already arrived.",
    'The hall is open, and there is a small crowd outside pretending to read the board.',
  ],
  putOff: [
    'Nobody settled it. The papers have been taken in out of the damp, and will go up again on the first day of {season}.',
    'The hall has shut with both papers still on the board. They will be back in {season}. The nails have been left in.',
  ],
  /** The bench of the season, in a town where one goes up wherever two people ask. */
  bench: [
    '{Who} and {other} asked for a bench {where}. It is there. So are they.',
    'A new bench {where}. {Who} asked for it, and {other} is already keeping the other end warm.',
    'There was a bench {where} this morning, and {who} and {other} on it, looking as if there always had been.',
  ],
  /**
   * On the card (docs/spec/23-two-at-the-table.md, 1): the morning it will be heard, while it is, and on
   * its last day; what would do it, for a pair and for one. Each under a card's ninety-five characters.
   */
  ask: {
    today: [
      'The hall opens at two: {title}.',
      'Two people will be at the Town Hall by two, one at each end of a bench.',
    ],
    open: [
      'Two people are waiting at the Town Hall, one at each end of a bench.',
      'The hall is open: {title}.',
      'There are two petitions on the board, and the town cannot have them both.',
    ],
    last: ['It is the last day for it: {title}.'],
    pair: [
      'Sit down to it together, and lay both your hands on one side.',
      'A brief each, a good argument, and two hands on one side.',
    ],
    solo: ['Hear them both, and lay your hand on a side.', 'Give them each their say, and then your hand.'],
  },
} as const;

/** Settled: a page of the Chronicle, with how it is done from now on. */
export const customSettled: ChronicleTemplate = {
  kind: 'custom-settled',
  text: [
    'Settled at the meeting: {custom}. {who} went to tell everybody. {other} had already gone to tell everybody the other thing.',
    '{custom}: that is how it is done in {town} from now on. {who} asked for it. {other} asked for the opposite, and has taken it very well, considering.',
    'The papers came down off the board and the seal went on one of them: {custom}. {who} has had it framed. {other} kept the nail.',
  ],
  notable: true,
};

export const benchAskedFor: ChronicleTemplate = {
  kind: 'bench-asked-for',
  text: [
    'A bench went up {where}, because {who} and {other} asked for one. They were on it before the paint was dry, and have the stripes to show for it.',
    '{who} and {other} wanted somewhere to sit {where}. There it is. Nobody has seen either of them standing since.',
    'There is a bench {where} this season. {who} says it was {other} who asked for it. {other} says it was {who}.',
  ],
};

export const petitionPutOff: ChronicleTemplate = {
  kind: 'petition-put-off',
  text: [
    'Nobody could say which it should be: {title}. It has been put off until {season}.',
    'The meeting broke up without having met: {title}. The papers go up again in {season}.',
    '{title}. It was talked over for three days, and at the end of them it was still a question. There will be another go in {season}.',
  ],
};

/** What a place remembers of a meeting (docs/spec/23-two-at-the-table.md, 2): who asked, who lost, and what for. */
export const meetingMemory = {
  kind: 'meeting',
  weight: 5,
  says: [
    '{who} and {other} each nailed a paper up here, and one of them came true: {thing}.',
    'It was settled here: {thing}. {who} shook hands with everybody. {other} shook hands with {who}.',
    '{other} stood here and said that it would never work: {thing}. It has worked since that afternoon.',
  ],
} as const;

// prettier-ignore
export const petitions: readonly PetitionDef[] = [
  bell,
  benches,
  bread,
  carts,
  gate,
  hens,
  lamps,
  lateTavern,
  nightCall,
  oakOrLane,
  orchard,
  sixthDay,
  snow,
  strangers,
  swimming,
  washing,
];

export const petitionById: ReadonlyMap<string, PetitionDef> = new Map(petitions.map((p) => [p.id, p]));

/** Which side of its petition a custom is, by the custom's id. */
export const customById: ReadonlyMap<
  string,
  { petition: PetitionDef; side: 0 | 1; def: PetitionDef['sides'][number] }
> = new Map(
  petitions.flatMap((petition) =>
    ([0, 1] as const).map((side) => {
      const def = petition.sides[side];
      return [def.custom, { petition, side, def }] as const;
    }),
  ),
);
