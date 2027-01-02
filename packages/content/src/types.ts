// Content contract (docs/spec/31-parallel-development.md): additive changes only during parallel waves.
// Ids are kebab-case and stable forever, because saves reference them. R1.0 (the zones-first
// contracts, the one cycle allowed to remove) cut the chain economy's goods, methods and callings
// and added families, trades and specialized buildings: docs/spec/20-architecture.md, R1 contracts.

import type { DressingRule } from './dressingRules';

/** Which lens a piece belongs to. Shared pieces show in both lens toolbars. */
export type ContentLane = 'hearth' | 'ledger' | 'shared';

/**
 * Reserved for I4 (docs/spec/18-eras.md, Data): the Old Age, the Age of Steam (Town) and the
 * Bright Age (City). Defs list the eras they belong to in `eras`; no data or sim state yet.
 */
export type Era = 'old' | 'steam' | 'bright';

/** Reference to a procedural art kit in packages/art (one kit per def in I0). */
export interface ArtRef {
  kit: string;
  params?: Record<string, number | string | boolean>;
}

/** What placing or building something costs. Sandbox valleys ignore costs; I1 fills them in. */
export interface Cost {
  coins?: number;
  /** Goods by content id and quantity. A list, not a record, so the sim never iterates object keys. */
  goods?: [good: string, qty: number][];
}

export type DepositKind = 'stone' | 'clay' | 'sand' | 'coal';

/** Def-specific placement rules, checked by canPlaceBuilding with the matching reason code. */
export type PlacementRule =
  /** At least one footprint tile touches water; footprint tiles may stand on the water edge. NEEDS_WATER_EDGE. */
  | { kind: 'waterEdge' }
  /** At least one (or `minTiles`, C3.0 addition) footprint tile lies on this deposit. NEEDS_DEPOSIT. */
  | { kind: 'deposit'; deposit: DepositKind; minTiles?: number }
  /** Average fertility over the footprint is at least `min` (0 to 100). NEEDS_FERTILITY. */
  | { kind: 'fertility'; min: number }
  /** Every footprint tile height lies within the range (0 to 15). TOO_STEEP. */
  | { kind: 'height'; min?: number; max?: number }
  // The site rules of specialized buildings (docs/spec/10-world-and-building.md, From the
  // redesign; 13-ledger.md, Land and specialized buildings). R1B checks them in canPlaceBuilding.
  /** At least `trees` mature trees within `within` tiles of the footprint (Forester's Lodge). NEEDS_WOODS. */
  | { kind: 'woods'; trees: number; within: number }
  /** The door on the river's edge, not a pond's (Sawmill, River Dock). NEEDS_RIVER. */
  | { kind: 'river' }
  /** No other building within `clear` tiles of the footprint (Windmill). NEEDS_OPEN_GROUND. */
  | { kind: 'openGround'; clear: number }
  /** A road at the door, of one of these kinds (any road when absent). NEEDS_ROAD. */
  | { kind: 'road'; roads?: ('path' | 'lane' | 'street')[] }
  /** Within `within` tiles of the valley road, the road that runs to the valley gate (Trading Post). NEEDS_VALLEY_ROAD. */
  | { kind: 'valleyRoad'; within: number }
  /** A windmill or sawmill within `within` tiles of the footprint (the steam mill drives it). NEEDS_MILL. */
  | { kind: 'mill'; within: number };

export interface BuildingDef {
  id: string;
  name: string;
  lane: ContentLane;
  category: 'home' | 'production' | 'storage' | 'service' | 'civic' | 'landmark' | 'defense';
  /** Footprint in tiles at rotation 0. */
  size: [w: number, d: number];
  /** Entrance tile inside the footprint at rotation 0 (entrance faces south, +z). */
  entrance: [dx: number, dz: number];
  placement?: PlacementRule[];
  cost?: Cost;
  /** Coins per in-game day. */
  upkeep?: number;
  art: ArtRef;
  // I1 additions. All optional, so sandbox-only defs stay valid.
  /** Jobs at this building and who fills them. `tier`: the tier of the job (default settler). */
  jobs?: { count: number; role: JobRole; tier?: TierName };
  /** Homes: households and residents it holds. */
  housing?: { households: number; residents: number };
  /** Storage capacity in units, all goods together (storehouse 800, granary 1,200, market stall 40). */
  storage?: number;
  /** Area services: water (well), food outlet (market stall), logistics (storehouse range). */
  coverage?: Coverage[];
  /**
   * Production methods. A specialized building has at most one (the quarry cuts stone, the
   * Brickworks fires brick); a business runs its trade's method instead (TradeDef.method), so
   * nothing switches methods any more.
   */
  methods?: ProductionMethod[];
  /** Builder-hours of work to finish construction (standard valleys). */
  work?: number;
  /** Output buffer capacity per good (default 10; farms 30). */
  outputBuffer?: number;
  /** Charm sources at the building (well comfort, workshop noise). */
  charm?: CharmSource[];
  /** Behavior tags: 'workshop', 'smelly', 'outlet', 'storehouse', 'farm', 'builders'. A business also answers to its trade id. */
  tags?: string[];
  /** Which valley modes offer it in the toolbar (default both). */
  modes?: ValleyMode[];
  /** Homes: the population tier it houses (default settler). */
  tier?: TierName;
  /** Grown on lots of this zone; hidden from the build picker unless `handPlaced`. */
  grows?: { zone: string; weight?: number; handPlaced?: boolean };
  /** Upgrades in place to this def when its household reaches the next tier, consuming the goods. */
  upgradesTo?: { def: string; goods: [good: string, qty: number][] };
  /**
   * Rank or innovation needed before it can be placed or grown. Playtest round six addition:
   * `built`, buildings the town must have standing first ([def, how many]); since R1 only the
   * Builder's Yard uses it (after four cottages).
   */
  requires?: {
    rank?: RankName;
    innovation?: string;
    built?: [def: string, count: number][];
    /** Only once a story's reward has unlocked it (hearth.unlocked holds the def id). */
    story?: boolean;
    /** Renown level needed (the River Dock waits for renown 1). */
    renown?: number;
  };
  /** Defense pieces (docs/spec/14-challenge.md, Defenses; C5D fills the numbers). */
  defense?: DefenseDef;
  /** Module slots for customization phase 2: [slot, how many]. */
  moduleSlots?: [slot: ModuleSlot, count: number][];
  /**
   * Playtest round seven: the kit draws window boxes on its own unless the player says otherwise
   * (hand-placed homes only), so an unset `custom.windowBoxes` means on, with the charm they bring.
   */
  boxesByDefault?: boolean;
  /** Eras this building belongs to (18-eras.md); absent means every era. Reserved, filled in I4. */
  eras?: Era[];
  // R1 additions. docs/spec/13-ledger.md, Land and specialized buildings.
  /**
   * A specialized building: hand-placed, tied to the ground by its site rule (`placement`), and
   * shelved apart in the Build picker. The thirteen of 13-ledger.md; content tests check each has a
   * site rule.
   */
  specialized?: true;
  /** Walking distance along roads, in tiles, that it serves (24 unless noted). */
  reach?: number;
  /** How many businesses (or homes) it serves in its reach: the Windmill's 2 bakers. */
  capacity?: number;
  /** The capacity when it stands this many levels above the ground around it (the Windmill: 4 at 4). */
  raisedCapacity?: [levels: number, capacity: number];
  /** Trade ids that may set up only in its reach (the Windmill enables 'baker'). */
  enables?: string[];
  /** The families its storage takes (the Granary Food; the Storehouse the other four); all when absent. */
  stores?: GoodFamily[];
  // R2 additions. docs/spec/19-evenings.md, Places.
  /** A host on the evening round: its room and kinds (tavern, Bath House, Market Square, stall, well). */
  host?: HostDef;
  // R3 additions (for R3H: specialized buildings that grow with success).
  /**
   * The levels a specialized building may climb (`Building.level`, 1 to 3), as businesses do: a bigger
   * building with a bigger crew, reach, store or room, never a multiplier (13-ledger.md, Levels).
   * Absent: it stays at level 1.
   */
  levels?: SpecializedLevelsDef;
}

/**
 * What each level of a specialized building is (`BuildingDef.levels`). Each array holds one
 * entry a level, level 1 first; a field left out keeps the building's own value at every level.
 */
export interface SpecializedLevelsDef {
  /** Hands at each level (`jobs.count` at level 1). */
  crew?: number[];
  /** Reach in tiles at each level (the Forester's wood, the Market Stall's food reach). */
  reach?: number[];
  /** Storage in units at each level (the Granary, the Storehouse). */
  storage?: number[];
  /** Businesses it serves in its reach at each level (the Windmill's bakers). */
  capacity?: number[];
  /**
   * The master's ruling of 2026-11-22: for `full`, the share of its level's storage, in
   * percent, a store holds on a good day toward each next level, level 2 first (a third, then half).
   */
  fullShare?: number[];
  /**
   * What a good day is, toward the next level: its goods `carried` off (the Quarry, the Fishery, the
   * Forester's Lodge), `customers` served (the Market Stall), everything it serves `served` (the Windmill:
   * every baker in reach had grain), or `full` (a store at least half full with every porter at work).
   */
  good?: 'carried' | 'customers' | 'served' | 'full';
}

/**
 * What a place is for (docs/spec/19-evenings.md, Places: Kinds). Index order is the sim's
 * PLACE_KINDS; append-only.
 */
export type PlaceKind = 'sit' | 'eat' | 'view' | 'play' | 'meet' | 'walk';

/** A building that is a place on the evening round (docs/spec/19-evenings.md, Hosts). */
export interface HostDef {
  /** Seats (tavern 12, Bath House 8). */
  seats: number;
  /** Standing room where folk gather on their feet (a well 4, a stall 4). */
  standing: number;
  /** What it offers (the tavern sits, eats and meets). */
  kinds: PlaceKind[];
  /** Under a roof: rain spares it. */
  sheltered?: boolean;
  /** Heated: winter spares it. */
  warm?: boolean;
  // I4, absent until used (docs/build/i4-wave-notes.md, Rulings 37 and 38).
  /** Rooms for guests (the inn): how many guests it can put up a night. */
  rooms?: number;
  /**
   * Residents with one of these traits like it more on the round (the library and the Bookish): the
   * taste adds `bonus` for them, and nothing for anyone else.
   */
  favoredBy?: { traits: string[]; bonus: number };
}

export interface DecorDef {
  id: string;
  name: string;
  lane: ContentLane;
  /** Collision radius in sub-tile fixed point (1 tile = 256). */
  radius: number;
  /** Placed as runs of 1-tile segments along a dragged line (fences, walls, hedges). */
  linear?: boolean;
  /** May stand on path and lane tiles. */
  onRoad?: boolean;
  /** May stand on water tiles. */
  onWater?: boolean;
  /** Walkers route around it. */
  blocksWalking?: boolean;
  tags: string[];
  art: ArtRef;
  /** Charm sources (bench comfort, lantern light, flowers nature). */
  charm?: CharmSource[];
  /** Coins in standard valleys. */
  cost?: Cost;
  /** Hidden from the toolbar until a pattern (or another unlock) names it in hearth.unlocked. */
  locked?: boolean;
  /** A temporary festival piece: removed the morning after unless kept, when keepable. */
  festival?: { keepable?: boolean };
  /** Raiders crossing it are slowed by this many percent (fence 20, hedge 30; C5D). */
  slows?: number;
  /** Eras this piece belongs to (18-eras.md); absent means every era. Reserved, filled in I4. */
  eras?: Era[];
  // R2 additions. docs/spec/19-evenings.md, Places (every number tunes).
  /** Room for sitters (bench 2, curved bench 3, ring bench 4, cafe table 4); content tests check every seat piece has some. */
  seats?: number;
  /** The seats are for children only (swing, see-saw): grown-ups never take them. */
  childSeats?: true;
  /** Room for folk on their feet where they gather (a fire 8). */
  standing?: number;
  /** A fire: the place it stands in is warm (bonfire, brazier). */
  warm?: true;
  // R3 additions. docs/spec/19-evenings.md, Supplies (every number tunes).
  /**
   * What the piece draws on to be at its best, and how it rests without it (lanterns burn candles,
   * fires firewood, cafe tables the outlet beside them, festival cloth fades, fountains want a well).
   * Absent: it needs nothing. From Village rank; in a Hamlet every piece is supplied for nothing.
   */
  supply?: SupplyDef;
  /**
   * A locked piece's one line on how to earn it, for the picker (warm and short). Absent: the picker
   * says it from the unlock path (a Pattern Book page, the Charter, a master, a festival).
   */
  earn?: string;
}

