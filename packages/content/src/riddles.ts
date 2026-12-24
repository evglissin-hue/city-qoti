// The season's riddle (docs/spec/23-two-at-the-table.md, 4): its numbers, what is said about any of them,
// and the riddles themselves, a file each (riddleTypes.ts says how one is written; riddleClues.ts what
// there is to find). Every number is a starting value (tune).
import type { ChronicleTemplate } from './types';
import { fourInTheMorning } from './riddleBell';
import { everyThirdNight } from './riddleCandles';
import { aCoinTooMany } from './riddleCoin';
import { flowersAtTheWell } from './riddleFlowers';
import { aLightInTheEmptyHouse } from './riddleLight';
import { theLoafThatWalks } from './riddleLoaf';
import { mendedByMorning } from './riddleMended';
import { aRingInTheGrass } from './riddleRing';
import type { RiddleDef, RiddleReason, RiddleTuning } from './riddleTypes';

export const RIDDLE: RiddleTuning = {
  suspects: 6,
  leave: [2, 3],
  clues: [3, 4],
  dealDays: 4,
  lastDay: 6,
  pickHour: 21,
  openHour: 6,
  stopHour: 20,
  latest: 2,
  reach: 48,
  tries: 80,
  people: 10,
  atOnce: 5,
  pool: 160,
  shy: { value: 2, days: 6 },
  heart: 1,
  owed: { from: 2, kindly: 4 },
  purse: { lean: 60, least: 12, most: 24 },
  cake: { value: 3, hours: 24, radius: 14 },
};

// prettier-ignore
export const riddles: readonly RiddleDef[] = [
  aCoinTooMany,
  aLightInTheEmptyHouse,
  aRingInTheGrass,
  everyThirdNight,
  flowersAtTheWell,
  fourInTheMorning,
  mendedByMorning,
  theLoafThatWalks,
];

export const riddleById: ReadonlyMap<string, RiddleDef> = new Map(riddles.map((r) => [r.id, r]));

export function reasonOf(def: RiddleDef | undefined, id: string | undefined): RiddleReason | undefined {
  return def?.reasons.find((r) => r.id === id);
}

