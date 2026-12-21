// Words for the Village systems: tier notices and what the inspector says is missing.
// {family} is the household's family name, {home} the old home's name, {tier} the tier's name and
// {to} the name of the home it upgrades into.

export const villagePhrases = {
  /** A home upgrade starts (materials on their way). */
  upgradeStarted: [
    'The {family}s have outgrown the {home}. Bricks are on their way.',
    'The {family}s are going up in the world, one brick at a time.',
    'Plans are drawn at the {family}s: a {to}, if the porters oblige.',
  ],
  /** The household reached the next tier (the home swapped, or was already fine). */
  tierUp: [
    'The {family}s are {tier} now, and the chimney has never looked smarter.',
    'A new brass knocker at the {family}s. {tier}, if you please.',
    'The {family}s count themselves {tier} these days, and so does the whole lane.',
  ],
  /** The household slid back after days of going without. */
  tierDown: [
    'The {family}s have tightened their belts. {tier} again, for now.',
    'Lean days at the {family}s. They are making do, and they will be back.',
  ],
  /** Tier names for those lines, in TIERS order. */
  tierNames: ['Settlers', 'Craftsfolk', 'Merchants', 'Patrons'],
  /** What a household still lacks for the next tier, by need (inspector). */
  missing: {
    food: 'bread and another kind of food',
    savings: 'a little more put by',
    charm: 'a prettier street',
    evenings: 'good evenings out',
    social: 'a tavern nearby',
    health: 'a herbalist nearby',
    education: 'a school nearby',
    home: 'a cottage to grow into a townhouse (a flat over a shop stays a flat)',
    clinic: 'a clinic within reach',
    school: 'a school within reach',
    watched: 'a watched street near the door (a lit lantern, a busy place or a tower)',
  } as Readonly<Record<string, string>>,
  /** The home line per tier (the tier being moved up to); `missing.home` is the fallback. */
  missingHome: {
    craftsfolk: 'a cottage to grow into a townhouse (a flat over a shop stays a flat)',
    merchant: "a townhouse to grow into a Merchants' house",
  } as Readonly<Record<string, string>>,
} as const;