/**
 * How a supplied piece rests without its supply (docs/spec/19-evenings.md, Supplies). It
 * stays where it is, costs nothing and loses only this: an unlit lantern its night charm, night draw
 * and deterrence; a cold fire its place's warmth; a bare table what it serves (seats only); faded
 * cloth and a dry fountain half their charm. Index order is the sim's REST_KINDS; append-only.
 */
export type RestKind = 'unlit' | 'cold' | 'bare' | 'faded' | 'dry';

/**
 * How a piece is supplied. Index order is the sim's SUPPLY_KINDS; append-only.
 * - nightly: `good`, one unit a night for every `per` pieces (lanterns: a candle for every 8);
 * - evening: `qty` of `good` on an evening someone comes to its place, in `seasons` (a fire's firewood);
 * - season: `qty` of `good` when put up, once a season (festival cloth);
 * - outlet: an outlet within `radius` with Treats on its shelf, read live (cafe and festival tables);
 * - well: a well within `radius` tiles (fountain, birdbath).
 */
export type SupplyKind = 'nightly' | 'evening' | 'season' | 'outlet' | 'well';

/** A supplied piece's supply (DecorDef.supply). Content validation checks each kind's fields. */
export interface SupplyDef {
  kind: SupplyKind;
  /** nightly, evening, season: the good it burns or wears (a content good id). */
  good?: string;
  /** evening, season: units drawn each time; nightly: units a night for `per` pieces (1). */
  qty?: number;
  /** nightly: pieces one `qty` supplies a night (lanterns 4). */
  per?: number;
  /** evening: the season indexes it burns in (autumn and winter; the thaw ends winter's). */
  seasons?: number[];
  /** outlet, well: tiles to the outlet or the well. */
  radius?: number;
  /** How it rests without its supply. */
  rests: RestKind;
}

export interface RoadDef {
  id: string;
  name: string;
  lane: ContentLane;
  /** Value stored in the `road` map layer (1 path, 2 lane, 3 street, 4 avenue). */
  layerValue: number;
  cost?: Cost;
  /** Carts may use it; carts never use paths. */
  carts?: boolean;
  /** Cart passes per hour before carts slow down (lane 30, street 80). */
  capacity?: number;
  /** Rank or innovation needed (streets need Cobbles). */
  requires?: { rank?: RankName; innovation?: string };
  /** Charm noise the road itself gives its tile, fading over the next (cobbles and bustle). */
  noise?: number;
  /** Eras this road belongs to (18-eras.md); absent means every era. Reserved, filled in I4. */
  eras?: Era[];
}

/** The forest trees' ids (the sim's `TreeSpecies`, which content cannot import, is the same union). */
export type TreeId = 'oak' | 'birch' | 'pine' | 'willow' | 'maple' | 'poplar' | 'rowan';

/** The shape of a tree's mark on the paper map (`worker/endpaperGlyphs.ts` draws each). */
export type TreeGlyphShape = 'broad' | 'slim' | 'cone' | 'weeping' | 'round' | 'column' | 'small';

/**
 * Where worldgen sets a species (`map/worldgen.ts`): `wood` the classic three, picked by height
 * as they always were; `waterside` on the fringe trees nearest water; `broadleaf` in place of some
 * of the oaks and birches of the middle heights; `conifer` in place of some of the pines higher up;
 * `planted` never (only the Tree tool and patterns set it).
 */
export type TreeHabitat = 'wood' | 'waterside' | 'broadleaf' | 'conifer' | 'planted';

export interface TreeDef {
  id: string;
  name: string;
  /** Species index used by the `tree` map layer (value = species * 8 + stage). */
  species: number;
  deciduous: boolean;
  art: ArtRef;
  // Everything the code used to keep in its own "1 oak, 2 birch, 3 pine" lists.
  /**
   * The crown shader's kind (the `tkind` vertex attribute, `render/treeMaterial.ts`): how its leaves
   * are cut, how it turns in autumn, whether it blossoms or berries, how it sways. 0 oak, 1 evergreen,
   * 2 birch, 3 willow, 4 maple, 5 poplar, 6 rowan.
   */
  shade: number;
  /** What lies under it in a wood: leaves that turn with the autumn, or needles that keep their brown. */
  litter: 'leaf' | 'needle';
  /** Its mark on the paper map: a shape, and the `endpaperInk` key of its fill (with `<key>Dark` beside it). */
  glyph: { shape: TreeGlyphShape; ink: string };
  /** The first word of a street lined with them ("Rowan Lane"). */
  streetWord: string;
  /** One line for hover and the inspector, about the tree rather than its age. */
  line: string;
  /** Where worldgen sets it, if anywhere; the lodge replants from the wild ones. */
  habitat: TreeHabitat;
}

/** Everything the sim and client need from content, with id lookups. */
export interface Content {
  buildings: readonly BuildingDef[];
  decor: readonly DecorDef[];
  roads: readonly RoadDef[];
  trees: readonly TreeDef[];
  buildingById: ReadonlyMap<string, BuildingDef>;
  decorById: ReadonlyMap<string, DecorDef>;
  roadById: ReadonlyMap<string, RoadDef>;
  treeById: ReadonlyMap<string, TreeDef>;
  /**
   * A good's index in this list is its index in every per-good array. R1 fixed the sixteen goods in
   * the order of docs/spec/13-ledger.md (Goods: families and flavors); append-only from here.
   */
  goods: readonly GoodDef[];
  goodById: ReadonlyMap<string, GoodDef>;
  /** Good id to its index in `goods`. */
  goodIndex: ReadonlyMap<string, number>;
  species: readonly SpeciesDef[];
  speciesById: ReadonlyMap<string, SpeciesDef>;
  traits: readonly TraitDef[];
  traitById: ReadonlyMap<string, TraitDef>;
  /** Shared family name pool. */
  familyNames: readonly string[];
  wishes: readonly WishTemplate[];
  /** The wishes only a founding family makes, on the morning it arrives (`GuideDef.asks`). */
  foundingWishes: readonly WishTemplate[];
  /** Both of them, by id. */
  wishById: ReadonlyMap<string, WishTemplate>;
  patterns: readonly PatternDef[];
  patternById: ReadonlyMap<string, PatternDef>;
  achievements: readonly AchievementDef[];
  achievementById: ReadonlyMap<string, AchievementDef>;
  chronicle: readonly ChronicleTemplate[];
  chronicleByKind: ReadonlyMap<string, ChronicleTemplate>;
  /** Customization swatches by group (docs/spec/17-presentation.md palette names). */
  swatches: readonly SwatchDef[];
  zones: readonly ZoneDef[];
  zoneById: ReadonlyMap<string, ZoneDef>;
  /** Zone def by its `zone` layer value. */
  zoneByValue: ReadonlyMap<number, ZoneDef>;
  baskets: readonly NeedsBasket[];
  basketByTier: ReadonlyMap<string, NeedsBasket>;
  /** Favorite flavors by species and trait, sorted by `who` then `good`. */
  flavorLikes: readonly FlavorLike[];
  neighbors: readonly NeighborDef[];
  neighborById: ReadonlyMap<string, NeighborDef>;
  /** Innovation state in saves is keyed by id, so this list is alphabetical like the rest. */
  innovations: readonly InnovationDef[];
  innovationById: ReadonlyMap<string, InnovationDef>;
  charters: readonly CharterDef[];
  charterById: ReadonlyMap<string, CharterDef>;
  stories: readonly StoryArc[];
  storyById: ReadonlyMap<string, StoryArc>;
  carts: readonly CartDef[];
  cartById: ReadonlyMap<string, CartDef>;
  /** District styles grown buildings are drawn in. */
  styles: readonly DistrictStyleDef[];
  styleById: ReadonlyMap<string, DistrictStyleDef>;
  /** In SeasonIndex order. */
  seasons: readonly SeasonDef[];
  weather: readonly WeatherDef[];
  weatherById: ReadonlyMap<string, WeatherDef>;
  events: readonly EventDef[];
  eventById: ReadonlyMap<string, EventDef>;
  festivals: readonly FestivalDef[];
  festivalById: ReadonlyMap<string, FestivalDef>;
  twists: readonly FestivalTwistDef[];
  twistById: ReadonlyMap<string, FestivalTwistDef>;
  wildlife: readonly WildlifeDef[];
  wildlifeById: ReadonlyMap<string, WildlifeDef>;
  threats: readonly ThreatDef[];
  threatById: ReadonlyMap<string, ThreatDef>;
  modules: readonly ModuleDef[];
  moduleById: ReadonlyMap<string, ModuleDef>;
  /** The six habitats in HABITAT_IDS order, and what scores each. */
  habitats: readonly HabitatDef[];
  habitatSources: readonly HabitatSource[];
  commissions: readonly CommissionDef[];
  commissionById: ReadonlyMap<string, CommissionDef>;
  /** In level order, 0 to 5. */
  renown: readonly RenownDef[];
  /** The first days guide. */
  guide: GuideDef;
  /** The ladder homes climb on their own, in order (systems/dressing). */
  dressing: readonly DressingStep[];
  /** The dressing layer's rules (dressingRules.ts), look data the sim never reads. */
  dressingRules: readonly DressingRule[];
  /** What a business on a zoned lot can do, alphabetical by id (docs/spec/13-ledger.md, Trades). */
  trades: readonly TradeDef[];
  tradeById: ReadonlyMap<string, TradeDef>;
  /** The evening round's numbers (docs/spec/19-evenings.md), one table so R2X tunes in one file. */
  places: PlacesTuning;
  /** The gaps, in GAP_KINDS order. */
  gaps: readonly GapDef[];
  gapByKind: ReadonlyMap<GapKind, GapDef>;
  // R3 additions. docs/spec/19-evenings.md, Supplies, Masters, The Town Book.
  /** The supplies' numbers (the lamplighter, candles, resting), one table so R3X tunes in one file. */
  supplies: SuppliesTuning;
  /** What each trade's or building's master brings, sorted by `of`. */
  masters: readonly MasterDef[];
  /** By `of`: a trade id or a specialized building's def id. */
  masterByOf: ReadonlyMap<string, MasterDef>;
  /** Masters' numbers (hearts, days, apprentices, the six days' grace). */
  mastery: MasteryTuning;
  /** The Town Book: specialties (pattern and good) and customs, each with a leaning, sorted by id. */
  specialties: readonly SpecialtyDef[];
  specialtyById: ReadonlyMap<string, SpecialtyDef>;
  customs: readonly CustomDef[];
  customById: ReadonlyMap<string, CustomDef>;
  /** The anniversaries a mark's memorial can become (kind 'anniversary'), sorted by id; never in `customs`. */
  anniversaries: readonly CustomDef[];
  anniversaryById: ReadonlyMap<string, CustomDef>;
  townBook: TownBookTuning;
  /** The three callings, earned through the Town Book's leanings (no command picks one), sorted by id. */
  callings: readonly CallingDef[];
  callingById: ReadonlyMap<string, CallingDef>;
  // P7. docs/build/cycle-p7-voice-and-village.md.
  /** Village projects, sorted by id. */
  projects: readonly ProjectDef[];
  projectById: ReadonlyMap<string, ProjectDef>;
  /** The County Show; null until its content lands. */
  show: ShowDef | null;
  // P12. docs/build/cycle-p12-one-valley.md, P12H.
  /** What a valley can lean to (the sim's LEAN_IDS), sorted by id. */
  leans: readonly LeanDef[];
  leanById: ReadonlyMap<string, LeanDef>;
  // I4. docs/build/i4-wave-notes.md.
  /** The eras' words and what each opens. */
  era: EraContent;
  /** The steam mill, coal and smoke. */
  steam: SteamTuning;
  /** The district policies, sorted by id. */
  districtPolicies: readonly DistrictPolicyDef[];
  districtPolicyById: ReadonlyMap<string, DistrictPolicyDef>;
  /** District numbers: how many, restyling, the policies' numbers. */
  districts: DistrictTuning;
  /** Trade contracts. */
  agreements: AgreementTuning;
  /** Guests and the evening's performances. */
  tourism: TourismTuning;
}

// ---------------------------------------------------------------------------------------------
// I1 content types. docs/spec/11-residents.md, 12-hearth.md, 13-ledger.md, 15-progression.md

export type ValleyMode = 'sandbox' | 'standard';