/** What is said about any riddle: the letter that comes with the first, the news, the card's lines, the answers. */
export const riddleWords = {
  letter: {
    /** From somebody in town, the morning the first riddle's question goes up: `{question}` is what is being asked. */
    pair: '{question} Everybody has a theory, and nobody has asked, because asking would be admitting that they had noticed. I would start with the board on your table. You will each find half of it, so you will have to tell each other things. Yours, {name}.',
    solo: '{question} Everybody has a theory, and nobody has asked, because asking would be admitting that they had noticed. There is a board on your table with room for what you find. I would start with the feet. There are always feet. Yours, {name}.',
    nobody: 'Somebody up early',
  },
  /** News of a riddle: its question going up, and the end of one nobody solved. */
  opened: [
    '{question}',
    '{question} It is on the board on your table.',
    '{question} Nobody has said anything about it yet, very loudly.',
  ],
  /** The card's lines: something new to find in a half, a person to ask, the choice waiting. */
  ask: {
    find: {
      text: [
        'There is something new about {about}.',
        'Something about {about} was different this morning.',
        'Something has been noticed about {about}. Nobody will say what.',
      ],
      closes: ['It is out there, or in the books. It goes on the board once you have found it.'],
      solo: ['It is out there, or in the books. It goes on the board once you have found it.'],
    },
    name: {
      text: [
        'You have most of it. Somebody could be asked about {about}.',
        'It might be time to ask somebody about {about}.',
      ],
      closes: ['The board on the table: one of the six, once a day.'],
    },
    choose: {
      text: ['{Who} has told you about {about}. It is yours to tell, or to keep.'],
      closes: ['The board on the table, and both your hands.'],
      solo: ['The board on the table, and your hand.'],
    },
  },
  /** Somebody asked who was not it: where they were that evening, by how they talk. `{place}`; `{housemate}`. */
  alibi: {
    place: {
      gruff: [
        'I was at {place} until they started putting the chairs on the tables. Then I was in bed. I have witnesses for the first part.',
        'No. I was at {place}, and then at home. You could have asked me that when I was at {place}.',
        'At {place}, and then home by the short way. If I had been out at four, somebody would have had to carry me.',
      ],
      warm: [
        'Me? I wish it had been. I was at {place}, and then I was asleep, and I dreamed about {place}.',
        'Oh, no, not me. I was at {place} until late, and then I fell asleep with one boot on. There is a boot by the bed. You may look at it.',
        'No, no. I was at {place}, and I stayed for one more, and then for the one after. Four in the morning and I have never met.',
      ],
      quiet: [
        'No. I was at {place}. I left when it got loud. After that I was asleep, which is a hard thing to prove.',
        'It was not me. I was at {place}, listening. After that I went home and went on listening, but there was less to hear.',
        'No. I was at {place}, by the door. I went home when they shut it. It is how I tell the time.',
      ],
    },
    home: {
      gruff: [
        'I was at home. I was at home the night before as well. I am going to be at home tonight, if you need to know where to find me.',
        'No. Early supper, early bed. I do not get up at four for anybody. I barely get up at eight.',
        'In bed. It is where I keep myself at that hour. You should try it.',
        'If I had been up at four in the morning, you would know, because I would have been complaining about it.',
      ],
      warm: [
        'I was at home with my feet in a bowl. You can ask anybody who lives with me. You can ask the bowl.',
        'Oh, bless you, no. I was asleep by ten. I was asleep by ten so thoroughly that I missed the whole of it, and I am a little sorry.',
        'Me? I would have told everybody by now. I cannot keep a thing like that. I told three people about the kettle.',
        'No, but do sit down. I was at home, and then I was asleep, and there is no more to it than that. There is a bun.',
      ],
      quiet: [
        'I was at home. I would have liked it to be me. It sounds nice.',
        'No. I was at home, reading. The lamp went out before I did.',
        'It was not me. I was at home. I like it there at night. It is the same, but with less in it.',
        'No. I was asleep. I am told that I do it very quietly.',
      ],
    },
  },
  /** Before what else they know, when there is something. */
  butI: ['I will tell you this, though.', 'But I will say this.', 'If it helps.', 'One thing, though.'],
  /** What somebody out on the errand is doing, on their card. */
  doing: ['Out, at this hour, and not saying why', 'Up and about at four in the morning, for reasons'],
  /** What a riddle leaves in a mood: `[modifier, words]`. */
  moods: [
    ['riddle-told', 'A little shy about it'],
    ['riddle-kept', 'Somebody kept a secret'],
    ['door-held', 'Somebody held the door for them'],
    ['cake', 'There was cake'],
  ],
  /** What a kept secret is when it comes back (`{who}` paid it back; `{thing}` is what it was about). */
  paid: {
    purse: [
      'In a thin week, an envelope turned up in the town\'s till, with {n} coins in it and a note: "For {thing}. {who}."',
      'Somebody has put {n} coins in the till, and signed for them, which is unusual in a secret. "For {thing}. {who}."',
    ],
    door: [
      "In the storm {who}'s door stood open, with a lamp in it, until {n} people from the street were in, and dry, and given soup. Asked why, {who} said that it was for {thing}.",
      "{N} people came in out of the storm at {who}'s, and stayed until it had finished. There was a note on the table in the morning. It said that it was for {thing}.",
    ],
    cake: [
      'There was a cake on the hall step this morning, with a note under it: "For {thing}. {who}." It was a very good cake. Nobody else was told what for.',
      '{who} brought a cake to the hall this morning and said only that you would know what it was for. You do. It was for {thing}.',
    ],
  },
} as const;

/** Told: the reason's own page of it. */
export const riddleTold: ChronicleTemplate = {
  kind: 'riddle-told',
  text: ['{told}'],
  notable: true,
};

/** Kept: the Chronicle says only that something was asked and something answered. */
export const riddleKept: ChronicleTemplate = {
  kind: 'riddle-kept',
  text: [
    'Somebody asked {who} a question this season, and {who} answered it. That is all that has been said about it, by anybody.',
    '{title}. It was solved. The Chronicle has been asked not to say more, and is not going to.',
    'The board has been taken down off the table and put in a drawer. There is a string round it. Ask {who}, and {who} will ask you about the weather.',
  ],
  notable: true,
};

export const riddleStopped: ChronicleTemplate = {
  kind: 'riddle-stopped',
  text: ['{stopped}'],
};

export const riddlePaid: ChronicleTemplate = {
  kind: 'riddle-paid',
  text: ['{paid}'],
  notable: true,
};

/** What a place remembers of a riddle solved there (docs/spec/23-two-at-the-table.md, 2). */
export const riddleMemory = {
  kind: 'riddle',
  weight: 6,
  says: [
    'It was {who}. It was {who} the whole time, and this is where it was found out.',
    'Somebody stood here at four in the morning, for a whole season, and it was {who}.',
    'This is where {who} was, on the nights that nobody could account for {who}.',
  ],
} as const;
