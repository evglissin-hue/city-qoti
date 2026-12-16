import type { ChronicleTemplate, DecorDef } from './types';

// P12E: scars and anniversaries (docs/build/cycle-p12-one-valley.md). A flood, a raid or a wolf night
// that cost something leaves a mark on the spot; the Hearth gets one memorial piece for it, and a
// year on folk gather there on the day. The pieces are locked until their mark is made (the sim
// unlocks them; nothing else does). The words below are filled by the sim (systems/marks, view/marks):
// {date} "Spring 3 of year 2", {building} "the sawmill", {place} a place's name, {count} "Twelve",
// {ago} "a year". Ids are stored in saves and never change once shipped.

/** The flood's memorial: a post painted at the height the water reached, with a notch for the day. */
export const highWaterPost: DecorDef = {
  id: 'high-water-post',
  name: 'High-water post',
  lane: 'hearth',
  radius: 24,
  onRoad: true,
  tags: ['memorial', 'post'],
  art: { kit: 'high-water-post' },
  charm: [{ category: 'view', value: 2, radius: 2 }],
  locked: true,
  earn: 'Goes up where a flood left its mark. The river has to oblige first.',
};

/** The raid's memorial: a small brass plaque on a stub of gate post, mended with a new plank. */
export const gatePlaque: DecorDef = {
  id: 'gate-plaque',
  name: 'Mended-gate plaque',
  lane: 'hearth',
  radius: 28,
  onRoad: true,
  tags: ['memorial', 'sign'],
  art: { kit: 'gate-plaque' },
  charm: [{ category: 'view', value: 2, radius: 2 }],
  locked: true,
  earn: 'Goes up where raiders left their mark. Nobody is in a hurry for this one.',
};

/** The wolves' memorial: a rough standing stone with a scratched wolf on its face. */
export const wolfStone: DecorDef = {
  id: 'wolf-stone',
  name: 'Wolf stone',
  lane: 'hearth',
  radius: 32,
  onRoad: true,
  tags: ['memorial', 'stone'],
  art: { kit: 'wolf-stone' },
  charm: [{ category: 'view', value: 2, radius: 2 }],
  locked: true,
  earn: 'Stands where the wolves came down. The wolves have to visit first.',
};

/** What a mark says, by kind (the sim's MarkKind). */
export interface MarkWords {
  /** The memorial piece's decor id. */
  piece: string;
  /** The card's first line ({date}). */
  first: string;
  /** A later trouble of the kind that cost something ({date}). */
  again: string;
  /** A later trouble the town turned away, by why ({date}): sandbags, shelter, repelled, guarded. */
  spared: Partial<Record<'sandbags' | 'shelter' | 'repelled' | 'guarded', string>>;
  /** The letter the day the mark is made ({building}): the piece can be placed, and why. */
  made: string;
  /** The evening edition's line the day the mark is made ({building}). */
  edition: string;
  /** The morning of the anniversary ({ago}, {place}). */
  today: string;
  /** The edition the evening it is kept ({count}, capitalized). */
  kept: string;
  /** The edition the evening too few came ({count}); `nobody` when none did. */
  missed: string;
  nobody: string;
  /** The card, with no memorial standing for it. */
  noMemorial: string;
  /** The card, with a memorial but no place near enough to gather at. */
  noPlace: string;
}

