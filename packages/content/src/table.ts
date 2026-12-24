// The card on the table (docs/spec/23-two-at-the-table.md, 1): how the deal chooses, how heavy each
// thing the town is short of weighs, and every word the card says. The sim's sources
// (systems/table/asks) read the state and fill these in; nothing about an ask is worded or weighed
// anywhere else, so the card is tuned here.
//
// A line is two sentences: what is wanted, under `TABLE.most` characters once its names are in, and what
// would do it, under `TABLE.mostCloses`. There are several of each, so a second season does not repeat the
// first. They are about this town (a street, a name, a number) and say only what is so; nobody is hurried,
// nobody's kind is named, and the ones that speak to two people have words of their own for one (`solo`).
//
// Placeholders are filled by the source that owns the words (`{place}`, `{n}`); a capital asks for one
// (`{N}`), and a name that opens the sentence gets it anyway. `test/table/words.test.ts` fills every one.

import { wildTurns } from './wilds';

/** How the card is dealt, and what each thing on it weighs. Whole numbers. */
export const TABLE = {
  /** The card is dealt at this hour, and lies until the same hour tomorrow. */
  dealHour: 6,
  /** A lane with nothing in it that morning is looked at once more at this hour. */
  lookAgain: 12,
  /** An ask this heavy cannot wait: it turns a line out in the middle of a day, whatever was dealt. */
  urgent: 90,
  /** How much less an ask weighs whose source filled the same lane one day ago, two days ago, three. */
  again: [15, 8, 4],
  /** A line still lying gives way in the morning (never in the day) to an ask heavier by this much. */
  outweighs: 25,
  /** Mornings a line may lie undone before the card lets it go. */
  lies: 3,
  /** Days a line put away with "not tonight" stays away. */
  asideDays: 3,
  /** Days before a thing that was done may be asked for again. */
  restDays: 3,
  /** Days one the card let go of stays away: nobody took it up, so it can wait a season. */
  letGoDays: 6,
  /** Most lines on the morning after a walk. */
  walkLines: 6,
  /**
   * The lanes the town still has a line in on such a morning, beside what was noticed: the one for both.
   * What each of you saw for yourselves is your own day's work; but nothing noticed is ever for both, and two
   * who walk every evening had nothing for the two of them on five mornings in six (the petition, the hand
   * and what takes two are all asked for there).
   */
  afterWalk: ['both'] as readonly ('hearth' | 'ledger' | 'both')[],
  /**
   * And what weighs this much has a day on it or a bottom to it (the firewood going, a contract due, tomorrow's
   * festival): it is said on such a morning whatever its lane, beside what was noticed, one to a lane.
   */
  overWalk: 66,
  /**
   * Longest sentence on the card, in characters, with its names in. What is wanted lies there all day, so
   * it has two rows of print and no more; what would do it shows only while a line is looked at.
   */
  most: 84,
  mostCloses: 95,
  /** Days between one feature opening and the next, at the least. */
  openApart: 2,

  // --- What the sources look for ---
  /** Days of food in hand under which the larder asks: gone, low, thin (hundredths of a day). */
  foodDays: [100, 200, 350],
  /** Days of firewood in hand under which a winter woodpile is asked about at once (hundredths). */
  fuelDays: 300,
  /** The festival is asked about from this day of the season while nothing is planned. */
  festivalFrom: 4,
  /** People who stood for want of a seat at one place before it is worth a line. */
  stood: 3,
  /** People in town before the card counts its evenings for the Charter. */
  eveningPeople: 6,
  /** Folk an evening on a stretch with no light before the street is dark enough to mention. */
  darkSteps: 4,
  /** Tiles of such a stretch, at the least. */
  darkTiles: 5,
  /** Folk a day on a street nobody has dressed, and the charm under which it counts as bare. */
  bareSteps: 12,
  bareCharm: 18,
  /** Pieces that dress a bare street. */
  barePieces: 3,
  /** How nearly found a page of the Pattern Book is, in percent, before the card speaks of it. */
  patternNear: 40,
  /** A contract is looked at this many days before it falls due. */
  contractDays: 3,
  /** Visitors an evening that make a place worth a name of its own. */
  nameVisitors: 6,
  /** A picnic is not mentioned within this many days of the last, nor with less food in hand (hundredths). */
  outingApart: 6,
  outingFood: 300,
  outingPeople: 8,
  /** Coins in the red before the card brings it up, short of the credit line. */
  redCoins: 60,
  /** A season this many coins short of a surplus is worth a push, and at most so many for each day left. */
  surplusCoins: [15, 60],
  /** Households with no well in reach, together, before the card asks for one. */
  dryHouseholds: 3,
  /** People with nothing to do, over and above the jobs going begging. */
  idleHands: 4,
  /** Units over twice the reserve before the card asks why nobody is selling them. */
  surplusUnits: 120,
  /** Coins in hand at which a loan could be paid down, or wages put back. */
  spareCoins: 220,
  /** Days of a season in which its deals are still worth a handshake. */
  dealDays: 3,
  /** Room left in the stores, in percent, at which another is wanted. */
  storeLeft: 8,
  /** Heads (grown-ups for the tavern, children for the school) at which a town misses each of these. */
  civic: {
    tavern: 22,
    school: 7,
    post: 34,
    watch: 40,
    herbalist: 45,
    bath: 50,
    square: 60,
    library: 120,
    inn: 125,
    postOffice: 130,
    theater: 150,
  },

  // --- What each weighs ---
  weight: {
    /** Raiders seen: today, tomorrow, further off. */
    raid: [97, 92, 74],
    /** High water with buildings in its way: tomorrow, further off. */
    flood: [93, 78],
    /** An early frost over standing crops: tomorrow, further off. */
    frost: [90, 70],
    /** The larder: gone, low, thin. */
    food: [98, 91, 68],
    /** Homes cold, firewood short in winter, firewood short in autumn (and its last three days). */
    fuel: [94, 80, 52, 66],
    /** Under the credit line, where nothing new may be built; in the red above it, where it only costs. */
    purse: 85,
    purseRed: 44,
    purseRedMost: 14,
    /** The winter's store under its mark: summer, early autumn, late autumn. */
    reserve: [40, 52, 64],
    /** No festival planned: two days before, the day before, the day itself. */
    festival: [56, 76, 89],
    /** Every goal of the Charter met. */
    charterReady: 84,
    /** A Charter goal, and how much more it weighs the nearer it is (added in full at the last step). */
    charter: 38,
    charterNear: 16,
    /** The goal furthest behind, for both. */
    charterFar: 44,
    /** Somebody stood: and a point for each, up to the second number. A town with no seat in it at all. */
    seats: 46,
    seatsMost: 14,
    seatsFirst: 50,
    /** Zoned land wanted, and a street to cut it into lots. */
    land: 56,
    /** Homes held back by quiet evenings. */
    evenings: 58,
    /** A gap in the town, and up to this much more for how many it touches. */
    gap: 44,
    gapMost: 14,
    /** A wish within reach today; more when it is about to be let go, less when it wants a building. */
    wish: 47,
    wishLast: 10,
    wishBuilding: -9,
    /** What the Charter adds to a wish and to a page of the Pattern Book while it is counting them. */
    wishCharter: 5,
    patternCharter: 14,
    /** A work day to call, a project's goods, a project to begin. */
    workDay: 66,
    projectGoods: 46,
    projectStart: 36,
    /** A workplace standing idle, and up to this much more for the hands in it. */
    idle: 48,
    idleMost: 8,
    /** A contract about to fall short, one on the table. */
    contractDue: 72,
    contractOffer: 53,
    /** A street walked in the dark, a street with nothing kind to look at (and how much more by its walkers). */
    dark: 36,
    darkMost: 18,
    bare: 28,
    bareMost: 12,
    /** A page of the Pattern Book, and how much more it weighs when it is all but found. */
    pattern: 26,
    patternNear: 20,
    /** Somebody's letter waiting on an answer, and a point a day up to this. */
    story: 33,
    storyMost: 10,
    /** A place or a street still going by what stands on it. */
    name: 24,
    /** Something happened on a spot, and there is nowhere left on it to sit and tell it: gone by morning. */
    memories: 52,
    /** Good weather and food to spare: a picnic, or tea. */
    outing: 32,
    /** Somebody from away has asked for something and waits to hear; something of theirs to build. */
    commission: 47,
    commissionBuild: 42,
    /** What a tower for the bells weighs over the other works: it is asked of both of them, and once. */
    worksTower: 10,
    /** An idea in the notebook that wants something to try it with. */
    notebook: 35,
    /** A tavern, a school: what a town of this size has begun to miss; more the more it has to spend. */
    civic: 45,
    civicRich: 14,
    /** Households that carry their water too far, and up to this much more for how many. */
    water: 40,
    waterMost: 12,
    /** People with nothing to do, and up to this much more for how many. */
    work: 40,
    workMost: 12,
    /** Goods over, and nobody selling them. */
    surplus: 37,
    /** Coins to spare: a loan to pay down, wages to put back. */
    purseLoan: 38,
    purseWages: 36,
    /** The season's deals, and nobody has shaken on one. */
    deal: 45,
    /** Works the town is ready for; and how much more a full storehouse matters. */
    works: 39,
    worksStore: 14,
  },
} as const;

