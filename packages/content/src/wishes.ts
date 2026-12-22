import type { WishTemplate } from './types';

// The twelve I1 wishes (docs/spec/12-hearth.md). Targets are checked hourly by the Condition DSL
// evaluator (packages/sim/src/conditions); a template is only offered while its target is unmet.
//
// Placeholders: {name} (given name), {family}, {place} (their home, "cottage"), {work} (their
// workplace, "bakery"), {species} (their folk, "Riverfolk": write "one of the {species}" or
// "{species} like"). Thank-you letters are signed by the sim, so they end without a
// name. Digest phrases finish the Chronicle's weekly sentence "this week ... came true: ...".
//
// The repertoire, about three times the thirteen, and the seasons in data. A template with
// `seasons` is heard only then, and a wish of it still open when its last season ends leaves with
// it; `gone` holds the kind word the weekly digest says for it. Every template rests town-wide once it is
// granted, let go or gone (`rest` days, default one season).

const HAS_HOME = { not: { resident: { noHome: true } } } as const;
const HAS_JOB = { resident: { hasJob: true } } as const;
/** A market stall or square within a walk of home, for wishes about what the stalls carry. */
const MARKET_NEAR = { near: { buildingTag: 'market', of: 'home', within: 40 } } as const;

/** How far a household will walk to a Village building it wished for (the tavern, the bath house). */
const VILLAGE_WALK = 16;

/**
 * The staples (a seat, a tree, flowers, a plot, water) rest half a season: a young Hamlet has little
 * else to ask for, and the oak Village run lost a third of its growth when they rested a whole one.
 */
const STAPLE_REST = 3;

const SPRING = 0;
const SUMMER = 1;
const AUTUMN = 2;
const WINTER = 3;

export const aBirdTable: WishTemplate = {
  id: 'a-bird-table',
  name: 'A Bird Table',
  lane: 'hearth',
  text: [
    '{name} has noticed the sparrows looking thin. A bird table near the {place}, for the lean months.',
    '{name} has been putting crumbs on the windowsill, and the windowsill is losing. A bird table, please.',
    'The robin has taken to staring in at {name} during breakfast. A bird table would settle the matter.',
  ],
  when: HAS_HOME,
  target: { near: { tag: 'birds', of: 'home', within: 3 } },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'The bird table opened at dawn and was fully booked by half past. Thank you.',
    'A robin, two sparrows and something round I cannot name. Breakfast has never been so well attended.',
    'The birds send their thanks. They sent them loudly, and at five in the morning, but they sent them.',
  ],
  digest: [
    'a bird table for {name}',
    "crumbs for {name}'s sparrows",
    'a winter table for the birds by the {family} door',
  ],
  weight: 3,
  seasons: [WINTER],
  gone: ['the sparrows saw themselves through to spring', 'the bird table wish flew off with the frost'],
};

export const aDovecote: WishTemplate = {
  id: 'a-dovecote',
  name: 'A Dovecote',
  lane: 'hearth',
  text: [
    '{name} thinks a village this size ought to have doves. A dovecote within sight of the {place}, please.',
    '{name} has seen doves on the roofs with nowhere proper to go home to. A dovecote would be only polite.',
    '{name} would like a dovecote nearby. Something white should circle the rooftops at teatime.',
  ],
  when: HAS_HOME,
  target: { near: { tag: 'dovecote', of: 'home', within: 8 } },
  reward: { mood: 18, bond: 1 },
  thanks: [
    'The doves moved in before the paint was dry. They have opinions about the neighborhood, all favorable.',
    'There is cooing at dawn now. I thought I would mind. I do not mind at all.',
    'Thank you for the dovecote. Teatime has a flypast.',
  ],
  digest: ['a dovecote near {name}', 'doves over the {family} roof', "{name}'s dovecote"],
  weight: 2,
};

export const aGardenPlot: WishTemplate = {
  id: 'a-garden-plot',
  name: 'A Garden Plot',
  lane: 'hearth',
  text: [
    '{name} would like a garden plot near the {place}. Something to fuss over that fusses back.',
    '{name} has been reading seed catalogues again. A garden plot within a short stroll would do.',
    '{name} has strong opinions about carrots and nowhere to put them. A plot near home, please.',
    '{name} keeps a trowel by the door, just in case. A garden plot would give it a purpose.',
  ],
  when: HAS_HOME,
  target: {
    any: [
      { near: { building: 'garden-bed', of: 'home', within: 3 } },
      { near: { tag: 'herb', of: 'home', within: 3 } },
    ],
  },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'The first radish was small, crooked and perfect. I have saved you the second one.',
    'I have been out in the garden since dawn and I have never been happier to have mud on my sleeves.',
    'Thank you for the plot. The slugs also send their thanks, though I did not ask them to.',
  ],
  digest: ['a garden plot for {name}', 'somewhere for {name} to grow things', "{name}'s garden plot"],
  weight: 3,
  rest: STAPLE_REST,
};

export const aHedge: WishTemplate = {
  id: 'a-hedge',
  name: 'A Bit of Hedge',
  lane: 'hearth',
  text: [
    '{name} likes the neighbors very much and would like to see slightly less of them. A bit of hedge by the {place}.',
    '{name} hangs out the washing in full view of the lane and has feelings about it. A hedge or two, please.',
    '{name} would like some hedge by the door. A home wants an edge, and a wren wants somewhere to shout from.',
  ],
  when: HAS_HOME,
  target: { near: { tag: 'hedge', of: 'home', within: 2, atLeast: 2 } },
  reward: { mood: 12, bond: 1 },
  thanks: [
    'The hedge is in. I waved at the neighbors over it, which is the proper way.',
    'My washing and I thank you for the privacy.',
    'A wren has taken the hedge and is very loud about it. Exactly as hoped.',
  ],
  digest: ['a bit of hedge for {name}', 'a hedge by the {family} door', "somewhere for {name}'s wren"],
  weight: 2,
};