/** Who fills a building's jobs. Porters work at storehouses, builders at the town hall and yard. */
export type JobRole =
  | 'worker'
  | 'builder'
  | 'porter'
  | 'vendor'
  /**
   * The lamplighter, held at the Town Hall beside its builders (docs/spec/19-evenings.md,
   * Supplies): one job for every `SuppliesTuning.lanternsPerLamplighter` supplied lanterns. No
   * building def carries this role; it names the job in views and the jobs code.
   */
  | 'lamplighter';

/**
 * The five families every good belongs to (docs/spec/13-ledger.md, The five rules, rule 4). The
 * order is GOOD_FAMILIES in the sim: per-family arrays are indexed by it.
 */
export type GoodFamily = 'food' | 'fuel' | 'materials' | 'wares' | 'treats';

export interface GoodDef {
  id: string;
  name: string;
  /** Short plural label for tight UI ("veg"). */
  label: string;
  /** Its family. A Food good is eaten (it fills the pantry); a good is a flavor of its family. */
  family: GoodFamily;
  /**
   * From land (true), or made by a workshop from raw goods only (false). A made good is never
   * an input (rule 2; a content test checks every trade and method).
   */
  raw: boolean;
  /** Base price in pennies (100 pennies = 1 coin). */
  basePrice: number;
  /** Units a porter carries in one trip. */
  carry: number;
  /** Spoils after this many days. */
  spoilsDays?: number;
  /**
   * How much of it grows each season (spring, summer, autumn, winter), permille of the
   * gatherer's rate. Absent: the same all year.
   */
  seasons?: [spring: number, summer: number, autumn: number, winter: number];
  /** Art kit for carried bundles and stock piles (packages/art). */
  art?: ArtRef;
  /**
   * The rank from which the valley can have it at all (the Town's tea and glass come with Port
   * Amberly's trade): the books do not list it before then. Absent: from founding.
   */
  rank?: RankName;
}

/**
 * How a building turns inputs into outputs. `kind` picks the production logic:
 * craft (inputs to outputs per cycle), gather (outputs from nothing, for example a quarry or fishery),
 * fell (the Forester's Lodge: fells a mature tree in range), plant (plants a sapling in range),
 * farm (a grain farm: tends field tiles). Specialized buildings carry one in `methods`, trades
 * one in `TradeDef.method`.
 */
export interface ProductionMethod {
  id: string;
  name: string;
  kind: 'craft' | 'gather' | 'fell' | 'plant' | 'farm';
  inputs: [good: string, qty: number][];
  outputs: [good: string, qty: number][];
  /** In-game hours per cycle at full staffing. */
  hours: number;
  /** Workers the method uses (the building's jobs.count unless smaller). */
  workers: number;
  /** Output is per worker present rather than per building (quarry, fishery, Forester's Lodge). */
  perWorker?: boolean;
  /** Tiles: the Forester's Lodge's range, a grain farm's field reach. */
  range?: number;
  /** Bonus in percent at height level `heightMin` or more. */
  heightBonus?: { heightMin: number; percent: number };
}

// --- Trades ----------------------------------------------------------------------------
// docs/spec/13-ledger.md, Zoning and growth (Trades, Choosing a trade, Levels).

/**
 * A trade: what a business on a Farmland, Workshops or Shops lot does. The growth pass picks one
 * for a lot (R1B's trade score); the Ledger may pin one (build.pinRecipe).
 */
export interface TradeDef {
  id: string;
  name: string;
  /** One line for the Businesses book and the picker ("Bread from grain, in a windmill's reach"). */
  blurb: string;
  /** The zone it grows on: a content zone id ('farms', 'crafts' or 'shops'). */
  zone: string;
  /** The building def a business of this trade is ('farmstead', 'workshop', 'corner-shop'). */
  building: string;
  /** The good it makes, or null for a shop. */
  makes: string | null;
  /** The raw goods it takes, none for a land trade or a shop (rule 2: never a made good). */
  from: string[];
  /** How it works at level 1 with its full crew (`workers` is crew[0]); null for a shop. */
  method: ProductionMethod | null;
  /** Shops: the families on its shelf at levels 1, 2 and 3. */
  sells?: [GoodFamily[], GoodFamily[], GoodFamily[]];
  /** What its lot must offer (the site term of the trade score). */
  wants: TradeWants;
  /** Hands at levels 1, 2 and 3 (workshops 1, 2, 4; farmsteads 2, 3, 4; shops 1, 2, 3). */
  crew: [number, number, number];
  /** Its look: an existing building kit and params (R1E draws trades and levels from the kits). */
  look: ArtRef;
  /** Rank or innovation needed before it may grow. */
  requires?: { rank?: RankName; innovation?: string };
  /** Trait ids that make a resident keen to keep it (the keeper term: Sweet Tooth bakes). */
  keepers?: string[];
  /**
   * Hearth pieces it makes (decor ids), opened for good into `hearth.unlocked` the first
   * time a business of the trade reaches level 2, as `MasterDef.unlocks` does. Each costs
   * TRADE_PIECE_GOODS of the trade's good when placed.
   */
  unlocks?: string[];
}

/** What a trade wants of its lot. Every field is a condition; absent means none. */
export interface TradeWants {
  /** Average fertility over the lot, 0 to 100 (a grain farm 15, an orchard 40). */
  fertility?: number;
  /** The pollinator habitat score in the lot's chunk, 0 to 255 (hives 100). */
  pollinators?: number;
  /** A specialized building (def id) whose reach holds the lot, with room under its capacity. */
  reach?: string;
  /** Shops: households in reach (footfall too from R2). */
  households?: number;
}

export interface Coverage {
  /**
   * I2 adds the services: 'social' (tavern), 'health' (herbalist) and 'education' (school,
   * children only).
   */
  kind: 'water' | 'food' | 'logistics' | 'social' | 'health' | 'education';
  /** Tiles (straight-line for water, food and services, walking distance for logistics). */
  radius: number;
  /** Residents served (well 30; services count the residents who need them). */
  capacity?: number;
}

export type CharmCategory = 'nature' | 'comfort' | 'light' | 'view' | 'noise';

/** Value at the source tile with linear falloff to 0 at the radius. Noise values are negative. */
export interface CharmSource {
  category: CharmCategory;
  value: number;
  radius: number;
  /** Lanterns: a different value at night. */
  nightValue?: number;
}

/** A taste of a species: what it likes (+) or dislikes (-), each mapped to something the sim measures. */
export interface Taste {
  /** A charm category near home, a decor or building tag nearby, water nearby, or a named measure. */
  kind: 'charm' | 'tag' | 'water' | 'crowd' | 'trees' | 'height' | 'quiet';
  /** Charm category, tag or measure name, depending on kind. */
  what?: string;
  /** Tiles to look within. */
  within?: number;
  /** Desirability weight, +-10 typical. */
  weight: number;
  /** The taste counts when the thing is missing ("far from water", "treeless streets"). */
  absent?: boolean;
}

/**
 * One of the seven kinds of folk (owner 2026-12-09: the villagers are people). The ids
 * (badger, fox, ...) and the type's name are historical keys kept for saves and the contracts;
 * players only ever read `name` and `plural` ("Riverfolk", the same word for one or many).
 */
export interface SpeciesDef {
  id: string;
  name: string;
  plural: string;
  likes: Taste[];
  dislikes: Taste[];
  /** Species-flavored given names. */
  givenNames: string[];
  /** Inspector bio openers, one picked per resident; {name} is the given name. */
  bios?: string[];
  /** Art parameters for packages/art residents (ears, tail, fur palette ids). */
  art: ArtRef;
}

export interface TraitDef {
  id: string;
  name: string;
  /** One short line for the inspector. */
  blurb: string;
  /** Trait ids this one cannot be paired with. */
  clashes: string[];
  /** Trait ids that make friendships faster (x1.5); clashes slow them (x0.5). */
  befriends?: string[];
  /** Data the sim reads by name, for example { mood: 5, scheduleShift: 2, walkSpeed: 0.8 }. As a list, never iterated by key. */
  effects?: [name: string, value: number][];
  /** The trait as an adjective for bios ("early-rising"), when the name is a noun. */
  adjective?: string;
  /** Never rolled for a newcomer; given by a story or an event (Reformed). */
  special?: true;
}

// --- Condition DSL (wish targets, wish offers, achievements) -------------------------------------
// A small typed JSON language. The evaluator lives in packages/sim/src/conditions.
// Places are bound when a wish is made: 'home' is the resident's home, 'work' their workplace.

/** Where a spatial condition is measured from. */
export type PlaceRef = 'home' | 'work' | 'nearestMarket' | { tile: [number, number] } | { building: number };

/** Something that can be counted near a place. */
export type Target =
  | { tag: string }
  | { decor: string }
  | { building: string }
  | { buildingTag: string }
  | { buildingCategory: string }
  | { tree: 'any' | 'mature' }
  | { water: true }
  | { road: 'any' | 'path' | 'lane' }
  | { home: 'occupied' };

export type Condition =
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition }
  /**
   * At least `atLeast` (default 1) targets within `within` tiles of `of`. With `also`, each counted
   * target must itself have `also.target` within `also.within` tiles (a bench that is near water).
   */
  | {
      near: Target & {
        of: PlaceRef;
        within: number;
        atLeast?: number;
        excludeSelf?: boolean;
        also?: { target: Target; within: number };
      };
    }
  /** Town-wide counters, for example { count: { what: 'residents', atLeast: 20 } }. */
  | { count: { what: CountWhat; atLeast?: number; atMost?: number; ref?: string } }
  /** A charm layer value at a place: average over `radius` tiles (0 = the tile). Noise is a magnitude (0 quiet). */
  | { charm: { of: PlaceRef; layer?: CharmCategory; radius?: number; atLeast?: number; atMost?: number } }
  /** Stock of a good at a place's outlet or in the town. */
  | { stock: { good: string; at?: PlaceRef; atLeast: number } }
  /** Resident facts for offering a wish. */
  | {
      resident: {
        species?: string[];
        traits?: string[];
        noHome?: boolean;
        hasJob?: boolean;
        needBelow?: [need: string, value: number];
      };
    }
  /**
   * Escape hatch to a named predicate in packages/sim/src/conditions/code.ts ('lanternRoute',
   * 'pathRoute'). `ref` names a content id the predicate reads (a story arc id for
   * 'storyStep'), since params are numbers.
   */
  | { code: string; params?: [name: string, value: number][]; ref?: string };

export type CountWhat =
  | 'residents'
  | 'households'
  | 'patternsDiscovered'
  | 'pattern'
  | 'wishesGranted'
  | 'goodProduced'
  | 'seasonsInSurplus'
  | 'builtTogether'
  /** Valid pattern sites right now whose members were placed by both seats. */
  | 'togetherSites'
  /** Days of food in town stock at the current rate of eating. */
  | 'foodDays'
  /** Residents of the tier named in `ref`. */
  | 'tierResidents'
  /** Requests between seats fulfilled (and gaps closed, which count where requests did). */
  | 'requestsFulfilled'
  /** Distinct goods in stock at market outlets. */
  | 'goodsAtMarket'
  /** Innovations unlocked. */
  | 'innovations'
  // Story goals and shared goals.
  /** Built buildings whose def id or tag is `ref`. */
  | 'buildings'
  /** Built buildings whose def id or tag is `ref`, within 3 tiles of open water. */
  | 'byWater'
  /** 1 once the innovation `ref` is unlocked, else 0. */
  | 'innovation'
  /** The town's rank as an index (0 hamlet, 1 village, 2 town...). */
  | 'rank'
  /** Plans approved. */
  | 'plansApproved'
  /** Weddings held. */
  | 'weddings'
  /** Renown level, 0 to 5. */
  | 'renown'
  /** Best festival stars so far. */
  | 'festivalStars'
  /** Field Guide species found. */
  | 'fieldGuide'
  /** 1 once the wildlife id `ref` has been sighted. */
  | 'sighted'
  /** Raids repelled with nothing stolen. */
  | 'raidsHeld'
  /** Winters where nobody was cold. */
  | 'warmWinters'
  /** Businesses standing that grew on a lot (nobody placed them by hand); `ref` a trade id, def id or tag keeps those that answer to it. */
  | 'businesses'
  /** Distinct trades among those businesses; `ref` (a def id or tag, such as 'workshop') keeps only those. */
  | 'businessTrades'
  /** Flavors of Food on offer in town (R1A's flavorsOnOffer); `ref` a family id counts that family instead. */
  | 'foodFlavors'
  /** Winters with no Food or Fuel imported and nobody hungry or cold. */
  | 'importFreeWinters'
  // R2; R2C counts them (state.gaps, state.evenings).
  /** Gaps closed. */
  | 'gapsClosed'
  /** Gaps closed by the seat that has closed fewest (Mind the Gap: three by each). */
  | 'gapsClosedEachSeat'
  /** Fair evenings running with at least half the grown-ups out (R2C's run). */
  | 'eveningsOut'
  /**
   * Fair evenings with at least half the grown-ups out, counted whole (the Village's evening goal;
   * a thin evening no longer starts it again, as 15-progression.md asks for three, not three running).
   */
  | 'eveningsHalfOut'
  /** Fair evenings on which every grown-up went out (Out of an Evening). */
  | 'eveningsAllOut'
  /** Whole seasons in which nobody stood for want of a seat (A Seat for Everyone). */
  | 'seatedSeasons'
  // R3. Each calls its owner's body: supplies, masters, the Town Book.
  /** Seasons from Village rank in which every lantern was lit every night (The Lamplighter's Round). */
  | 'lampSeasons'
  /** Masters in town now; `ref` a trade id (or a specialized building's def id) keeps that trade's. */
  | 'masters'
  /** Masters ever made in the valley (Master of the House). */
  | 'mastersMade'
  /** Town Book pages found; `ref` 'specialty', 'custom' or a leaning keeps those. */
  | 'townBookPages'
  /** Town Book pages credited to two seats (Made Together). */
  | 'pagesTogether'
  /** Callings earned; `ref` a calling id counts 1 once it is earned. */
  | 'callings'
  // The County Show's measures.
  /** Units of Food ever produced; `ref` 'raw' keeps what came from the land, 'made' what a kitchen or workshop made. */
  | 'foodProduced'
  /** Decor pieces standing, not counting linear runs (a fence or verge is many pieces) or unkept festival pieces; `ref` a tag or def id keeps those. */
  | 'decor'
  /**
   * Rosette points (1 highly commended to 4 first) at the latest County Show. A show class measured by
   * it is judged on the points of the classes listed before it at the same show (Best Village).
   */
  | 'showPoints'
  // I4 (docs/build/i4-wave-notes.md, Rulings 8 and 44).
  /** Members of the Watch now (the Town Charter's Watch of 6). */
  | 'watchMembers'
  /** Trade contracts kept, ever (Contract Kept; the City Charter's three). */
  | 'agreementsKept';

