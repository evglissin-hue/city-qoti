// Simulation constants (docs/spec/02-game-overview.md, 10-world-and-building.md, 16-coop.md).

// Map and units
export const MAP_SIZE = 192;
/** Sub-tile fixed point: 1 tile = 256 units (decor and agent positions). */
export const TILE_FP = 256;
export const CHUNK_SIZE = 16;
export const CHUNKS_PER_SIDE = MAP_SIZE / CHUNK_SIZE;
export const MAX_HEIGHT = 15;
export const DECOR_ROTATIONS = 64;

// Time and calendar
export const TICKS_PER_SECOND = 10;
/** The room emits one turn per TURN_MS of real time; 1 tick per turn at 1x. */
export const TURN_MS = 100;
export const TICKS_PER_HOUR = 200;
export const HOURS_PER_DAY = 24;
export const TICKS_PER_DAY = TICKS_PER_HOUR * HOURS_PER_DAY;
export const DAYS_PER_SEASON = 6;
export const SEASONS_PER_YEAR = 4;
export const DAYS_PER_YEAR = DAYS_PER_SEASON * SEASONS_PER_YEAR;
export const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;
/** Calendar start: Year 1, Spring, day 1, 06:00. */
export const START_HOUR = 6;
/** Inclusive start hour, exclusive end hour; night wraps past midnight. */
export const DAY_PHASES = {
  night: [21, 5],
  dawn: [5, 7],
  day: [7, 18],
  dusk: [18, 21],
} as const;
export const WORK_HOURS = [8, 17] as const;
/**
 * Playtest round five: builders and porters keep at it until 19:00, as builders always have, so
 * a site is not left waiting the whole night for two more hours of work.
 */
export const BUILD_HOURS = [8, 19] as const;
/**
 * The hour of the night's growth pass, which retools, gives farms their fields and starts sites
 * (docs/spec/13-ledger.md, Zoning and growth).
 */
export const GROWTH_NIGHT_HOUR = 1;
/**
 * The owner's playtest of 2026-12-09: the day's growth passes, one on each hour from the first
 * to the last, inclusive, inside the builders' day. They only start sites, and every site they start
 * is borrowed from the coming night's allowance, so over a day and the night after it the town starts
 * no more than the night alone would. P2's midday pass added starts instead and moved the tuned years
 * (`docs/build/cycle-p2-playtest.md`, As built).
 */
export const GROWTH_DAY_HOURS = [9, 16] as const;
/**
 * Whether the day passes run at all. On, in the form the master's round measured: from Village
 * rank (GROWTH_DAY_FROM_RANK), only while a builder has no site (GROWTH_DAY_IDLE_BUILDER), only on
 * lots cut since the night's pass (GROWTH_DAY_FRESH_LOTS) and only on materials the stores can spare
 * (GROWTH_DAY_OWN_MATERIALS). Without those guards a start half a day sooner beside the players'
 * first essentials moved the whole tuned year (charters late, towns in debt); with them the charter
 * days hold on all six bench seeds and no seed has a lean day (`docs/build/cycle-p2-playtest.md`,
 * P9C, has the tables). Off, growth runs at 01:00 only, as before P9C.
 */
export const GROWTH_BY_DAY: boolean = true;
/** Whether a day's pass starts homes only (businesses wait for the night); tried, off. */
export const GROWTH_DAY_HOMES_ONLY: boolean = false;
/**
 * The master's round: the rank from which the day passes run. A hamlet's builders plan by night
 * as they always have, so the first days, where a start half a day sooner beside the players' first
 * essentials moved the whole year, play exactly as before; the Village charter brings starts by day
 * (its unlock list names 'builders-by-day' for the players, but growth asks the rank, so a Village
 * claimed before P9C builds by day too). 'hamlet' means from the first morning.
 */
export const GROWTH_DAY_FROM_RANK: 'hamlet' | 'village' | 'town' | 'city' = 'village';
/**
 * Whether a day's start waits for a builder with no site (growth's buildersIdle), so it never
 * takes builders from the sites in hand. From Village rank without it (and without the two rules
 * below), oak's town ended day 70 at 99 folk.
 */
