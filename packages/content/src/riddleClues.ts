// What there is to find about a riddle (docs/spec/23-two-at-the-table.md, 4), a kind a row. Numbers are
// found in the books and on the walls where the books are kept; sights are found on the ground and in
// people. Every one of them is true: the sim words it on the morning it is dealt, about the person it is
// (systems/riddle/clues.ts says what each is a test of). `{spot}` is where it was done and `{step}` the
// same from outside, where what was dropped lies (the bell, and the hall door); those, `{thing}`,
// `{street}`, `{work}`, `{place}`, `{dir}`, `{flower}`, `{color}`, `{n}`, `{out}`, `{home}` and `{season}`
// are filled from the town; a capital (`{Spot}`) opens a sentence.
import type { RiddleClueWords } from './riddleTypes';

/** Flowers by the piece they are picked from, for the posy's clue. A piece not here says "flowers". */
export const POSY_WORDS: readonly (readonly [def: string, words: string])[] = [
  ['wildflowers', 'wildflowers, with a good deal of the grass that came with them'],
  ['wildflower-verge', 'verge flowers, the tall thin sort'],
  ['flower-bed', 'garden flowers, the sort that grow in a row'],
  ['planter', 'flowers out of a planter'],
  ['herb-planter', 'rosemary, mostly, and one brave thing that is not rosemary'],
  ['hanging-basket', 'trailing flowers, out of a basket'],
  ['flower-trellis', 'climbing roses, with the thorns taken off one side'],
  ['flower-cart', 'cut flowers, with a bit of the paper still on'],
];

/** The folk's colors, as a thread of wool: by species id. */
export const SCARF_WORDS: Readonly<Record<string, string>> = {
  badger: 'slate blue',
  fox: 'rust red',
  hedgehog: 'moss green',
  mouse: 'dusty pink',
  otter: 'river green',
  rabbit: 'yellow',
  squirrel: 'plum',
};

/** What each trait leaves behind at the spot. */
export const TRAIT_TRACES: Readonly<Record<string, readonly string[]>> = {
  artistic: [
    'There is a thumbprint in paint on {step}. Blue, and then, as though somebody had thought about it, a bit of yellow.',
    '{Step} has a little paint on it this morning. It is a good color. It was not asked for.',
  ],
  bookish: [
    'Somebody has left a book by {step}, with the marker at page forty-one. They will be wanting it back.',
    "By {step}: a page of somebody's book, turned down at the corner. It is the page where it gets good.",
  ],
  cheerful: [
    'Somebody hummed the whole way to {step}. There are people on that street who have the tune now and cannot get rid of it.',
    'Whoever it was whistled. Not well, and not quietly, and at four in the morning.',
  ],
  curious: [
    'The prints go all the way round twice before anything happens. Whoever it was likes to look at a thing from every side first.',
    'Somebody stopped at every single thing on the way to {step}, by the prints. A gate. A cat. A gate again.',
  ],
  'early-bird': [
    'Nothing was dropped and nothing was knocked over, and the bolt was put back. Whoever it was is good at this hour. Most of us could not find the bolt.',
    '{Step} was left very tidy, in the dark, at four. That is not somebody who got up for it. That is somebody who was up.',
  ],
  generous: [
    'There was half a biscuit by {step}, left for whoever came next. It has been eaten, by whoever came next.',
    'Whoever it was left {step} better than they found it, and a biscuit.',
  ],
  'green-fingered': [
    'There is soil on {step}, the good black sort. There is also a worm, which somebody moved out of the way first.',
    'The soil by {step} has been firmed down with a boot, the way you do round a plant. There is no plant. It is just how they are.',
  ],
  grumpy: [
    'A gate was shut hard, at four in the morning. Somebody had an opinion, and nobody to give it to.',
    'There is a boot print on {step}, sideways. Somebody has kicked it. It looks as though {step} started it.',
  ],
  homebody: [
    'They came straight here and went straight home again. The prints are slippers.',
    'Whoever it was did not stop to look at anything on the way, not even the moon. They wanted to be home.',
  ],
  'night-owl': [
    'The prints are steady. Nobody got up for this. For whoever it was, four in the morning is the afternoon.',
    'There is no yawning in these prints. It is somebody who is often about at that hour, and does not count it.',
  ],
  practical: [
    'It was done with the least possible walking, and the gate shut after. Somebody has thought about how to do this in the dark.',
    'There is a knot in it that comes undone when you want it to and not before. Somebody practical tied that.',
  ],
  romantic: [
    'Somebody had written on {step} in the dew with a finger, and then rubbed it out. It began with a heart, which is not how most sentences begin.',
    'There is a small heart in the dew on {step}. Then it has been turned into an apple. It does not make a very good apple.',
  ],
  shy: [
    'The prints go the long way round, behind the houses, to keep off the road. Somebody would rather have gone pink than been seen.',
    'Whoever it was stood behind the hedge for a while first, by the prints, to be sure that nobody was about. Nobody was about.',
  ],
  sporty: [
    'The prints are a yard and a half apart. Whoever it was ran here and ran home again.',
    'Somebody went over the wall rather than round it. There is a wall-shaped scuff to say so.',
  ],
  'sweet-tooth': [
    'There is a trail of crumbs from {step}. Seed cake. A good one.',
    'By {step}: a paper bag, empty, with sugar in the corners. Whoever it was needed something for the walk.',
  ],
  thrifty: [
    'There is a candle end by {step}, burned down well past where most people would have given up on it.',
    'Whoever it was put their lantern out before they were quite home, to save the end of it.',
  ],
};