// --- Hearth content ---------------------------------------------------------------------------

export interface WishTemplate {
  id: string;
  name: string;
  lane: 'hearth' | 'ledger';
  /** Variants with {name}, {place}, {species}. */
  text: string[];
  /** Resident and town conditions for offering it. */
  when: Condition;
  /** Checked hourly; true means granted. */
  target: Condition;
  reward: { mood: number; bond: number; unlock?: string; hint?: boolean };
  /** Default 6 (one season). */
  expiryDays?: number;
  /** Thank-you letter variants, {name} and {place}. */
  thanks: string[];
  /** Relative weight when picking a template. */
  weight?: number;
  /** Phrases for the Chronicle's weekly digest, with {name}. "a bench by the river for {name}". */
  digest?: string[];
  /**
   * P7.0; P7G writes the rules: the seasons it is offered in, 0 spring to 3 winter. Absent: every
   * season. A wish of a seasonal template still open when its last season ends leaves with it.
   */
  seasons?: number[];
  /**
   * P7.0; P7G: days the template rests town-wide (no house asks for it) once it is granted, let
   * go or gone with its season. Absent: one season (DAYS_PER_SEASON).
   */
  rest?: number;
  /**
   * The kind word when a wish of a seasonal template leaves with its season, for the
   * Chronicle's weekly digest. Each finishes a sentence ("the skating wish went out with the thaw").
   */
  gone?: string[];
}

// --- Content: Village projects and the County Show ------------------------

/**
 * A Village project (docs/build/cycle-p7i-projects.md): one at a time, started by either seat. Its
 * site is `building` under construction: the Ledger's materials arrive stage by stage through the
 * construction path, and each stage is finished on a work day the Hearth calls, by volunteers.
 */
export interface ProjectDef {
  id: string;
  name: string;
  /** One line for the panel: what it is. */
  blurb: string;
  /** One line for the panel: what the town gets when it is finished. */
  gives: string;
  /** The rank that opens it. */
  rank: 'hamlet' | 'village' | 'town' | 'marketTown' | 'city';
  /** The building that stands when it is done (its footprint, art and charm). */
  building: string;
  /** In order, three to five: each stage's materials, then its work day. */
  stages: ProjectStage[];
  /** Content ids unlocked when it is finished. */
  unlocks?: string[];
}

export interface ProjectStage {
  /** "Pegs and string", "The frame". */
  name: string;
  /** Materials delivered to the site before its work day, [good, qty]. */
  goods: [good: string, qty: number][];
  /** Volunteers its work day needs for the stage to be done by evening. */
  volunteers: number;
}

/**
 * The County Show (docs/build/cycle-p7j-county-show.md): once a year a judge visits, and at the
 * results hour the classes are judged against thresholds by rank, rosettes 1 to 4 (highly
 * commended, third, second, first).
 */
export interface ShowDef {
  id: string;
  name: string;
  /** Its season (0 spring to 3 winter) and day of the season (1 to DAYS_PER_SEASON). */
  season: number;
  day: number;
  /** Hours (0 to 23): the judge arrives at the gate, starts the walk, and the results are judged. */
  hours: { arrive: number; walk: number; results: number };
  /** Six to eight, in the order the results card lists them. */
  classes: ShowClass[];
  /** Decor ids: the Best Village prize, one earned a year in this order, then round again. */
  prizes: string[];
}

export interface ShowClass {
  id: string;
  name: string;
  lane: 'hearth' | 'ledger' | 'shared';
  /** What it measures (the sim's countOf). */
  measure: { what: CountWhat; ref?: string };
  /** Judged on this year's growth (the count now less the count at the last show), not the total. */
  growth?: true;
  /** Thresholds by rank, [highly commended, third, second, first]; a rank not listed uses the last below it. */
  thresholds: [
    rank: 'hamlet' | 'village' | 'town' | 'marketTown' | 'city',
    at: [number, number, number, number],
  ][];
}

export interface PatternDef {
  id: string;
  name: string;
  /** Shown after discovery. */
  flavor: string;
  /** Shown before discovery. */
  hint: string;
  rank: 'hamlet' | 'village' | 'town' | 'marketTown' | 'city';
  /** Id of a detector module in packages/sim/src/systems/hearth/patterns. */
  detector: string;
  /** Detector parameters as a list (never iterated by key in the sim). */
  params: [name: string, value: number][];
  siteBonus: { charm: number; radius: number; category?: CharmCategory };
  /** Decor, building or style ids. */
  unlocks: string[];
  /** Order in which hints are revealed, lowest first. Content order when absent. */
  hintOrder?: number;
  /**
   * The pieces its page's "Lay it out" ghost places as a plan once it is discovered, in
   * tiles from the anchor (x east, z south) before the ghost is turned. Absent: no layout.
   */
  layout?: PatternPiece[];
}

/**
 * One piece of a pattern's layout. Decor and trees stand at tile centers; a building's
 * dx, dz are its footprint's corner; a run (linear decor) or a road goes from (dx, dz) to (tx, tz).
 */
export type PatternPiece =
  | { decor: string; dx: number; dz: number; rot?: number }
  | { tree: TreeId; dx: number; dz: number }
  | { building: string; dx: number; dz: number; rot?: 0 | 1 | 2 | 3 }
  | { run: string; dx: number; dz: number; tx: number; tz: number }
  | { road: 'path' | 'lane'; dx: number; dz: number; tx: number; tz: number };

export interface AchievementDef {
  id: string;
  name: string;
  /** What it was for, shown on the plaque. */
  description: string;
  lane: 'hearth' | 'ledger' | 'shared';
  condition: Condition;
  /** Cosmetic reward ids (decor, title, style). */
  rewards?: string[];
}

/** Chronicle text templates per kind; variants picked with the 'misc' stream. {placeholders} from params. */
export interface ChronicleTemplate {
  kind: string;
  text: string[];
  /** Kinds that count as notable for the while-you-were-away letter. */
  notable?: boolean;
}

// --- Customization ----------------------------------------------------------------------

export type SwatchGroup = 'wall' | 'roof' | 'roofMaterial' | 'accent' | 'flowers';

/**
 * A customization choice for build.customize. The sim validates ids per group; the renderer maps
 * them to colors. `token` names the packages/art palette entry (content never imports art).
 */
export interface SwatchDef {
  id: string;
  name: string;
  group: SwatchGroup;
  token: string;
}

// ---------------------------------------------------------------------------------------------
// I2 content types. docs/spec/11-residents.md (Ages, Story characters), 13-ledger.md
// (Market, Zoning, Streets, Services, Tiers, Trade), 15-progression.md (Charters, Innovations).

/** Population tier ids (the sim's TierId). Content never imports the sim, so it is repeated here. */
export type TierName = 'settler' | 'craftsfolk' | 'merchant' | 'patron';

/** Town ranks, in order. */
export type RankName = 'hamlet' | 'village' | 'town' | 'marketTown' | 'city';

/**
 * What a tier wants of one family (docs/spec/13-ledger.md, Households: amount and variety).
 * Any flavor of the family counts; households choose among them by price and liking.
 */
export interface FamilyWant {
  family: GoodFamily;
  /** Units a day: a resident's, or a household's with `perHousehold`. May be fractional (0.1). */
  amount: number;
  /** Per household rather than per resident (Fuel, Wares). */
  perHousehold?: boolean;
  /** Only in this season index (Fuel: 3, winter); every day when absent. */
  season?: number;
  /** Flavors of the family the household wants on offer in the last three days (0: none asked). */
  variety: number;
}

/**
 * A favorite flavor (docs/spec/13-ledger.md, Households: within a family households choose
 * by price and liking). A household with a member of the species or the trait `who` likes `good`
 * `weight` times as much as a plain flavor (which weighs 1).
 */
export interface FlavorLike {
  /** A species id or a trait id. */
  who: string;
  good: string;
  weight: number;
}

/** What a tier needs beyond shelter, water and belonging (docs/spec/13-ledger.md, Population tiers). */
export interface NeedsBasket {
  tier: TierName;
  /** One want per family it buys, in GOOD_FAMILIES order (Materials never). */
  wants: FamilyWant[];
  /** Service coverage this tier needs: 'social' (tavern), 'health' (herbalist), 'education' (school). */
  services: string[];
  /** Average charm around home this tier needs (0 to 100). */
  charm: number;
  /** Savings in coins a household needs before its home upgrades to this tier. */
  savings: number;
  /**
   * The evenings its grown-ups must average, `PLACES.tierDays` days running (Craftsfolk 50,
   * Merchants 65, Patrons 80; docs/spec/19-evenings.md, Good evenings). R2B's tiers read it in place
   * of `charm` and the tavern in `services`; absent asks nothing.
   */
  evenings?: number;
  // I4, absent until used (docs/build/i4-wave-notes.md, Ruling 15).
  /**
   * Buildings that must stand within reach of the home's door, [def id, tiles] (Merchants: a clinic
   * within 16 and a school within 14), straight-line from door to door. Unlike `services` it asks
   * nothing of the building's capacity, so a household with no children is not failed by a school.
   */
  near?: [def: string, tiles: number][];
  /** Watch cover: the home's door within this many tiles of ground watched tonight (P12's `WATCHED_TONIGHT`). */
  watched?: number;
}

/** A zone the Ledger paints (docs/spec/13-ledger.md, Zoning and growth). */
export interface ZoneDef {
  id: string;
  name: string;
  /** Value stored in the `zone` map layer (1 to 5; 0 is unzoned). */
  layerValue: number;
  density: 'low' | 'medium';
  /** What grows there, in a line for the zone tool. */
  blurb: string;
  /** Lot shapes the subdivider tries, best first. */
  lots: LotDef[];
  /** Overlay tint: a packages/art palette token name. */
  token: string;
  /** The rank before it may be painted (Shops and Townhouses: Village); open at founding when absent. */
  requires?: { rank?: RankName };
  /**
   * How frontage on each class of road is cut (13-ledger.md, Lots). A class left out cuts
   * `lots` as C4B did, gaps and all; `street` covers avenues too.
   */
  roads?: { street?: RoadLotsDef; lane?: RoadLotsDef; path?: RoadLotsDef };
}

/** How a zone's frontage along one class of road is cut into lots. */
export interface RoadLotsDef {
  /** Lot shapes along this class of road: widths 1 to 3 along it, depths 2 to 4 back from it. */
  lots: LotDef[];
  /**
   * True: each frontage run is cut into lots that touch, one row with no gaps, with garden lots in
   * the block behind and a corner lot where two roads meet (V3B joins and draws them).
   */
  row?: boolean;
}

