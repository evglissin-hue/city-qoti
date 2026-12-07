// P7J: the County Show (docs/build/cycle-p7j-county-show.md). Every summer, on day 4, a judge from the
// County walks the village from five in the afternoon, and at nine the results come in: rosettes in
// eight classes, four for the Ledger, three for the Hearth and Best Village in the County for the two
// of you. A class is measured by the sim's countOf; one marked `growth` is judged on what the village
// did since its last show, not on what has piled up. The thresholds are the bar at each rank, and the
// sim raises them with the valley's own last show (`showBar`).
import type { ChronicleTemplate, DecorDef, ShowDef } from './types';

export const countyShow: ShowDef = {
  id: 'county-show',
  name: 'The County Show',
  season: 1,
  day: 4,
  hours: { arrive: 16, walk: 17, results: 21 },
  classes: [
    {
      id: 'harvest',
      name: 'Best Harvest',
      lane: 'ledger',
      measure: { what: 'foodProduced', ref: 'raw' },
      growth: true,
      thresholds: [
        ['hamlet', [100, 180, 260, 340]],
        ['village', [1000, 1800, 2600, 3400]],
        ['town', [2500, 3600, 4800, 6000]],
        ['marketTown', [4000, 5500, 7000, 9000]],
      ],
    },
    {
      id: 'bake',
      name: 'The Finest Bake',
      lane: 'ledger',
      measure: { what: 'foodProduced', ref: 'made' },
      growth: true,
      thresholds: [
        ['hamlet', [5, 15, 30, 50]],
        ['village', [40, 90, 160, 260]],
        ['town', [150, 280, 450, 650]],
        ['marketTown', [400, 650, 900, 1200]],
      ],
    },
    {
      id: 'stall',
      name: 'Best-Stocked Stall',
      lane: 'ledger',
      measure: { what: 'goodsAtMarket' },
      thresholds: [
        ['hamlet', [4, 6, 8, 10]],
        ['village', [9, 11, 13, 15]],
        ['town', [12, 14, 17, 20]],
      ],
    },
    {
      id: 'trades',
      name: 'The Busiest Trades',
      lane: 'ledger',
      measure: { what: 'businesses' },
      thresholds: [
        ['hamlet', [3, 5, 7, 9]],
        ['village', [8, 12, 16, 20]],
        ['town', [16, 22, 28, 36]],
        ['marketTown', [24, 32, 40, 50]],
      ],
    },
    {
      id: 'gardens',
      name: 'Best-Kept Gardens',
      lane: 'hearth',
      measure: { what: 'decor', ref: 'flower' },
      growth: true,
      thresholds: [
        ['hamlet', [6, 12, 18, 26]],
        ['village', [25, 60, 110, 180]],
        ['town', [60, 120, 180, 260]],
      ],
    },
    {
      id: 'evenings',
      name: 'The Friendliest Evenings',
      lane: 'hearth',
      measure: { what: 'eveningsHalfOut' },
      growth: true,
      thresholds: [
        ['hamlet', [3, 5, 7, 9]],
        ['village', [8, 12, 16, 20]],
        ['town', [10, 14, 17, 21]],
      ],
    },
    {
      id: 'naturalist',
      name: "The Naturalist's Prize",
      lane: 'hearth',
      measure: { what: 'fieldGuide' },
      growth: true,
      thresholds: [
        ['hamlet', [1, 3, 5, 8]],
        ['village', [5, 10, 15, 20]],
        ['town', [5, 10, 15, 20]],
      ],
    },
    {
      id: 'village',
      name: 'Best Village in the County',
      lane: 'shared',
      measure: { what: 'showPoints' },
      thresholds: [
        ['hamlet', [6, 10, 14, 18]],
        ['village', [8, 12, 16, 20]],
        ['town', [10, 14, 18, 22]],
      ],
    },
  ],
  prizes: ['county-cup', 'prize-marrow'],
};

/**
 * How the valley's own last show raises the bar, percent of the class's value last year, by rosette
 * [highly commended, third, second, first]: a class judged at `v` last year needs at least
 * v * pct / 100 (rounded down) for each rosette this year, or the rank's threshold if that is higher.
 * A class that took first last year needs `showDefend` percent for first again: a champion has to do
 * better than the year it won, and a class that slips back may take first again by matching it.
 */
export const showBar: readonly [number, number, number, number] = [50, 70, 90, 100];
export const showDefend = 110;

// --- The Chronicle ----------------------------------------------------------------------------