export const aHotBath: WishTemplate = {
  id: 'a-hot-bath',
  name: 'A Hot Bath',
  lane: 'ledger',
  text: [
    '{name} has not been properly warm since the leaves fell. A bath house within a walk of the {place}, please.',
    '{name} washes in a basin by the fire, one quarter at a time. A bath house nearby would be civilization.',
    '{name} would like somewhere to sit in hot water up to the chin and say nothing. A bath house, in short.',
  ],
  when: HAS_HOME,
  target: { near: { building: 'bath-house', of: 'home', within: VILLAGE_WALK } },
  // A building takes a while to raise: longer than a bench.
  expiryDays: 9,
  reward: { mood: 18, bond: 1 },
  thanks: [
    'I went in at four and came out at six, pink and at peace with everyone.',
    'Hot water up to the chin. I said nothing for an hour. Thank you.',
    'The bath house is a marvel. I can feel all of my toes, and I have counted them to be sure.',
  ],
  digest: ['a bath house within a walk of {name}', 'a hot bath for {name}', 'warm toes for the {family}s'],
  weight: 2,
  seasons: [AUTUMN, WINTER],
  gone: ['the wish for a hot bath cooled as the days warmed'],
};

export const aLampAtTheWell: WishTemplate = {
  id: 'a-lamp-at-the-well',
  name: 'A Lamp at the Well',
  lane: 'hearth',
  text: [
    '{name} fetches water after dark these days and has twice said good evening to the bucket. A lamp at the well, please.',
    'The evenings have drawn in. The well has not moved, but {name} cannot prove it. A light there would help.',
    '{name} would like a lantern by the well. Drawing water by guesswork is hard on the shins.',
  ],
  when: { all: [HAS_HOME, { near: { buildingTag: 'well', of: 'home', within: 12 } }] },
  target: {
    near: {
      buildingTag: 'well',
      of: 'home',
      within: 12,
      also: { target: { tag: 'light' }, within: 2 },
    },
  },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'I can see the well, the bucket and my own feet. An embarrassment of riches.',
    'The lamp at the well is lit, and the evening queue has turned into a small party.',
    'Thank you for the light. I have stopped apologizing to the bucket.',
  ],
  digest: [
    'a lamp at the well for {name}',
    'light at the well for the dark evenings',
    "{name}'s lantern by the well",
  ],
  weight: 2,
  seasons: [AUTUMN, WINTER],
  gone: ['the wish for a lamp at the well left as the evenings grew light'],
};

export const aLibraryNearHome: WishTemplate = {
  id: 'a-library-near-home',
  name: 'A Library Near Home',
  lane: 'hearth',
  text: [
    '{name} has read everything in the house twice, the almanac included. A library within walking distance would be a mercy.',
    '{name} would like a library near home: a quiet room, a great many books and nobody asking what the weather is doing.',
    '{name} has begun lending out the same three books and asking for them back. A library nearby would save several friendships.',
  ],
  // Voiced only where one can be built: the library opens at Town rank.
  when: {
    all: [HAS_HOME, { resident: { traits: ['bookish'] } }, { count: { what: 'rank', atLeast: 2 } }],
  },
  target: { near: { buildingTag: 'library', of: 'home', within: 14 } },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'I have a library card. I have looked at it more often than is strictly dignified. Thank you.',
    'A library, and within a short walk. I went in for one book and came out in the evening.',
    'Thank you for the library. It is quiet in the way I have always wanted a room to be quiet.',
  ],
  digest: ['a library within a walk of {name}', 'books for {name}', "{name}'s library"],
  weight: 2,
};

export const aProperPath: WishTemplate = {
  id: 'a-proper-path',
  name: 'A Proper Path',
  lane: 'ledger',
  text: [
    '{name} would like to walk to work without wading through the meadow. A proper path, please.',
    '{name} has ruined a second pair of boots on the way to the {work}. A path all the way would help.',
    '{name} arrives at work with half the meadow on their trousers. A path from door to door would fix it.',
  ],
  when: { all: [HAS_HOME, HAS_JOB] },
  target: { code: 'pathRoute' },
  reward: { mood: 18, bond: 1 },
  thanks: [
    'Dry feet all the way to work. A small miracle, and you made it.',
    'I walked to work this morning without once checking my boots. Thank you for the path.',
    'The path is lovely. I have started leaving five minutes later, just to enjoy it.',
  ],
  digest: ['a path to work for {name}', 'dry boots for {name}', "{name}'s path to the door"],
  weight: 3,
};

export const aRainBarrel: WishTemplate = {
  id: 'a-rain-barrel',
  name: 'A Rain Barrel',
  lane: 'hearth',
  text: [
    'It has rained on {name} all week and none of it has been kept. A rain barrel by the {place}, please.',
    '{name} dislikes waste, and the gutter has been pouring good water into the lane. A barrel would catch it.',
    '{name} would like a rain barrel by the door. The weather may as well make itself useful.',
  ],
  when: HAS_HOME,
  target: { near: { tag: 'rain', of: 'home', within: 2 } },
  reward: { mood: 12, bond: 1 },
  thanks: [
    'The barrel filled overnight. I have never been so pleased by bad weather.',
    'I watered the pots from the barrel and felt extremely clever. Thank you.',
    'Rain on the roof sounds different now that I am keeping it.',
  ],
  digest: ['a rain barrel for {name}', 'a barrel by the {family} door', 'the rain put to work for {name}'],
  weight: 2,
  seasons: [SPRING, AUTUMN],
  gone: ['the rain barrel wish dried up with the weather'],
};

export const aSeatAtTheTavern: WishTemplate = {
  id: 'a-seat-at-the-tavern',
  name: 'A Seat Outside the Tavern',
  lane: 'hearth',
  text: [
    'The tavern is warm inside, which in this weather is the trouble. {name} would like a seat by its door.',
    '{name} likes a summer evening, a cool mug and the swifts overhead. The tavern has no seat outside.',
    '{name} has been standing outside the tavern with a mug, like a signpost. Somewhere to sit there, please.',
  ],
  when: { all: [HAS_HOME, { near: { building: 'tavern', of: 'home', within: 24 } }] },
  target: {
    near: { building: 'tavern', of: 'home', within: 24, also: { target: { tag: 'seat' }, within: 2 } },
  },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'I sat outside the tavern until the stars came out. Nobody hurried me. Thank you.',
    'A seat by the tavern door. I have met more neighbors in one evening than in a year.',
    'The swifts, the mug and the seat. I want for nothing until autumn.',
  ],
  digest: [
    'a seat outside the tavern for {name}',
    'summer evenings at the tavern door',
    "{name}'s seat by the tavern",
  ],
  weight: 2,
  seasons: [SUMMER],
  gone: ['the wish for a seat outside the tavern went in when the evenings did'],
};