/** A lot shape for a zone: a footprint facing the road. */
export interface LotDef {
  /** Width along the road and depth away from it, in tiles. */
  size: [w: number, d: number];
  /** Relative weight when several shapes fit. */
  weight: number;
}

/** An NPC neighbor town (docs/spec/13-ledger.md, Trade). */
export interface NeighborDef {
  id: string;
  name: string;
  blurb: string;
  /** Playtest item 9: its character in one line, for the Trade book's Deals page. */
  character?: string;
  /** Goods it sells to the valley, with a price factor on base in percent (90 = cheap there). */
  sells: [good: string, percent: number][];
  /** Goods it buys from the valley, with a price factor on base in percent (120 = keen buyer). */
  buys: [good: string, percent: number][];
  /** Seasonal price factors in percent: [good, season 0 to 3, percent]. */
  seasonal?: [good: string, season: number, percent: number][];
  /** Days a caravan takes there and back. */
  days: number;
  /** Rank needed before it trades (Port Amberly waits for Town). */
  rank?: RankName;
  /**
   * The deals it offers, one a season in turn (docs/spec/13-ledger.md, The carrier and
   * trade): the carrier buys a family from it (`buy`) or sells a family to it (`sell`) at `percent`
   * of its regional price for the season, when the season plan takes the deal.
   */
  deals?: [family: GoodFamily, side: 'buy' | 'sell', percent: number][];
}

/** Technology that arrives through conditions in the town (docs/spec/15-progression.md). */
export interface InnovationDef {
  id: string;
  name: string;
  /** One line for the inventor's notebook. */
  blurb: string;
  /** Unlocks when this holds (checked hourly). */
  condition: Condition;
  /** A named progress measure in the sim (systems/innovations) for the bar; 0 until done when absent. */
  measure?: string;
  /** Building, method, road or capability ids it unlocks ('street', 'cart-shed', 'porter-carry-6'). */
  unlocks: string[];
  /** Rank it can first progress at. */
  rank: RankName;
}

/** A goal on a Charter board, with the lane icon it shows. */
export interface CharterGoal {
  id: string;
  text: string;
  lane: 'hearth' | 'ledger' | 'shared';
  /** What is counted and the target (progress shows count / target). */
  measure: {
    what: CountWhat;
    ref?: string;
    /** Counts nothing until this many Food flavors are on offer (the Village's food goal). */
    flavors?: number;
  };
  target: number;
}

/** The goals for the next rank (docs/spec/15-progression.md, Ranks and Charters). */
export interface CharterDef {
  id: string;
  /** The rank it grants. */
  rank: RankName;
  /** The rank you hold while working on it. */
  from: RankName;
  goals: CharterGoal[];
  /** Content and capability ids unlocked on reaching the rank. */
  unlocks: string[];
  /** Words for the rank-up moment (Chronicle and letter), with {town}. */
  proclamation: string;
  /** The trial that seals it (the Village's first winter). */
  trial?: TrialDef;
  /**
   * A goal met is met: each is ticked off the hour its count first reaches the target, and stays ticked
   * though the count falls after (the Town's). Absent, every goal must hold in the same hour.
   */
  keeps?: boolean;
}

/** A fixed resident for a story arc (docs/spec/11-residents.md, Story characters). */
export interface ResidentTemplate {
  given: string;
  family: string;
  species: string;
  traits: string[];
  stage: 'young' | 'adult' | 'elder';
  bio: string;
}

export interface Reward {
  mood?: number;
  bond?: number;
  /** Content ids unlocked (decor, buildings, styles). */
  unlock?: string[];
  /** Innovation ids completed outright. */
  innovation?: string[];
  coins?: number;
  /** Renown points (C5B's addRenown). */
  renown?: number;
}

export interface StoryStep {
  /** The letter that opens the step, with {seat} (the reader's name) and {town}. */
  letter: string;
  goal: Condition;
  reward: Reward;
  /** Shown in the story panel while the step is open. */
  hint: string;
  /**
   * Additive: what the step asks in a valley one seat ever joined, when its own goal needs a partner.
   * The stories pass and the story view read these in place of `goal` and `hint` while the valley has
   * one seat; nothing is saved, so a partner joining later puts the step's own goal and hint back.
   * Absent: the step asks the same of one founder as of two.
   */
  solo?: { goal: Condition; hint: string };
  /**
   * The step's goal told as parts, one a lane, for arcs written for both players.
   * `goal` stays the `all` of the parts' goals (a content test holds the two together); the story
   * view carries each part's words and whether it is done, so the Letters panel shows a row and a
   * tick for each. Absent: the step is one goal and one hint.
   */
  parts?: StoryPart[];
}

/** One lane's part of a story step. `either` is a shared piece: whichever seat sets it. */
export interface StoryPart {
  lane: 'hearth' | 'ledger' | 'either';
  /** What to do, without the lane's name: "three flower beds within three tiles of an apiary". */
  text: string;
  goal: Condition;
}

export interface StoryArc {
  id: string;
  character: ResidentTemplate;
  /** When they move in. */
  arrival: Condition;
  /** The letter they send on arrival. */
  hello: string;
  /** 4 to 6 steps. */
  steps: StoryStep[];
  finale: Reward & { letter: string };
  /**
   * The trade (or specialized building's def id) the character is a master of by
   * their arc, once the arc is done (its finale given; 11-residents.md, Story characters). A story
   * master counts for Master of the House but not against a trade's one new master a season. Absent:
   * none.
   */
  mastery?: string;
}

/** A cart (docs/spec/13-ledger.md, Logistics; Streets and traffic). */
export interface CartDef {
  id: string;
  name: string;
  /** Units carried. */
  capacity: number;
  /** Ticks per tile by road id; carts use lanes and streets only. */
  ticksPerTile: [road: string, ticks: number][];
  art: ArtRef;
}

/**
 * A district style for grown buildings (docs/spec/12-hearth.md, District styles). The
 * growth pass picks one per lot from the land and the street around it, and new lots follow their
 * neighbors, so a street reads as one place; C4E draws the materials. Hearth assigns styles by
 * hand from I4.
 */
export interface DistrictStyleDef {
  id: string;
  name: string;
  /** One line for the style picker. */
  blurb: string;
  /** Where the style comes naturally: by water, up the hillside, on streets, among gardens, by zone. */
  suits: { water?: boolean; high?: boolean; street?: boolean; nature?: boolean; zones?: string[] };
  /**
   * The era the style belongs to (18-eras.md, Rules: styles are keyed by era). Restyling to it
   * gives a building this era; a district may take it once the valley has reached it. Absent reads
   * 'old'.
   */
  era?: Era;
}

// ---------------------------------------------------------------------------------------------
// I3 content types. docs/spec/14-challenge.md (Seasons, Weather and events, Threats,
// Defenses), 12-hearth.md (Festivals, Nature), 13-ledger.md (I3 goods, River Dock, Commissions),
// 15-progression.md (Renown, trials), 10-world-and-building.md (Customization phase 2).
// C5.0 seeds ids and names; the owning tracks write the numbers.

/** Permille: 1000 is x1. */
export type Permille = number;

/** One season (docs/spec/14-challenge.md, Seasons). `index` is the SeasonIndex. */
export interface SeasonDef {
  id: string;
  name: string;
  index: number;
  /** Days of the season grain is sown and harvested (1 to 6), when it is. */
  sow?: [from: number, to: number];
  harvest?: [from: number, to: number];
  river: 'high' | 'best' | 'normal' | 'freezes';
  /** Firewood per household per day (winter). */
  warmth?: number;
  /** Events that can come this season (content.events ids). */
  events: string[];
  /** This season's festival (content.festivals id). */
  festival: string;
}

/** A daily weather kind with its odds per season and its effects. */
export interface WeatherDef {
  id: 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog' | 'snow' | 'heat';
  name: string;
  /** Chance per day by season index, permille. */
  odds: [season: number, chance: Permille][];
  /** Named effects the systems read: ['farm', 1100], ['leisure', 500], ['walk', 1300] (snow: permille of tile ticks). */
  effects: [name: string, factor: Permille][];
}

/** A weather event: flood, drought, early frost, cold snap, travelling circus. */
export interface EventDef {
  id: string;
  name: string;
  /** Season index it comes in. */
  season: number;
  /** Rank needed (the circus waits for a Village). */
  rank?: RankName;
  /** Chance per season, permille (times the dial). */
  odds: Permille;
  /** Days of warning, and how long it lasts. */
  forecastDays: [min: number, max: number];
  durationDays: [min: number, max: number];
  effects: [name: string, factor: Permille][];
  /** One line for the season card and the barometer. */
  blurb: string;
  /** May come every year (the closed pass); others never come two of their seasons running. */
  yearly?: true;
}

/** A seasonal festival. */
export interface FestivalDef {
  id: string;
  name: string;
  season: number;
  /** One line for the planner. */
  blurb: string;
  /** Festival piece decor ids that suit it best. */
  pieces: string[];
}

/** A rotating festival twist: a secondary goal so no two festivals feel alike. */
export interface FestivalTwistDef {
  id: string;
  name: string;
  blurb: string;
  /** Seasons it can come in; any when absent. */
  seasons?: number[];
  /** What earns the twist bonus. */
  goal?: Condition;
  /**
   * A custom's twist (docs/spec/19-evenings.md, The Town Book: a custom can be a festival's
   * twist): offered only once this custom's page is found (a content custom id).
   */
  custom?: string;
  /**
   * An anniversary's twist, offered once its page is found (a content anniversary id); it holds
   * when the festival's ground covers the mark's memorial.
   */
  anniversary?: string;
}

export type HabitatName = 'pollinator' | 'wetland' | 'hedgerow' | 'woodland' | 'meadow' | 'garden';

/** A Field Guide species. */
export interface WildlifeDef {
  id: string;
  name: string;
  kind: 'bird' | 'insect' | 'mammal' | 'amphibian' | 'fish';
  /** Habitat scores (0 to 255) it needs nearby. */
  habitats: [habitat: HabitatName, min: number][];
  /** Season indexes it shows in. */
  seasons: number[];
  /** Hours it is about: [from, to), wrapping past midnight. */
  hours: [from: number, to: number];
  /** Chance per hour when everything suits it, permille. */
  rarity: Permille;
  /** Something it needs besides habitat ('hive' for the honeybee). */
  needs?: string;
  /** Named effects once sighted ('orchardYield', 1100). */
  effect?: [name: string, factor: Permille][];
  /** The Field Guide's line. */
  flavor: string;
  /** The Field Guide's hint before it is found, in words a player can act on. */
  hint?: string;
}

/** A habitat: its name and what makes it, for the overlay and the Field Guide. */
export interface HabitatDef {
  id: HabitatName;
  name: string;
  blurb: string;
}

/**
 * What adds to a chunk's habitat score, summed per chunk and capped at 255. `from` says what
 * is counted and `ref` which: a decor or building tag (each piece, in the chunk of its tile or its
 * footprint's center), a module id (each building wearing it), a map terrain name or water name
 * (each tile), a tree stage name ('grown' or 'mature', each tile), a pattern id (each site anchored
 * in the chunk), or 'windowBoxes' (each building with window boxes on).
 */
export interface HabitatSource {
  habitat: HabitatName;
  from: 'decor' | 'building' | 'module' | 'terrain' | 'water' | 'tree' | 'site' | 'custom';
  ref: string;
  points: number;
}

/** What a piece on the bank is, for the flood's shelter and its words. */
export type ShelterKind = 'reeds' | 'pond' | 'hedge' | 'tree';

/**
 * Water meadows: what shelters the bank from a flood, counted per chunk (16 x 16 tiles) on the
 * floodplain and its edge: each decor piece carrying a tag `ref`, or each tile of water `ref`.
 */
export interface ShelterSource {
  kind: ShelterKind;
  from: 'decor' | 'water';
  ref: string;
  points: number;
}

/** The bank's shelter (content `floodShelter`). */
export interface FloodShelterTuning {
  /** A chunk at this much shelter loses nothing to a flood (100). */
  full: number;
  sources: readonly ShelterSource[];
}

/** A threat. Raiders are a gang, not a species. */
export interface ThreatDef {
  id: string;
  name: string;
  spawn: ('forest' | 'road' | 'edge')[];
  /** Ticks per tile. */
  speed: number;
  morale: number;
  /** Units each carries. */
  carry: number;
}