/** A show with at least one rosette and no Best Village first. {show}, {rosettes}, {firsts}, {town}. */
export const showChronicle: ChronicleTemplate = {
  kind: 'show',
  text: [
    'The judge from {show} walked {town} with a clipboard and a face like a closed gate, and left us {rosettes} and {firsts}. They hang on the town hall, slightly crooked, which is how we like them.',
    'The judge came and went: {rosettes} from {show}, {firsts}, and one long look at the compost heap that nobody has explained.',
    '{rosettes} at {show}, {firsts}. The judge said very little and wrote a great deal, which the town has decided is a compliment.',
  ],
  notable: true,
};

/** Best Village's first. {show}, {rosettes}, {firsts}, {prize}, {town}. */
export const showBest: ChronicleTemplate = {
  kind: 'show-best',
  text: [
    '{town} is Best Village in the County. {show} left {rosettes} on the town hall and a {prize} for the green, and the judge was seen smiling, briefly, near the jam.',
    'Best Village in the County: {town}, says {show}, with {rosettes} and {firsts} to prove it. The {prize} arrives with the County cart, and somebody has already polished it.',
    'The judge from {show} read the results twice, as if hoping they would change, and then named {town} Best Village. {rosettes}, {firsts}, and a {prize} on its way.',
  ],
  notable: true,
};

/** No rosettes at all. {show}, {town}. */
export const showNone: ChronicleTemplate = {
  kind: 'show-none',
  text: [
    'The judge from {show} came to {town} and went away again with the rosettes still in the box. They were polite about the turnips. Next summer, then.',
    'Not a rosette for {town} at {show} this year. The judge wrote "promising" twice and underlined it once, which we are choosing to read as encouragement.',
    'At {show} the judge looked at everything in {town}, kindly and at length, and kept every rosette. The goat ate the program. It has been a long day for all of us.',
  ],
};

// --- The prizes -------------------------------------------------------------------------------

/** Best Village's first prize, the odd years: a silver cup on a stone plinth. */
export const countyCup: DecorDef = {
  id: 'county-cup',
  name: 'County cup',
  lane: 'shared',
  radius: 72,
  blocksWalking: true,
  tags: ['landmark', 'stone', 'prize'],
  art: { kit: 'county-cup' },
  charm: [
    { category: 'view', value: 5, radius: 3 },
    { category: 'comfort', value: 2, radius: 2 },
  ],
  locked: true,
  earn: 'Win Best Village at the County Show. People volunteer to polish it.',
  cost: { coins: 20, goods: [['stone', 4]] },
};

/** Best Village's first prize, the even years: a marrow carved in stone, life size, which is to say enormous. */
export const prizeMarrow: DecorDef = {
  id: 'prize-marrow',
  name: 'Prize marrow',
  lane: 'shared',
  radius: 80,
  blocksWalking: true,
  tags: ['landmark', 'stone', 'prize', 'harvest'],
  art: { kit: 'prize-marrow' },
  charm: [
    { category: 'view', value: 5, radius: 3 },
    { category: 'nature', value: 2, radius: 2 },
  ],
  locked: true,
  earn: 'Win Best Village in the County twice. The County sends it in stone, so it keeps.',
  cost: { coins: 20, goods: [['stone', 6]] },
};

// --- The judge's notes and the County's words -------------------------------------------------

/**
 * The judge's note on each class, by how it went: `top` for a first or second, `mid` for a third or
 * highly commended, `none` for no rosette. The results card picks one by a hash of the year and the
 * class, so both seats read the same. {town}.
 */