/** A clue kind each. */
export const riddleClues: readonly RiddleClueWords[] = [
  // --- Numbers -------------------------------------------------------------------------------------
  {
    id: 'steps',
    half: 'numbers',
    about: 'distance',
    says: [
      'The surveyor has paced it out, because the surveyor paces everything out. Whoever it was came {n} steps to get here, and went {n} steps home.',
      '{N} steps there, and the same back. Somebody has worked it out in chalk on the nearest wall, which was not strictly needed.',
      'There are {n} prints going and {n} coming home. Somebody with a shorter walk would have left fewer. Somebody with a longer one would have had the sense to stay in bed.',
    ],
    aside: [
      'I heard them go by. I was counting sheep, so I counted them instead. About {n} steps, all told, one way.',
      'It is a walk of about {n} steps. I know because I count things when I cannot sleep.',
    ],
  },
  {
    id: 'hour',
    half: 'numbers',
    about: 'home',
    says: [
      'The night book: a door on {street} opened at {out}, and shut again at {home}. Nobody wrote down whose. It was cold.',
      'There is a list of doors heard after midnight. There is one on it: {street}, {out}.',
      'Somebody on {street} went out at {out} and came in at {home}. It is in the book, next to a drawing of an owl.',
    ],
    aside: [
      'There was a door on {street} at {out}. I heard it. Everybody on {street} heard it, and has agreed not to say.',
      'Look on {street}. A door there has been having a bad time of it, at {out} in the morning.',
    ],
  },
  {
    id: 'roll',
    half: 'numbers',
    about: 'work',
    says: [
      '{N} names on the roll at {work} this morning, and nobody missing. One of them was up at four as well.',
      'At {work} they count heads at eight. There were {n}, and one of them was propped up by a mug.',
      'The time sheet at {work} is in order: {n} in at eight. One of them has written the four as well, and then crossed it out.',
    ],
    aside: [
      'Ask at {work}. One of the {n} of them was asleep all morning, and it is not a job you can do asleep.',
      'I would try {work}. They were {n} at the bench this morning, and one of them was only there in the body.',
    ],
  },
  {
    id: 'unrolled',
    half: 'numbers',
    about: 'work',
    says: [
      'By the books, {n} grown people in town have no work to go to this week. Whoever it was is one of them.',
      'Nobody was late for work this morning. Whoever it was does not have any work to be late for. There are {n} like that.',
    ],
    aside: [
      'Somebody with nowhere to be in the morning. There are {n} of them, and they are not saying either.',
    ],
  },
  {
    id: 'visitors',
    half: 'numbers',
    about: 'evening',
    says: [
      '{Place}, the evening before it first happened: {n} people, and whoever it was is one of the {n}.',
      'There were {n} cups at {place} that evening, and whoever it was drank one of them.',
      '{N} people were at {place} the evening it began. One of them had somewhere else to be later on.',
    ],
    aside: [
      'They were at {place} that evening. There were {n} there, and one of them kept looking at the clock.',
      'Whoever it was had been at {place} that evening, with {n} others or so. You could tell by the singing, going home.',
    ],
  },
  {
    id: 'arrived',
    half: 'numbers',
    about: 'arrival',
    says: [
      'The register: whoever it was came to {town} in {season}, year {y}. It is written between a wagon wheel and a goose.',
      'It was somebody who came in {season} of year {y}, by the register. The register does not say why they came, only that they did, and with how much luggage.',
    ],
    aside: [
      'Somebody who came in {season} of year {y}, with a trunk. They said it was mostly socks. It was not mostly socks.',
      'It was somebody who came in {season} of year {y}. I would not swear to it. I would swear to the season.',
    ],
  },
  {
    id: 'cups',
    half: 'numbers',
    about: 'household',
    says: [
      'The register gives {n} to a house for whoever it was. That is {n} people who might have asked where they were going, and did not.',
      'They come from a house of {n}. That is in the register, which is not meant for this, but then neither is {spot}.',
      'There were {n} pairs of boots by the door they came out of, by the prints. One pair went out, and one came in.',
    ],
    aside: [
      'A house of {n}, I should think. In a bigger one somebody would have woken up. In a smaller one nobody would have been there to.',
      'They live {n} to a house, by the plates on the draining board. You can count them from the lane.',
    ],
  },
  {
    id: 'purse',
    half: 'numbers',
    about: 'savings',
    says: [
      'A coin a night comes to a good many coins. Only a house with {n} or more put by would have thought of it.',
      'Whoever it was can spare a coin a night and not miss it. By the books, that is a house with {n} coins put by, and there are not many of them.',
    ],
    aside: [
      'I would look at the houses with {n} coins put by. I am not one of them. You may look in the tin.',
    ],
  },
  {
    id: 'unlit',
    half: 'numbers',
    about: 'candles',
    says: [
      'The shop has a list of who bought candles this week. Whoever it was is not on it. They got theirs somewhere else.',
      "Houses that bought candles this week, by the shop's book: {n}. Whoever it was lives in one of the others.",
    ],
    aside: ['We buy ours. A good many do not. I expect whoever it was is one of the ones that do not.'],
  },
  // --- Sights --------------------------------------------------------------------------------------
  {
    id: 'toward',
    half: 'sights',
    about: 'direction',
    says: [
      'The prints go off {dir} from {step}, and then there is gravel, and the gravel is not saying.',
      '{Dir}. The wet grass says {dir}, all the way to where it stops being grass.',
      'Somebody went {dir} with cold feet. You can tell that they were cold by how they were put down.',
    ],
    aside: [
      'They went off {dir}. I was at the window. I was not looking. I was at the window.',
      'I heard feet going {dir}. Not fast. Whoever it was had their mind on something.',
    ],
  },
  {
    id: 'flower',
    half: 'sights',
    about: 'garden',
    says: [
      '{Flower}. They were pulled, not cut: some of them still have their roots on. They grow {where}.',
      'What they are is this: {flower}. There is a patch of them {where}, with a gap in it.',
    ],
    aside: ['They had {flower}. I know that patch. It is {where}, and there has been a hole in it all week.'],
  },
  {
    id: 'thread',
    half: 'sights',
    about: 'folk',
    says: [
      'There is a thread of {color} wool caught on {step}. Only one sort of scarf sheds like that.',
      'A thread, {color}, on {step}. It matches a scarf. It matches {n} scarves, in this town.',
      'Somebody has left a bit of themselves on {step}: a wisp of {color} wool, where they leaned.',
    ],
    aside: [
      'They had a {color} scarf. I saw it go round the corner, and then I saw that it was only a scarf, and then I saw that there was somebody in it.',
      'I would look for {color}. I saw a bit of it go by the window, at an hour when nothing goes by the window.',
    ],
  },
  {
    id: 'yawn',
    half: 'sights',
    about: 'work',
    says: [
      'Somebody at {work} has been yawning since breakfast. They have blamed the weather, the bread and, once, the moon.',
      'At {work} they had to wake somebody up to ask whether they were awake.',
      'Whoever it was sat down for a minute at {work} this morning, and it turned out to be an hour.',
    ],
    aside: [
      'Somebody at {work} has gone to sleep standing up. I have seen it. It was impressive.',
      'Look at {work}. There is a yawn going round there that has to have started somewhere.',
    ],
  },
  {
    id: 'unhurried',
    half: 'sights',
    about: 'work',
    says: [
      'The prints go home at {home}, with no hurry in them. Nobody who has to be at work at eight walks like that.',
      'Whoever it was went home and stayed there. The boots were by the door at noon, still drying. It was not a working day for them. It never is.',
    ],
    aside: ['I saw them come home at {home}, and they were not hurrying. That is somebody who sleeps in.'],
  },
  {
    id: 'window',
    half: 'sights',
    about: 'home',
    says: [
      'There was a light in one window on {street} at {out}, and then the window was dark, and then there was a door.',
      '{Street}, at {out} in the morning: every window dark but one.',
      'Somebody on {street} lit a lamp at {out}, so as not to fall over the cat. They fell over the cat.',
    ],
    aside: [
      'There was a light on {street} at {out}. I thought that it was the moon. The moon does not have curtains.',
      'There was one window lit on {street}, that night. I looked at it for a bit. It looked back.',
    ],
  },
  {
    id: 'trait',
    half: 'sights',
    about: 'trait',
    // Worded by the trait: TRAIT_TRACES.
    says: [],
    aside: [],
  },
  {
    id: 'stick',
    half: 'sights',
    about: 'age',
    says: [
      'Beside every other print there is a small round hole. A stick, and somebody leaning on it.',
      'The prints are close together, and there is a stick with them. They stopped twice on the way, to be looked at by the moon.',
    ],
    aside: ['They had a stick. I heard it: tick, tick, and then a stop, and then tick again.'],
  },
  {
    id: 'puddle',
    half: 'sights',
    about: 'age',
    says: [
      'The prints go round every puddle on the way, but the last, which somebody went into with both feet. That is not somebody old.',
      'Somebody jumped the ditch on the way home, for no reason that anybody can find, and cleared it. That is not somebody old.',
    ],
    aside: ['Young, I should say. I heard them take the steps two at a time.'],
  },
  {
    id: 'quiet',
    half: 'sights',
    about: 'household',
    says: [
      'When they got in, nobody called out to ask who it was. There was nobody to call.',
      'There was one light in the house when they went out, and one when they came in, and it was the same one. Nobody else was up. Nobody else was there.',
    ],
    aside: ['When the door went, nobody inside it said a word. Whoever it was lives on their own.'],
  },
  {
    id: 'called',
    half: 'sights',
    about: 'household',
    says: [
      'When they got in, somebody called down to ask who it was. It was them.',
      'Somebody in the house said "Is that you?" when they came in. It was. It is a question that has never yet been answered no.',
    ],
    aside: [
      'They were not alone in the house. I heard two voices, after. One of them said "Your feet are freezing."',
    ],
  },
  {
    id: 'toy',
    half: 'sights',
    about: 'children',
    says: [
      "There is a wooden duck by {step}, with a chewed beak. It fell out of somebody's pocket. Somebody small will be wanting it.",
      'Somebody has left a very small mitten on {step}. It would not fit anybody who did this. It would fit somebody who lives with them.',
    ],
    aside: [
      'They had something in their pocket that rattled. I would say a wooden animal. They have children.',
    ],
  },
];

export const riddleClueById: ReadonlyMap<string, RiddleClueWords> = new Map(
  riddleClues.map((c) => [c.id, c]),
);