/** What a defense piece does. */
export interface DefenseDef {
  hp?: number;
  /** Blocks walking (walls). */
  blocks?: boolean;
  /** Gates let residents and carts through while open. */
  passable?: 'gate';
  /** Watchtowers: morale range in tiles. */
  towerRange?: number;
  /** Extra days of raid warning. */
  warningDays?: number;
  trap?: 'pit' | 'net';
}

export type ModuleSlot = 'roof' | 'front' | 'side' | 'top' | 'wall';

/** A module for customization phase 2: porch, dormer, bay window, extra floor, tower... */
export interface ModuleDef {
  id: string;
  name: string;
  slot: ModuleSlot;
  cost?: Cost;
  charm?: CharmSource[];
  art: ArtRef;
}

/**
 * One rung of the ladder homes climb by themselves (systems/dressing). `custom` steps switch on a
 * customization field (`ref`: 'windowBoxes'); `module` steps fit the module `ref` free, in its slot.
 * Steps are tried in order; each needs the door charm (radius 3 average) at `charm` or more, and a town
 * of at least `rank`. `notice` is the gentle line sent when a home takes the step ({family}).
 */
export interface DressingStep {
  id: string;
  kind: 'custom' | 'module';
  ref: string;
  charm: number;
  rank: RankName;
  notice: string;
}

/** A commission a neighbor or notable visitor asks for. */
export interface CommissionDef {
  id: string;
  name: string;
  /** A neighbor id, or 'visitor'. */
  from: string;
  /** What is asked: goods delivered, or a condition met. */
  ask: { goods: [good: string, qty: number][] } | { condition: Condition };
  deadlineDays: number;
  reward: Reward;
  /** Renown level needed before it is offered. */
  renown?: number;
  /** A notable visitor's name, for asks `from: 'visitor'`. */
  visitor?: string;
  /** A building the town must be able to build before it is offered (a `Condition` ask's subject). */
  builds?: string;
  /** One line for the commission card, in the asker's voice. */
  blurb?: string;
  /**
   * Offered only while the good it names is asked for by name (its standing at 150 or more:
   * docs/build/cycle-p12-one-valley.md, The trade page). Absent: offered as any ask is.
   */
  askedFor?: true;
}

/**
 * Festival scoring and rewards (docs/spec/12-hearth.md, Festivals). The sim and the tests read
 * these numbers rather than pinning them.
 */
export interface FestivalTuning {
  /** Joy weights for the five parts, summing to 100. */
  weights: { site: number; variety: number; menu: number; music: number; twist: number };
  /** Score (0 to 100) needed for 2, 3, 4 and 5 stars; below the first is 1 star. */
  stars: [number, number, number, number];
  /** Tiles (Chebyshev) from a resident's home door to the site that count as walking reach. */
  reach: number;
  /** Attendance by today's weather, permille; kinds not listed are 1000. */
  weather: [kind: string, permille: number][];
  /** Attendance at mood 0, permille, rising in a straight line to 1000 at mood 100. */
  moodFloor: number;
  /** Average site charm that earns the whole site part; a pattern site adds `patternBonus` points. */
  siteCharm: number;
  patternBonus: number;
  /** Distinct festival piece defs on the site for the whole variety part. */
  varietyFull: number;
  /** Menu: distinct goods for full variety (half the part), units a guest for full sufficiency (the other half). */
  menuGoods: number;
  perGuest: number;
  /** Music part by source. */
  music: { none: number; resident: number; bandstand: number; both: number };
  /** The twist part when the twist's goal holds (0 otherwise). */
  twist: number;
  /** The score is joy x turnout: permille at no turnout, 1000 when everyone in reach came. */
  turnoutFloor: number;
  /** Town mood bonus by stars (index 0 to 5; 0 unused), held `moodDays` days. */
  mood: number[];
  moodDays: number;
  /** Renown points by stars (index 0 to 5). */
  renown: number[];
  /** Unlocks the first time a festival reaches a number of stars. */
  unlocks: [stars: number, ids: string[]][];
  /** Units a Generous resident with savings gives to the menu (they buy it at the market). */
  donation: number;
}

/** A renown level and what it brings. */
export interface RenownDef {
  level: number;
  name: string;
  /** Points needed. */
  points: number;
  effects: [name: string, value: number][];
}

/** The trial that seals a Charter (C5A for winter, C5D for raids). */
export interface TrialDef {
  kind: 'winter' | 'raid' | 'flood';
  name: string;
  /** One line for the trial card. */
  blurb: string;
}

/** A step of the first days guide. */
export interface GuideStep {
  id: string;
  /** Whose lane it teaches. Whose list the task is on; 'both' is on both. */
  lens: 'hearth' | 'ledger' | 'both';
  /** The task's name on its list: a few words, something to do. */
  title?: string;
  /** The surveyor's note about this task, read from its row (it no longer opens by itself). */
  letter: string;
  goal: Condition;
  hint: string;
  point?: GuidePoint;
  /** What to do now, a sentence for each turn of the task (the card says one at a time). */
  coach?: GuideCoach;
}

/**
 * A task's turns, as the guide's card puts them: take the thing up, use it, join it to the road, and let the town do
 * the rest. A turn the task does not have is left out.
 */
export interface GuideCoach {
  /**
   * What is wanted, as anybody in the valley would put it: no tool, no button, no number of tiles. It stands on the
   * card from the first moment; the turns below only once somebody has had a fair look round for themselves.
   */
  want?: string;
  /** With empty hands: where the tool or the book is. */
  take?: string;
  /** With it in hand: what to do with it. */
  use?: string;
  /** Set down, but on no road that goes to the gate. */
  join?: string;
  /** All that is left is time. */
  wait?: string;
}

/**
 * One thing a founding family may ask for as it comes in at the gate (docs/spec/12-hearth.md, The first asks). It is
 * a wish like any other, with a few words of its own for the morning it is made.
 */
export interface FirstAskDef {
  /** The wish: one of `wishes`, or one of `foundingWishes`, which nobody asks for on any other day. */
  wish: string;
  /** Which of the wish's texts stands in the Wishes book. */
  variant: number;
  /** The guide's task it is asked for in: the card names whoever asks for as long as they wait. */
  task: string;
  /** That task's name while they do, with {name}: "A bench for {name}". */
  title: string;
  /** What they say, standing there with their bags: their own words. */
  said: string;
  /** What they say when they have it. */
  thanks: string;
  /** The surveyor's own task for the same thing, which is off the list once somebody asks for it. Its `coach` is theirs. */
  covers?: string;
  /** What to do with the tool in hand, where it goes by who is asking ("by their own door"). */
  use?: string;
  /** Not asked for where the walk there is longer than this many tiles. */
  most?: number;
}

/** What the two founding families ask for in a kind of valley: one thing each, the first that can be done. */
export interface FirstAsksDef {
  hearth: readonly FirstAskDef[];
  ledger: readonly FirstAskDef[];
}

/** What the guide's arrow points at: a tool (and the piece it is to hold), a panel, an overlay or a place. */
export interface GuidePoint {
  tool?: string;
  /** The tool's piece: a building, a zone, a piece of decor. */
  variant?: string;
  panel?: string;
  overlay?: string;
  /** `bank` is the river bank nearest the hall, `landmark` what the valley was founded with (else the hall). */
  tile?: 'start' | 'gate' | 'storehouse' | 'bank' | 'landmark';
}

/**
 * The first days guide: letters from a County surveyor, one step at a time. One welcome
 * letter, then `steps` as two short task lists (the Hearth's and the Ledger's), done in any order.
 */
export interface GuideDef {
  id: string;
  from: ResidentTemplate;
  steps: GuideStep[];
  /**
   * The tasks by the kind of valley, as step ids in the order they are taken up: a lean's id, or 'ordinary' for a
   * valley with none (and for a lean that has no list here). A step on nobody's list but another's is left off.
   * Absent, every step is on every valley's list, in the order of `steps`.
   */
  lists?: Readonly<Record<string, readonly string[]>>;
  /** What the founding families ask for as they arrive, by the kind of valley as `lists` is. */
  asks?: Readonly<Record<string, FirstAsksDef>>;
  /** What the surveyor says as a valley opens, by its kind as `lists` is: a sentence or two ({town}). */
  hello?: Readonly<Record<string, string>>;
  /** What he says as he ticks a task off, taken in turn. */
  ticked?: readonly string[];
  /** The welcome letter, kept for whoever asks for it ({town}). */
  welcome?: string;
  /** The last letter, once every step is done ({town}); Pippa Quill is on her way. */
  farewell?: string;
  /** The last letter when Pippa Quill already lives in the valley. */
  farewellAfterPippa?: string;
  /**
   * The welcome in a solo valley, where one founder keeps both lists ({town}, and {seat} for the
   * founder's name). Absent, a solo valley reads `welcome`.
   */
  welcomeSolo?: string;
  /**
   * How every letter of the guide opens in a solo valley ({seat} for the founder's name), in place of
   * its own salutation to the pair. Absent, the letters open as written.
   */
  salutationSolo?: string;
}

// --- The evening round -----------------------------------------------------------------
// docs/spec/19-evenings.md. Every number of its R2 sections lives in `PLACES` (content/places.ts) or
// the gap table, never in a system, so R2X tunes in one file. All *(tune)*.

