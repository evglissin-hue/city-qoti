// What a hand of undertakings says outside its cards: the letter with the first hand, the Chronicle's
// pages, the Writer's chapter, and what a place remembers of a season (docs/spec/23-two-at-the-table.md,
// 2 and 6). {words} filled by the sim: {season} "summer", {name} the season's name, {helper} a resident.
import type { ChronicleTemplate } from './types';

/** A card brought off, or not. Its own words (`kept`, `missed`) are the page; these are for a card with none. */
export const undertaking: ChronicleTemplate = {
  kind: 'undertaking',
  text: [
    '{town} undertook something this season, and it is remembered differently by everybody.',
    'What {town} said it would do this season, and what it did, are both written down somewhere.',
    'The season is over, and so is what {town} meant to do with it.',
  ],
  notable: true,
};

/** The morning the two cards are turned over. */
export const seasonNamed: ChronicleTemplate = {
  kind: 'season-named',
  text: [
    'Two cards were turned over this morning, {a} and {b}. It is to be called {name}, and there is no use arguing.',
    '{a} and {b}. So that is the {season} we are having. It is down in the book as {name}.',
    'It is settled: {a}, and {b} with it. People are already saying {name} as if they had thought of it.',
  ],
  notable: true,
};

/** What the Writer from the City wrote: the four places, in order, and what was found at each. */
export const writersChapter: ChronicleTemplate = {
  kind: 'writers-chapter',
  text: [
    'From the book: "{chapter}"',
    'The book has come up with the carrier, in brown paper. {town} is on page forty. "{chapter}"',
    'The page about {town} has been read out loud at the bar, twice. "{chapter}"',
  ],
  notable: true,
};

/** Every line the draft says that is not on a card. */
export const handWords = {
  /** The letter with a town's first hand: to a table with both chairs taken, and to a founder alone. */
  introPair:
    'There is a pack of cards in the Town Hall that nobody admits to having printed. On the first morning of a season you are dealt four each. Keep one, pass the rest across, and again, and again; then lay one down apiece, face down, and turn them over together. That is your season. Be careful what you pass: somebody is about to read it. {helper}',
  introSolo:
    'There is a pack of cards in the Town Hall that nobody admits to having printed. On the first morning of a season it comes out. You are dealt four, and so am I. Keep one, pass me the rest, and again, and again; then we each lay one down and turn them over together. That is the season. I should warn you that I have opinions. {helper}',
  /** The morning after a season's day one, when somebody never came to the table. */
  stoodIn: '{helper} took the empty chair and played the hand out. It is to be {name}.',
  /** The hand turned over, for whoever was not looking. */
  turned: 'The cards are over. {a}, and {b}: it is to be {name}.',
  /** What a deadline says to whoever is still choosing. */
  waiting:
    'The cards are still on the table. {helper} will sit in for anybody who has not come to it by tomorrow morning.',
  /** The writer's four things, found or not, for the note and the chapter. */
  writer: {
    seat: ['a seat for everybody', 'nowhere to sit'],
    light: ['a light to sit by', 'no light, and no roof'],
    treat: ['something hot in the hand', 'nothing to eat'],
    talk: ['good company', 'nobody to talk to'],
  },
  /** The chapter, by how a place did: all four, three, two, one or none. {place} and what was found. */
  chapter: [
    'At {place} it was dark, and we did not stay.',
    'At {place} we found {found}, and made the most of it.',
    'At {place} there was {found}, and we stayed longer than we had meant to.',
    'I should like to go back to {place}: {found}. I did not want for anything I noticed.',
    'And then there was {place}. {found}. I shall not say where it is. You would only go.',
  ],
  /** The card on the table's lines about it: the cards lying there, to two and to one, and what would do it. */
  asks: {
    draft: 'The cards are on the table, four each, and the season wants a shape.',
    draftSolo: 'The cards are out, and {helper} has pulled up a chair.',
    draftCloses: 'Keep one, pass the rest, three times round. Then lay one down.',
    under: '{card}. {count}.',
  },
  /** The season report's lines: brought off, and not. */
  report: {
    kept: '{card}: brought off. {left}.',
    missed: '{card}: not this time. {count}.',
  },
  /** The Player who did not go with the others. */
  stayed:
    '{name} was the storm in the second act, and has not gone on with the others. There was an empty house, and somebody in the lane said good morning.',
  /** A basket out of the larder, and who took it round. */
  basket: '{from} took a basket round to {to}, and stayed to eat some of it.',
  /** What is on somebody's mind this season, by the mood it leaves. */
  moods: [
    ['honest-pound', 'Paid half again at the counter'],
    ['players', 'Kept up by the Players'],
    ['sulk', "Somebody's wish was let go"],
    ['two-ends', 'Their end had the thinner evening'],
  ],
  /** The marrow's own complaints, first that applies, and how they are put (`first` before its first night). */
  marrow: {
    loud: 'it does not care for the noise',
    cross: 'its gardener has something on their mind',
    alone: 'nobody came to look at it',
    well: 'it wants for nothing',
    night: 'Last night it put on {gain}: {lack}.',
    first: 'Tonight is its first night in the open.',
  },
} as const;

/** What a place remembers of a season's undertaking: the kind, what it weighs, and how it is written. */
export const handMemories: readonly { kind: string; weight: number; text: readonly string[] }[] = [
  {
    kind: 'dry-well',
    weight: 2,
    text: [
      'All of one dry summer, folk brought their chairs here. {thing}.',
      'It did not rain for a season, and this is where everybody was. {thing}.',
    ],
  },
  {
    kind: 'early-ice',
    weight: 2,
    text: ['The winter of {thing}, there were {n} turns on the ice in front of this in one evening.'],
  },
  {
    kind: 'every-seat',
    weight: 2,
    text: ['For one whole evening of {thing}, nobody here was left standing. It was much remarked on.'],
  },
  {
    kind: 'falling-stars',
    weight: 3,
    text: ['{n} folk lay on their backs here in the dark and counted the stars that fell. {thing}.'],
  },
  {
    kind: 'ghost',
    weight: 3,
    text: ['It was haunted, for most of a season. {n} folk sat up with it. It was a shutter. {thing}.'],
  },
  {
    kind: 'in-the-book',
    weight: 3,
    text: [
      'The Writer from the City sat here, and put it in the book, and would not say where it was. {thing}.',
    ],
  },
  {
    kind: 'long-story',
    weight: 3,
    text: ['The long story was told here, {n} evenings of it, right to the end. {thing}.'],
  },
  {
    kind: 'rivers-turn',
    weight: 2,
    text: ['One evening of {thing}, the whole town was on this bank, and {n} of them had their feet in.'],
  },
];