export const GROWTH_DAY_IDLE_BUILDER: boolean = true;
/**
 * The master's round: whether a day's pass starts only on lots cut since the night's pass. The
 * night has not looked at such a lot yet, so a start on it answers the players ("I zoned it today,
 * the builders came today") without refilling the town's site slots through the day, which grew
 * towns faster than their treasuries followed. A lot the night passed over waits for the night.
 */
export const GROWTH_DAY_FRESH_LOTS: boolean = true;
/**
 * The master's round: whether a day's start needs its materials in the town's own stores. The
 * night may start one site a kind on timber the carrier buys; by day that pulled a poor town's
 * purchases forward and into debt (birch: 6 days in the red became 28, and its lanes test failed),
 * so a site that would go up on bought timber waits for the night as before.
 */
export const GROWTH_DAY_OWN_MATERIALS: boolean = true;
/**
 * Playtest round five: from 22:00 to 06:00, while the town sleeps, each turn runs this many times
 * the ticks, so the night passes quickly at any speed.
 */
export const NIGHT_HOURS = [22, 6] as const;
export const NIGHT_HURRY = 3;
/** Day 6 of each season, 18:00 to 22:00. */
export const FESTIVAL = { day: 6, from: 18, to: 22 } as const;
export const MAX_SPEED = 3;
export const DEFAULT_SPEED = 1;

// Sync
export const HASH_EVERY_TURNS = 50;
export const SNAPSHOT_EVERY_TURNS = 300;

// Limits
export const MAX_ROAD_TILES = 256;
export const MAX_REMOVE_IDS = 256;
export const MAX_NOTE_CHARS = 200;
export const MAX_NOTES = 200;
export const MAX_NAME_CHARS = 24;
export const MAX_VALLEY_NAME_CHARS = 32;
export const DECOR_CAP = 6000;
export const DECOR_WARN = 5500;
export const MAX_RUN_SEGMENTS = 64;
/** Decor may not come closer than this to a building footprint (fixed point). */
export const DECOR_BUILDING_MARGIN = 32;

// ---------------------------------------------------------------------------------------------
// Hamlet constants. Values marked (tune) in the spec are tuned in C3X.

/**
 * Index order of Resident.needs. Append-only. I2 appends the tier needs: `goods` (the
 * tier's basket bought at the market), `social` (tavern), `health` (herbalist), `education`
 * (school, children). They weigh nothing until C4A and C4C give them weights; a need a tier does
 * not have stays at 100.
 */
export const NEED_IDS = [
  'food',
  'water',
  'shelter',
  'belonging',
  'beauty',
  'goods',
  'social',
  'health',
  'education',
  // The evenings need (docs/spec/19-evenings.md, Good evenings). It weighs nothing until R2B
  // moves beauty's 15 to it (content.places.needWeight); a newcomer starts at content.places.needStart.
  'evenings',
] as const;
/** Mood weights per need, same order (docs/spec/11-residents.md, Mood). C4A weighs `goods` at 10. */
export const NEED_WEIGHTS: readonly number[] = [25, 15, 20, 15, 15, 10, 0, 0, 0, 0];
/** Lower bounds of mood bands 1 to 4: Unhappy 20, Meh 40, Content 60, Glowing 80. */
export const MOOD_BAND_MIN = [20, 40, 60, 80] as const;
export const MOOD_BAND_NAMES = ['Miserable', 'Unhappy', 'Meh', 'Content', 'Glowing'] as const;
/** Productivity percent by mood band (Miserable to Glowing). */
export const MOOD_PRODUCTIVITY = [50, 75, 90, 100, 110] as const;
/** Tax factor percent by mood band. */
export const MOOD_TAX = [20, 50, 80, 100, 120] as const;

/**
 * Ledger categories, index order of LedgerPeriod.money. Append-only (R1.0 removed the peddler's:
 * the carrier books its buying and selling as imports and exports).
 */