/** The evening round's numbers (docs/spec/19-evenings.md, The day in two acts to Gaps). */
export interface PlacesTuning {
  // The day in two acts
  /** The evening: from this hour to `homeHour` folk make their round. */
  eveningHour: number;
  /** Folk set off home (21:00), and on a festival night at `festivalHomeHour` (22:00). */
  homeHour: number;
  festivalHomeHour: number;
  /** Minutes after `eveningHour` over which grown-ups plan, each at their own minute (30). */
  planMinutes: number;
  /** Builders and porters plan at this hour (19:00). */
  latePlanHour: number;
  /** The lingering evening: the clock runs at this percent of the chosen speed from `eveningHour` to `homeHour` (50). */
  lingerPercent: number;
  // Where places come from
  /** Seat pieces in no pattern site within this many tiles of each other make one sitting spot (3)... */
  spotRadius: number;
  /** ...of at most this many pieces (4). */
  spotMaxPieces: number;
  /** A porch's seats, for its own household (2). */
  porchSeats: number;
  /** The skating ice's standing room (12). */
  iceStanding: number;
  /** A walk holds one stroller for every this many tiles (2). */
  walkTilesPerStroller: number;
  /** Beyond its seats a place has standing room for this percent of them again (50), at least `standingMin` (2). */
  standingShare: number;
  standingMin: number;
  /** Outlets with Treats within this many tiles serve a place (3). */
  serveRadius: number;
  /** Water within this many tiles makes a place a view (3). */
  waterRadius: number;
  // Draw (0 to 100)
  /** Charm counts up to this (70). */
  charmCap: number;
  /** A pattern site (8). */
  siteBonus: number;
  /** Each kind of piece in it (2), up to `pieceKindMax` (8). */
  pieceKindBonus: number;
  pieceKindMax: number;
  /** Water within `waterRadius` (5). */
  waterBonus: number;
  /** Its lanterns lit from `litHour` (5 from 18:00). */
  litBonus: number;
  litHour: number;
  /** It serves Treats (4). */
  treatsBonus: number;
  /** Open air in winter with no fire and no ice (20 off). */
  winterPenalty: number;
  // The round
  /** Leisure radius in tiles (12; Curious 18; Homebody 6). */
  radius: number;
  curiousRadius: number;
  homebodyRadius: number;
  /** A resident's taste for a place, species and traits as built, kept within these (-10 to 15). */
  tasteMin: number;
  tasteMax: number;
  /** A friend is going (8). */
  friendBonus: number;
  /** Off the score per tile of Manhattan distance, in hundredths (35). */
  distanceHundredths: number;
  /** Off for every seat's worth of crowd beyond its room (20). */
  crowdPenalty: number;
  /** The whim: up to this many points either way, from the `round` stream (4). */
  whim: number;
  /** Under this a place is not worth the walk: they stay in (20). */
  minScore: number;
  /** Percent of residents (by id and day) who take their second best first (50). */
  secondBestPercent: number;
  /** A second and third stop, each within this many tiles of the last (8), up to `maxStops` (3). */
  nextStopRadius: number;
  maxStops: number;
  /** A stop lasts about this many minutes (60). */
  stopMinutes: number;
  /** An evening at a friend's home draws this (30), with no bonus for meeting the friend. */
  visitDraw: number;
  /** In rain this percent of residents skip open-air places (50); in a storm everyone stays in. */
  rainSkipPercent: number;
  // Routes
  /** Tiles at this charm or more (40), and evening streets, cost what they always do... */
  pleasantCharm: number;
  /** ...plain tiles this percent (125)... */
  plainCostPercent: number;
  /** ...and tiles with noise `noisyNoise` (3) or more this percent (150). */
  noisyCostPercent: number;
  noisyNoise: number;
  // Evening trade
  /** Passing within this many tiles of an outlet with Treats (1), a resident still owed one buys one time in `passingOneIn` (5). */
  passingRadius: number;
  passingOneIn: number;
  /** The doorstep errand: at this hour and minute (21:30) a household that bought nothing on the round sends for this percent of what it is owed (33). */
  doorstepHour: number;
  doorstepMinute: number;
  doorstepPercent: number;
  // Shops follow the walkers
  /** A Shops lot's desirability gains up to this for evening footfall at its frontage (30)... */
  footfallDesirability: number;
  /** ...in full when this percent of the town's grown-ups pass (10). */
  footfallFullPercent: number;
  /** And this for a place within `placeNearShopRadius` tiles (10 within 3). */
  placeNearShop: number;
  placeNearShopRadius: number;
  /** The Shops bar counts each place that drew this many visitors (8) with nothing to sell them. */
  unservedVisitors: number;
  /** A shop of this level (2) whose door is within `cafeRadius` tiles (2) of `cafeSeats` seats (2) puts tables out. */
  cafeLevel: number;
  cafeRadius: number;
  cafeSeats: number;
  /** Every this many evening steps past a shop's door count as one more customer for its level (10). */
  stepsPerCustomer: number;
  /**
   * Units of a market outlet's storage porters keep free of food and Wares until its Treats fill them
   * (12), so a full pantry never leaves its shelf without a Treat for the round. Absent: 12.
   */
  treatsRoom?: number;
  // Good evenings
  /** Staying in scores this, every evening's floor (20). */
  stayInScore: number;
  /** Meeting a friend at a stop (8), a treat (8), a second kind of stop (4), standing (10 off). */
  friendScore: number;
  treatScore: number;
  secondKindScore: number;
  standingPenalty: number;
  /** The evenings need starts here for a newcomer (50) and moves this fraction of the way to the evening's score at `homeHour` (1 in 3). */
  needStart: number;
  needStepOneIn: number;
  /** Its weight in mood, in beauty's place (15). */
  needWeight: number;
  /** An evening at this score or more is a good one (60); `goodForHeart` (4) of a season's six give a heart, up to `heartsMax` (5). */
  goodEvening: number;
  goodForHeart: number;
  heartsMax: number;
  /** Tiers ask their grown-ups' average evening (NeedsBasket.evenings) this many days running (3). */
  tierDays: number;
  /** A household staying at its tier is forgiven this much under the tier's evenings (10), as charm had its slack. */
  eveningsSlack: number;
  // Places remembered
  /** A place the pass no longer finds keeps its row this many days (6). */
  forgetDays: number;
  // R2A additions (additive): what the place pass and the planner read beyond the spec's table.
  /** Elders and residents without work make a round in the afternoon, planned from this hour (14) to `eveningHour`. */
  afternoonHour: number;
  /** Pattern ids that are linear walks (kind `walk`, strollers by length). */
  walkPatterns: string[];
  /** Pattern ids where folk gather (kind `meet`: a green, a square, a well). */
  meetPatterns: string[];
  /**
   * Pattern ids that are a stretch of town rather than a spot. Their site takes in the pieces along
   * it, never the buildings: a tavern in the Old Town keeps its own room, a home on the lane its porch.
   */
  streetPatterns: string[];
  /** Decor ids that make a place a `view` wherever they stand (a lookout). */
  viewPieces: string[];
  /** What the skating ice offers. */
  iceKinds: PlaceKind[];
  /** The festival site's standing room on its night, beside the seats of the pieces on it (40). */
  festivalStanding: number;
  /** A place with room only later in the evening scores this much less for every hour they would wait at home first (2). */
  waitPerHour: number;
  /**
   * Newcomers follow good evenings. A town of this many households or more builds homes for
   * newcomers only as fast as its recent fair evenings send folk out (optional: absent, homes come
   * at the jobs' pace).
   */
  growthFreeHouseholds?: number;
  /**
   * The share of grown-ups out on recent fair evenings, percent, at which homes come at the jobs'
   * full pace. 0 switches the evenings term off.
   */
  growthFullOutPercent?: number;
  /** Homes the open jobs always get waiting at once, however quiet the evenings (the jobs keep filling). */
  growthBareHomes?: number;
}

/** The gaps (docs/spec/19-evenings.md, Gaps). Index order is the sim's GAP_KINDS; append-only. */
export type GapKind = 'nothingToSell' | 'nobodyPasses' | 'nowhereToGo' | 'shortOfSupplies' | 'darkDoor';

/** A gap's rule and words (content/gaps.ts; R2C writes the words and opens them). */
export interface GapDef {
  kind: GapKind;
  /** The iteration that builds it: R3's row is in the table but never opens before R3. P12 (additive): the dark door. */
  from: 'R2' | 'R3' | 'P12';
  /** Whose work usually closes it (the feed's ink): the Ledger's outlet, the Hearth's place. */
  lane: 'hearth' | 'ledger';
  /** The rule's number: 8 visitors, under 4 customers, 6 households. */
  threshold: number;
  /** Evenings running the rule must hold before it opens (2, 3, 3), and the closing rule before it closes. */
  openAfter: number;
  closeAfter: number;
  /** What it reads like, variants picked deterministically; placeholders {place}, {shop}, {street}, {n}; R2C adds {folk} ("nobody", "one soul", "3 folk"). */
  text: string[];
  /** What would close it, in words. */
  closes: string;
  /**
   * The evening edition's line when it closes, crediting the seats who closed
   * it ({closers}, "Kat" or "Kat and Sam"); placeholders as `text`. Absent: the edition says it plainly.
   */
  closed?: string;
  /** The closing line when nobody is credited (the place was credited this season). */
  closedQuiet?: string;
}

/**
 * The words and numbers behind generated street names (`packages/sim/src/systems/places/streets.ts`).
 * A name is a word and a suffix ("Mill Lane"); the sim holds no words.
 */
export interface StreetNamesTuning {
  /** A run of road is a street from this many tiles. */
  minTiles: number;
  /** How far from the run, in tiles, a thing counts as standing along it. */
  reach: number;
  /** A family names a street when this many of its homes stand along it. */
  homeMin: number;
  /** "Row" instead of the road kind's suffix when homes of that family line this share (percent) of the run. */
  rowShare: number;
  /** Trees along a run (tiles) before they name it. */
  treeMin: number;
  /** Fruit trees along a run before they name it. */
  orchardMin: number;
  /** The longest generated name. */
  maxLength: number;
  /** Building def ids that are homes (a family can name a street by them). */
  homeDefs: readonly string[];
  /** Notable buildings, in priority order: [building def id, first word]. */
  buildingWords: readonly (readonly [def: string, word: string])[];
  /** Notable trades (a business answers to its trade), after the building words: [trade id, first word]. */
  tradeWords: readonly (readonly [trade: string, word: string])[];
  /** Water beside a run: [water layer value, words]; one is picked by the run's anchor. */
  waterWords: readonly (readonly [water: number, words: readonly string[]])[];
  /** Fruit tree decor def ids and the word they give. */
  orchardDecor: readonly string[];
  orchardWord: string;
  /** Forest trees beside a run: [tree species (the tree table's `species`), word]; P9G reads it from the table. */
  treeWords: readonly (readonly [species: number, word: string])[];
  /** Plain first words when nothing notable stands along a run. */
  fallbackWords: readonly string[];
  /** Tried before any other fallback when a name is taken. */
  prefixes: readonly string[];
  /** Suffixes by road layer value (1 path, 2 lane, 3 street, 4 avenue); one is picked by the run's anchor. */
  suffixes: readonly (readonly [road: number, words: readonly string[]])[];
  /** The suffix when a family names the street and homes line it. */
  rowSuffix: string;
}

/** The phrase templates for place names and what a place still wants (content/placeWords.ts). */
export interface PlaceWords {
  /** "by the Underbank cottage" ({family} {home}). */
  byFamily: string;
  /** No family near, water within reach. */
  byWater: string;
  /** No family near, no water. */
  atEdge: string;
  /** {pattern} {piece} {building} {festival} {family} are filled by the sim. */
  site: string;
  seats: string;
  host: string;
  fire: string;
  ice: string;
  festival: string;
  porch: string;
  /** Prefixes when a name is taken ({stem}): "the other bench", "the third bench". */
  other: string;
  third: string;
  /** "on Mill Lane" when a street can be read ({street}). */
  onStreet: string;
  /** Appended to a taken name, in order: " (the second)". */
  ordinals: string[];
  /** Appended past the ordinals, once per repeat. */
  again: string;
  /** What a place still wants; {n} is filled by the sim. */
  wantStall: string;
  wantBench: string;
  wantSeats: string;
  wantLantern: string;
  wantBrazier: string;
  /** A place whose fire stands cold (no firewood tonight). */
  wantFirewood?: string;
}

// ---------------------------------------------------------------------------------------------
// R3 content types. docs/spec/19-evenings.md, Supplies, Masters, The Town Book;
// docs/spec/15-progression.md, Callings. Every number is *(tune)* and lives here, never in a system.

/** The supplies' numbers (content/supplies.ts, `SUPPLIES`). */
export interface SuppliesTuning {
  /** Pieces draw on the town's goods from this rank; below it every piece is supplied for nothing (village). */
  fromRank: RankName;
  /** The settling: at this hour and minute (17:30) the night's candles, and which lanterns get them, are decided. */
  settleHour: number;
  settleMinute: number;
  /** Settled lanterns count as lit for every rule (charm, the draw, raiders) from this hour (18) to `outHour` (7). */
  litHour: number;
  outHour: number;
  /** One lamplighter job for every this many supplied lanterns, rounded up (40); at least one from `fromRank` once a lantern stands. */
  lanternsPerLamplighter: number;
  /** Ticks the lamplighter stands at each lantern to light it (the walk between is the residents' pace). */
  lightTicks: number;
  /** A household's candle (one unit of candles, bought within its Wares) lasts this many nights (5). */
  candleNights: number;
  /** A home with a candle lights every window from dusk until this hour (22, bedtime). */
  candleUntilHour: number;
  /** A faded or dry piece keeps this percent of its charm (50). */
  restCharmPercent: number;
  /**
   * Ticks a tile the lamplighter's walk is reckoned at when the settling gives each
   * lamp its reach tick, from where he stands at the settling; a lamp he cannot reach before
   * `litHour` comes on then with the rest. Absent reads 5.
   */
  walkTicks?: number;
  /**
   * How often a kind of piece wants its good, for the fourth gap's words ("6 candles
   * a night"): nightly, evening and season kinds.
   */
  gapWhen?: { nightly: string; evening: string; season: string };
  /**
   * The County's crate at the Charter. The day the town is made a Village the County
   * sends candles for this many nights of the lanterns then standing (7), so the reward is not a cliff.
   * Absent: no crate.
   */
  charterCrateNights?: number;
}

/**
 * What a master brings (docs/spec/19-evenings.md, Masters; content/masters.ts, `MASTERS`). One
 * row for each trade and each specialized building that has masters.
 */
export interface MasterDef {
  /** A trade id (content.trades) or a specialized building's def id (the Fishery, the Quarry, the Windmill). */
  of: string;
  /** What the town calls one ("master baker"), lower case, for sentences. */
  title: string;
  /**
   * The master's good (a content good id): made in the same building from the raw good the trade
   * already takes (a land trade from what it grows), sold like any flavor. Absent: no good.
   */
  good?: string;
  /** How the master's good is made, while a master is on the crew (inputs are raw goods only, rule 2). */
  method?: ProductionMethod;
  /** Their business may reach level 3 (`13-ledger.md`, Levels). */
  level3?: boolean;
  /** They take apprentices, so the trade spreads. */
  apprentices?: boolean;
  /** Hearth pieces a master unlocks (the quarryman's carved stone, the forester's ornamental trees). */
  unlocks?: string[];
  /** Room for one more business of this trade in the reach of their building (the miller: one more baker). */
  room?: string;
}