/**
 * Home lies inside a well's radius, but that well already serves all it can (30 a
 * well, fewer in a heat wave), so what the household needs is a second well, not a closer one.
 */
export const aSecondWell: WishTemplate = {
  id: 'a-second-well',
  name: 'A Second Well',
  lane: 'hearth',
  text: [
    'The queue at the well has started its own gossip column. {name} would like a second well nearby.',
    '{name} reached the well this morning to find it spoken for many times over. Another near the {place}, please.',
    '{name} has nothing against the old well. It is simply full. A second one close by would keep the peace.',
  ],
  when: { all: [HAS_HOME, { code: 'wellInReach' }] },
  target: { code: 'waterServed' },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'No queue this morning. I did not know what to do with the spare ten minutes, so I had a second cup.',
    'The new well is lovely, and the old one seems relieved.',
    'Water without the waiting. The gossip has moved to the bakery, where it belongs.',
  ],
  digest: ['a second well for {name}', 'a shorter queue for water', 'a well with room for the {family}s'],
  weight: 2,
  rest: STAPLE_REST,
};

export const aSwing: WishTemplate = {
  id: 'a-swing',
  name: 'A Swing',
  lane: 'hearth',
  text: [
    '{name} thinks the long evenings want a swing. Somewhere near the {place}, for anyone under ninety.',
    '{name} has been eyeing a sturdy branch and a length of rope. A proper swing nearby would be safer.',
    '{name} holds that a village is not finished until something in it goes back and forth. A swing, please.',
  ],
  when: HAS_HOME,
  target: { near: { tag: 'play', of: 'home', within: 5 } },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'I had one go on the swing to test it. Then eleven more, to be thorough.',
    'The swing is up and there is already a queue. I am in it.',
    'Thank you for the swing. I had forgotten my feet could leave the ground on purpose.',
  ],
  digest: ['a swing near {name}', 'a swing for the long evenings', "{name}'s swing"],
  weight: 2,
  seasons: [SPRING, SUMMER],
  gone: ['the swing wish went in with the long evenings'],
};

export const aWellCloser: WishTemplate = {
  id: 'a-well-closer',
  name: 'A Well Closer',
  lane: 'hearth',
  text: [
    '{name} is tired of carrying water halfway across town. A well closer to home?',
    "{name}'s arms are now noticeably longer. A nearby well would let them shrink back.",
    '{name} has done the sums: four buckets a day, and far too many steps each. A well nearby, please.',
  ],
  // Asked for a well while home sat inside one's radius. Now offered only where no
  // well's radius reaches home, and granted once a well serves them (aSecondWell covers a full one).
  when: { all: [HAS_HOME, { not: { code: 'wellInReach' } }] },
  target: { code: 'waterServed' },
  reward: { mood: 18, bond: 1 },
  thanks: [
    'Water at the doorstep. I will never take it for granted. Probably.',
    'I filled the kettle three times today for no reason at all. Thank you for the well.',
    'My arms have forgiven you for everything. The new well is perfect.',
  ],
  digest: ['a well near {name}', 'a well by the {family} door', 'water closer to home for {name}'],
  weight: 3,
  rest: STAPLE_REST,
};

export const aWinterFire: WishTemplate = {
  id: 'a-winter-fire',
  name: 'A Winter Fire',
  lane: 'hearth',
  text: [
    '{name} would like a fire on the corner these cold evenings. Somewhere to stop, warm both hands and hear the news.',
    'The walk home is long and the wind knows it. {name} would like a brazier lit near the {place}.',
    '{name} says winter is bearable with a fire in sight of the door. There is none in sight of this one.',
  ],
  when: HAS_HOME,
  target: { near: { tag: 'fire', of: 'home', within: 6 } },
  reward: { mood: 18, bond: 1 },
  thanks: [
    'I warmed my hands at the brazier and stayed for the gossip. Both were excellent.',
    'There is a fire on the corner and half the lane around it. Winter has improved.',
    'Thank you for the fire. I walk home toward it now, which is a different thing entirely.',
  ],
  digest: ['a winter fire near {name}', 'a brazier on the corner for {name}', 'warm hands for the {family}s'],
  weight: 3,
  seasons: [WINTER],
  gone: ['the wish for a winter fire burned down with the season'],
};

export const aWoodpile: WishTemplate = {
  id: 'a-woodpile',
  name: 'A Full Woodpile',
  lane: 'ledger',
  text: [
    '{name} has looked at the woodpile, then at the sky, then at the woodpile again. Firewood put by at the {place}, please.',
    '{name} likes to face winter with wood stacked to the windowsill. The stack at the {place} is nowhere near.',
    "{name} would like the household's firewood in before the frost has the same idea as everybody else.",
  ],
  // Asked while the town's own pile is low; households put firewood by each autumn morning once
  // there is some to take (systems/warmth), so this is a wish for the forester's lodge to get chopping.
  when: { all: [HAS_HOME, { not: { stock: { good: 'firewood', atLeast: 12 } } }] },
  target: { code: 'pantryHolds', ref: 'firewood', params: [['atLeast', 4]] },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'The woodpile is up to the windowsill. Let it snow.',
    'I carried in an armful and stacked it twice, for the pleasure of it.',
    'The wood is in. I have stopped counting logs in my sleep.',
  ],
  digest: ['firewood put by for {name}', 'a full woodpile for {name}', 'logs for the {family} hearth'],
  weight: 2,
  seasons: [AUTUMN],
  gone: ['the woodpile wish was put by until next autumn'],
};

export const applesByTheDoor: WishTemplate = {
  id: 'apples-by-the-door',
  name: 'Apples by the Door',
  lane: 'hearth',
  text: [
    '{name} believes autumn is not autumn without windfalls. An apple tree near the {place}, please.',
    "{name} would like a fruit tree by the door, for apples within arm's reach and wasps within reason.",
    '{name} has a pie in mind and no tree to start it. Something that fruits, near home.',
  ],
  when: HAS_HOME,
  target: { near: { tag: 'fruit', of: 'home', within: 4 } },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'One apple so far. I have polished it and put it on the mantel.',
    'The tree is in. I have explained to it what is expected by next autumn.',
    'A fruit tree of my own. The blackbirds and I are negotiating shares.',
  ],
  digest: ['an apple tree by the {family} door', 'windfalls for {name}', "{name}'s fruit tree"],
  weight: 3,
  seasons: [AUTUMN],
  gone: ['the apple wish dropped with the last leaves'],
};