export const LEDGER_CATEGORIES = [
  { id: 'taxes', kind: 'income' },
  { id: 'refunds', kind: 'income' },
  { id: 'upkeep', kind: 'expense' },
  { id: 'construction', kind: 'expense' },
  { id: 'roads', kind: 'expense' },
  { id: 'fields', kind: 'expense' },
  // I2. `book()` moves money across the valley's edge (counted in economy.external);
  // `pay()` moves it between the treasury and households (wages, sales, taxes on wages).
  { id: 'wages', kind: 'expense' },
  { id: 'sales', kind: 'income' },
  { id: 'exports', kind: 'income' },
  { id: 'imports', kind: 'expense' },
  { id: 'loans', kind: 'income' },
  { id: 'interest', kind: 'expense' },
  { id: 'repayments', kind: 'expense' },
  { id: 'subsidies', kind: 'expense' },
  { id: 'terraforming', kind: 'expense' },
  /** Story and Charter rewards from the County. */
  { id: 'grants', kind: 'income' },
  // Festival supplies and takings, the River Dock's boats, commissions' rewards, the
  // Watch's training and gear, visitors' spending (the circus), and fees (market days, the bath house).
  { id: 'festival', kind: 'expense' },
  { id: 'dock', kind: 'income' },
  { id: 'commissions', kind: 'income' },
  { id: 'watch', kind: 'expense' },
  { id: 'visitors', kind: 'income' },
  { id: 'fees', kind: 'income' },
  // Save version 14 pads the saved money arrays for it: a short trade contract's fee for what is missing.
  { id: 'forfeits', kind: 'expense' },
] as const;
export type LedgerCategoryId = (typeof LEDGER_CATEGORIES)[number]['id'];

export const PENNIES_PER_COIN = 100;
/** Standard valley start (docs/spec/02-game-overview.md). */
export const START_TREASURY = 500 * PENNIES_PER_COIN;
export const PANTRY_CAPACITY = 8;
export const MAX_FRIENDS = 5;
export const MAX_HISTORY = 20;
export const MAX_WISHES = 12;
export const WISH_EXPIRY_DAYS = 6;
export const PORTER_CARRY = 4;
export const PORTER_MATCH_EVERY = 20;
export const STALL_RESTOCK_TARGET = 30;
export const FIELD_TILE_COST = 1;
/** Fields grow on almost any open grass; below FIELD_GOOD_FERTILITY the wheat grows more slowly. */
export const FIELD_MIN_FERTILITY = 15;
export const FIELD_GOOD_FERTILITY = 40;
export const MAX_FIELD_TILES = 256;
/**
 * Builder-hours a site takes per hour of its def's `work` (tune). Playtest round three: at 1 two
 * builders raised about one building a day, and sites with every plank in sat waiting for weeks.
 */
export const BUILD_EFFORT = 0.5;
export const MAX_SIGN_CHARS = 24;
/** Undo stack depth per seat (client). */
export const UNDO_DEPTH = 30;
/** A* node expansion cap per search. */
export const MAX_PATH_EXPANSIONS = 20000;

/** Agent frame layout: Float32Array, stride 8, one row per resident outdoors. */
export const AGENT_STRIDE = 8;
/** Field offsets in an agent row: [id, x, z, y, heading, anim, carryGood + 1, flags]. */
export const AgentField = { id: 0, x: 1, z: 2, y: 3, heading: 4, anim: 5, carry: 6, flags: 7 } as const;
/** `cart` rows are carts (state.carts), not residents; carry is the first load good. */
/** I3 adds run (raiders, the Watch turning out, folk hurrying home) and dance (festivals). */
export const AgentAnim = {
  idle: 0,
  walk: 1,
  carry: 2,
  hop: 3,
  work: 4,
  cart: 5,
  run: 6,
  dance: 7,
  sit: 8,
  /** The lamplighter lighting a lamp at the top of his pole (R3F draws it). */
  lightLamp: 9,
} as const;
/** `sit` is a resident seated at a place on the round (AgentPose 'sit'; V3 draws it). */
/** Agent row flags (bubbles and look hints). */
export const AgentFlags = {
  wish: 1,
  happy: 2,
  unhappy: 4,
  sleepy: 8,
  child: 16,
  slow: 32,
  // I3. Raiders, wolves, circus visitors and dock boats ride in the same frame (ids from nextId).
  cold: 64,
  watch: 128,
  raider: 256,
  wolf: 512,
  festival: 1024,
  skating: 2048,
  visitor: 4096,
  /** The lamplighter on his round, with his pole and light (R3A sets it; R3F draws it). */
  lamplighter: 8192,
  /** A guest from the inn, walking the round (view only; the tourism view's guest rows). */
  guest: 16384,
} as const;

