// Places that remember (docs/spec/23-two-at-the-table.md, 2): what a place can remember, what that is
// worth, and how it is told. The memories themselves are in `memoriesOfFolk.ts` and `memoriesOfTheTown.ts`;
// a feature with memories of its own keeps its rows in its own file and joins them to the list below.
import { duetMemories } from './duets';
import type { KeepsakeShape, MemoryKindDef } from './keepsakeTypes';
import {
  firstEvening,
  firstFriend,
  lastDayOfWork,
  newcomers,
  proposal,
  weddingTables,
  wishGranted,
} from './memoriesOfFolk';
import {
  captiveTaken,
  circusCame,
  firstSighting,
  gangStopped,
  goodFestival,
  highWater,
  picnic,
  raidTurned,
  teaParty,
} from './memoriesOfTheTown';
import { meetingMemory, TEMPERS } from './petitions';
import type { Sayings, Temper } from './petitionTypes';
import { riddleMemory } from './riddles';
import { walkMemory } from './sights';
import { handMemories } from './undertakingsChronicle';
import { valleyTurnMemory } from './wilds';

/** The numbers of it, all (tune). */
export const KEEPSAKES = {
  /** A place keeps this many. */
  most: 5,
  /** Points of draw each is worth. */
  draw: 3,
  /** Something that happened on a tile belongs to the nearest place within this many of it. */
  reach: 5,
  /** A memory's spot is held by anything to sit at or gather round within this many tiles of it. */
  hold: 2,
  /** What a place taken down leaves is gone at this hour, and never sooner than `atLeast` hours after. */
  goneHour: 6,
  atLeast: 8,
  /** Regulars shown on the card, and kept count of. */
  regularsShown: 3,
  regularsKept: 12,
  /** The hours of an evening on which a regular may tell one, and how often it counts as having met. */
  tellHours: [18, 19, 20],
  tellCounts: 2,
} as const;

/** The words a memory is dated with. */
export const memoryWords = {
  when: 'the {season} of {year}',
  /** From the first year on; after these, `yearN`. */
  years: [
    'the first year',
    'the second year',
    'the third year',
    'the fourth year',
    'the fifth year',
    'the sixth year',
    'the seventh year',
    'the eighth year',
    'the ninth year',
    'the tenth year',
    'the eleventh year',
    'the twelfth year',
  ],
  yearN: 'year {n}',
  /** Told by a regular who came to town after it: they have it from somebody. */
  heard: [
    {
      gruff: 'Before my time. I am told it was colder then.',
      warm: 'I was not here yet. I have heard it so often that I tell it as if I had been.',
      quiet: 'It was before I came. I asked, once, and was told all of it.',
    },
    {
      gruff: 'I only know what I am told, and I am told it a good deal.',
      warm: 'Everybody tells this one differently. I like it best with the hat in it.',
      quiet: 'I was still a long way off then. I like to know who sat here first.',
    },
    {
      gruff: 'I missed it. People have been very sorry for me about that.',
      warm: 'Before my day, and I have never quite forgiven anybody.',
      quiet: 'Nobody told me. It is written down, and I can read.',
    },
  ],
  /** The letter that comes with the first thing a town ever remembers, from whoever has begun to write them down. */
  letter:
    'I have started writing things down. When something happens where people sit, it goes in the back of my book, and by the morning somebody has always left a bit of ribbon there, or a cork. The first is from {place}. Turn over the card of any place that has a string of them and you can read what they are for. I ask only one thing. Before you run a road through a bench, look who was on it.\n{name}',
  /** Who signs it while nobody grown up lives here. */
  clerk: 'The clerk at the Town Hall',
  /** Where nobody who comes there now could tell it. */
  nobody: 'Nobody who was there comes here now. That is what writing it down is for.',
} as const;