export const bakeryNearby: WishTemplate = {
  id: 'bakery-nearby',
  name: 'Bakery Nearby',
  lane: 'ledger',
  text: [
    '{name} dreams of warm bread within walking distance. Ideally within sniffing distance.',
    '{name} would like a bakery nearby. They promise to visit it far too often.',
    '{name} has started describing loaves in their sleep. A bakery near the {place} would help everyone.',
  ],
  when: {
    all: [
      HAS_HOME,
      {
        any: [
          { resident: { traits: ['sweet-tooth', 'homebody'] } },
          { resident: { species: ['mouse', 'badger'] } },
        ],
      },
      // Voiced only where a baker could open: Workshops land within 12 tiles of home,
      // inside a standing windmill's reach (the achievable check).
      { code: 'tradeCouldOpen', ref: 'baker', params: [['within', 12]] },
    ],
  },
  // A baker's business counts by its trade (docs/spec/12-hearth.md, Wishes, the R1 note).
  target: { near: { buildingTag: 'baker', of: 'home', within: 12 } },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'The smell alone has improved my mornings. The bread does the rest.',
    'I can see the bakery chimney from my window. I check on it often. Thank you.',
    'Warm bread before breakfast is now a thing that happens to me. I am a reformed character.',
  ],
  digest: ['a bakery within sniffing distance of {name}', 'warm bread for {name}', "{name}'s nearby bakery"],
  weight: 2,
};

export const beesForTheGarden: WishTemplate = {
  id: 'bees-for-the-garden',
  name: 'Bees for the Garden',
  lane: 'hearth',
  text: [
    "The beans are in flower and nobody has come to see them. {name} would like an apiary within a bee's errand of home.",
    '{name} finds the garden too quiet this year. A few hives nearby would put the hum back.',
    '{name} has planted for the bees and would now like the bees. An apiary not too far off, please.',
  ],
  when: HAS_HOME,
  target: { near: { building: 'apiary', of: 'home', within: VILLAGE_WALK } },
  // A building takes a while to raise: longer than a bench.
  expiryDays: 9,
  reward: { mood: 18, bond: 1 },
  thanks: [
    'The bees found my beans within the hour. We are all very busy now.',
    'The garden hums. I had not known what was missing until it came back.',
    'Thank you for the hives. A bee sat on my sleeve this morning, and I took it as a visit.',
  ],
  digest: ["bees for {name}'s garden", 'an apiary near the {family}s', "the hum back in {name}'s garden"],
  weight: 2,
  seasons: [SPRING, SUMMER],
  gone: ['the wish for bees went quiet with the garden'],
};

export const blossomByTheDoor: WishTemplate = {
  id: 'blossom-by-the-door',
  name: 'Blossom by the Door',
  lane: 'hearth',
  text: [
    '{name} hears the cherry is out everywhere but here. A blossom tree near the {place}, please.',
    '{name} would like something in blossom within sight of the door. Spring is only a rumor otherwise.',
    '{name} has opinions about spring, and most of them involve petals. A cherry tree nearby would do it.',
  ],
  when: HAS_HOME,
  target: { near: { tag: 'blossom', of: 'home', within: 4 } },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'Petals on the doorstep this morning. I have not swept them and I do not intend to.',
    'The tree is in flower and I have been standing under it like a fool. Thank you.',
    'Blossom outside, and a bee already making inquiries. Spring has been confirmed.',
  ],
  digest: [
    'blossom by the {family} door',
    'a cherry tree in flower for {name}',
    "petals on {name}'s doorstep",
  ],
  weight: 3,
  seasons: [SPRING],
  gone: ['the blossom wish fell with the petals'],
};

export const candlesForTheDark: WishTemplate = {
  id: 'candles-for-the-dark',
  name: 'Candles for the Dark',
  lane: 'ledger',
  text: [
    '{name} is down to the last stub and reading faster to make up for it. Candles at the market, please.',
    'It is dark by supper, and {name} has been eating by smell. Some candles on a stall within reach.',
    '{name} would like candles at the market. The evenings are long and the furniture has corners.',
  ],
  when: { all: [HAS_HOME, MARKET_NEAR] },
  target: { code: 'shelfInReach', ref: 'candles' },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'Candles on the table, and I can see my supper. It is stew. I had guessed.',
    'I read two chapters after dark and barked my shin on nothing. Thank you.',
    'The window is lit of an evening now. People wave. I wave back, since they can see me.',
  ],
  digest: [
    'candles at the market for {name}',
    "light for {name}'s evenings",
    'candles on a stall near the {family}s',
  ],
  weight: 2,
  seasons: [AUTUMN, WINTER],
  gone: ['the candle wish went out as the days grew long'],
};

export const cheeseOnTheStall: WishTemplate = {
  id: 'cheese-on-the-stall',
  name: 'Cheese on the Stall',
  lane: 'ledger',
  text: [
    '{name} holds that a supper without cheese is a snack. The market has none within reach.',
    '{name} can describe six cheeses from memory and would like to meet one. Cheese at the market, please.',
    '{name} has bread, an appetite and a strong sense that something is missing. It is cheese.',
  ],
  when: { all: [HAS_HOME, MARKET_NEAR] },
  target: { code: 'shelfInReach', ref: 'cheese' },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'Cheese at the stall. I bought a sensible amount, and then the rest of it.',
    'Supper was bread and cheese, and I would not have swapped it for a banquet.',
    'Thank you for the cheese. I have cut it very thin so that it lasts until Thursday.',
  ],
  digest: [
    'cheese at the market for {name}',
    "{name}'s bread and cheese",
    'a proper supper for the {family}s',
  ],
  weight: 2,
};