/** Resident.flags bits. */
export const ResidentFlags = {
  story: 1,
  leaving: 2,
  hop: 4,
  stuck: 8,
  /** A master of the trade in `Resident.mastery` (19-evenings.md, Masters). */
  master: 16,
} as const;

/** BuildingRuntime.status bits (docs/spec/13-ledger.md, Reports). */
export const BuildingStatus = {
  noWorkers: 1,
  missingInput: 2,
  outputFull: 4,
  noRoad: 8,
  noPorters: 16,
  paused: 32,
  disrepair: 64,
  waitingMaterials: 128,
  waitingBuilders: 256,
  noTrees: 512,
  noFields: 1024,
  /** Waiting for materials for a home upgrade. */
  upgrading: 2048,
  /** A cart shed with no cart road out. */
  noCartRoad: 4096,
  /** A farm whose fields lie ready for the spring sowing (nothing sown or standing). */
  fallow: 8192,
  /** A business with nothing to do (out of season, no raw good, a full shelf): it frees its hands. */
  resting: 16384,
  // Evening streets (docs/spec/19-evenings.md, Evening streets)
  /** A stall or workshop whose door opens onto an evening street: no deliveries from 17:00 to 21:00. */
  eveningStreet: 32768,
  /** A cart shed or store whose cart or barrow waits at the edge of an evening street for 21:00. */
  eveningWait: 65536,
} as const;

// ---------------------------------------------------------------------------------------------
// Village constants (docs/spec/13-ledger.md, 15-progression.md). Values marked (tune)
// in the spec are tuned in C4X.

/** Population tiers, in order (TierId). Index order of per-tier arrays. */
export const TIERS = ['settler', 'craftsfolk', 'merchant', 'patron'] as const;
/** Town ranks, in order (RankId). */
export const RANKS = ['hamlet', 'village', 'town', 'marketTown', 'city'] as const;

/** `zone` map layer values (content.zones layerValue). */
export const Zone = { none: 0, homesLow: 1, homesMedium: 2, shops: 3, crafts: 4, farms: 5 } as const;

/**
 * Daily wages per job tier at wage level 100, pennies, in TIERS order (tune). C4A tuned them down
 * from the spec's 6, 10, 16 and 26 coins so a working household's basket at base prices takes most
 * of its pay (a worker keeps about two people fed). C4X raised them a little (from 3, 5, 8 and
 * 12.50) so most purses do fill toward the 30 coins Craftsfolk put by; more, and the town borrowed
 * what the purses held.
 */
export const WAGES = [350, 575, 900, 1400] as const;
export const WAGE_LEVEL_RANGE = [80, 120] as const;
export const DEFAULT_WAGE_LEVEL = 100;
export const TAX_RATE_RANGE = [0, 30] as const;
export const DEFAULT_TAX_RATE = 10;
export const MAX_SUBSIDY = 50;