export interface AskWords {
  /** What is wanted. */
  text: readonly string[];
  /** What would do it. */
  closes: readonly string[];
  /** The same for one founder alone, where the pair's words would speak to two. */
  solo?: { text?: readonly string[]; closes?: readonly string[] };
}

/** The card's words by ask, in alphabetical order. */
// prettier-ignore
export const askWords: ReadonlyMap<string, AskWords> = new Map<string, AskWords>([
  // The Charter. {value}, {target} and {more} of what it counts, {charter} ("Village Charter"). The count
  // under the picture moves through the day and the words do not, so what may change before evening is left
  // to the count.
  ['charter-craftsfolk', {
    text: [
      'The Charter wants {target} Craftsfolk, and they go where the wares are.',
      'The County has asked for {target} Craftsfolk, and counts them twice when it visits.',
      'There is a line in the {charter} about Craftsfolk, and it says {target}.',
    ],
    closes: ['Townhouses for them to move into, and a second kind of wares on the shelves.'],
  }],
  ['charter-evenings', {
    text: [
      'The Charter wants half the town out on {more} more fair evening{s}.',
      'Half the town out of an evening, {more} more time{s}, and the County ticks that line off.',
      'The County likes to hear that folk go out, and would like to hear it {more} more time{s}.',
    ],
    closes: [
      'One more place with a seat or two, near the homes that stay in.',
      'Somewhere new to sit, close to the doors that stay shut.',
    ],
  }],
  ['charter-flavors', {
    text: [
      'The Charter wants {target} kinds of food on the shelves, and porridge only counts once.',
      'The County would like supper to come in {target} kinds, and has been counting.',
      'Supper in {town} could do with a surprise, and the Charter agrees.',
    ],
    closes: ['Something new to eat: a fishery, Farmland for another crop, or the carrier.'],
  }],
  ['charter-food', {
    text: [
      'The Charter has {target} days of food in mind, and the larder has not got there yet.',
      'The County likes to see {target} days of food in store, and does look.',
      'The Charter asks for {target} days of food put by, and has asked before.',
    ],
    closes: ['Another fishery, or Farmland on good soil.', 'More land under the plow, or another boat out on the river.'],
  }],
  ['charter-ready', {
    text: [
      'Every goal on the {charter} is met, and the County has sent a pen.',
      'The {charter} wants nothing more from this town but a signature.',
      'The County has run out of things to ask before the {charter}, and sounds almost sorry.',
    ],
    closes: ['Sign it together, on the board at the Town Hall.'],
    solo: { closes: ['Sign it, on the board at the Town Hall.'] },
  }],
  ['charter-residents', {
    text: [
      'The {charter} wants {target} people, and {town} is some doors short of that.',
      'The County has counted the heads in {town}, and would like there to be {target}.',
      'At {target} people the County will call this place something grander.',
    ],
    closes: [],
  }],
  ['charter-surplus', {
    text: [
      'The season stands {coins} short of a surplus, and the County reads the last page first.',
      'It would take {coins} to end the season in the black, and there is {days} left of it.',
      'The County wants a season in the black, and this one is {coins} off.',
    ],
    closes: ['Hold the next building till the season turns, or trim the wages: the Purse book.'],
  }],
  ['charter-want-evenings', {
    text: [],
    closes: ['One more place worth going out to, since newcomers ask about the evenings first.'],
  }],
  ['charter-want-homes', {
    text: [],
    closes: [
      'Homes zoned along a street, with a well not too far off.',
      'A few more plots for Homes, where folk would like to wake up.',
      'Homes zoned somewhere with a tree in the window, if there is such a place left.',
    ],
  }],
  ['charter-want-watch-house', { text: [], closes: ['A Watch House first, and volunteers will sign on.'] }],
  ['charter-wares', {
    text: [
      'The Charter wants {target} kinds of wares on the shelves, and the shops have not.',
      'The County would like to buy something here besides what it bought last time.',
    ],
    closes: ['Workshops zoned near the goods they work with, or let the carrier bring some.'],
  }],
  ['charter-watch', {
    text: [
      'The County would sleep better with a Watch of {target}.',
      'The Charter wants a Watch of {target}, and volunteers do not ask themselves.',
    ],
    closes: ['Ask for {target} in the Watch book, and see who puts a hand up.'],
  }],
  // What a town of this size has begun to miss. {n} (heads), {town}.
  ['civic-bath-house', {
    text: [
      'Nobody in {town} has been properly warm since the leaves fell.',
      'There are {n} people in {town} sharing the idea of a hot bath, and no bath.',
    ],
    closes: ['A Bath House, within a walk of the homes.'],
  }],
  ['civic-herbalist', {
    text: [
      'There are {n} people in {town}, and nobody to ask about a cough.',
      'The best advice in {town} for a bad back is a neighbor saying mm.',
    ],
    closes: ['A herbalist, near the middle of the homes.'],
  }],
  ['civic-inn', {
    text: ['Visitors to {town} say they had a lovely day, and ask where the inn is.'],
    closes: ['An inn, where the road comes in or the river goes by.'],
  }],
  ['civic-library', {
    text: [
      'There are {n} people in {town}, and they have read the almanac to pieces.',
      '{N} people in {town} have read the same almanac to pieces.',
    ],
    closes: ['A library, somewhere quiet that folk pass in the evening.'],
  }],
  ['civic-market-square', {
    text: [
      'The stalls of {town} have run out of elbow room, with {n} people to feed.',
      'The stalls of {town} have {n} people to feed and no elbow room.',
    ],
    closes: ['A Market Square, on a lane or a street.'],
  }],
  ['civic-post-office', {
    text: ['Letters for {n} people are sorted in {town} on the Town Hall stairs.'],
    closes: ['A post office, on a street with the carrier in mind.'],
  }],
  ['civic-school', {
    text: [
      '{Town} has {n} children and no school, and you can hear it.',
      'There are {n} children in {town} learning whatever they like all day long.',
    ],
    closes: ['A school, within twelve steps of most of them.'],
  }],
  ['civic-tavern', {
    text: [
      'There are {n} grown-ups in {town}, and no tavern for them to disagree in.',
      'When it rains of an evening in {town}, there is nowhere to go and be dry together.',
      '{N} grown-ups in {town}, and no tavern to disagree in.',
    ],
    closes: ['A tavern, on a street within a short walk of the homes.'],
  }],
  ['civic-theater', {
    text: ['There are {n} people in {town}, and at least four of them can do voices.'],
    closes: ['A theater, on a street wide enough for the arguments afterward.'],
  }],
  ['civic-trading-post', {
    text: [
      'The carrier does all the business of {town} off the back of one cart.',
      'There are {n} people in {town}, and one cart a day to supply them.',
    ],
    closes: ['A Trading Post, where the road comes in.'],
  }],
  ['civic-watch-house', {
    text: ['If anybody came over the hill tonight, {town} would have to ask them to wait.'],
    closes: ['A Watch House, and volunteers will sign on.'],
  }],
  // Asks from away. {from} ("Stonecross"), {ask} ("cloth for the Stonecross quarrymen"), {n}, {building}.
  ['commission', {
    text: [
      'There is an ask from {from} on the desk: {ask}.',
      '{from} would like {ask}, and is waiting to hear.',
      'A letter from {from} asks after {ask}, and the carrier is waiting to take an answer.',
      '{from} has asked for {ask}, with a please and a number.',
    ],
    closes: ['Take it on or turn it down, with the neighbors in the Balances book.'],
  }],
  ['commission-build', {
    text: ['We told {from} yes to {ask}, and have nothing to show.', 'We promised {from} {ask}.'],
    closes: ['{A} {building}, wherever one will stand.'],
  }],
  // Trade contracts. {neighbor}, {n} {good} still owed, {day} ("tonight", "Autumn 3"), {spare}.
  ['contract-due', {
    text: [
      '{neighbor} is still owed {n} {good} by {day}, and the stores can spare {spare}.',
      'There are {n} {good} promised to {neighbor} by {day}, and the storehouse has gone quiet.',
      '{neighbor} is owed {n} {good} by {day}, and we can spare {spare}.',
    ],
    closes: ['Put {good} first on the cart, or keep less of it back: the trade page.'],
  }],
  ['contract-offer', {
    text: [
      '{neighbor} would like {n} {good} by {day}, and has put a price in writing.',
      'There is a contract from {neighbor} on the desk: {n} {good} by {day}.',
      '{neighbor} asks for {n} {good} by {day}, politely, and will not ask for long.',
    ],
    closes: ['Take it on or turn it down, on the trade page of the Balances.'],
  }],
  // The season's deals. {neighbor}, {family} ("food").
  ['deal', { text: [], closes: ['Shake on one of the deals of the season, in the Balances book.'] }],
  ['deal-buy', {
    text: [
      '{neighbor} will let us have {family} cheap all season, for a handshake.',
      'There is a deal from {neighbor} on the table: cheap {family}, till the season turns.',
    ],
    closes: [],
  }],
  ['deal-sell', {
    text: [
      '{neighbor} will pay nearly full price for our {family} all season, for a handshake.',
      '{neighbor} wants our {family} this season, and is not haggling much.',
    ],
    closes: [],
  }],
  // Homes that wait on evenings. {share} ("about a third"), {town}.
  ['evenings', {
    text: [
      'Newcomers ask what there is to do here of an evening, and the town looks at its shoes.',
      'Homes would go up faster in {town} if there were somewhere to go from them.',
      'Of an evening {share} of the town goes out, and newcomers notice the rest.',
    ],
    closes: ['A new place to sit from one of you, and a stall or a shop by it from the other.'],
    solo: { closes: ['A new place to sit, and a stall or a shop within three steps of it.'] },
  }],
  ['evenings-hamlet', {
    text: [],
    closes: ['A new place to sit from one of you, and a market stall by it from the other.'],
    solo: { closes: ['A new place to sit, and a market stall within three steps of it.'] },
  }],
  // The festival. {festival} ("Blossom Festival"), {when} ("in two days"), {stars}.
  ['festival-days', {
    text: [
      'The {festival} is {when}, and nobody has said where.',
      'The {festival} has a date, {when}, and so far nothing else.',
      'Folk are asking what to wear to the {festival}, and it depends where it is.',
    ],
    closes: ['A site, something to eat and some music, in the Festival book.'],
  }],
  ['festival-eve', {
    text: [
      'The {festival} is tomorrow, and at present it is a rumor.',
      'Tomorrow is the {festival}, and the only thing laid out for it is the weather.',
      'The {festival} is tomorrow, and the cakes have nowhere to go.',
    ],
    closes: ['A site, something to eat and some music, in the Festival book.'],
  }],
  ['festival-stars', {
    text: [
      'The {festival} is {when}, and the Charter would like {stars} stars of it.',
      'The County is coming to the {festival} {when}, and it counts stars.',
      'The Charter wants {stars} stars of the {festival}, {when}.',
    ],
    closes: ['The prettiest site in town, four things to eat and music: the Festival book.'],
  }],
  ['festival-today', {
    text: [
      'The {festival} is this evening, and nobody has said where.',
      'It is the day of the {festival}, and the town is dressed with nowhere to stand.',
    ],
    closes: ['A site before six this evening, in the Festival book.'],
  }],
  // High water and frost. {day} ("tomorrow", "in two days"), {shop}, {n}.
  ['flood', {
    text: [
      'High water is coming {day}, and {shop} stands where the river likes to go.',
      'The river comes up {day}, and {n} building{s} {stand} in its way.',
    ],
    closes: ['Call a turn-out for the sandbags, or plant the bank with reeds.'],
  }],
  ['flood-want-reeds', { text: [], closes: ['Reeds along the bank by {shop}.'] }],
  ['flood-want-turnout', { text: [], closes: ['Call a turn-out, and the town will fill sandbags.'] }],
  // The larder. {days} ("two days"), {mouths}, {town}, {shop}.
  ['food-gone', {
    text: [
      'There is hardly a breakfast left in {town}, and everyone is being brave about it.',
      'The larders are down to crumbs, and the crumbs are spoken for.',
      '{Town} has less than a day of food, and {mouths} people who eat every day.',
    ],
    closes: [],
  }],
  ['food-low', {
    text: [
      '{Town} has {days} of food left, and {mouths} people who eat every day.',
      'The storehouses hold {days} of food and a slight echo.',
      'There is supper in {town} for {days}, and nobody has said so out loud.',
    ],
    closes: [],
  }],
  ['food-want-carrier', { text: [], closes: ['Let the carrier bring Food again: its rule is in the Balances book.'] }],
  ['food-want-granary', {
    text: [],
    closes: [
      "A granary within a porter's walk of {shop}, where food stands stuck at the door.",
      'A granary near {shop}, where food is stuck at the door.',
    ],
  }],
  ['food-want-land', { text: [], closes: ['Farmland on good soil, along a lane.'] }],
  ['food-want-river', {
    text: [],
    closes: ['Another fishery on the bank, or Farmland on good soil.', 'A fishery by the water, or a good field zoned as Farmland.'],
  }],
  ['frost', {
    text: [
      'Frost is coming {day}, and the crop is still standing in the fields.',
      'There will be frost {day}, and the fields have not been told.',
    ],
    closes: ['Call a turn-out, and the town will put straw over what it can.'],
  }],
  // The winter woodpile. {days}, {left} (what the cold will want), {n}.
  ['fuel-cold', {
    text: [
      '{N} home{s} woke up cold this morning, and everybody in {them} says it was nothing.',
      'There was frost on the inside of {n} window{s} this morning.',
    ],
    closes: [],
  }],
  ['fuel-short', {
    text: [
      'The woodpile has {days} in it, and the cold will want {left}.',
      'Somebody counted the logs and got to {days}, and the cold will want {left}.',
      'There is firewood for {days}, and the winter is longer than that.',
    ],
    closes: [],
  }],
  ['fuel-want-carrier', { text: [], closes: ['Let the carrier bring Fuel again: its rule is in the Balances book.'] }],
  ['fuel-want-cart', { text: [], closes: ['More of it on the cart: Fuel on Always, in the Balances book.'] }],
  ['fuel-want-lodge', { text: [], closes: ["A forester's lodge at the edge of the woods, or more from the carrier."] }],
  // Gaps the town wrote itself. {place}, {shop}, {street}, {n}, {folk}, {good} {when} ("a night").
  ['gap-dark-door', {
    text: [
      '{shop} is worth robbing, and its door spends the night in the dark.',
      'After dark nobody can see the door of {shop}, and somebody has noticed.',
      '{shop} keeps good things behind a dark door.',
    ],
    closes: ['A lantern within a step of the door.'],
  }],
  ['gap-empty-shelf', {
    text: [
      '{place} drew {n} people, and {shop} had an empty shelf to show them.',
      'There were {n} people at {place} last night, and nothing on the shelf at {shop}.',
      '{place} drew {n} people to an empty shelf.',
    ],
    closes: ['Let the carrier bring Treats: its rule is in the Balances book.'],
  }],
  ['gap-nobody', {
    text: [
      '{shop} had treats out all evening, and {folk} came by for one.',
      '{shop} has a full shelf and an empty doorstep, since the evening walks elsewhere.',
      '{shop} had treats out, and not a soul came by.',
    ],
    closes: ['A seat or two within three steps of the door.', 'Somewhere to sit, close enough to smell the shelf.'],
  }],
  ['gap-nothing', {
    text: [
      '{place} drew {n} people last night, and had nothing to sell them.',
      'Last night {n} people took their coins to {place}, and took them all home again.',
      'There were {n} people at {place} last night, and not a bun between them.',
      '{place} drew {n} people, and sold them nothing.',
      '{place} drew {n} people, and not one bun.',
      'Nobody sells a thing at {place}.',
    ],
    closes: ['Shops zoned within three steps of it, or a market stall.'],
  }],
  ['gap-nothing-hamlet', { text: [], closes: ['A market stall within three steps of it.'] }],
  ['gap-nowhere', {
    text: [
      '{street} stays in of an evening, and says it likes it.',
      'Last night {n} households on {street} stayed in, for want of anywhere to go.',
    ],
    closes: ['Somewhere to sit within a short walk of their doors.', 'A bench they could see from the window, and a lantern to find it by.'],
  }],
  ['gap-supplies', {
    text: [
      '{place} wants {n} {good} {when}, and is going without.',
      '{place} is short of {good}, and too polite to say so in front of guests.',
      '{place} is going short of {good}.',
    ],
    closes: ['Let the carrier buy for places too, or keep this one first, on its card.'],
  }],
  // A workplace standing idle. {shop}, {good}, {store}, {family} ("Food").
  ['idle-fields', {
    text: [
      '{shop} has hands, tools and opinions about barley, and no field.',
      '{shop} is a farm in name only, with nothing behind it to farm.',
      '{shop} has a plow, opinions, and no field.',
    ],
    closes: ['Farmland zoned on the open ground behind it.'],
  }],
  ['idle-full', {
    text: [
      '{shop} has stopped work, with {good} stacked to the lintel and nowhere to send it.',
      'There is so much {good} at the door of {shop} that nobody can get in to make more.',
      '{shop} is full to the lintel with {good}.',
    ],
    closes: ["A {store} within a porter's walk of it."],
  }],
  ['idle-input', {
    text: [
      '{shop} is waiting for {good}, and nobody in town makes any.',
      'There is no {good} at {shop}, where the kettle has never been so busy.',
      '{shop} is waiting for {good}, and the kettle is busy.',
    ],
    closes: ['Let the carrier buy for {Family} again, or find {good} a maker.'],
  }],
  ['idle-road', {
    text: [
      '{shop} has no road to its door, and takes its deliveries by shouting.',
      'Nobody has laid a way to {shop}, and the boots inside show it.',
      '{shop} has no road to its door, and shouts for deliveries.',
    ],
    closes: ['A lane or a path to its door.'],
  }],
  // Land the town would build on. {zone} ("Homes"), {town}.
  ['land-far', {
    text: [
      'There is ground zoned for {zone} further out than any porter will walk.',
      'The plots for {zone} are ready, and nobody will carry a plank that far.',
    ],
    closes: ['A storehouse out there, or {zone} zoned nearer in.'],
  }],
  ['land-farmland', {
    text: [
      'The town would farm more ground than anybody has zoned.',
      'There are more mouths in {town} than furrows.',
      'Somebody would plow another field in {town}, if there were one.',
    ],
    closes: ['Farmland on good soil, along a lane or a street.'],
  }],
  ['land-homes', {
    text: [
      'There is work in {town} for more people than there are doors.',
      'Newcomers would settle in {town}, if there were anywhere to put a house.',
      'There is not a free plot for a home left in {town}.',
    ],
    closes: ['Homes zoned along a street, with a well not too far off.', 'A few more plots for Homes, where folk would like to wake up.'],
  }],
  ['land-road', {
    text: [
      'There is ground marked out for {zone}, and no street has found it yet.',
      'The ground for {zone} is zoned in the middle of a field, some way from any road.',
    ],
    closes: ['A lane or a street along the edge of it, and the plots cut themselves.'],
  }],
  ['land-shops', {
    text: [
      'Every counter in {town} has a queue, and there is no land zoned for another.',
      'Folk carry their supper a long way home, for want of room for a shop any nearer.',
    ],
    closes: ['Shops zoned on a busy street, where people already walk.'],
  }],
  ['land-stall', {
    text: [
      'There are homes in {town} with no market in reach, and shopping takes a morning.',
      'Half a morning goes on fetching supper, for want of a stall any nearer.',
    ],
    closes: ['A market stall among them, since shops wait for the Village Charter.'],
  }],
  ['land-unsuited', {
    text: [
      'The plots for {zone} stand empty, and nobody who came to look has stayed.',
      'There is ground for {zone} in {town}, and nobody it suits.',
    ],
    closes: [],
  }],
  ['land-want-fields', { text: [], closes: ['Farmland zoned deeper, so there is open ground behind the house for fields.'] }],
  ['land-want-near', { text: [], closes: ['Shops zoned nearer the homes that have none in reach.'] }],
  ['land-want-reach', { text: [], closes: ['{A} {building} within reach of those plots.'] }],
  ['land-want-soil', { text: [], closes: ['Farmland on richer soil, which the Fertility overlay shows.'] }],
  ['land-workshops', {
    text: [
      'There is a trade wanted in {town}, and no Workshops land for it to open on.',
      'Somebody would make things in {town}, given anywhere to make them.',
    ],
    closes: ['Workshops zoned along a street, a little way from where folk sleep.'],
  }],
  // A spot where something happened, and nothing on it any more to sit at. Before six in the morning.
  ['memories-waiting', {
    text: [
      'Something happened here once, and there is nowhere left to sit and tell it.',
      'There is a spot in town with a story to it, and nothing on it to sit on.',
      'Something has gone from here, and what happened at it is still standing about.',
    ],
    closes: ['Somewhere to sit within two steps of the spot, before six in the morning, and it is kept.'],
  }],
  // Names. {place}, {n}.
  ['name-place', {
    text: [
      '{place} had {n} people last night, and no name of its own.',
      'Folk run out of breath saying {place}.',
      '{place} is a mouthful.',
      '{place} has earned a proper name by now.',
    ],
    closes: ['Think of one between you, and write it on its card.'],
    solo: { closes: ['Think of one, and write it on its card.'] },
  }],
  // The notebook's next idea, and what would let somebody try it.
  ['notebook-carts', {
    text: [
      'There is a cart in the notebook, and it wants more timber than anybody is felling.',
      'Somebody has drawn a cart with four wheels, and has timber for two of them.',
    ],
    closes: ["Another forester's lodge at the edge of the woods."],
  }],
  ['notebook-kiln', {
    text: [
      'There is a page on bricks in the notebook, and no stone in {town} to try it with.',
      'Somebody has drawn a kiln in the notebook, very neatly, and has nothing to build it of.',
      'There is a page on bricks in the notebook, and no stone to try it with.',
    ],
    closes: ['A quarry, where the stone comes up through the grass.'],
  }],
  ['notebook-wheel', {
    text: [
      'There is a water wheel in the notebook, and nobody works near enough the river to try it.',
      'Somebody has drawn a wheel in the notebook, and wants a river to put it in.',
    ],
    closes: ["A forester's lodge within twelve steps of the river."],
  }],
  // A picnic, or tea. {town}.
  ['outing-picnic', {
    text: [
      'It is picnic weather, and nobody has said the word.',
      'There is food to spare in {town} and a fine noon coming to eat it in.',
      'It is a while since anybody in {town} ate lunch sitting on the grass.',
    ],
    closes: ['A picnic on a patch of open grass, before noon: six portions from the larder.'],
  }],
  ['outing-tea', {
    text: [
      'There are treats put by in {town}, and nobody has been asked to tea.',
      'It is a while since anybody in {town} put the good cups out.',
    ],
    closes: ['A tea party on a patch of open grass, before three: four treats from the stores.'],
  }],
  // The Pattern Book: a page's own hint, or these where the hint is too long for the card. {want}.
  ['pattern', { text: ['{hint}'], closes: ['{want}.'] }],
  ['pattern-plain', {
    text: [
      'A page of the Pattern Book is all but written.',
      'One corner of {town} is very nearly something, and the Pattern Book has a page for it.',
      'Somebody has built most of a pattern without noticing, and it wants finishing.',
    ],
    closes: [],
  }],
  // Village projects. {project} ("the bandstand"), {n} {good}, {have}, {town}.
  ['project-day', {
    text: [
      'Everything for {project} is on the ground, and nobody has been asked to lift it.',
      'The goods for {project} are all in, and the town is pretending not to have noticed.',
      'The goods for {project} are all in, and want only a date and some elbows.',
    ],
    closes: ['Call a work day, in the Projects book.'],
  }],
  ['project-goods', {
    text: [
      '{project} is waiting for {n} {good}, and the stores have {have}.',
      'Work on {project} has stopped for want of {n} {good}.',
    ],
    closes: ['Let the carrier bring Materials again, or find {good} another maker.'],
  }],
  ['project-sign', {
    text: [
      'There is nothing at the gate to say what this place is called.',
      'Nothing on the road says {town}, and carters have been known to guess.',
    ],
    closes: ['A village sign, the first of the Projects and a small one.'],
  }],
  ['project-start', {
    text: [
      'The town has hands to spare and nothing grand to do with them.',
      'It is a while since everybody in {town} lifted one thing together.',
    ],
    closes: ['Choose something between you for the whole town to build: the Projects book.'],
    solo: { closes: ['Choose something for the whole town to build: the Projects book.'] },
  }],
  // The purse. {coins}.
  ['purse', {
    text: [
      'The treasury is {coins} below nothing, and nothing new can be built till it is not.',
      'The books are {coins} in the red, and the builders have put their hats on to go.',
    ],
    closes: ['A lower wage, a firmer tax or a small loan, all in the Purse book.'],
  }],
  ['purse-hamlet', { text: [], closes: ['A lower wage or a firmer tax, in the Purse book.'] }],
  ['purse-loan', {
    text: [
      'There is {coins} in the treasury, and the bank would like some of the {owed} it is owed.',
      'The town owes the bank {owed}, and for once has something to pay it with.',
    ],
    closes: ['Pay some of the loan back, in the Purse book.'],
  }],
  ['purse-wages', {
    text: [
      'Wages in {town} are still at {percent} percent, and the treasury has stopped needing the rest.',
      'Folk are working for {percent} percent of a fair wage, and have started to do the sum.',
    ],
    closes: ['A fairer wage, in the Purse book.'],
  }],
  ['purse-red', {
    text: [
      'The treasury owes the County {coins}, and the County charges for waiting.',
      'There are {coins} of red ink in the books, and red ink gathers interest.',
    ],
    closes: [],
  }],
  // Raiders. {side} ("the north"), {day}, {shop}.
  ['raid', {
    text: [
      'A gang is coming from {side} {day}, and {shop} is the door they will want.',
      'Strangers from {side} have been counting our storehouses, and mean to call {day}.',
      'Strangers from {side} mean to call {day}, and not for tea.',
    ],
    closes: [],
  }],
  ['raid-want-both', {
    text: [],
    closes: ['A guard point at that door from one of you, and a lantern by it from the other.'],
    solo: { closes: ['A guard point at that door, and a lantern by it.'] },
  }],
  ['raid-want-guard', { text: [], closes: ['A guard point at that door, in the Watch book.'] }],
  ['raid-want-light', { text: [], closes: ['A lantern within a step of that door.'] }],
  ['raid-want-turnout', { text: [], closes: ['Call a turn-out, and the town will keep that door itself.'] }],
  // The winter's store. {mark}: what it holds is the count's to say, since breakfast changes it.
  ['reserve', {
    text: [
      'The winter plan says {mark} of food, and the larder has some way to go.',
      'Winter will want {mark} of food, and is not a season to go shopping in.',
      'There is a plan on the wall that says {mark} of food, and a larder that does not.',
    ],
    closes: [],
  }],
  // People who stood. {place}, {n}, {more}. A seat has to stand where the place would count it as its own.
  ['seats', {
    text: [
      'Last night {n} people stood at {place} for want of a seat.',
      '{place} was so well liked last night that {n} of its guests had to stand.',
      'Last night {n} people leaned on things at {place}, and were very good about it.',
      'Last night {n} people stood all evening at {place}.',
      '{N} people stood all evening at {place}.',
    ],
    closes: [],
  }],
  ['seats-along', { text: [], closes: ['{More} more bench{es} along it, by the water.'] }],
  // A town with nothing in it to sit on.
  ['seats-first', {
    text: [
      'There is nowhere in {town} to sit down and be pleased with it.',
      'You can walk clean through {town} and never once be asked to sit down.',
      'There are doorsteps in {town}, and that is all there is to sit on.',
    ],
    closes: ['A bench, somewhere with something to look at.'],
  }],
  ['seats-park', { text: [], closes: ['{More} more bench{es}, inside it, out of the way of the flowers.'] }],
  ['seats-spot', { text: [], closes: ['{More} more bench{es}, or seats of any kind, close beside what is there.'] }],
  ['seats-tree', { text: [], closes: ['{More} more bench{es} in its shade, within two steps of the trunk.'] }],
  ['seats-well', { text: [], closes: ['{More} more bench{es} within three steps of the well.'] }],
  // Somebody's story. {name}, {hint}.
  ['story', {
    text: [
      '{name} asked for something in a letter, and has stopped pretending not to wait.',
      '{name} has not mentioned the favor since, and is not mentioning it quite loudly.',
      'There is a letter from {name} on the desk that wants more than an answer.',
      '{name} would never dream of asking twice, and has begun to dream of it.',
    ],
    closes: ['{hint}'],
  }],
  // What a letter comes to when it asks for a trade: the two things that bring one.
  ['story-want-charm', { text: [], closes: ["Flowers, a tree, a light and a seat, all close round {name}'s home."] }],
  ['story-want-land', { text: [], closes: ['Workshops zoned within reach of {thing}, and a {trade} will take it from there.'] }],
  ['story-want-reach', { text: [], closes: ['{A} {building} first, since a {trade} will not open without one in reach.'] }],
  // Streets. {street}, {n}, {pieces}.
  ['street-bare', {
    text: [
      'About {n} people a day walk down {street} and find nothing kind to look at.',
      '{street} is a very good way of getting somewhere else.',
      'Nobody has planted a thing on {street}, and the {n} who walk it every day have noticed.',
    ],
    closes: [
      '{Pieces} small things along it: a pot by a door, a bench, a bit of hedge.',
      '{Pieces} things worth a second look: some flowers, a seat, a lamp.',
      'Flowers, a tub, a bench: any {pieces} things along it that somebody chose.',
    ],
  }],
  ['street-dark', {
    text: [
      'About {n} people walk {street} in the dark of an evening.',
      '{street} is walked by feel every evening, by about {n} people who know the bumps.',
      'You can hear {street} after dark, with {n} people a night saying sorry to each other.',
    ],
    closes: ['A lantern anywhere on the dark of it.', 'One lantern, about the middle.'],
  }],
  // More than the town will use. {n} {good}, {family} ("Materials"), {town}.
  ['surplus', {
    text: [
      'There are {n} {good} in store that {town} will never use, and nobody is selling them.',
      'The storehouse is keeping {n} {good} for no reason it can remember.',
    ],
    closes: ['Let the carrier sell what is over: the {Family} page of the Balances has the switch.'],
  }],
  // Water. {n} (households), {family}, {steps}, {town}.
  ['water', {
    text: [
      'There are {n} households in {town} who carry their water farther than anybody likes.',
      'The {family} family has the longest walk to a well in {town}, and has mentioned it.',
      'It is a long way to the well from the {family} door, and longer back with a bucket.',
      '{N} households in {town} carry their water too far.',
    ],
    closes: ['A well within {steps} steps of the {family} door.'],
  }],
  // Wishes: the wish speaks for itself where its words fit the card, and these say what would do it.
  // {name}, {home} ("Hazel's door"), {steps}, {piece}, {n}, {thing} ("the well"), {work}, {tiles}.
  ['wish', {
    text: [
      '{name} has a wish, and has stopped hinting.',
      '{name} is wishing for something small, and it would take an afternoon.',
      '{name} wished for something very politely, and is still being polite about it.',
    ],
    closes: [],
  }],
  ['wish-bench-pond', { text: [], closes: ['A bench within {steps} steps of the pond.'] }],
  ['wish-by', { text: [], closes: ['{A} {piece} within {steps} steps of {thing}.'] }],
  ['wish-lanterns', { text: [], closes: ['Lanterns along half the walk from {work} to {home}.'] }],
  ['wish-near', { text: [], closes: ['{A} {piece} within {steps} steps of {home}.'] }],
  ['wish-near-more', { text: [], closes: ['{N} more {pieces} within {steps} steps of {home}.'] }],
  ['wish-near-some', { text: [], closes: ['{N} {pieces} within {steps} steps of {home}.'] }],
  ['wish-neighbor', { text: [], closes: ['A home or two zoned within {steps} steps of {home}.'] }],
  ['wish-path', { text: [], closes: ['A path all the way from {work} to {home}, {tiles} of it still grass.'] }],
  ['wish-pond', { text: [], closes: ['A pond of {tiles} tiles or more, within {steps} steps of {home}.'] }],
  ['wish-water', { text: [], closes: ["{A} {piece} at the water's edge, within {steps} steps of {home}."] }],
  ['wish-well', { text: [], closes: ['A well within {steps} steps of {home}.'] }],
  // People with nothing to do. {n}, {town}.
  ['work', {
    text: [
      'There are {n} people in {town} with nothing to do all day but give advice.',
      '{N} pairs of hands in {town} are in {n} pairs of pockets.',
    ],
    closes: ['Workshops zoned along a street, or anything else that hires.'],
  }],
  // Works the town is ready for. {n} (sacks of room), {town}.
  ['works-bell-tower', {
    text: [
      'The hall has one bell, and one note to go with it.',
      'The bell at the hall knows a single note, and everybody in {town} has heard it.',
      'The bell at the hall knows a single note, and everybody has heard it.',
    ],
    closes: ['A Bell Tower, since three bells can hold a conversation.'],
  }],
  ['works-brickworks', {
    text: [
      'The notebook knows how to fire brick, and nobody in {town} has lit the first fire.',
      'The notebook knows how to fire brick, and nobody has lit the first fire.',
    ],
    closes: ['A Brickworks, where there is clay in the ground.'],
  }],
  ['works-cart-shed', {
    text: ['The cart in the notebook is worked out to the last spoke, and has nowhere to live.'],
    closes: ['A Cart Shed, on a lane or a street.'],
  }],
  ['works-sawmill', {
    text: [
      'The notebook has worked out how to let the river do the sawing, and nobody has let it.',
      'The notebook would let the river do the sawing, and nobody has let it.',
    ],
    closes: ['A sawmill, on the bank.'],
  }],
  ['works-storehouse', {
    text: [
      'There is room for {n} more sacks in the stores of {town}, and after that it is the stairs.',
      'The stores are full to the rafters, and the porters have started stacking on the porters.',
      'The stores are full, and the porters have started stacking on the porters.',
    ],
    closes: ['Another storehouse, handy for the makers.'],
  }],
  ['works-windmill', {
    text: [
      'There is grain in {town}, and nobody to make it into anything but porridge.',
      'The fields of {town} are full of bread that has not been introduced to a mill.',
    ],
    closes: ['A windmill on open ground, and a baker will follow it.'],
  }],
  // What the river, the wood and the hill mean to do (content/wilds.ts), a row a move. {n} is how much more it asks.
  ...wildTurns.map((t): [string, AskWords] => [`wilds-${t.id}`, t.card]),
]);