export const ciderForTheEvenings: WishTemplate = {
  id: 'cider-for-the-evenings',
  name: 'Cider for the Evenings',
  lane: 'ledger',
  text: [
    'The apples are in, and {name} feels strongly that some of them should be cider by now. A jug at the market, please.',
    '{name} likes an autumn evening with a mug of something pressed. The stalls have nothing of the kind.',
    '{name} has the mug, the chair and the evening. The market is to supply the cider.',
  ],
  when: { all: [HAS_HOME, MARKET_NEAR] },
  target: { code: 'shelfInReach', ref: 'cider' },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'Cider at the stall. The evening went by very pleasantly, as far as I recall.',
    'I had one mug on the doorstep and watched the leaves come down. Thank you.',
    'The cider is excellent. I have written this letter twice to be sure of the spelling.',
  ],
  digest: ['cider at the market for {name}', 'a mug of cider for {name}', 'cider on the stalls'],
  weight: 2,
  seasons: [AUTUMN],
  gone: ['the cider wish went the way of the last apples'],
};

export const clothForWinter: WishTemplate = {
  id: 'cloth-for-winter',
  name: 'Cloth for Winter',
  lane: 'ledger',
  text: [
    "{name}'s coat has reached the age where it lets the weather in to look around. Cloth at the market, please.",
    '{name} has patched the patches. A bolt of cloth on a stall within reach would start something new.',
    '{name} would like cloth at the market before the cold does any more of the tailoring.',
  ],
  when: { all: [HAS_HOME, MARKET_NEAR] },
  target: { code: 'shelfInReach', ref: 'cloth' },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'I am warm at the elbows for the first time since the harvest. Thank you.',
    'The new cloth is cut and pinned. The old coat has been retired to the scarecrow, with honors.',
    'Cloth at the stall. I bought enough for a coat and, I am told, far too much for a scarf.',
  ],
  digest: [
    'cloth at the market for {name}',
    'a winter coat in the making for {name}',
    'warm elbows for the {family}s',
  ],
  weight: 2,
  seasons: [AUTUMN, WINTER],
  gone: ['the wish for winter cloth was folded away with the cold'],
};

export const flowersOnTheLane: WishTemplate = {
  id: 'flowers-on-the-lane',
  name: 'Flowers on the Lane',
  lane: 'hearth',
  text: [
    '{name} would like some flowers out front. Three at least; two looks like an accident.',
    '{name} thinks the lane outside their door could use a little color.',
    "{name} has been eyeing the neighbors' window boxes with some envy. Flowers by the {place}, please.",
  ],
  when: HAS_HOME,
  target: { near: { tag: 'flower', of: 'home', within: 3, atLeast: 3 } },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'I counted the flowers twice this morning, just to be sure. Thank you.',
    'The bees have found my front step and so, it seems, has every neighbor. Lovely.',
    'Three lots of flowers. I have started greeting them by name. They have not complained.',
  ],
  digest: ['flowers outside the {family} door', 'a little color for {name}', 'blooms on the lane for {name}'],
  weight: 3,
  rest: STAPLE_REST,
};

export const freshFish: WishTemplate = {
  id: 'fresh-fish',
  name: 'Fresh Fish',
  lane: 'ledger',
  text: [
    '{name} would love fresh fish at the market. Not soon. Now, ideally.',
    '{name} has been eyeing the river wistfully. Fish on a stall within reach would settle it.',
    '{name} has eaten so many vegetables they are beginning to look leafy. Fish at the market, please.',
  ],
  when: {
    all: [
      HAS_HOME,
      { resident: { species: ['otter', 'fox', 'badger'] } },
      { near: { buildingTag: 'market', of: 'home', within: 40 } },
    ],
  },
  // The river freezes over in winter and nobody sells fish (the season is data now).
  seasons: [SPRING, SUMMER, AUTUMN],
  // Fish on a shelf in reach of home (a stall or the square whose reach covers the door).
  target: { code: 'shelfInReach', ref: 'fish' },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'Fish for supper, and nobody had to swim for it. Thank you.',
    'I bought the fish, carried it home and looked at it for a while before cooking it. Worth every penny.',
    'Fresh fish at the stall. My Fridays have not been this happy in seasons.',
  ],
  digest: ['fish at the market for {name}', "{name}'s fish supper", 'a well-stocked stall for {name}'],
  weight: 2,
  gone: ['the fish wish was put on ice with the river'],
};

export const fruitInSeason: WishTemplate = {
  id: 'fruit-in-season',
  name: 'Fruit in Season',
  lane: 'ledger',
  text: [
    'It is high summer and {name} has yet to eat anything that drips. Fruit at the market, please.',
    '{name} can smell an orchard somewhere on the wind and takes it personally. Fruit on a stall within reach.',
    '{name} would like summer fruit at the market: enough for a bowl, a pie and the walk home.',
  ],
  when: { all: [HAS_HOME, MARKET_NEAR] },
  target: { code: 'shelfInReach', ref: 'fruit' },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'I ate the first one over the sink and the second one on the step. Thank you.',
    'Fruit at the stall. My shirt will never recover and I do not care.',
    'A bowl of fruit on the table, and summer has finally come indoors.',
  ],
  digest: ['summer fruit at the market for {name}', 'a bowl of fruit for {name}', 'fruit on the stalls'],
  weight: 2,
  seasons: [SUMMER],
  gone: ['the wish for summer fruit went over with the season'],
};

export const honeyForTheToast: WishTemplate = {
  id: 'honey-for-the-toast',
  name: 'Honey for the Toast',
  lane: 'ledger',
  text: [
    '{name} has toast, a spoon and a gap where the honey should be. A jar at the market, please.',
    '{name} can hear bees all day and would like to see some results. Honey on a stall within reach.',
    '{name} takes honey in tea, on bread and, when nobody is looking, off the spoon. The market has none.',
  ],
  when: { all: [HAS_HOME, MARKET_NEAR] },
  target: { code: 'shelfInReach', ref: 'honey' },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'Honey at the stall. I bought one jar for the house and one for the walk home.',
    'The jar is already half gone and I regret nothing. Thank you.',
    'I have honey on my toast and a little on my sleeve. All is well.',
  ],
  digest: [
    'honey at the market for {name}',
    "a jar for {name}'s toast",
    'honey on a stall near the {family}s',
  ],
  weight: 2,
  seasons: [SUMMER, AUTUMN],
  gone: ['the honey wish closed up with the hives'],
};