export const markWords: Readonly<Record<'flood' | 'raid' | 'wolves', MarkWords>> = {
  flood: {
    piece: 'high-water-post',
    first: 'The water stood here, {date}.',
    again: 'The water came again, {date}.',
    spared: {
      sandbags: 'The water came again in {date}, and the sandbags held.',
      shelter: 'The water came again in {date}, and the reeds kept it off.',
    },
    made: 'The water stood at {building} today. A high-water post within three tiles of it would let the town remember the day, and the Hearth can set one now.',
    edition: 'The water stood at {building} today. The town will remember where, whether it likes it or not.',
    today:
      '{ago} to the day since the water stood here. Folk will gather at the high-water post by {place} this evening.',
    kept: '{count} came to the high-water post tonight and stood about not mentioning the river.',
    missed: 'Only {count} came to the high-water post tonight. The river, for its part, stayed away too.',
    nobody:
      'Nobody came to the high-water post tonight. It kept its watch alone, which is what posts are for.',
    noMemorial: 'A high-water post within three tiles would give the town somewhere to remember it.',
    noPlace:
      'The high-water post stands with nowhere to gather near it. Seats within six tiles would give folk a reason to come on the day.',
  },
  raid: {
    piece: 'gate-plaque',
    first: 'Raiders came through this door, {date}.',
    again: 'Raiders came again, {date}.',
    spared: {
      repelled: 'Raiders came again in {date}, and the town sent them off with nothing.',
    },
    made: 'Raiders left their mark on {building}. A mended-gate plaque within three tiles of its door would let the town remember which door, and why it is mended. The Hearth can set one now.',
    edition:
      'Raiders left their mark on {building}. The door is mended; the town is still working on its feelings.',
    today:
      '{ago} to the day since raiders came through that door. Folk will gather at the gate plaque by {place} this evening.',
    kept: '{count} came to the gate plaque tonight and agreed the door looks better mended.',
    missed: 'Only {count} came by the gate plaque tonight. The door is holding up fine, thank you.',
    nobody: 'Nobody came by the gate plaque tonight. The door did not take it personally.',
    noMemorial: 'A mended-gate plaque within three tiles would give the town somewhere to remember it.',
    noPlace:
      'The gate plaque has nowhere to gather near it. Seats within six tiles would give folk a reason to come on the day.',
  },
  wolves: {
    piece: 'wolf-stone',
    first: 'The wolves came down to this farm, {date}.',
    again: 'The wolves came back, {date}.',
    spared: {
      guarded: 'The wolves came prowling in {date} and went home hungry.',
    },
    made: 'The wolves had a long look at {building} in the night. A wolf stone within three tiles of it would let the town remember, and the wolves too. The Hearth can set one now.',
    edition: 'The wolves came down to {building} in the night. The animals have been told it was a dream.',
    today:
      '{ago} to the day since the wolves came down. Folk will gather at the wolf stone by {place} this evening.',
    kept: 'The wolf stone had company this evening: {count}, and nobody howled, on purpose.',
    missed:
      'Only {count} came out to the wolf stone tonight. Nobody blames the rest; it was a wolfish sort of evening.',
    nobody: 'Nobody came out to the wolf stone tonight. It is a stone, and has managed.',
    noMemorial: 'A wolf stone within three tiles would give the town somewhere to remember it.',
    noPlace:
      'The wolf stone stands with nowhere to gather near it. Seats within six tiles would give folk a reason to come on the day.',
  },
};

/** Words every mark shares: the card's standing, the page's letter, and the memorial's catalog note. */
export const markPhrases = {
  /** The card, when the next anniversary can be kept ({day} "Spring 3 of year 3", {place}). */
  next: 'Remembered next on {day}, at {place}.',
  /** The card, with the years kept so far (none, one, the page). */
  keptNone: 'Not kept yet: twelve at the gathering keeps a year, and two kept years give it a page.',
  keptOne: 'Kept once so far. One more year kept gives it a page in the Town Book.',
  /** {n} years kept. */
  keptPage: 'Kept {n} years. It has a page at the back of the Town Book.',
  /** The page's letter ({page}, {place}, {text}). */
  page: 'The Town Book has a new page at the back, where the remembering goes: "{page}", at {place}. {text}',
  /** A memorial piece placed with nothing to remember near it, for the placement preview. */
  farAway: 'Too far from the mark to remember it: within three tiles of it, this would stand for the day.',
  /** And placed near enough. */
  near: 'Close enough to the mark to stand for it.',
  /** The years ago a mark's day was, for the morning letter (index 1 to 3; more read "{n} years"). */
  ago: ['', 'A year', 'Two years', 'Three years'],
};

/** The Chronicle's line when an anniversary earns its page ({page}, {place}, {text}). */
export const anniversaryPage: ChronicleTemplate = {
  kind: 'anniversary-page',
  text: [
    'A page at the back of the Town Book: {page}, at {place}. {text}',
    'Two years kept, and the Town Book has a page for it at the back: {page}, at {place}. {text}',
    'Some days the town keeps without being asked. {page}, at {place}, now has its page at the back of the Town Book. {text}',
  ],
  notable: true,
};