/** What a piece is called on the card, by the tag a wish asks for it by: one, and several. */
// prettier-ignore
export const pieceWords: readonly (readonly [tag: string, one: string, many: string])[] = [
  ['bench', 'bench', 'benches'],
  ['birds', 'bird table', 'bird tables'],
  ['blossom', 'blossom tree', 'blossom trees'],
  ['dovecote', 'dovecote', 'dovecotes'],
  ['fire', 'brazier', 'braziers'],
  ['flower', 'flower bed', 'flower beds'],
  ['fruit', 'fruit tree', 'fruit trees'],
  ['hedge', 'hedge', 'lengths of hedge'],
  ['herb', 'herb planter', 'herb planters'],
  ['light', 'lantern', 'lanterns'],
  ['play', 'swing', 'swings'],
  ['rain', 'rain barrel', 'rain barrels'],
  ['seat', 'seat', 'seats'],
];

/** What the card says when its last line is stamped, a different one each day. */
export const clearTable: readonly string[] = [
  'That is the day done. The evening is yours.',
  'Nothing else wants you until six. Somebody ought to look at the view.',
  'All stamped. The town will manage on its own till morning.',
  'Done, and before supper. Go and see who is out.',
  'That was everything. The rest is weather.',
  'The table is clear. Put your feet on it if nobody is looking.',
];

/** The letter that comes with the first card: from whoever in town thinks best of you, or the clerk. */
export const cardLetter = {
  pair: 'There are nineteen books at the Town Hall, and I have watched the two of you read them till the tea went cold. So at six each morning I shall put one card on the table: a line for the Hearth, a line for the Ledger, and a line for you both. When it is stamped, the evening is yours. Everything else is on the back, where it can wait.\n{name}',
  solo: 'There are nineteen books at the Town Hall, and I have watched you read them till the tea went cold. So at six each morning I shall put one card on the table: a line for the Hearth, a line for the Ledger, and a line that wants a bit of each. When it is stamped, the evening is yours. Everything else is on the back, where it can wait.\n{name}',
  /** Who signs it while nobody grown up lives here. */
  nobody: 'The clerk at the Town Hall',
} as const;