export const lanternOnMyWayHome: WishTemplate = {
  id: 'lantern-on-my-way-home',
  name: 'Lantern on My Way Home',
  lane: 'hearth',
  text: [
    '{name} walks home from the {work} in the dark. A few lanterns along the way would be lovely.',
    '{name} has walked into the same fence post three evenings running. Lanterns, please.',
    '{name} navigates home by memory and the occasional apology. Some light on the way would help.',
  ],
  when: { all: [HAS_HOME, HAS_JOB] },
  target: { code: 'lanternRoute', params: [['share', 50]] },
  reward: { mood: 18, bond: 1 },
  thanks: [
    'The walk home is the best part of my day now. Who knew.',
    'I can see where I am going in the evenings. The fence post and I are on speaking terms again.',
    'The lanterns are beautiful. I have been taking the long way home just to walk under them twice.',
  ],
  digest: [
    'lanterns on the way home for {name}',
    'a lit walk home for {name}',
    "light on {name}'s evening walk",
  ],
  weight: 2,
};

export const marketNearerHome: WishTemplate = {
  id: 'market-nearer-home',
  name: 'A Market Nearer Home',
  lane: 'ledger',
  text: [
    'By the time {name} gets the shopping home, it is time to go back for more. A stall nearer the {place}, please.',
    "{name}'s basket is heavy and the market is in the next parish, or feels it. A stall closer to home.",
    '{name} would like a market stall within an easy walk. So would whatever is at the bottom of the basket.',
  ],
  when: {
    all: [HAS_HOME, { not: { near: { buildingTag: 'market', of: 'home', within: 14 } } }],
  },
  target: { near: { buildingTag: 'market', of: 'home', within: 14 } },
  reward: { mood: 18, bond: 1 },
  thanks: [
    'I went to market and was home before the kettle boiled. I went again, to be sure.',
    'A stall round the corner. My basket and my back send their regards.',
    'Thank you for the stall. Nothing I bought today was broken by the time I got it home.',
  ],
  digest: [
    'a market stall nearer {name}',
    'a shorter walk with the basket for {name}',
    'a stall near the {family}s',
  ],
  weight: 2,
};

export const neighbors: WishTemplate = {
  id: 'neighbors',
  name: 'Neighbors',
  lane: 'hearth',
  text: [
    '{name} is a bit lonely out there. Someone living nearby would be nice to wave at.',
    '{name} has started naming the crows. A neighbor would be better company.',
    '{name} bakes for two out of habit and eats both portions out of politeness. Neighbors, please.',
  ],
  when: HAS_HOME,
  // Arrivals pause from autumn to the thaw, so this is only asked for in spring and summer (P7G:
  // the season is data now).
  seasons: [SPRING, SUMMER],
  target: { near: { home: 'occupied', of: 'home', within: 4, excludeSelf: true } },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'I have someone to borrow sugar from. And lend it to, I suppose.',
    'There is a light on next door in the evenings now. I find it very companionable.',
    'We waved at each other four times today. I think it is going well.',
  ],
  digest: ['new neighbors for {name}', 'someone next door for {name}', 'a friendly wave for {name}'],
  weight: 2,
  gone: ['the wish for neighbors will keep until the roads reopen'],
};

export const quietPlease: WishTemplate = {
  id: 'quiet-please',
  name: 'Quiet, Please',
  lane: 'hearth',
  text: [
    '{name} cannot hear themselves think over the workshops. Some quiet at home, please.',
    "{name} has taken to sleeping with a tea cosy on each ear. It isn't working.",
    '{name} would like the sawing, hammering and clattering to happen somewhere further from the {place}.',
  ],
  when: { all: [HAS_HOME, { charm: { of: 'home', layer: 'noise', atLeast: 4 } }] },
  target: { charm: { of: 'home', layer: 'noise', atMost: 3 } },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'I heard a blackbird this morning. First time in weeks.',
    'I have retired the tea cosies. Thank you for the quiet.',
    'It is so quiet I can hear the kettle thinking about boiling. Bliss.',
  ],
  digest: ['some quiet for {name}', 'peace at the {family} home', 'a blackbird heard by {name}'],
  weight: 2,
};

export const riverBench: WishTemplate = {
  id: 'river-bench',
  name: 'River Bench',
  lane: 'hearth',
  text: [
    '{name} would love a bench by the river, not too far from home, for watching the water do nothing.',
    '{name} wants somewhere to sit by the water. Somewhere with a view and no particular purpose.',
    '{name} has a book, a free afternoon and a river nearby. All that is missing is a bench.',
  ],
  when: { all: [HAS_HOME, { near: { water: true, of: 'home', within: 10 } }] },
  target: {
    near: { tag: 'bench', of: 'home', within: 10, also: { target: { water: true }, within: 2 } },
  },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'I sat by the river for an hour and solved nothing. Bliss. Thank you.',
    'A heron and I shared the bench this morning. Neither of us said a word. Perfect.',
    'I have read three chapters on the new bench and watched a great deal of river. Thank you.',
  ],
  digest: ['a bench by the river for {name}', 'a river view for {name}', "{name}'s bench by the water"],
  weight: 3,
};

export const shadeAtTheMarket: WishTemplate = {
  id: 'shade-at-the-market',
  name: 'Shade at the Market',
  lane: 'hearth',
  text: [
    'The market at noon is a frying pan. {name} would like a couple of trees there, for standing under.',
    '{name} bought a candle at the stall and carried home a puddle. Some shade by the market, please.',
    '{name} has been haggling in full sun and losing. Two trees by the market would even things up.',
  ],
  when: { all: [HAS_HOME, MARKET_NEAR] },
  target: { near: { tree: 'any', of: 'nearestMarket', within: 3, atLeast: 2 } },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'I stood in the shade by the stall for an hour and bought nothing. It was wonderful.',
    'Shade at the market. The cheese and I are both holding together much better.',
    'Two trees, and the whole market has slowed to a stroll. Thank you.',
  ],
  digest: ['shade at the market for {name}', 'trees by the stalls', 'somewhere cool for {name} to haggle'],
  weight: 2,
  seasons: [SUMMER],
  gone: ['the wish for shade cooled off with the weather'],
};