/** Market (docs/spec/13-ledger.md, Market and prices). */
export const PRICE_HISTORY_DAYS = 24;
/** Target cover T in days. */
export const TARGET_COVER = 3;
/** Price multiplier curve: [cover / T in hundredths, multiplier in hundredths], interpolated linearly. */
export const PRICE_CURVE: readonly (readonly [number, number])[] = [
  [25, 250],
  [50, 160],
  [75, 120],
  [100, 100],
  [150, 90],
  [200, 80],
  [400, 65],
  [800, 50],
];
/** Each day the price moves this percent of the way to base * m. */
export const PRICE_SMOOTHING = 25;
/** Prices stay within these percents of base. */
export const PRICE_CLAMP = [40, 300] as const;

/** Trade (docs/spec/13-ledger.md, Trade). */
export const TRADE_BUY_PERCENT = 120;
export const TRADE_SELL_PERCENT = 85;
/** Drift: permille step up to 20 a day, bounded. Impact: permille per unit, recovery percent a day. */
export const DRIFT_STEP = 20;
export const DRIFT_RANGE = [700, 1400] as const;
export const IMPACT_PER_UNIT = 5;
export const IMPACT_RECOVERY = 10;
export const TRADE_LOG_MAX = 60;

/** Loans: interest per season in percent, and the credit limit in coins per resident (tune). */
export const LOAN_RATE = 5;
export const CREDIT_PER_RESIDENT = 20;
export const CREDIT_MIN = 200;
/** What the County Bank lends in all, coins, by rank in RANKS order (500, 1,500, 4,000). */
export const LOAN_LIMITS = [0, 500, 1500, 4000, 4000] as const;

/** Zoning and growth. */
export const LOT_MIN = 2;
export const LOT_MAX = 3;
export const MAX_ZONE_TILES = 256;

/** Streets and traffic. Cart passes per hour before slowing, and the slowest factor. */
export const CART_CAPACITY = 16;
export const TRAFFIC_SLOWDOWN_MAX = 2;

/** Terraforming: tiles per command and coins per level per tile (tune). */
export const TERRAFORM_MAX_TILES = 64;
export const TERRAFORM_COST = 2;

/** Tiers: days in a row to upgrade a home, and to slide back. */
export const TIER_UP_DAYS = 3;
export const TIER_DOWN_DAYS = 4;

/** Plans and requests. */
export const MAX_PLANS = 40;
export const MAX_PLAN_ITEMS = 64;
export const MAX_PLAN_NAME_CHARS = 40;
export const MAX_COMMENT_CHARS = 200;
export const MAX_COMMENTS = 30;
export const MAX_REQUESTS = 60;

/** Life events. */
export const APPRENTICE_DAYS = 6;
export const SEASIDE_YEARS = 20;

// --- Seasons and the Watch. docs/spec/14-challenge.md, 12-hearth.md ---------------------

/** Season ids in SeasonIndex order (content.seasons). */
export const SEASON_IDS = ['spring', 'summer', 'autumn', 'winter'] as const;
/** Habitats in NatureState.habitats order. */
export const HABITAT_IDS = ['pollinator', 'wetland', 'hedgerow', 'woodland', 'meadow', 'garden'] as const;
/** Weather days forecast ahead (two with the Barometer). */
export const WEATHER_FORECAST_DAYS = 2;
/** The river freezes from this day of winter. */
export const RIVER_FREEZE_DAY = 2;
/** Firewood a household burns per winter day (cold snaps double it). */
export const WARMTH_PER_HOUSEHOLD = 1;
/** Festivals: goods on the menu, and festivals remembered. */
export const FESTIVAL_MENU_MAX = 4;
export const FESTIVAL_HISTORY_MAX = 8;
/** Renown: entries kept in the log. */
export const RENOWN_LOG_MAX = 20;
/** Threats: raids remembered, and the Watch's training range in percent. */
export const RAID_HISTORY_MAX = 12;
export const WATCH_TRAINING = [100, 160] as const;
export const WATCH_POSTURE_MAX = 3;
/** The last raids the Watch's morale counts, and its board remembers. */
export const WATCH_MORALE_RAIDS = 3;
/** Raiders: starting morale and the units each carries (14-challenge.md, Raid resolution). */
export const RAIDER_MORALE = 10;
export const RAIDER_CARRY = 8;
/**
 * The first days guide ends by this day at the latest (absolute day index). The end of the
 * first summer (it was day 6): the lists stay up while a pair finds its feet, and three days of Food
 * put by is seldom a first-week matter.
 */
