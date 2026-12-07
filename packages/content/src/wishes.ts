import type { WishTemplate } from './types';

// The twelve I1 wishes (docs/spec/12-hearth.md). Targets are checked hourly by the Condition DSL
// evaluator (packages/sim/src/conditions); a template is only offered while its target is unmet.
//
// Placeholders: {name} (given name), {family}, {place} (their home, "cottage"), {work} (their
// workplace, "bakery"), {species}. Thank-you letters are signed by the sim, so they end without a
// name. Digest phrases finish the Chronicle's weekly sentence "this week ... came true: ...".

//
// P7 (P7G): the repertoire, about three times the thirteen, and the seasons in data. A template with
// `seasons` is heard only then, and a wish of it still open when its last season ends leaves with
// it; `wishFarewells` holds the kind word for each. Every template rests town-wide once it is
// granted, let go or gone (`rest` days, default one season).

const HAS_HOME = { not: { resident: { noHome: true } } } as const;
const HAS_JOB = { resident: { hasJob: true } } as const;
/** A market stall or square within a walk of home, for wishes about what the stalls carry. */
const MARKET_NEAR = { near: { buildingTag: 'market', of: 'home', within: 40 } } as const;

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

/**
 * P1 (playtest): home lies inside a well's radius, but that well already serves all it can (30 a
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
  // P1 (playtest): asked for a well while home sat inside one's radius. Now offered only where no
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
      // R1 (R1D): voiced only where a baker could open: Workshops land within 12 tiles of home,
      // inside a standing windmill's reach (the achievable check).
      { code: 'tradeCouldOpen', ref: 'baker', params: [['within', 12]] },
    ],
  },
  // R1: a baker's business counts by its trade (docs/spec/12-hearth.md, Wishes, the R1 note).
  target: { near: { buildingTag: 'baker', of: 'home', within: 12 } },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'The smell alone has improved my mornings. The bread does the rest.',
    'I can see the bakery chimney from my window. I check on it often. Thank you.',
    'Warm bread before breakfast is now a thing that happens to me. I am a changed creature.',
  ],
  digest: ['a bakery within sniffing distance of {name}', 'warm bread for {name}', "{name}'s nearby bakery"],
  weight: 2,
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
  // The river freezes over in winter and nobody sells fish (P7G: the season is data now).
  seasons: [SPRING, SUMMER, AUTUMN],
  // R1 (R1D): fish on a shelf in reach of home (a stall or the square whose reach covers the door).
  target: { code: 'shelfInReach', ref: 'fish' },
  reward: { mood: 15, bond: 1 },
  thanks: [
    'Fish for supper, and nobody had to swim for it. Thank you.',
    'I bought the fish, carried it home and looked at it for a while before cooking it. Worth every penny.',
    'Fresh fish at the stall. My whiskers have not been this happy in seasons.',
  ],
  digest: ['fish at the market for {name}', "{name}'s fish supper", 'a well-stocked stall for {name}'],
  weight: 2,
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
};

/**
 * P7G: the kind word when a seasonal wish leaves with its season, by template id (sorted). Each
 * finishes a sentence in the Chronicle's voice ("...; the skating wish went out with the thaw").
 */
export const wishFarewells: readonly (readonly [template: string, phrases: readonly string[]])[] = [
  [
    'a-bird-table',
    ['the sparrows saw themselves through to spring', 'the bird table wish flew with the frost'],
  ],
  ['a-lamp-at-the-well', ['the wish for a lamp at the well left as the evenings grew light']],
  ['a-swing', ['the swing wish went in with the long evenings']],
  ['blossom-by-the-door', ['the blossom wish fell with the petals']],
  ['candles-for-the-dark', ['the candle wish went out as the days grew long']],
  ['cider-for-the-evenings', ['the cider wish went the way of the last apples']],
  ['fresh-fish', ['the fish wish was put on ice with the river']],
  ['honey-for-the-toast', ['the honey wish closed up with the hives']],
  ['neighbors', ['the wish for neighbors will keep until the roads reopen']],
  ['shade-at-the-market', ['the wish for shade cooled off with the weather']],
  ['skating-lantern', ['the skating wish went out with the thaw']],
  ['spring-greens', ['the wish for spring greens went to seed']],
];