export const skatingLantern: WishTemplate = {
  id: 'skating-lantern',
  name: 'A Light for the Skaters',
  lane: 'hearth',
  text: [
    '{name} means to skate after supper and would rather see the ice coming. A lantern on the bank, please.',
    'The river is good for skating and bad for seeing. {name} would like a light by the water.',
    '{name} has skates, nerve and no idea where the bank ends after dark. A lantern by the river would help.',
  ],
  when: { all: [HAS_HOME, { near: { water: true, of: 'home', within: 12 } }] },
  target: {
    near: { tag: 'light', of: 'home', within: 12, also: { target: { water: true }, within: 2 } },
  },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'I skated until the lantern and I were the only ones left. It kept its feet better than I did.',
    'A light on the bank. I can now see exactly where I fell over, which is progress.',
    'Thank you for the lantern by the river. Under it the ice looks like a ballroom floor, and I skate like a cupboard.',
  ],
  digest: [
    'a lantern on the bank for {name}',
    'light on the ice for the skaters',
    "{name}'s skating lantern",
  ],
  weight: 3,
  seasons: [WINTER],
  gone: ['the skating wish went out with the thaw'],
};

export const somethingForTheCough: WishTemplate = {
  id: 'something-for-the-cough',
  name: 'Something for the Cough',
  lane: 'ledger',
  text: [
    '{name} has had the same cold since the first frost and has run out of things to call it. A herbalist within a walk, please.',
    '{name} has been dosing a cough with hot water and hope. A herbalist nearby would know better.',
    '{name} sneezed so hard the kettle jumped. A herbalist within a walk of the {place} would calm them both.',
  ],
  when: HAS_HOME,
  target: { near: { building: 'herbalist', of: 'home', within: VILLAGE_WALK } },
  // A building takes a while to raise: longer than a bench.
  expiryDays: 9,
  reward: { mood: 18, bond: 1 },
  thanks: [
    'The herbalist gave me something brown in a bottle. It tastes of hedge and it works.',
    'I can breathe through both sides of my nose. I had forgotten there were two.',
    'Thank you for the herbalist. The cough is gone and the kettle has settled.',
  ],
  digest: [
    'a herbalist within a walk of {name}',
    "something for {name}'s cough",
    'a remedy for the {family}s',
  ],
  weight: 2,
  seasons: [WINTER, SPRING],
  gone: ['the cough, and the wish with it, cleared up in the warm'],
};

export const somewhereToSit: WishTemplate = {
  id: 'somewhere-to-sit',
  name: 'Somewhere to Sit',
  lane: 'hearth',
  text: [
    '{name} would like a bench near home. Their knees have been very clear about it.',
    '{name} needs somewhere to sit outside. The doorstep has been filing complaints.',
    '{name} would like a bench by the {place}, for sitting, thinking, and sometimes only sitting.',
  ],
  when: HAS_HOME,
  target: { near: { tag: 'bench', of: 'home', within: 3 } },
  reward: { mood: 12, bond: 1 },
  thanks: [
    'A bench of my very own. Well, everyone else may sit on it too.',
    'I sat on the new bench and watched the whole town go by. It took eleven minutes. Lovely.',
    'My knees have written separately to thank you. I shall pass it on.',
  ],
  digest: ['a bench for {name}', 'somewhere to sit for {name}', 'a seat by the {family} door'],
  weight: 4,
  rest: STAPLE_REST,
};

export const springGreens: WishTemplate = {
  id: 'spring-greens',
  name: 'Spring Greens',
  lane: 'ledger',
  text: [
    '{name} has eaten from the cellar all winter and would like something that was recently alive. Greens at the market, please.',
    'After a winter of roots, {name} dreams in green. Fresh vegetables on a stall within reach.',
    '{name} would like the first greens of the year at the market, and would like to get there before the neighbors.',
  ],
  when: { all: [HAS_HOME, MARKET_NEAR] },
  target: { code: 'shelfInReach', ref: 'vegetables' },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'Something green on my plate at last. I ate it slowly, out of respect.',
    'Fresh greens at the stall. My supper crunched and I nearly wept.',
    'Thank you for the vegetables. The cellar turnips and I have parted on poor terms.',
  ],
  digest: [
    'spring greens at the market for {name}',
    'something green for {name}',
    'fresh vegetables on the stalls',
  ],
  weight: 2,
  seasons: [SPRING],
  gone: ['the wish for spring greens went to seed'],
};

export const theFiddle: WishTemplate = {
  id: 'the-fiddle',
  name: 'Somewhere to Hear the Fiddle',
  lane: 'hearth',
  text: [
    '{name} hears there is a fiddle in the valley and nowhere for it to be played. A tavern within a walk of the {place}, please.',
    'The evenings are long and {name} has told all the household stories twice. A tavern nearby, with a tune in it.',
    '{name} would like somewhere warm to tap a foot of an evening. A tavern within a walk would do nicely.',
  ],
  when: HAS_HOME,
  target: { near: { building: 'tavern', of: 'home', within: VILLAGE_WALK } },
  // A building takes a while to raise: longer than a bench.
  expiryDays: 9,
  reward: { mood: 18, bond: 1 },
  thanks: [
    'I heard the fiddle from the lane and was inside before I had decided to go. Thank you.',
    'Three tunes, two I knew and one I pretended to. A fine evening.',
    'The tavern is warm and loud and I walked home humming. My neighbors may write to you separately.',
  ],
  digest: [
    'a tavern within a walk of {name}',
    'somewhere for {name} to hear the fiddle',
    'a tune of an evening for the {family}s',
  ],
  weight: 2,
  seasons: [AUTUMN, WINTER],
  gone: ['the wish for a fiddle of an evening faded as the evenings did'],
};