/** Masters' numbers (content/masters.ts, `MASTERY`). */
export interface MasteryTuning {
  /** Hearts a resident needs (4)... */
  hearts: number;
  /** ...and working days in one trade (20), apprentice days counting `apprenticeWeight` (2) times. */
  days: number;
  apprenticeWeight: number;
  /** In a business of this level or more (2), or at a specialized building. */
  level: number;
  /** New masters a trade a season (1). */
  perTradeSeason: number;
  /** An apprentice who served a season under a master becomes one after this many working days of their own (10). */
  apprenticeDays: number;
  /** A business keeps its level this many days after its last master leaves or retires (6), then slides. */
  graceDays: number;
  /**
   * Units of a master's good the town keeps before the carrier sells the rest
   * (8; the carrier also keeps twice what households bought of it yesterday). Absent reads 8.
   */
  exportKeep?: number;
}

/** What a Town Book page leans to; three of one leaning earn that calling. Index order is the sim's LEANINGS. */
export type Leaning = 'industry' | 'gardens' | 'pilgrimage';

/**
 * A specialty's pair (docs/spec/19-evenings.md, The Town Book): a Treat sold at a place of this
 * pattern to `TownBookTuning.specialtyCustomers` customers on `specialtyEvenings` evenings of a season.
 */
export interface SpecialtyDef {
  id: string;
  /** The pattern the place is a site of (a content pattern id). */
  pattern: string;
  /** The flavor (a content good id of the Treats family: what the round sells). */
  good: string;
  /** Its name in the book ("Orchard Walk Cider"); {street} and {family} are filled from the place when present. */
  name: string;
  leaning: Leaning;
  /** The page's words once found, in the town's voice. */
  text: string;
  /** The hint before it is found. */
  hint: string;
}

/**
 * A custom (docs/spec/19-evenings.md, The Town Book): a habit the town falls into. `day`: the same
 * place drawing `customVisitors`+ on the same day of the season, `customSeasons` seasons running.
 * `supply`: a place's pieces of `supply` kind kept every night of a season ("the Lantern Round").
 */
export interface CustomDef {
  id: string;
  /**
   * P12E adds 'anniversary': a mark's day kept two years (content.anniversaries, never in `customs`).
   * Its page is read from the valley's marks, never stored among the book's pages, so it carries no
   * leaning the book counts: no calling, hint, feat or wish reads it.
   */
  kind: 'day' | 'supply' | 'anniversary';
  /** day: the pattern the place is a site of; absent with `host`, or for any place. */
  pattern?: string;
  /** day: a host building's def id (the tavern) instead of a pattern. */
  host?: string;
  /** supply: which supply was kept. */
  supply?: SupplyKind;
  /** anniversary: the trouble whose mark it remembers (the sim's MarkKind). */
  mark?: 'flood' | 'raid' | 'wolves';
  /** Its name ("Market Night"); {place} and {day} are filled by the sim. */
  name: string;
  leaning: Leaning;
  text: string;
  hint: string;
}

/** The Town Book's numbers (content/townBook.ts, `TOWN_BOOK`). */
export interface TownBookTuning {
  /** A specialty: this many customers (10) on this many evenings of a season (4); then it adds `specialtyDraw` (5) to the place's draw. */
  specialtyCustomers: number;
  specialtyEvenings: number;
  specialtyDraw: number;
  /** A custom: this many visitors (20) on the same day of `customSeasons` (3) seasons running; on its day the place draws `customDraw` (15) more. */
  customVisitors: number;
  customSeasons: number;
  customDraw: number;
  /** Renown for a page, as for a pattern (2). */
  pageRenown: number;
  /** Hints shown at once for pages not yet found (3). */
  hints: number;
  /** Pages of one leaning that earn its calling (3). */
  pagesForCalling: number;
  /** Garden Village's day visitors (P1's numbers): the hour they spend, pennies per average door charm point and per renown level, the daily cap, and how often the feed says so. */
  visitors: { hour: number; perCharm: number; perRenown: number; cap: number; noticeEveryDays: number };
}

/**
 * A calling, earned when `TownBookTuning.pagesForCalling` pages of its leaning are found
 * (docs/spec/15-progression.md, Callings). P1's three, ids unchanged; no command picks one.
 */
export interface CallingDef {
  id: string;
  name: string;
  blurb: string;
  /** Glyph id for the Charter board (apps/client/src/ui/icons). */
  icon: string;
  leaning: Leaning;
  /** Plain words, one line per effect, for the Charter board. */
  effectLines: string[];
  /** The decor piece it unlocks (a locked decor id). */
  signature: string;
  /** Garden Village: day visitors spend each afternoon (TownBookTuning.visitors). */
  visitors?: boolean;
  /** Pilgrims' Rest: festivals draw more guests (permille added to each resident's chance) and give more renown. */
  festival?: { guestsPermille: number; renown: number; minStars: number };
  /** Pilgrims' Rest: added to the night value of every lit lantern's light charm. */
  lanternCharm?: number;
  /** Mill Town: room for `extra` more businesses in the reach of each of these specialized buildings (the mills). */
  room?: { buildings: string[]; extra: number };
  /** The district style lean: kept for I4's districts, unread before them. */
  styleWeights?: [style: string, weight: number][];
}

// ---------------------------------------------------------------------------------------------
// A valley with a lean, picked. docs/build/cycle-p12-one-valley.md, P12H.

/**
 * What the generator turns up for a lean (every number tunes). Absent fields leave the
 * generator as it is for a valley with no lean.
 */
export interface LeanWorldgen {
  /** The river's width in tiles (3 with no lean). */
  riverWidth?: number;
  /** Tiles from the water the bank stays at its lowest level (3 with no lean): more floodplain. */
  lowBank?: number;
  /** Fertility (0 to 100) every tile of the valley floor reaches at least. */
  fertilityFloor?: number;
  /** The highest level that counts as the valley floor for `fertilityFloor`. */
  floorHeight?: number;
  /** Stone and clay tiles, as a multiple of what the valley would have with no lean. */
  deposits?: number;
  /** Old wood: the share of open grass at a wood's edge (within 2 tiles of a tree) that is wooded too. */
  oldWood?: number;
  /** The moisture threshold for meadow (0.55 with no lean): lower is more meadow. */
  meadow?: number;
  /** The highest level meadow lies on (3 with no lean). */
  meadowHeight?: number;
  /** A lake of about this many tiles on low ground (pond water). */
  lake?: number;
  /** An old shrine on high ground, with a spring of about this many tiles below it. */
  shrineSpring?: number;
}

/** A lean's landmark: one piece the valley is founded with, and the day visitors it draws. */
export interface LeanLandmark {
  /** The decor piece (a locked decor id tagged 'landmark'; nobody places, moves or removes it). */
  decor: string;
  /** Day visitors before any calling: permille of the calling's `visitorPennies`. */
  visitorsPermille: number;
  /** The weekly word on them ({town}, {coins}). */
  visitorsLine: string;
}

/** One lean: an abundance and an invitation, never a lock. */
export interface LeanDef {
  /** A sim LeanId. */
  id: string;
  name: string;
  /** The New Valley card's one line, with {valley} for the valley's name. */
  line: string;
  /** One line on what it is known for. */
  knownFor: string;
  /** What is easy here, and what has to be minded: a sentence each, for whoever is choosing. */
  good: string;
  mind: string;
  /** The goods it is known for (content good ids); P12I's standing counts them double. */
  goods: readonly string[];
  worldgen: LeanWorldgen;
  landmark?: LeanLandmark;
}

// ---------------------------------------------------------------------------------------------
// I4 content types (the Town, wave one). docs/build/i4-wave-notes.md; docs/spec/20-architecture.md,
// I4 contracts. Every number is (tune); a cycle that needs another number adds an optional field.

/** An era as the town meets it: its name, its moment's words and what it opens (18-eras.md). */
export interface EraDef {
  id: Era;
  /** "The Age of Steam". */
  name: string;
  /** The Chronicle's chapter title page when the era begins. */
  chapter: string;
  /** The County's letter at the seal that opens it ({town}). */
  letter: string;
  /** What the era opens, one short line each, by lane (the Charter board's list). */
  opens: { hearth: string[]; ledger: string[] };
}

export interface EraContent {
  /** In Era order: old, steam, bright. */
  eras: readonly EraDef[];
  /** Days over which households' clothes follow the era after it turns (about a season). */
  clothesDays: number;
}

/** The steam mill, coal and smoke (docs/build/i4-wave-notes.md, Rulings 19 to 22). */
export interface SteamTuning {
  /** Coal a steam mill burns a day of work. */
  coalPerDay: number;
  /** Room a steam mill gives the windmill or sawmill it drives (bakers or carpenters). */
  room: number;
  /** Tiles within which a steam mill drives the nearest windmill or sawmill. */
  driveRadius: number;
  /** Days of the works' coal the carrier keeps in store (`worksWants`). */
  coalDays: number;
  /** A works' smoke for the day (0 to 100) for each unit of coal burned the day before. */
  smokePerCoal: number;
  /** Tiles a plume runs downwind at full strength. */
  plumeLength: number;
  /** Tiles either side of the plume's line it spreads to at its far end. */
  plumeSpread: number;
  /** Charm noise at the stack for smoke 100, fading to nothing at the plume's end. */
  noiseAtStack: number;
}

/** The four district policies (docs/spec/13-ledger.md, Districts; the wave notes, Ruling 27). */
export type DistrictPolicyId = 'market' | 'mill' | 'garden' | 'old-town';

/** A district policy: its words. Its effects live in the sim (systems/districts), its numbers in `DistrictTuning`. */
export interface DistrictPolicyDef {
  id: DistrictPolicyId;
  /** "Market quarter". */
  name: string;
  /** What it does, in one line for the Districts book. */
  line: string;
}

export interface DistrictTuning {
  /** Districts a valley may have at most (ids 1 to this). */
  max: number;
  /** Buildings restyled a day in each district. */
  restylesPerDay: number;
  /** Paint for a restyle, in coins a tile of the building's footprint. */
  paintCoins: number;
  /** Materials a restyle takes a tile of footprint, by the era of the style it turns to. */
  restyleGoods: { era: Era; goods: [good: string, qty: number][] }[];
  /** A market quarter's Shops lots: desirability added (so they come first). */
  marketShops: number;
  /** A garden quarter's homes: desirability added. */
  gardenHomes: number;
  /** The hour a mill quarter's workshops end their late shift. */
  millLateHour: number;
  /** The last word of a generated district name ("Market Quarter"). Absent reads "Quarter". */
  nameSuffix?: string;
  /** Builder-hours of work a restyle takes, whatever the building. Absent reads 4. */
  restyleWork?: number;
}

/** Trade contracts (docs/build/i4-wave-notes.md, Rulings 32 to 34). */
export interface AgreementTuning {
  /** Days of the season offers come on (1-based). */
  offerDays: number[];
  /** Offers open at once, at most. */
  openMax: number;
  /** Contracts taken on at once, at most. */
  acceptedMax: number;
  /** Days an offer waits before it lapses. */
  waitDays: number;
  /** The amount: permille of what the town made of the good last season. */
  amountPermille: number;
  /** The most a neighbor asks for: permille of what the town holds to spare that morning. */
  sparePermille: number;
  /** The smallest amount worth an offer. */
  amountMin: number;
  /** The price a unit: permille of the neighbor's regional price. */
  pricePermille: number;
  /** The fee a unit short: permille of the contract's price. */
  feePermille: number;
  /** Days from the offer to the deadline. */
  deadlineDays: number;
  /** Renown for a kept contract, and renown lost for a short one (both positive). */
  renownKept: number;
  renownShort: number;
}

/** Guests at the inn and the evening's performances (docs/build/i4-wave-notes.md, Rulings 37 to 39). */
export interface TourismTuning {
  /** Guests a day by renown level (0 to 5), before rooms and the season. */
  arrivalsByRenown: number[];
  /** By season (spring, summer, autumn, winter), permille of the arrivals. */
  seasonPermille: [number, number, number, number];
  /** More guests a day with an Old Town standing, and with a printing press. */
  oldTownMore: number;
  pressMore: number;
  /** Nights a guest stays, fewest and most. */
  nightsMin: number;
  nightsMax: number;
  /** Stops a guest plans of an evening, at most. */
  stopsMax: number;
  /** A room a night, in pennies (booked as visitors). */
  roomPennies: number;
  /** The hours guests arrive, plan their evening and leave. */
  arriveHour: number;
  planHour: number;
  leaveHour: number;
  /** The theater's show nights (days of the season) and what a show adds to its draw. */
  showDays: number[];
  showDraw: number;
  /** The bandstand's band night (a day of the season, from the Age of Steam), its draw, and more with its bandmaster. */
  bandDay: number;
  bandDraw: number;
  bandmasterDraw: number;
}