export const GUIDE_LAST_DAY = 12;

// --- The zones-first Ledger. docs/spec/13-ledger.md; 20-architecture.md, R1 contracts ----

/** The five families, in the order of every per-family array (rule 4: five balances). */
export const GOOD_FAMILIES = ['food', 'fuel', 'materials', 'wares', 'treats'] as const;
/** The four demand bars, in DemandState order. */
export const DEMAND_KINDS = ['homes', 'shops', 'workshops', 'farmland'] as const;

/**
 * The carrier's defaults by family, in GOOD_FAMILIES order: its rule in a Hamlet and from Village
 * rank (a rule the Ledger set keeps), the reserve (days of cover; Materials: units beyond what open
 * sites need) and whether it sells what is over twice the reserve (off for Fuel and Materials).
 */
export const CARRIER_DEFAULTS: readonly {
  hamlet: 'always' | 'essentials' | 'never';
  village: 'always' | 'essentials' | 'never';
  reserve: number;
  sell: boolean;
}[] = [
  { hamlet: 'always', village: 'always', reserve: 3, sell: true },
  { hamlet: 'always', village: 'always', reserve: 3, sell: false },
  { hamlet: 'essentials', village: 'essentials', reserve: 20, sell: false },
  // Essentials in a Hamlet (never Wares or Treats themselves, only a maker's raw good), so the
  // first workshop's surplus sells: on Never a hamlet's cider piled up unsold while it went broke.
  { hamlet: 'essentials', village: 'always', reserve: 1, sell: true },
  { hamlet: 'essentials', village: 'always', reserve: 1, sell: true },
];
/** The most a family's reserve may be set to, in GOOD_FAMILIES order (days; Materials: units). */
export const CARRIER_RESERVE_MAX = [30, 30, 500, 10, 10] as const;
/** The carrier's daily import budget: the default and the most it may be set to, in coins. */
export const CARRIER_BUDGET = 40;
export const CARRIER_BUDGET_MAX = 1000;
/** The hour the carrier reaches the valley gate. */
export const CARRIER_HOUR = 10;
/** Days of what the carrier bought and sold kept in state (today and the three before). */
export const CARRIER_DAYS = 4;
/** The peddler's terms before a Trading Post stands: units a day, percent paid and taken of the regional price. */
export const PEDDLER_TERMS = { units: 20, buy: 140, sell: 60 } as const;
/** The County tab's cap, coins a resident. */
export const TAB_PER_RESIDENT = 20;

/** The season plan: the winter reserve's default and most, in days. */
export const WINTER_RESERVE_DAYS = 8;
export const WINTER_RESERVE_MAX = 30;

/** Business levels: 1 to 3. */
export const BUSINESS_LEVEL_MAX = 3;
/** A porter's load with Wheelbarrows (8, was 6). */
export const WHEELBARROW_CARRY = 8;

// ---------------------------------------------------------------------------------------------
// The evening round (docs/spec/19-evenings.md). Structure only: every tunable number is in
// content (content.places, content.gaps), so R2X tunes in one file.