export const theSchoolBell: WishTemplate = {
  id: 'the-school-bell',
  name: 'A School in Walking Distance',
  lane: 'ledger',
  text: [
    'The harvest is in and the young ones are underfoot again. {name} would like a school within a walk of the {place}.',
    '{name} was asked this morning why the sky is up, and had no answer ready. A school nearby, please.',
    "{name} thinks the valley's children should learn their letters somewhere with a roof. A school within a walk.",
  ],
  when: HAS_HOME,
  target: { near: { building: 'school', of: 'home', within: 20 } },
  // A building takes a while to raise: longer than a bench.
  expiryDays: 9,
  reward: { mood: 18, bond: 1 },
  thanks: [
    'The school bell rang this morning and the lane went quiet. I drank a whole cup of tea while it was hot.',
    'Somebody small explained fractions to me at supper. Thank you, I think.',
    'A school in walking distance. I now know why the sky is up, and it was worth the wait.',
  ],
  digest: [
    'a school within a walk of {name}',
    'a school bell for the {family}s',
    'letters and sums near {name}',
  ],
  weight: 2,
  seasons: [AUTUMN, WINTER],
  gone: ['the wish for a school was held over until next autumn'],
};

export const treeByMyWindow: WishTemplate = {
  id: 'tree-by-my-window',
  name: 'Tree by My Window',
  lane: 'hearth',
  text: [
    '{name} would like a tree outside the window. Something for the birds and the afternoons.',
    "{name} misses the sound of leaves. A tree by the window, if it's no trouble.",
    '{name} would like a tree near the {place}: shade in summer, color in autumn, a robin all year.',
  ],
  when: HAS_HOME,
  target: { near: { tree: 'any', of: 'home', within: 2 } },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'There is a robin in my tree. MY tree. Thank you.',
    'I watched the leaves move for most of the afternoon. It was time very well spent.',
    'The tree is young, and so, I feel, am I again. Thank you.',
  ],
  digest: [
    'a tree by the window for {name}',
    'a tree outside the {family} home',
    'leaves and birdsong for {name}',
  ],
  weight: 4,
  rest: STAPLE_REST,
};

// --- Water (docs/build/cycle-p8-first-hour.md, P8H). Three Hearth wishes a pond grants. They are
// offered only once a few households stand and only where a pond can be dug within reach of home
// (`pondCouldBeDug`), and the bench waits for a pond to exist.

/** Households a town wants before it asks for water: a few, not just the first two. */
const A_FEW_HOUSEHOLDS = { count: { what: 'households', atLeast: 3 } } as const;

export const aPondInSight: WishTemplate = {
  id: 'a-pond-in-sight',
  name: 'A Pond in Sight',
  lane: 'hearth',
  text: [
    '{name} has decided the view from the {place} would improve with some water in it. A pond, nothing grand.',
    '{name} would like a pond within sight of the {place}, somewhere for the sky to look at itself.',
    '{name} has been told a pond is good for the soul and has the spare afternoons to test it. One near home, please.',
  ],
  when: {
    all: [
      HAS_HOME,
      A_FEW_HOUSEHOLDS,
      {
        code: 'pondCouldBeDug',
        params: [
          ['within', 6],
          ['atLeast', 2],
        ],
      },
    ],
  },
  target: {
    code: 'pondNear',
    params: [
      ['within', 6],
      ['size', 2],
    ],
  },
  expiryDays: 8,
  reward: { mood: 15, bond: 1 },
  thanks: [
    'There is a pond outside my window now, and a frog has moved in without asking. Thank you.',
    'I watched the sky in the water all evening. It was very nearly the same as the real one, only wetter.',
    'The dragonflies found the pond before the mud had settled. I am told this is a compliment.',
  ],
  digest: ['a pond for {name}', 'a pond in sight of the {family} home', 'still water for {name}'],
  weight: 3,
  seasons: [SPRING, SUMMER, AUTUMN],
  gone: ['the pond wish dried up before anyone picked up a spade'],
};

export const aBenchByThePond: WishTemplate = {
  id: 'a-bench-by-the-pond',
  name: 'A Bench by the Pond',
  lane: 'hearth',
  text: [
    '{name} has taken to standing by the pond with nowhere to sit. A bench by the water, before the standing becomes a hobby.',
    '{name} would like a bench by the pond, for watching the frogs think things over.',
    '{name} has a flask of tea and a view of the pond and nothing to sit on. A bench would settle it.',
  ],
  when: {
    all: [
      HAS_HOME,
      A_FEW_HOUSEHOLDS,
      {
        code: 'pondNear',
        params: [
          ['within', 10],
          ['size', 2],
        ],
      },
    ],
  },
  target: {
    code: 'benchByPond',
    params: [
      ['within', 10],
      ['by', 2],
    ],
  },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'I sat by the pond for an hour and a frog sat with me. Neither of us said much. Perfect.',
    'The bench is exactly the right height for tea and for doing nothing. Thank you.',
    'I have named the nearest duck. He has not named me back, but I feel we understand each other.',
  ],
  digest: ['a bench by the pond for {name}', "{name}'s seat by the water", 'a place to sit by the pond'],
  weight: 3,
  rest: STAPLE_REST,
};

export const somewhereForTheDucks: WishTemplate = {
  id: 'somewhere-for-the-ducks',
  name: 'Somewhere for the Ducks',
  lane: 'hearth',
  text: [
    '{name} saw a duck looking for somewhere to land and could not recommend a thing. A proper pond near the {place}, six tiles or more.',
    'The ducks are only passing through the valley. {name} would like a pond big enough to make them stay.',
    '{name} has a loaf going stale and no ducks to give it to. A pond of six tiles or more near the {place} would fix both.',
  ],
  when: {
    all: [
      HAS_HOME,
      { count: { what: 'households', atLeast: 4 } },
      {
        code: 'pondCouldBeDug',
        params: [
          ['within', 10],
          ['atLeast', 6],
        ],
      },
    ],
  },
  target: {
    code: 'pondNear',
    params: [
      ['within', 10],
      ['size', 6],
    ],
  },
  expiryDays: 9,
  reward: { mood: 18, bond: 1 },
  thanks: [
    'Four ducks arrived at dawn and have already formed a committee. I am delighted. Thank you.',
    'The stale loaf has found its calling. So has the pond. Thank you.',
    'There is a duck on the water and a frog on the bank, and they are pretending not to have noticed each other. Lovely.',
  ],
  digest: [
    'somewhere for the ducks near {name}',
    'a pond big enough to stay in',
    'ducks on the water for {name}',
  ],
  weight: 2,
  seasons: [SPRING, SUMMER, AUTUMN],
  gone: ['the ducks moved on before the pond was dug'],
};