/** What a season's undertaking left there, and how it is told: the rest of each row is the hand's own. */
const handKeepsakes: Readonly<Record<string, { keepsake: KeepsakeShape; leaves: string; tells: Sayings }>> = {
  'dry-well': {
    keepsake: 'rope',
    leaves: 'an end of the longer rope they had to buy',
    tells: {
      gruff: 'Everybody talked about rain. Nobody had any.',
      warm: 'I never knew my neighbors so well as I did that summer. There was no water, so we talked.',
      quiet: 'When it did rain, everybody came out and stood in it.',
    },
  },
  'early-ice': {
    keepsake: 'braid',
    leaves: 'a skate strap, plaited to mend it',
    tells: {
      gruff: 'I went round twice. That was once more than I had planned.',
      warm: 'The little ones pushed chairs. So did some of the big ones.',
      quiet: 'I swept the ice, early, before anybody was up.',
    },
  },
  'every-seat': {
    keepsake: 'pebble',
    leaves: 'a painted pebble, for saving a place',
    tells: {
      gruff: 'I had my pick of the seats. I picked this one.',
      warm: 'I counted twice, because I could not believe it.',
      quiet: 'Nobody had to ask if this one was taken.',
    },
  },
  'falling-stars': {
    keepsake: 'star',
    leaves: 'a paper star, for one that fell',
    tells: {
      gruff: 'I made it nine. Some of the others were counting the same one.',
      warm: 'Everybody made their wish out loud, which is not how it is done.',
      quiet: 'I still look up, from here. Out of habit.',
    },
  },
  ghost: {
    keepsake: 'cap',
    leaves: 'a nightcap, that nobody has come back for',
    tells: {
      gruff: 'I said it was a shutter. I said so on the first night.',
      warm: 'We brought blankets and soup. You could not wish for a nicer haunting.',
      quiet: 'I was a little sorry when it turned out to be a shutter.',
    },
  },
  'in-the-book': {
    keepsake: 'paper',
    leaves: 'a page, folded very small',
    tells: {
      gruff: 'I am on page ninety. It says weathered.',
      warm: 'I bought two copies. One is for reading.',
      quiet: 'It is different in the book. The light is the same.',
    },
  },
  'long-story': {
    keepsake: 'feather',
    leaves: 'a pen, worn down to nothing',
    tells: {
      gruff: 'It could have been shorter.',
      warm: 'We all knew the end before it came, and we all pretended.',
      quiet: 'I go over it in my head, some nights, to get to sleep.',
    },
  },
  'rivers-turn': {
    keepsake: 'pebble',
    leaves: 'a pebble out of the river',
    tells: {
      gruff: 'My feet have never been so clean.',
      warm: 'We had our shoes in a row, and went home in the wrong ones.',
      quiet: 'It was warm at the top, and cold underneath.',
    },
  },
};

const meeting: MemoryKindDef = {
  ...meetingMemory,
  keepsake: 'paper',
  leaves: 'a corner of paper, under a bent nail',
  tells: {
    gruff: 'I voted with my feet. They were cold.',
    warm: 'They shook hands in the end. I had brought buns, in case they would not.',
    quiet: 'I held the nail.',
  },
  mine: {
    gruff: 'I said my piece and I sat down. That is how it is done.',
    warm: 'We had supper together, after. Neither of us brought it up.',
    quiet: 'I had written it all out. I never looked at the paper.',
  },
};

const riddle: MemoryKindDef = {
  ...riddleMemory,
  keepsake: 'pebble',
  leaves: 'a painted pebble, with one eye on it',
  tells: {
    gruff: 'Six names on a board. I could have told them on the first day. Nobody asked me.',
    warm: 'All that wondering, and then everybody was so nice about it afterward.',
    quiet: 'I had seen the lamp here, at four. It was not mine to say.',
  },
  mine: {
    gruff: 'It was me. There. It is not as though it was a crime.',
    warm: 'It was me. You would not believe how cold it is out here at four in the morning.',
    quiet: 'That was me. I had hoped it would be talked about a little less.',
  },
};

const ofTheHand: readonly MemoryKindDef[] = handMemories.flatMap((m) => {
  const left = handKeepsakes[m.kind];
  return left ? [{ kind: m.kind, weight: m.weight, says: m.text, ...left }] : [];
});

/** Every kind of thing a place can remember, by kind. */
export const memoryKinds: readonly MemoryKindDef[] = [
  captiveTaken,
  circusCame,
  ...duetMemories,
  firstEvening,
  firstFriend,
  firstSighting,
  gangStopped,
  goodFestival,
  highWater,
  lastDayOfWork,
  meeting,
  newcomers,
  ...ofTheHand,
  picnic,
  proposal,
  raidTurned,
  riddle,
  teaParty,
  valleyTurnMemory,
  walkMemory,
  weddingTables,
  wishGranted,
];

export const memoryKindById: ReadonlyMap<string, MemoryKindDef> = new Map(
  memoryKinds.map((m) => [m.kind, m]),
);

/** What somebody says about a memory: as theirs, as they saw it, or as it was told to them. */
export function tellingOf(
  kind: string,
  as: 'mine' | 'saw' | 'heard',
  temper: Temper,
  /** Any number that stays the same for one teller and one memory. */
  turn: number,
): string {
  const def = memoryKindById.get(kind);
  if (!def || as === 'heard') return memoryWords.heard[turn % memoryWords.heard.length]![temper];
  return as === 'mine' && def.mine ? def.mine[temper] : def.tells[temper];
}

/** How somebody with these traits talks: the first of `TEMPERS` they have, else warm. */
export function temperOf(traits: readonly string[]): Temper {
  return TEMPERS.find(([trait]) => traits.includes(trait))?.[1] ?? 'warm';
}
