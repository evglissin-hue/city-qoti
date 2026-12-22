import { firstWinter } from './seasons';
import type { CharterDef, TrialDef } from './types';

// Charters (docs/spec/15-progression.md, Ranks and Charters). The Village Charter ships in I2; the
// winter trial joins it in I3. C4D runs the board and the claim.

/** The Town Charter's trial: a bandit gang on day 5 of the season after the claim (Ruling 10). */
export const townTrial: TrialDef = {
  kind: 'raid',
  name: "The Town's Trial",
  blurb:
    "A bandit gang comes at dusk on day 5 of the trial's season. Turn them away and the Charter is sealed. A door holds with two of the Watch posted at it, so six keep three; lanterns and a turn-out help.",
};

/**
 * The County's letter when the next Charter goes up on the board, the morning after the one before
 * it is sealed ({rank} is the rank it leads to).
 */
export const charterPosted: readonly string[] = [
  'A letter from the County Clerk: "With your Charter sealed, I have pinned the next one to the board at the Town Hall. It is for the rank of {rank}, and it is longer. I tick each line off the day you meet it, and I do not own an eraser. And since you build with your own hands now, what a building costs goes to the folk who put it up."',
];

export const villageCharter: CharterDef = {
  id: 'village',
  rank: 'village',
  from: 'hamlet',
  goals: [
    { id: 'residents', text: '30 residents', lane: 'shared', measure: { what: 'residents' }, target: 30 },
    {
      id: 'patterns',
      text: '3 patterns discovered',
      lane: 'hearth',
      measure: { what: 'patternsDiscovered' },
      target: 3,
    },
    { id: 'wishes', text: '5 wishes granted', lane: 'hearth', measure: { what: 'wishesGranted' }, target: 5 },
    {
      id: 'food',
      text: '5 days of Food with 3 flavors',
      lane: 'ledger',
      measure: { what: 'foodDays', flavors: 3 },
      target: 5,
    },
    // The evenings. R2X counts them whole (state.evenings.outFair): one thin evening reset
    // a run of ten on oak the day before its claim and held its Village back three weeks.
    {
      id: 'evenings',
      text: 'Half the grown-ups out on 3 fair evenings',
      lane: 'hearth',
      measure: { what: 'eveningsHalfOut' },
      target: 3,
    },
    {
      id: 'surplus',
      text: 'A season ended in surplus',
      lane: 'ledger',
      measure: { what: 'seasonsInSurplus' },
      target: 1,
    },
  ],
  // Homes, Workshops and Farmland are zoned from founding, so the Village opens the Shops and
  // Townhouses zones (ZoneDef.requires), and the carrier's default rule for Wares and Treats turns
  // to Always (docs/spec/15-progression.md, From the redesign). The Sawmill and the Brickworks are
  // Village buildings too, but their innovations open them (Water Wheel, Brick Kiln): an id listed
  // here goes into hearth.unlocked, which would let them skip it.
  unlocks: [
    'shops-zone',
    'townhouses-zone',
    'market-prices',
    'craftsfolk',
    'market-square',
    'trading-post',
    'carrier-wares-treats',
    'school',
    'tavern',
    'herbalist',
    'brazier',
    // The doves read the County news first.
    'dovecote',
    'carts',
    'street',
    'loans',
    // Builders start a lot zoned today the same day. A word for the players only: growth asks
    // the rank (GROWTH_DAY_FROM_RANK), so a Village claimed before this line builds by day too.
    'builders-by-day',
  ],
  proclamation: 'By order of the County, {town} is a village. Somebody fetch the bunting.',
  // The first winter after the claim seals it (C5A runs the trial; the rank is granted at the
  // claim as in I2).
  trial: firstWinter,
};

/**
 * The Town Charter (docs/build/i4-wave-notes.md, Rulings 8 to 13). Every number tunes. A claimed Town
 * is tried by a bandit raid on day 5 of the next season; weathering it seals the Charter and turns
 * the era.
 */
export const townCharter: CharterDef = {
  id: 'town',
  rank: 'town',
  from: 'village',
  goals: [
    { id: 'residents', text: '120 residents', lane: 'shared', measure: { what: 'residents' }, target: 120 },
    {
      id: 'craftsfolk',
      // Forty as first written, a third of the town. A town of 120 that is still growing holds five to
      // twenty five in a good week and fewer in winter, on every bench seed.
      text: '12 Craftsfolk residents',
      lane: 'ledger',
      measure: { what: 'tierResidents', ref: 'craftsfolk' },
      target: 12,
    },
    {
      id: 'patterns',
      text: '8 patterns discovered',
      lane: 'hearth',
      measure: { what: 'patternsDiscovered' },
      target: 8,
    },
    {
      id: 'festival',
      text: 'A 3-star festival',
      lane: 'hearth',
      measure: { what: 'festivalStars' },
      target: 3,
    },
    {
      id: 'food',
      text: 'Food of 5 flavors on the shelves',
      lane: 'ledger',
      measure: { what: 'foodFlavors' },
      target: 5,
    },
    {
      id: 'wares',
      text: 'Wares of 2 flavors on the shelves',
      lane: 'ledger',
      measure: { what: 'foodFlavors', ref: 'wares' },
      target: 2,
    },
    { id: 'watch', text: 'A Watch of 6', lane: 'shared', measure: { what: 'watchMembers' }, target: 6 },
    { id: 'master', text: 'A master in the town', lane: 'ledger', measure: { what: 'masters' }, target: 1 },
    {
      id: 'pages',
      text: '2 Town Book pages',
      lane: 'hearth',
      measure: { what: 'townBookPages' },
      target: 2,
    },
  ],
  // The Merchants' tier. The rest of what the Town opens (the clinic, the library, theater, inn and
  // post office, Port Amberly) is gated by rank in its own def.
  unlocks: ['merchant'],
  // Nine counts, some of which swing with the seasons (Craftsfolk slide back over a hard winter), never
  // all held in the same hour on most valleys; the clerk ticks each off as it is met.
  keeps: true,
  proclamation:
    'By order of the County, {town} is a town. The bunting is to be replaced with something heavier.',
  trial: townTrial,
};