/** Index order of a place's kinds (PlaceKind). Append-only. */
export const PLACE_KINDS = ['sit', 'eat', 'view', 'play', 'meet', 'walk'] as const;
/** Index order of gap kinds (GapKind) and content.gaps. Append-only; `shortOfSupplies` is R3's, `darkDoor` P12's. */
export const GAP_KINDS = [
  'nothingToSell',
  'nobodyPasses',
  'nowhereToGo',
  'shortOfSupplies',
  'darkDoor',
] as const;
/** Evenings a place remembers (PlaceState's arrays) and the town keeps (EveningsState.history), and days a closed gap stays listed. */
export const PLACE_EVENINGS = 6;
/** Longest name a seat may give a place or a street (place.rename, road.rename). */
export const MAX_PLACE_NAME_CHARS = 40;
/** Footfall saturates here (16 bits a tile). */
export const FOOTFALL_MAX = 65535;
/** Footfall halves at this hour each day. */
export const FOOTFALL_HALVE_HOUR = 4;
/** RoundStop.flags bits: what happened at a stop. */
export const RoundFlags = {
  /** They got there. */
  arrived: 1,
  /** They took a seat. */
  seated: 2,
  /** They stood (no seat left): 10 off the evening. */
  standing: 4,
  /** Neither seat nor standing room: they went on to their next choice, or home. */
  turnedAway: 8,
  /** A friend was there. */
  friend: 16,
  /** They bought a treat there (or passing on the way). */
  treat: 32,
  /** Rain kept them from it (an open-air place). */
  rained: 64,
} as const;

// ---------------------------------------------------------------------------------------------
// Masters and the Town Book (docs/spec/19-evenings.md). Structure only: every tunable number
// is in content (content.supplies, content.mastery, content.townBook).

/** Index order of supply kinds (SupplyKind): PlaceState.supplied's arrays. Append-only. */
export const SUPPLY_KINDS = ['nightly', 'evening', 'season', 'outlet', 'well'] as const;
/** Index order of how pieces rest (RestKind). Append-only. */
export const REST_KINDS = ['unlit', 'cold', 'bare', 'faded', 'dry'] as const;
/** Index order of the Town Book's leanings (Leaning): TownBookView.leanings. Append-only. */
export const LEANINGS = ['industry', 'gardens', 'pilgrimage'] as const;
/** Pairs each door keeps of each good in the thread counts (R3D bounds them: the strongest stay). */
export const THREAD_PAIRS_PER_DOOR = 8;

// --- One valley. docs/build/cycle-p12-one-valley.md ---------------------------------

/** Why a tile is watched: the bits of a WatchedFlags byte (contracts/onevalley.ts; systems/threats/watched.ts). */
export const WATCHED = {
  /** On or next to a lantern lit tonight. */
  lit: 1,
  /** Within reach of a place with a crowd on its seats right now. */
  folk: 2,
  /** Within reach of a Watch member at their guard point during a raid. */
  post: 4,
  /** In the range of a tower with a crew during a raid. */
  tower: 8,
  /** Within reach of a place that drew a crowd on the last closed evening (what tonight should bring). */
  usual: 16,
} as const;
/** Eyes on the tile this tick: what a raider or the scout meets. */
export const WATCHED_NOW = WATCHED.lit | WATCHED.folk | WATCHED.post | WATCHED.tower;
/** What the town expects of tonight, for a judgment made before the evening fills. */
export const WATCHED_TONIGHT = WATCHED.lit | WATCHED.usual | WATCHED.post | WATCHED.tower;
/** The five leans (LeanId), in the order the New Valley screen and content.leans list them. Append-only. */
export const LEAN_IDS = ['river', 'plain', 'works', 'garden', 'shrine'] as const;
/** The troubles that leave a mark (MarkKind), in the order of state.marks. Append-only. */
export const MARK_KINDS = ['flood', 'raid', 'wolves'] as const;

// ---------------------------------------------------------------------------------------------
// Two at the table (docs/spec/23-two-at-the-table.md). Structure only: every tunable number is in
// content.

/** Index order of the card's lanes (TableLane). */
export const TABLE_LANES = ['hearth', 'ledger', 'both'] as const;
/** Index order of the three that take a turn (WildPower): `WildsState.regard` and `moves`. Append-only. */
export const WILD_POWERS = ['river', 'wood', 'hill'] as const;
/** What a turn-out answers (TurnOutKind). Append-only. */
export const TURN_OUT_KINDS = ['flood', 'frost', 'raid'] as const;
/** The Chronicle kind of a business opened by a place that called its trade (content's `tradeCalled`). */
export const TRADE_CALLED_KIND = 'trade-called';