export const showNotes: readonly {
  cls: string;
  top: readonly string[];
  mid: readonly string[];
  none: readonly string[];
}[] = [
  {
    cls: 'harvest',
    top: [
      'The marrows were enormous. One may have been a canoe.',
      'Barns full to the rafters. I had to step back to see the top of the turnip pile.',
    ],
    mid: [
      'A respectable harvest. The beans were keen; the cabbages were less sure.',
      'Good, honest rows. Nothing that will frighten a neighbor, yet.',
    ],
    none: [
      'The fields are trying. So, to be fair, is the soil.',
      'I counted the potatoes. It did not take long.',
    ],
  },
  {
    cls: 'bake',
    top: [
      'I was offered a slice of pie and then, without asking, a second. Noted.',
      'The crust alone would win in most valleys. Here it merely leads.',
    ],
    mid: [
      'A promising kitchen. The jam was a touch runny, the baker a touch defensive.',
      'Butter: excellent. The rest: earnest.',
    ],
    none: [
      'Nobody baked. I brought a sandwich, as advised by a colleague.',
      'The oven is there. It is waiting for someone to believe in it.',
    ],
  },
  {
    cls: 'stall',
    top: [
      'The stalls had everything, including a few things I could not name and bought anyway.',
      'A shelf for every taste. My bag was heavier going home than coming.',
    ],
    mid: [
      'A tidy market. I would come back for the cider, though perhaps not the soap.',
      'Fair choice on the shelves. The stallholder talked up the rest beautifully.',
    ],
    none: [
      'The market had two things and one of them was a cat.',
      'Bare shelves, good intentions. The intentions were not for sale.',
    ],
  },
  {
    cls: 'trades',
    top: [
      'Hammering from every door. I could not hear myself think, and I did not miss it.',
      'Busy hands everywhere. One shopkeeper sold me a chair while I was sitting on it.',
    ],
    mid: [
      'A working town. The smithy was cheerful; the weaver was cheerful at a lower volume.',
      'Trades enough to keep the lane lively. Room for a few more.',
    ],
    none: [
      'Quiet workshops. The carpenter is, I am told, thinking about it.',
      'I asked for a cobbler and was shown a very sympathetic neighbor.',
    ],
  },
  {
    cls: 'gardens',
    top: [
      'Flowers on every sill. I sneezed with approval.',
      'The gardens were beyond reproach, and I have reproached a great many gardens.',
    ],
    mid: [
      'Some lovely beds. One planter was mostly hope, but it was well-meant hope.',
      'Pretty in patches. The patches are winning.',
    ],
    none: ['The gardens have potential, much of it underground.', 'One brave geranium. I gave it a nod.'],
  },
  {
    cls: 'evenings',
    top: [
      'Everyone out after supper, and three people invited me home. I declined two.',
      'The friendliest evenings in the County. I was given directions I did not ask for, twice, warmly.',
    ],
    mid: [
      'Good company on the benches. A few lamps were lit for nobody, which is optimism.',
      'Folk say hello here. Some say it twice, to be sure.',
    ],
    none: [
      'The evenings are quiet. A dog said good night; I appreciated it.',
      'Lovely lanes, nobody in them. Perhaps they were all at home judging me.',
    ],
  },
  {
    cls: 'naturalist',
    top: [
      'A kingfisher, a stoat and a very opinionated heron. The notebook was full by six.',
      'More creatures than I could draw. I have recommended a larger notebook.',
    ],
    mid: [
      'A pleasing number of birds. One wren followed me for a while, critically.',
      'Some fine finds this year. The hedgehogs are holding out on us.',
    ],
    none: [
      'I saw a pigeon. It saw me. Neither of us made a note.',
      'The wildlife is shy this year. So, I suspect, is the naturalist.',
    ],
  },
  {
    cls: 'village',
    top: [
      'A credit to the County. I have run out of underlining.',
      'Best in the County, and they know it, and they are being very gracious about it.',
    ],
    mid: [
      'A village going places, mostly to its own market, which is the right direction.',
      'Commendable all round. Next year, a little more of everything and a little less of the goose.',
    ],
    none: [
      'A village in the making. I have left encouraging remarks and a pencil.',
      'Not this year. The welcome was first-rate, and there is no class for that yet.',
    ],
  },
];

/** The rest of the show's words: the summer card's line, the card's heading lines and the County's letter. */
export const showWords = {
  /** The summer card: {day} the show's day of the season. */
  card: 'The County Show comes on day {day}. A judge arrives at four with a clipboard and opinions, and the results are read at nine.',
  /** The card in a storm: the walk goes under cover. */
  storm: 'The weather sent the judge indoors, where the town had very cleverly put everything worth seeing.',
  /** The County's letter under the results, by how the year went: best (Best Village first), some, none. */
  letter: {
    best: [
      'The County is pleased to name {town} Best Village in the County, and sends the enclosed {prize} with its compliments. Please do not use it as a planter.',
      "With the County's congratulations: {town} is Best Village this year. A {prize} follows by cart. The carter has been told to be careful, and has been told twice.",
    ],
    some: [
      "The County notes {town}'s {rosettes} with approval and encloses the judge's remarks, lightly edited for tact.",
      'The County thanks {town} for its hospitality and its {rosettes}. The judge reports the tea was hot and the chairs were mostly level.',
    ],
    none: [
      'The County thanks {town} for having its judge, and looks forward, sincerely, to next summer.',
      'No rosettes for {town} this year, but the judge has asked to come back, which they never do.',
    ],
  },
  signature: 'Hester Plumtree, for the County Show',
} as const;
