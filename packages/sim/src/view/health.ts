// Health checks (playtest round three): things that should be true at every stage of a game, so a
// town that quietly stops working is noticed by a test, the autoplayer or a developer, not by two
// players wondering why nothing gets built. Read-only and outside the simulation: the watcher keeps
// what it has seen in its own memory, never in state, so it changes nothing and hashes nothing.
import {
  type BuildingDef,
  content,
  type DecorDef,
  type PlacementRule,
  type ProductionMethod,
} from '@qoti/content';
import {
  DAYS_PER_SEASON,
  DEMAND_KINDS,
  FESTIVAL,
  MAP_SIZE,
  RANKS,
  ResidentFlags,
  RoundFlags,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  TILE_FP,
  CARRIER_HOUR,
  BuildingStatus,
} from '../constants';
import type { Building, Gap, Place, WorldState } from '../contracts';
import { Road, TREE_MATURE, treeStage } from '../map/layers';
import { canPlaceBuilding } from '../rules/building';
import { canPlaceDecor } from '../rules/decor';
import { entranceTiles, footprintSize } from '../rules/footprint';
import { doorFront, reachesTile, townReach } from '../rules/reach';
import { isWallDef } from '../rules/wall';
import { gateTiles } from '../rules/wall';
import { canPlantTree } from '../rules/tree';
import { isMasterGood } from '../state/masters';
import { worldIndex } from '../state/worldIndex';
import { findById } from '../state/entities';
import { townReachesDoor } from '../state/reach';
import { placeState } from '../state/evenings';
import { rankAtLeast } from '../state/village';
import { atLevel, coverageAt, familyIndex, jobsOf, methodOf } from '../state/zones';
import { isStandard } from '../state/hamlet';
import { carrierCovers, passClosed } from '../systems/carrier/api';
import { nearestOutletWithFood, outletFood } from '../systems/economy/outlets';
import { doorTile } from '../systems/movement/api';
import { dayIndex, hourOf, isBuildTime } from '../systems/economy/time';
import { seasonTerm } from '../systems/hand/api';
import { LEVEL_DOWN_DAYS } from '../systems/levels';
import { isResting } from '../systems/levels/resting';
import { servedToday, specializedDay } from '../systems/levels/specialized';
import { currentPlan, isFestivalDay } from '../systems/festivals/api';
import { taskPlace } from '../systems/guide/tasks';
import { gapAchievable } from '../systems/gaps/achievable';
import { darkDoorFront, darkDoorStore, doorWatched, lanternFitsBy } from '../systems/gaps/darkDoor';
import { homesHeldNow } from '../systems/growth';
import { achievable, placeableNow } from '../systems/hearth/wishes/achievable';
import { sellsTreats, treatsOnShelf } from '../systems/market/round';
import { placeIndex } from '../systems/places/index';
import { seasonNow } from '../systems/seasons/api';
import { MAX_BUILDERS_PER_SITE } from '../systems/construction';
import { unsolvable } from '../systems/riddle/generate';
import { available } from '../systems/logistics/tasks';
import { standingGrain } from '../systems/production/fields';
import { yieldPermille } from '../systems/production/modifiers';
import { allowedWork } from '../systems/production/status';
import { engineTarget, STEAM_MILL } from '../systems/steam/api';
import { stepAsk } from '../systems/stories/predicates';
import { supplyGapClosable } from '../systems/supplies/api';
import { lamplighterJobs } from '../systems/supplies/lamplighter';
import { LAMPLIGHTER_RANK, shortages, slotPriority } from '../systems/residents/jobs';
import { pantryFood } from '../systems/residents/needs';
import { demandView } from './demand';
import { foodAtDoors, foodUnitsAtDoors } from './fullDoors';
import { pageUnproducible, supplyUnsuppliable, unproducibleContentPages } from './healthContent';
import { townStock } from './hamlet';
import { TableWatch } from './healthTable';
import { TownWatch } from './healthTown';
import { lotGrows } from '../systems/districts/api';

export type HealthKind =
  /** Every material in, no progress for a long time. */
  | 'site-stalled'
  /** Nobody from the town can walk to the site's door. */
  | 'site-cut-off'
  /**
   * A built building nobody from the town can walk to, for a whole day (a garden bed walled in
   * by a lot that grew across its door, on R2E's trial merge): the class behind site-cut-off, once
   * the site is finished.
   */
  | 'building-cut-off'
  /**
   * A town whose growth waits on its evenings (homes held back past the free households) a whole
   * day with neither the Homes bar's reason (quietEvenings) nor a nowhere-to-go gap to say so.
   */
  | 'growth-waits-unseen'
  /** A site waits on a good with none free in stock and nothing to bring it (no maker, no carrier). */
  | 'site-unsupplied'
  /** Builders idle at their workplace in work hours while a site has work they could do. */
  | 'builders-idle'
  /** A resident flagged stuck for hours. */
  | 'resident-stuck'
  /** A standard valley with a site waiting and no built builder place (town hall or builder's yard). */
  | 'no-builders'
  /** A business or specialized building with hands, short of an input a whole day while the carrier may buy it. */
  | 'business-short'
  /** A demand bar lit three days running while no empty lot of its zone is offered. */
  | 'demand-unanswered'
  /** A built specialized building whose site stopped meeting its rule for a whole day. */
  | 'site-rule-broken'
  /** A voiced wish whose target cannot be met by anything the town can do, for a whole day. */
  | 'wish-dead-end'
  /** An open guide task's goal cannot be met by anything the town can do, for a whole day. */
  | 'guide-dead-end'
  /**
   * A hand-placed service (a well, a stall, a school) within half its reach of another of its
   * kind: a cluster no player builds, where one answer was given to the same need again and again.
   */
  | 'service-clustered'
  /** A waiting story step's goal cannot be met by anything the town can do, for a whole day. */
  | 'story-dead-end'
  /** A festival plan that was current on the festival day and never started. */
  | 'festival-no-show'
  /**
   * The R1 playtest: a bar said "a lot is free and waiting" three days running and no site of
   * its kind started: the pass keeps promising a start it cannot make, and gives no reason a player
   * could act on (the class behind "nothing was building and I could not see why").
   */
  | 'growth-wait-broken'
  /**
   * An open gap (a place with nothing to sell, a shop nobody passes, nowhere to go) that no
   * command could close, for a whole day: no outlet could stand within reach of the place, no seat
   * piece could go near the shop's door or the street. A kind this check has no rule for is never
   * flagged.
   */
  | 'gap-dead-end'
  /**
   * An open gap of a kind whose closing piece the town cannot build at all (gaps/achievable.ts:
   * no outlet, or no seat piece, open to it), for a whole day. R2X split it from R2E's placement rule.
   */
  | 'gap-unmeetable'
  /** A place no home's door can walk to (or to a tile beside it), for a whole day. */
  | 'place-unreachable'
  /**
   * An outlet with Treats on its shelf and a place in reach whose visitors came on every evening
   * of a whole season (a place with no visitors that evening neither counts nor resets) and bought
   * none of them there.
   */
  | 'treats-unsold'
  /**
   * A tier gated by an evenings score (`NeedsBasket.evenings`) that no town can build: the gate
   * is past the best evening content allows, or no seat piece or host is open to the town at the
   * tier's rank. Reported once per watcher, at the first look at or past that rank.
   */
  | 'tier-unreachable'
  /**
   * A garden lot (`Lot.kind` 'garden') that something grew on or tried to: a building id on it,
   * a building or site on its tiles, or a building whose `lot` is it. Flagged at once, once per lot.
   */
  | 'garden-grown'
  /**
   * A built specialized building with levels that has failed its good day twice as many days
   * running as it takes to slide (it slid and still fails), with no route the town can take: short
   * of a raw good nothing built makes and the carrier may not buy, goods with no built store to take
   * them, a Market Stall with no home in its food reach, a store with nothing built making what it
   * keeps. Checked once a day at 23:00, before the day end resets the counters; resting days hold
   * the count.
   */
  | 'level-stuck'
  /**
   * A supplied piece in town (a lantern, a fire, a cloth, a cafe table, a fountain) whose supply
   * can never come: its good has no maker the town can build and no neighbor sells it, or no outlet
   * or well def exists for it. From `content.supplies.fromRank`; once per piece def.
   */
  | 'supply-unsuppliable'
  /**
   * A master's good in stock somewhere for a whole day while no outlet in town could shelve its
   * family (a pie with no outlet that takes Treats). It waits for no outlet at all, not for stock.
   */
  | 'master-good-unsold'
  /**
   * A Village with lanterns whose lamplighter's job stood open at the 19:00 look on two evenings
   * running while hands worked below its rank (a workplace's later hands, the remaining builders and
   * porters, level hands): the round R3F draws never walks. The chair met it on willow's Village,
   * where the first lamplighter could only come from two ranks below and every hand was a first or a second.
   */
  | 'lamplighter-unhired'
  /**
   * A Town Book hint, or any content specialty or custom, that content cannot produce: a pattern,
   * host or supply that does not exist, a flavor that is not a Treat, or one no maker can make. Once per page.
   */
  | 'page-unproducible'
  /**
   * The hands spiral the owner met (too few hands, then too little food): food under three days
   * in hand and food jobs open at two midday looks running, while hands work past the first at
   * workplaces that do not feed the town (the job ranks failed), or three sites wait and the Homes
   * bar names no lever (nothing on screen says what would bring hands).
   */
  | 'hands-spiral'
  /**
   * A workplace whose hands have worked for days and made nothing, with no status to say why (no raw
   * good, a full store, woods felled, fields fallow): the town sees a crew at work and never a crate. A
   * Lodge planted saplings for whole seasons with fifty grown trees in reach, and nothing told it.
   */
  | 'works-in-vain'
  /**
   * Meals: households that went without breakfast on two mornings running (a member's food
   * need under MEAL_MISSED_BELOW at the 08:00 look) while an outlet with food stood in reach of their
   * door (`nearestOutletWithFood`): the town has the food and the household does not eat it (a purse
   * too thin for the shelf's prices, a trip that never comes). Names the households and the shelf. Not
   * where the shelf holds less than the homes that shop there lack for tomorrow: somebody goes without
   * whoever is first at the counter, and the feed names that shortage and what ends it.
   */
  | 'meals-missed'
  /**
   * A tenth of the homes or more without breakfast two mornings running, while a day's eating stood at
   * full makers' doors or golden in the fields: the town grew it and nobody fetched it. Farms rested with
   * the harvest standing, fishers sat in full huts no granary was in reach of, and every line on the
   * screen asked for one more fishery.
   */
  | 'food-uncollected'
  /**
   * A goal of the Charter on the board that no town of this rank can ever meet: more flavors, patterns,
   * pages or masters than content can give, a Watch with no Watch House, a tier not open. Once per goal.
   */
  | 'goal-unmeetable'
  /** A trade contract offered or taken on whose goods the town neither holds nor makes any more, for a whole day. */
  | 'contract-unmeetable'
  /**
   * A contract taken on whose goods the player reads the town could load, with the pass open, and of
   * which the cart has taken nothing for three days: the count on the page and the cart disagree.
   */
  | 'contract-unsent'
  /** A steam mill resting a whole day for coal while the pass is open, the carrier may buy it and the treasury can pay. */
  | 'engine-cold'
  /** A district policy with nothing in its district to act on, for a whole day. */
  | 'policy-idle'
  /** A restyle waiting days on a material the town does not hold or make and the carrier may not bring. */
  | 'restyle-starved'
  /** A guest of the inn with no room, or two evenings running with no place in reach to go to. */
  | 'guest-stranded'
  /** A Town pattern hinted at that nothing can find, or that unlocks a piece content does not have. Once per pattern. */
  | 'pattern-unproducible'
  /**
   * The season's riddle is on the board and can no longer be answered: whoever did it is not among the
   * faces, or all its clues together leave more of them than there are days to ask in. Once per riddle.
   */
  | 'riddle-unsolvable'
  // --- What lies on the table (healthTable.ts; docs/spec/23-two-at-the-table.md) ---
  /** A line that has lain on the card a week, or twelve days for one that cannot wait. */
  | 'card-lies'
  /** From Village rank: a lane of the card with nothing in it three days running, no walk's morning among them. */
  | 'lane-empty'
  /** The season's riddle was picked and has come to nothing three nights, by no storm or trouble: nobody ever hears of it. */
  | 'riddle-unopened'
  /** Whoever is behind the riddle is still out on the errand of the night at eight in the morning. */
  | 'riddle-astray'
  /** An undertaking that was past keeping within a day of being laid. */
  | 'undertaking-lost'
  /** A hand of undertakings still on the table after the noon it is played out by. */
  | 'draft-stuck'
  /** A petition went up in the name of somebody who does not live in town. */
  | 'petition-nobody'
  /** Memories forgotten while there was still a seat within reach of the very spot. */
  | 'memory-lost'
  /** An evening walk still out at ten, or the next day. */
  | 'walk-endless'
  /** Something that takes two whose moment has come, and no hour in three seasons when it could be begun. */
  | 'act-shut'
  /** Whoever lends the other hand (the draft, the walk, what takes two) does not live in town any more. */
  | 'stand-in-gone'
  /** A building the town could walk to before the valley took its turn, and cannot since. */
  | 'turn-cut-off';

export interface HealthIssue {
  kind: HealthKind;
  /** The building or resident concerned. */
  id: number;
  text: string;
}

/** A site with all its materials may go this long without progress (a builder's queue, a night). */
export const STALL_TICKS = 2 * TICKS_PER_DAY;
/** Builders may stand idle beside waiting work this long (the matcher runs every 20 ticks). */
export const IDLE_TICKS = 2 * TICKS_PER_HOUR;
/** A resident may stay flagged stuck this long. */
export const STUCK_TICKS = 6 * TICKS_PER_HOUR;
/** No builder place beside a waiting site, an unachievable wish: a day before it counts. */
export const DAY_TICKS = TICKS_PER_DAY;
/** The hour the hands-spiral check looks (folk at work), and the days running it must hold. */
export const SPIRAL_HOUR = 12;
export const SPIRAL_DAYS = 2;
/** The hour the lamplighter look reads the job (after the 17:30 settling and the 18:00 job pass). */
export const LAMP_LOOK_HOUR = 19;
/** Meals: the hour the meals-missed check looks (an hour after breakfast), and the food need that counts as a missed meal. */
export const MEALS_HOUR = 8;
/** A look at the riddle is taken from this hour on: its clues for the day are dealt at six. */
const RIDDLE_HOUR = 7;
export const MEAL_MISSED_BELOW = 60;
/** Homes without breakfast, one in this many, at which a morning counts as a bad one. */
export const BAD_MORNING = 10;
/** Sites waiting at once that count as piling up. */
export const SPIRAL_SITES = 3;
/** A food workplace in this state can use no hands (the jobs pass's own STUCK bits). */
const SPIRAL_STUCK = BuildingStatus.noTrees | BuildingStatus.noFields | BuildingStatus.missingInput;
/** Work a crew may put in and have nothing to show for it (five working days of nine hours). */
export const VAIN_TICKS = 45 * TICKS_PER_HOUR;
/** The status bits that tell the town why a workplace makes nothing. */
const VAIN_SAYS =
  BuildingStatus.noTrees |
  BuildingStatus.noFields |
  BuildingStatus.missingInput |
  BuildingStatus.outputFull |
  BuildingStatus.fallow |
  BuildingStatus.resting;
/** Carrier visits a site's Materials may miss (a full cart) before site-unsupplied flags it. */
export const CARRIER_VISITS_WAITED = 2;
/** A season (6 days). */
export const SEASON_TICKS = DAYS_PER_SEASON * TICKS_PER_DAY;
/** A demand bar lit with no lot offered: three days before it counts. */
export const DEMAND_TICKS = 3 * TICKS_PER_DAY;

/** Every production method in content: specialized buildings' and trades'. */
const ALL_METHODS: readonly ProductionMethod[] = [
  ...content.buildings.flatMap((d) => d.methods ?? []),
  ...content.trades.flatMap((t) => (t.method ? [t.method] : [])),
];

const quietCache = new Map<string, ReadonlySet<number>>();
const ALL_YEAR: ReadonlySet<number> = new Set();
/** Field crops come in from the first summer cutting until the last sheaf, so winter and spring wait. */
const FIELD_QUIET: ReadonlySet<number> = new Set([3, 0]);

/**
 * The seasons (0 spring to 3 winter) in which a good runs short by design, so a mill waiting on
 * it then is no dead end: a field crop in winter and spring (the barn is empty until the summer
 * cutting, and the windmill's line says so), a gathered good out of season, and what is made only
 * from them. A good that some producer makes all year is never quiet.
 */
export function quietSeasons(good: string, seen: ReadonlySet<string> = new Set()): ReadonlySet<number> {
  const hit = quietCache.get(good);
  if (hit) return hit;
  if (seen.has(good)) return ALL_YEAR;
  const path = new Set(seen).add(good);
  const producers: ReadonlySet<number>[] = [];
  for (const m of ALL_METHODS) {
    if (!m.outputs.some(([g]) => g === good)) continue;
    let mine: ReadonlySet<number>;
    if (m.kind === 'farm') mine = FIELD_QUIET;
    else if (m.kind === 'gather') {
      const table = content.goodById.get(good)?.seasons;
      mine = new Set(table ? [0, 1, 2, 3].filter((i) => table[i] === 0) : []);
    } else if (m.kind === 'craft' && m.inputs.length > 0) {
      // Short whenever any input is short.
      const any = new Set<number>();
      for (const [g] of m.inputs) for (const q of quietSeasons(g, path)) any.add(q);
      mine = any;
    } else mine = ALL_YEAR;
    producers.push(mine);
  }
  // Quiet only when every producer is.
  const out: ReadonlySet<number> =
    producers.length === 0 ? ALL_YEAR : new Set([0, 1, 2, 3].filter((q) => producers.every((p) => p.has(q))));
  if (seen.size === 0) quietCache.set(good, out);
  return out;
}

/** True when the building's method grows or makes Food. */
function feedsTown(b: Building): boolean {
  const m = methodOf(b);
  if (!m) return false;
  if (m.kind === 'farm') return true;
  return m.outputs.some(([g]) => content.goodById.get(g)?.family === 'food');
}

/** Meals: ids of the households with a member whose food need says they missed this morning's meal. */
export function hungryHouseholds(state: WorldState): Set<number> {
  const out = new Set<number>();
  for (const h of state.households) {
    if (!h.homeId) continue;
    for (const id of h.members) {
      const r = findById(state.residents, id);
      if (r && (r.needs[0] ?? 100) < MEAL_MISSED_BELOW) {
        out.add(h.id);
        break;
      }
    }
  }
  return out;
}

/**
 * Meals: the households that missed breakfast this morning and the one before (`before`: the
 * hungry households of yesterday's look) with food on a shelf in reach of their door, in words, or
 * null. The words name the count and the shelf most of them could have shopped at.
 */
export function mealsMissed(state: WorldState, before: ReadonlySet<number>): string | null {
  const now = hungryHouseholds(state);
  // What today asks of each shelf: every household whose pantry does not cover tomorrow's breakfast
  // shops at the nearest one with food, the ones that ate this morning too. A shelf holding fewer units
  // than they lack is a shortage (the Ledger's line), not food in reach: in a hungry spring 28 homes
  // stood at a counter of six units, and five of them had missed two breakfasts.
  const shelves = new Map<number, { missed: number; lack: number }>();
  for (const h of state.households) {
    const missed = now.has(h.id) && before.has(h.id);
    const mouths = Math.max(1, h.members.length);
    const lack = missed ? mouths : mouths - pantryFood(h);
    if (lack <= 0) continue;
    const home = findById(state.buildings, h.homeId);
    if (!home) continue;
    const shelf = nearestOutletWithFood(state, doorTile(home));
    if (!shelf) continue;
    const at = shelves.get(shelf) ?? { missed: 0, lack: 0 };
    if (missed) at.missed++;
    at.lack += lack;
    shelves.set(shelf, at);
  }
  let n = 0;
  let top = 0;
  let topN = 0;
  for (const [id, at] of shelves) {
    if (at.missed === 0 || outletFood(state, id) < at.lack) continue;
    n += at.missed;
    if (at.missed > topN) {
      top = id;
      topN = at.missed;
    }
  }
  if (n === 0) return null;
  const shelf = findById(state.buildings, top);
  return (
    `${n} household${n === 1 ? '' : 's'} went without breakfast two mornings running with food on ` +
    `${shelf ? `${shelf.def} #${shelf.id}` : 'a shelf'} in reach`
  );
}

/**
 * Food uncollected at this moment, in words, or null: a bad morning (BAD_MORNING) while what stands at
 * full makers' doors and golden in the fields would feed the town a day.
 */
export function foodUncollected(state: WorldState): string | null {
  const homes = state.households.reduce((n, h) => n + (h.homeId ? 1 : 0), 0);
  const hungry = hungryHouseholds(state).size;
  if (homes === 0 || hungry * BAD_MORNING < homes) return null;
  const doors = foodUnitsAtDoors(state);
  const fields = standingGrain(state);
  if (doors + fields < state.residents.length) return null;
  const far = foodAtDoors(state)?.noStore.length ?? 0;
  return (
    `${hungry} of ${homes} households went without breakfast while ${doors} Food stood at full doors` +
    `${far > 0 ? ` (${far} with no granary in reach)` : ''} and ${fields} golden in the fields`
  );
}

/**
 * The hands spiral at this moment, in words, or null: food under three days in hand (stock and
 * pantries, the jobs pass's own test) and food jobs open, while hands work past the first at a
 * workplace that does not feed the town, or SPIRAL_SITES sites wait with the Homes bar silent.
 */
export function handsSpiral(state: WorldState): string | null {
  const pop = state.residents.length;
  if (pop === 0) return null;
  const stock = townStock(state);
  let food = 0;
  content.goods.forEach((g, i) => {
    if (g.family !== 'food') return;
    food += stock[i] ?? 0;
    for (const h of state.households) food += h.pantry[i] ?? 0;
  });
  if (food >= 3 * pop) return null;
  let foodOpen = 0;
  let elsewhere = 0;
  let waiting = 0;
  for (const b of state.buildings) {
    const rt = b.rt;
    if (!rt) continue;
    if (b.stage === 'construction') {
      if (rt.status & (BuildingStatus.waitingMaterials | BuildingStatus.waitingBuilders)) waiting++;
      continue;
    }
    if (b.stage !== 'built' || rt.paused || rt.status & BuildingStatus.resting) continue;
    const def = content.buildingById.get(b.def);
    if (feedsTown(b)) {
      // A farm with no fields or a maker with no raw good can use no hands: the jobs pass ranks it last.
      if (rt.status & SPIRAL_STUCK) continue;
      foodOpen += Math.max(0, (b.trade ? jobsOf(b) : (def?.jobs?.count ?? 0)) - rt.workers.length);
      continue;
    }
    const role = def?.jobs?.role ?? 'worker';
    if (role !== 'worker' || def?.category === 'service') continue;
    // An engine with a mill to drive keeps both stokers in a hungry season (ENGINE_HANDS): it is how the
    // mill grinds, and the jobs pass ranks the pair with a food workplace's first hand.
    if (b.def === STEAM_MILL && engineTarget(state, b)) continue;
    // Past the first hand, and free to move: the jobs pass never moves an apprentice before their
    // season is out (rebalanceJobs), so neither does this check.
    const today = dayIndex(state.tick);
    let movable = 0;
    for (let k = 1; k < rt.workers.length; k++) {
      const r = findById(state.residents, rt.workers[k]!);
      if (r && !(r.apprentice && r.apprentice.untilDay > today)) movable++;
    }
    elsewhere += movable;
  }
  if (foodOpen === 0) return null;
  const days = Math.floor((food * 10) / pop) / 10;
  if (elsewhere > 0)
    return `${foodOpen} food jobs open with ${days} days of food in hand, while ${elsewhere} hands work past the first at other workplaces`;
  if (waiting >= SPIRAL_SITES && demandView(state).bars[0]!.why.length === 0)
    return `${foodOpen} food jobs open with ${days} days of food in hand and ${waiting} sites waiting, and the Homes bar names no lever`;
  return null;
}

/**
 * Watches a valley over time. Call `check` as often as you like (every game hour is plenty); it
 * returns the issues that hold now, judged against what it saw on earlier calls.
 */
export class HealthWatch {
  /** The Town's own checks (healthTown.ts). */
  private readonly town = new TownWatch();
  /** And those of what lies on the table (healthTable.ts). */
  private readonly table = new TableWatch();
  /** Site id → [workDone seen, tick it was first seen at that value]. */
  private readonly progress = new Map<number, [number, number]>();
  /** The last look at which some builder was at work on a site (the queue was moving). */
  private builtAt = -1;
  /** Building id → tick it was first seen built with no walk to its door; and the hour of the last look. */
  private readonly cutOffSince = new Map<number, number>();
  private cutOffHour = -1;
  /** The tick growth was first seen waiting on evenings with nothing saying so, or -1. */
  private unseenSince = -1;
  /** The treasury at each day's carrier visit (the first look in CARRIER_HOUR), the last few days. */
  private readonly visitTreasury: number[] = [];
  private visitDay = -1;
  private unseenHour = -1;
  /** Site id → [workDone, tick it was first seen workable with builders free]. */
  private readonly waiting = new Map<number, [number, number]>();
  private readonly stuckSince = new Map<number, number>();
  private noBuildersSince = -1;
  /** Building id → tick it was first seen short of an input (and not once clear since). */
  private readonly shortSince = new Map<number, number>();
  /** `site:good` → tick a site was first seen waiting on a good with none in town stock. */
  private readonly siteWaitSince = new Map<string, number>();
  /** Workplace id → [ticks its hands have been at work since it last made something, the last look's tick]. */
  private readonly vain = new Map<number, [number, number]>();
  /** Demand bar → tick it was first seen lit with no empty lot offered. */
  private readonly demandSince = new Map<number, number>();
  /** Demand bar → tick it was first seen promising a start (lotWaiting) with no site of its kind going up. */
  private readonly waitSince = new Map<number, number>();
  /** Building id → failing days in a row at 23:00; and the day last looked at. */
  private readonly failRun = new Map<number, number>();
  private levelDay = -1;
  /** `building:rule` → tick a specialized building's site rule was first seen broken. */
  private readonly ruleSince = new Map<string, number>();
  /** Guide step → tick first seen with an unachievable goal; likewise `arc:step` for stories. */
  private guideSince = new Map<number, number>();
  private readonly storySince = new Map<string, number>();
  /** Wish id → tick it was first seen with an unachievable target. */
  private readonly deadSince = new Map<number, number>();
  /** Day index of a festival day on which a current plan was seen, and whether it was reported. */
  private festivalDay = -1;
  private festivalReported = false;
  /** Gap id → tick it was first seen with nothing that could close it; and the hour of the last look. */
  private readonly gapSince = new Map<number, number>();
  /** Gap id → tick it was first seen of a kind the town cannot meet at all. */
  private readonly unmeetableSince = new Map<number, number>();
  private gapHour = -1;
  /** Place id → tick it was first seen out of every home's reach; and the hour of the last look. */
  private readonly placeSince = new Map<string, number>();
  private placeHour = -1;
  /** Outlet id → evenings in a row its places had visitors and sold nothing; and the day last read. */
  private readonly unsoldRun = new Map<number, number>();
  private unsoldDay = -1;
  /** Tiers (and `lot:<id>` rows) already reported, so each is said once. */
  private readonly reported = new Set<string>();
  /** Master good → tick it was first seen in stock with no outlet to shelve it; and the hour and day of the last looks. */
  private readonly unshelvedSince = new Map<number, number>();
  private masterHour = -1;
  private r3Day = -1;
  /** The day of the last lamplighter look, and how many evenings running the job stood open. */
  private lampDay = -1;
  private lampRun = 0;
  /** The day of the last hands-spiral look, and how many looks running it held. */
  private spiralDay = -1;
  private spiralRun = 0;
  /** Meals: the day of the last morning look, and the households that were hungry at it. */
  private mealDay = -1;
  private riddleDay = -1;
  /** The season whose riddle was flagged. */
  private riddleFlagged = -1;
  private mealHungry: ReadonlySet<number> = new Set();
  /** Mornings running that food stood uncollected (the same look). */
  private uncollected = 0;

  check(state: WorldState): HealthIssue[] {
    if (!isStandard(state)) return [];
    const out: HealthIssue[] = [];
    checkClusters(state, out);
    const now = state.tick;
    const day = Math.floor(now / TICKS_PER_DAY);
    if (hourOf(now) === CARRIER_HOUR && day !== this.visitDay) {
      this.visitDay = day;
      this.visitTreasury.push(state.economy.treasury);
      if (this.visitTreasury.length > 8) this.visitTreasury.shift();
    }
    const sites = state.buildings.filter((b) => b.stage === 'construction' && b.rt?.construction);
    // A site with every material that waits while the builders build elsewhere is in a queue,
    // not stalled (a Hamlet with one builder and seven sites, hazel's workshop at the 48th hour). It
    // flags once no site has had a builder for STALL_TICKS, or after twice that however busy the
    // queue, so a site the builders pass over for ever still shows.
    if (state.residents.some((r) => r.activity.kind === 'task' && r.activity.taskId < 0)) this.builtAt = now;
    const queueMoving = this.builtAt >= 0 && now - this.builtAt < STALL_TICKS;
    const seen = new Set<number>();
    const project = state.projects.active;
    for (const b of sites) {
      const c = b.rt!.construction!;
      seen.add(b.id);
      const last = this.progress.get(b.id);
      const allIn = c.needs.every((n) => n <= 0);
      // A village project's site moves only on a work day the players call, and a
      // called day waits out the festival, the Show and storms by design (hazel's bandstand stood 96
      // hours with every work day called at the next visit). Its clock runs from the last look with a
      // work day called, so it flags once the goods are in and nobody has called one for STALL_TICKS.
      // No builder ever takes it, so the builders' queue never stretches its clock.
      const projectSite = project?.siteId === b.id;
      const called = projectSite && project.workDay >= 0;
      // The clock runs from the last progress or the last look still waiting on materials: a site
      // that waited days for its last stone was not stalled with everything in.
      if (!last || last[0] !== c.workDone || !allIn || called) this.progress.set(b.id, [c.workDone, now]);
      const waited = last ? now - last[1] : 0;
      if (
        allIn &&
        last &&
        last[0] === c.workDone &&
        !called &&
        waited >= (queueMoving && !projectSite ? 2 * STALL_TICKS : STALL_TICKS) &&
        !b.rt!.paused
      ) {
        const hours = Math.floor((now - last[1]) / TICKS_PER_HOUR);
        out.push({
          kind: 'site-stalled',
          id: b.id,
          text: projectSite
            ? `${b.def} #${b.id} has every material and nobody has called a work day in ${hours} hours`
            : `${b.def} #${b.id} has every material and has not moved in ${hours} hours`,
        });
      }
      if (!townReachesDoor(state, b)) {
        out.push({ kind: 'site-cut-off', id: b.id, text: `${b.def} #${b.id}: nobody can walk to its door` });
      }
    }
    for (const id of [...this.progress.keys()]) if (!seen.has(id)) this.progress.delete(id);
    this.checkCutOff(state, out);
    this.checkGrowthWaits(state, out);
    this.checkHandsSpiral(state, out);
    this.checkMealsMissed(state, out);
    this.checkRiddle(state, out);

    // Builders idle beside work they could do: a reachable site with work allowed and room in its
    // crew that has not moved for a while, though builders stood free at every look.
    const crews = new Map<number, number>();
    for (const r of state.residents)
      if (r.activity.kind === 'task' && r.activity.taskId < 0)
        crews.set(-r.activity.taskId, (crews.get(-r.activity.taskId) ?? 0) + 1);
    const idle = isBuildTime(now) ? idleBuilders(state) : 0;
    for (const b of sites) {
      const c = b.rt!.construction!;
      const workable =
        idle > 0 &&
        !b.rt!.paused &&
        c.workDone < allowedWork(b.rt!) &&
        (crews.get(b.id) ?? 0) < MAX_BUILDERS_PER_SITE &&
        townReachesDoor(state, b);
      const was = this.waiting.get(b.id);
      if (!workable || (was && was[0] !== c.workDone)) {
        if (workable) this.waiting.set(b.id, [c.workDone, now]);
        else this.waiting.delete(b.id);
        continue;
      }
      if (!was) {
        this.waiting.set(b.id, [c.workDone, now]);
        continue;
      }
      if (now - was[1] >= IDLE_TICKS)
        out.push({
          kind: 'builders-idle',
          id: b.id,
          text: `${b.def} #${b.id} has had work ready for ${Math.floor((now - was[1]) / TICKS_PER_HOUR)} hours while ${idle} builder${idle === 1 ? '' : 's'} stood free`,
        });
    }
    for (const id of [...this.waiting.keys()]) if (!seen.has(id)) this.waiting.delete(id);

    for (const r of state.residents) {
      if (!(r.flags & ResidentFlags.stuck)) {
        this.stuckSince.delete(r.id);
        continue;
      }
      const since = this.stuckSince.get(r.id) ?? now;
      this.stuckSince.set(r.id, since);
      if (now - since >= STUCK_TICKS)
        out.push({
          kind: 'resident-stuck',
          id: r.id,
          text: `${r.given} ${r.family} has been stuck for hours`,
        });
    }
    this.checkSupply(state, sites, out);
    this.checkWorksInVain(state, out);
    this.checkPlayability(state, out);
    this.checkEvenings(state, out);
    this.town.check(state, out);
    this.table.check(state, out);
    return out;
  }

  /**
   * site-unsupplied: a site waits on a good with none in town stock, and nothing will bring it:
   * no built maker (a rising maker counts only when its own site is not waiting on that same good),
   * and the carrier cannot or did not (its family is on Never or no neighbor sells it, after a day;
   * or it bought none over CARRIER_VISITS_WAITED visits the treasury could pay for).
   */
  private checkSupply(state: WorldState, sites: Building[], out: HealthIssue[]): void {
    const now = state.tick;
    const stock = townStock(state);
    const closed = passClosed(state);
    const live = new Set<string>();
    for (const site of sites) {
      const c = site.rt!.construction!;
      c.needs.forEach((need, g) => {
        if (need <= 0 || (stock[g] ?? 0) > 0) return;
        const key = `${site.id}:${g}`;
        live.add(key);
        // While the pass is closed the carrier cannot come at all; the wait counts from the thaw
        // (birch's grown farmstead asked for stone on the last day before the pass closed).
        if (closed) {
          this.siteWaitSince.set(key, now);
          return;
        }
        const since = this.siteWaitSince.get(key) ?? now;
        this.siteWaitSince.set(key, since);
        if (now - since < DAY_TICKS) return;
        const good = content.goods[g]!.id;
        const made = state.buildings.some((b) => {
          if (!methodOf(b)?.outputs.some(([o]) => o === good)) return false;
          if (b.stage === 'built') return true;
          return (b.rt?.construction?.needs[g] ?? 0) <= 0;
        });
        if (made) return;
        if (carrierMayBuy(state, g)) {
          // A site's Materials are bought with coins in hand only, so a site waiting while the
          // treasury cannot pay for them waits on coins (taxes and exports refill it), not a dead end.
          // As the treasury stood at the carrier's visits over the days waited (it refills after
          // the visit from the day's sales; R2B's birch flag was false).
          const price = state.market.prices[g] ?? content.goods[g]!.basePrice;
          const waited = Math.max(1, Math.ceil((now - since) / TICKS_PER_DAY));
          const atVisits = this.visitTreasury.slice(-waited);
          const inHand = atVisits.length > 0 ? Math.min(...atVisits) : state.economy.treasury;
          if (inHand < need * price * 2) return;
          // The cart holds so much a visit and Food and Fuel load first, so a site's Materials
          // that did not fit today come tomorrow (hazel's Village tavern waited on brick behind a full
          // cart, and the next cart brought it). Two visits with none brought is the dead end.
          if (now - since < CARRIER_VISITS_WAITED * DAY_TICKS) return;
          // The carrier may buy it, but did it? Look back over the days the site has waited.
          const days = Math.min(
            state.carrier.bought.length,
            Math.max(1, Math.ceil((now - since) / TICKS_PER_DAY)),
          );
          if (state.carrier.bought.slice(-days).some((day) => (day[g] ?? 0) > 0)) return;
        }
        out.push({
          kind: 'site-unsupplied',
          id: site.id,
          text: `${site.def} #${site.id} has waited a day on ${good}: none in town, no maker, and the carrier is not bringing it`,
        });
      });
    }
    for (const k of [...this.siteWaitSince.keys()]) if (!live.has(k)) this.siteWaitSince.delete(k);
  }

  /** business-short: built, with hands, short of an input a whole day while the carrier may buy it. */
  private checkBusinesses(state: WorldState, out: HealthIssue[]): void {
    const now = state.tick;
    const season = seasonNow(state).season;
    const closed = passClosed(state);
    const live = new Set<number>();
    for (const b of state.buildings) {
      const rt = b.rt;
      if (b.stage !== 'built' || !rt || rt.workers.length === 0) continue;
      // An engine house has its own check (engine-cold), hands or none.
      if (b.def === STEAM_MILL) continue;
      const method = methodOf(b);
      if (!method || method.inputs.length === 0) continue;
      const short = method.inputs.filter(([g, q]) => (rt.input[content.goodIndex.get(g) ?? -1] ?? 0) < q);
      // Out of season for every maker is the year's shape, not a dead end; so is a closed pass
      // (nothing comes over it, by design). The rule that counts is the family of what it makes.
      const gap = closed
        ? undefined
        : short.find(([g]) => {
            const gi = content.goodIndex.get(g);
            return gi !== undefined && !quietSeasons(g).has(season) && carrierCovers(state, b, gi);
          });
      if (!gap) continue;
      live.add(b.id);
      const since = this.shortSince.get(b.id) ?? now;
      this.shortSince.set(b.id, since);
      if (now - since < DAY_TICKS) continue;
      out.push({
        kind: 'business-short',
        id: b.id,
        text: `${b.trade ?? b.def} #${b.id} has had no ${gap[0]} for a whole day while the carrier may buy it`,
      });
    }
    for (const id of [...this.shortSince.keys()]) if (!live.has(id)) this.shortSince.delete(id);
  }

  /**
   * works-in-vain: hands at work for VAIN_TICKS at a building that made nothing all the while and says
   * nothing of why. One whose status explains it, one out of season and a farm (its fields take their
   * time) are left alone.
   */
  private checkWorksInVain(state: WorldState, out: HealthIssue[]): void {
    const now = state.tick;
    const live = new Set<number>();
    for (const b of state.buildings) {
      const rt = b.rt;
      const def = content.buildingById.get(b.def);
      const method = methodOf(b);
      if (b.stage !== 'built' || !rt || !def || !method) continue;
      if (method.outputs.length === 0 || method.kind === 'farm') continue;
      live.add(b.id);
      const was = this.vain.get(b.id);
      // (A lodge says that its axes are hung up for the season: ./inspect.ts.)
      const hungUp = method.kind === 'fell' && seasonTerm(state, 'axes-hung-up');
      const says = rt.paused || isResting(b) || hungUp || (rt.status & VAIN_SAYS) !== 0;
      if (!was || says || rt.producedToday.some((n) => n > 0)) {
        this.vain.set(b.id, [0, now]);
        continue;
      }
      const atWork = rt.present > 0 && yieldPermille(state, b, def, method) > 0;
      const worked = was[0] + (atWork ? Math.min(Math.max(0, now - was[1]), TICKS_PER_HOUR) : 0);
      this.vain.set(b.id, [worked, now]);
      if (worked < VAIN_TICKS) continue;
      out.push({
        kind: 'works-in-vain',
        id: b.id,
        text: `${b.trade ?? b.def} #${b.id} has had hands at work for five days, made nothing, and says nothing of why`,
      });
    }
    for (const id of [...this.vain.keys()]) if (!live.has(id)) this.vain.delete(id);
  }

  /** demand-unanswered: a bar lit three days running and no empty lot of its zone offered. */
  private checkDemand(state: WorldState, out: HealthIssue[]): void {
    const now = state.tick;
    const live = new Set<number>();
    DEMAND_KINDS.forEach((kind, k) => {
      if (!state.demand.lit[k]) return;
      const zones = content.zones.filter((z) => ZONES_OF_BAR[kind].includes(z.id));
      const paintable = zones.filter((z) => !z.requires?.rank || rankAtLeast(state, z.requires.rank));
      if (paintable.length === 0) return;
      const values = paintable.map((z) => z.layerValue);
      // A garden lot (zone 0) is never offered; skipped by name, not only by its zone.
      // Nor is a lot its district lets nothing grow on (a garden quarter's Workshops lot).
      if (
        state.lots.some(
          (l) => l.kind !== 'garden' && !l.buildingId && values.includes(l.zone) && lotGrows(state, l),
        )
      )
        return;
      live.add(k);
      const since = this.demandSince.get(k) ?? now;
      this.demandSince.set(k, since);
      if (now - since >= DEMAND_TICKS)
        out.push({
          kind: 'demand-unanswered',
          id: k,
          text: `the ${kind} bar has been lit for three days and no empty ${paintable.map((z) => z.id).join(' or ')} lot is offered (treasury ${Math.floor(state.economy.treasury / 100)} coins)`,
        });
    });
    for (const k of [...this.demandSince.keys()]) if (!live.has(k)) this.demandSince.delete(k);
  }

  /**
   * growth-wait-broken: a wanted bar whose last reason is lotWaiting (a start at the next pass) for
   * three days running, with no grown site of its kind going up in that time.
   */
  private checkGrowthWait(state: WorldState, out: HealthIssue[]): void {
    const now = state.tick;
    const live = new Set<number>();
    DEMAND_KINDS.forEach((kind, k) => {
      const reasons = state.demand.reasons[k] ?? [];
      const last = reasons[reasons.length - 1];
      if ((state.demand.bars[k] ?? 0) <= 0 || state.demand.lit[k] || last?.code !== 'lotWaiting') return;
      const values = content.zones.filter((z) => ZONES_OF_BAR[kind].includes(z.id)).map((z) => z.layerValue);
      // A site of the kind going up is the promise kept.
      for (const b of state.buildings) {
        if (!b.lot || b.stage !== 'construction') continue;
        const lot = state.lots.find((l) => l.id === b.lot);
        if (lot && values.includes(lot.zone)) return;
      }
      live.add(k);
      const since = this.waitSince.get(k) ?? now;
      this.waitSince.set(k, since);
      if (now - since >= DEMAND_TICKS)
        out.push({
          kind: 'growth-wait-broken',
          id: k,
          text: `the ${kind} bar has said a lot is free and waiting for three days and nothing has started on one`,
        });
    });
    for (const k of [...this.waitSince.keys()]) if (!live.has(k)) this.waitSince.delete(k);
  }

  /** site-rule-broken: a built specialized building whose site no longer meets a rule that can change. */
  private checkSiteRules(state: WorldState, out: HealthIssue[]): void {
    const now = state.tick;
    const live = new Set<string>();
    for (const b of state.buildings) {
      if (b.stage !== 'built') continue;
      const def = content.buildingById.get(b.def);
      if (!def?.specialized) continue;
      (def.placement ?? []).forEach((rule, i) => {
        const broken = ruleBroken(state, b, def, rule);
        if (!broken) return;
        const key = `${b.id}:${i}`;
        live.add(key);
        const since = this.ruleSince.get(key) ?? now;
        this.ruleSince.set(key, since);
        if (now - since >= DAY_TICKS)
          out.push({
            kind: 'site-rule-broken',
            id: b.id,
            text: `${def.id} #${b.id} no longer has ${broken}`,
          });
      });
    }
    for (const k of [...this.ruleSince.keys()]) if (!live.has(k)) this.ruleSince.delete(k);
  }

  /**
   * level-stuck: once a game day at 23:00, before the levels pass resets the counters, read each
   * built specialized building's day. Failing days in a row are counted (resting days hold the count,
   * any other day resets it); a building that failed twice the slide's days and has no route the town
   * can take is flagged.
   */
  private checkLevels(state: WorldState, out: HealthIssue[]): void {
    const day = dayIndex(state.tick);
    if (hourOf(state.tick) !== 23 || day === this.levelDay) return;
    this.levelDay = day;
    const live = new Set<number>();
    for (const b of state.buildings) {
      if (b.stage !== 'built' || !b.rt) continue;
      const def = content.buildingById.get(b.def);
      if (!def?.specialized || !def.levels) continue;
      live.add(b.id);
      const verdict = specializedDay(state, b);
      if (verdict === 'resting') continue;
      if (verdict !== 'failing') {
        this.failRun.set(b.id, 0);
        continue;
      }
      const run = (this.failRun.get(b.id) ?? 0) + 1;
      this.failRun.set(b.id, run);
      if (run < 2 * LEVEL_DOWN_DAYS) continue;
      const why = levelDeadEnd(state, b, def);
      if (why)
        out.push({ kind: 'level-stuck', id: b.id, text: `${def.id} #${b.id} keeps failing its day: ${why}` });
    }
    for (const id of [...this.failRun.keys()]) if (!live.has(id)) this.failRun.delete(id);
  }

  /** hands-spiral: handsSpiral at the day's first look from SPIRAL_HOUR, SPIRAL_DAYS days running. */
  private checkHandsSpiral(state: WorldState, out: HealthIssue[]): void {
    const day = Math.floor(state.tick / TICKS_PER_DAY);
    if (hourOf(state.tick) < SPIRAL_HOUR || day === this.spiralDay) return;
    this.spiralDay = day;
    const why = handsSpiral(state);
    this.spiralRun = why ? this.spiralRun + 1 : 0;
    if (why && this.spiralRun >= SPIRAL_DAYS) out.push({ kind: 'hands-spiral', id: 0, text: why });
  }

  /**
   * meals-missed: at the day's first look from MEALS_HOUR, the households hungry now and at the last look
   * too, with food in reach. food-uncollected: foodUncollected at two of those looks running.
   */
  private checkMealsMissed(state: WorldState, out: HealthIssue[]): void {
    const day = Math.floor(state.tick / TICKS_PER_DAY);
    if (hourOf(state.tick) < MEALS_HOUR || day === this.mealDay) return;
    const consecutive = day === this.mealDay + 1;
    this.mealDay = day;
    const why = consecutive ? mealsMissed(state, this.mealHungry) : null;
    this.mealHungry = hungryHouseholds(state);
    if (why) out.push({ kind: 'meals-missed', id: 0, text: why });
    const stood = foodUncollected(state);
    this.uncollected = stood ? (consecutive ? this.uncollected : 0) + 1 : 0;
    if (stood && this.uncollected >= 2) out.push({ kind: 'food-uncollected', id: 0, text: stood });
  }

  /** riddle-unsolvable: looked at once a day, when the morning's clues are out. */
  private checkRiddle(state: WorldState, out: HealthIssue[]): void {
    const now = state.riddle.now;
    const day = dayIndex(state.tick);
    if (!now || hourOf(state.tick) < RIDDLE_HOUR || day === this.riddleDay) return;
    this.riddleDay = day;
    const why = now.season === this.riddleFlagged ? null : unsolvable(now, day);
    if (!why) return;
    this.riddleFlagged = now.season;
    out.push({ kind: 'riddle-unsolvable', id: now.culprit, text: `${now.id} cannot be answered: ${why}` });
  }

  /** growth-waits-unseen: homes held back by quiet evenings a whole day, with no reason shown and no gap open (looked at hourly). */
  private checkGrowthWaits(state: WorldState, out: HealthIssue[]): void {
    const now = state.tick;
    const hour = Math.floor(now / TICKS_PER_HOUR);
    if (hour === this.unseenHour) return;
    this.unseenHour = hour;
    const held = homesHeldNow(state) > 0;
    const shown = (state.demand.reasons[0] ?? []).some((r) => r.code === 'quietEvenings');
    const gap = state.gaps.open.some((g) => g.kind === 'nowhereToGo');
    if (!held || shown || gap) {
      this.unseenSince = -1;
      return;
    }
    if (this.unseenSince < 0) this.unseenSince = now;
    if (now - this.unseenSince >= DAY_TICKS)
      out.push({
        kind: 'growth-waits-unseen',
        id: 0,
        text: 'homes wait on good evenings, and neither the Homes bar nor a gap says so',
      });
  }

  /** building-cut-off: a built building whose door the town cannot walk to for a whole day (looked at hourly). */
  private checkCutOff(state: WorldState, out: HealthIssue[]): void {
    const now = state.tick;
    const hour = Math.floor(now / TICKS_PER_HOUR);
    if (hour === this.cutOffHour) return;
    this.cutOffHour = hour;
    const live = new Set<number>();
    for (const b of state.buildings) {
      // Nobody has business at a finished wall's step; a piece going up is a site-cut-off.
      if (b.stage !== 'built' || isWallDef(b.def) || townReachesDoor(state, b)) continue;
      live.add(b.id);
      const since = this.cutOffSince.get(b.id) ?? now;
      this.cutOffSince.set(b.id, since);
      if (now - since >= DAY_TICKS)
        out.push({
          kind: 'building-cut-off',
          id: b.id,
          text: `${b.def} #${b.id}: nobody can walk to its door`,
        });
    }
    for (const id of [...this.cutOffSince.keys()]) if (!live.has(id)) this.cutOffSince.delete(id);
  }

  /** The evening round's checks. Each reads live state through the sim's own APIs and is quiet on stand-ins. */
  private checkEvenings(state: WorldState, out: HealthIssue[]): void {
    this.checkGaps(state, out);
    this.checkPlaces(state, out);
    this.checkTreatsUnsold(state, out);
    this.checkTiers(state, out);
    this.checkGardens(state, out);
    this.checkSuppliesR3(state, out);
    this.checkMasterGoodsR3(state, out);
    this.checkPagesR3(state, out);
    this.checkLamplighter(state, out);
  }

  /** lamplighter-unhired: at 19:00, after the settling and the evening's first job passes. */
  private checkLamplighter(state: WorldState, out: HealthIssue[]): void {
    const day = dayIndex(state.tick);
    if (day === this.lampDay || hourOf(state.tick) !== LAMP_LOOK_HOUR) return;
    this.lampDay = day;
    if (lamplighterJobs(state) === 0 || state.supplies.lamplighters.length > 0) {
      this.lampRun = 0;
      return;
    }
    const short = shortages(state);
    let below = 0;
    for (const b of state.buildings) {
      const def = content.buildingById.get(b.def);
      if (!b.rt || !def) continue;
      for (let k = 0; k < b.rt.workers.length; k++)
        if (slotPriority(def, k, short, methodOf(b)) > LAMPLIGHTER_RANK) below++;
    }
    this.lampRun = below > 0 ? this.lampRun + 1 : 0;
    if (this.lampRun >= 2)
      out.push({
        kind: 'lamplighter-unhired',
        id: 0,
        text: `the lamplighter's job stood open two evenings running while ${below} hands worked below its rank`,
      });
  }

  /** supply-unsuppliable: once a day from the supplies' rank, each supplied piece def standing in town is looked at once. */
  private checkSuppliesR3(state: WorldState, out: HealthIssue[]): void {
    const day = dayIndex(state.tick);
    if (day === this.r3Day) return;
    this.r3Day = day;
    if (!rankAtLeast(state, content.supplies.fromRank)) return;
    for (const piece of state.decor) {
      const key = `supply:${piece.def}`;
      if (this.reported.has(key)) continue;
      const def = content.decorById.get(piece.def);
      if (!def?.supply) continue;
      this.reported.add(key);
      const why = supplyUnsuppliable(def);
      if (why) out.push({ kind: 'supply-unsuppliable', id: piece.id, text: why });
    }
  }

  /** master-good-unsold: a master's good in stock a whole day while no outlet could shelve its family (read hourly). */
  private checkMasterGoodsR3(state: WorldState, out: HealthIssue[]): void {
    const hour = Math.floor(state.tick / TICKS_PER_HOUR);
    if (hour === this.masterHour) return;
    this.masterHour = hour;
    const now = state.tick;
    const stocked = new Set<number>();
    const shelved = new Set<string>();
    for (const b of state.buildings) {
      if (b.stage !== 'built' || !b.rt) continue;
      for (const g of MASTER_GOODS) if ((b.rt.store[g] ?? 0) > 0 || (b.rt.output[g] ?? 0) > 0) stocked.add(g);
      for (const f of outletFamilies(b)) shelved.add(f);
    }
    for (const g of MASTER_GOODS) {
      const family = content.goods[g]?.family;
      if (!stocked.has(g) || !family || shelved.has(family)) {
        this.unshelvedSince.delete(g);
        continue;
      }
      const since = this.unshelvedSince.get(g) ?? now;
      this.unshelvedSince.set(g, since);
      if (now - since >= DAY_TICKS)
        out.push({
          kind: 'master-good-unsold',
          id: g,
          text: `${content.goods[g]!.id} is made and no outlet in town takes ${family}: it has nowhere to be sold`,
        });
    }
  }

  /** page-unproducible: content pages once at the first look, hints as they appear. */
  private checkPagesR3(state: WorldState, out: HealthIssue[]): void {
    if (!this.reported.has('pages')) {
      this.reported.add('pages');
      for (const [id, why] of unproducibleContentPages()) {
        this.reported.add(`page:${id}`);
        out.push({ kind: 'page-unproducible', id: 0, text: why });
      }
    }
    for (const id of state.townBook.hints) {
      const key = `page:${id}`;
      if (this.reported.has(key)) continue;
      this.reported.add(key);
      const why = pageUnproducible(id);
      if (why) out.push({ kind: 'page-unproducible', id: 0, text: `the Town Book hints at ${id}: ${why}` });
    }
  }

  /** gap-dead-end and gap-unmeetable: an open gap with nothing that could close it for a whole day (read once an hour). */
  private checkGaps(state: WorldState, out: HealthIssue[]): void {
    const now = state.tick;
    const hour = Math.floor(now / TICKS_PER_HOUR);
    if (hour === this.gapHour) return;
    this.gapHour = hour;
    const live = new Set<number>();
    const unmeetable = new Set<number>();
    for (const gap of state.gaps.open) {
      // R2C's rule: a kind whose closing piece the town cannot build at all (gaps/achievable.ts).
      if (!gapAchievable(state, gap.kind)) {
        unmeetable.add(gap.id);
        const since = this.unmeetableSince.get(gap.id) ?? now;
        this.unmeetableSince.set(gap.id, since);
        if (now - since >= DAY_TICKS)
          out.push({
            kind: 'gap-unmeetable',
            id: gap.id,
            text: `gap ${gap.kind} (${gap.subject}) asks for something no one can do`,
          });
        continue;
      }
      // R2E's: closable is true when something could close it, and also when the kind is one this
      // check has no rule for (any later kind): never flag what is not understood. R3's shortOfSupplies
      // asks R3A's supplyGapClosable.
      if (gapClosable(state, gap)) continue;
      live.add(gap.id);
      const since = this.gapSince.get(gap.id) ?? now;
      this.gapSince.set(gap.id, since);
      if (now - since >= DAY_TICKS)
        out.push({
          kind: 'gap-dead-end',
          id: gap.id,
          text: `the ${gap.kind} gap about ${gap.subject} has been open a day and no command could close it`,
        });
    }
    for (const id of [...this.gapSince.keys()]) if (!live.has(id)) this.gapSince.delete(id);
    for (const id of [...this.unmeetableSince.keys()])
      if (!unmeetable.has(id)) this.unmeetableSince.delete(id);
  }

  /** place-unreachable: a place no home's door can walk to, for a whole day (looked at once an hour). */
  private checkPlaces(state: WorldState, out: HealthIssue[]): void {
    const now = state.tick;
    const hour = Math.floor(now / TICKS_PER_HOUR);
    if (hour === this.placeHour) return;
    this.placeHour = hour;
    const places = placeIndex(state).places;
    const live = new Set<string>();
    if (places.length > 0) {
      const sources: number[] = [];
      for (const b of state.buildings) {
        if (b.stage === 'built' && content.buildingById.get(b.def)?.tags?.includes('home'))
          sources.push(doorFront(b));
      }
      // No homes, or none that can stand anywhere: nobody walks, so nothing is cut off from them.
      const reader = worldIndex(state).reader;
      const reach = sources.length > 0 ? townReach(reader, sources, gateTiles(state.buildings)) : null;
      if (reach && reach.some((v) => v === 1)) {
        for (const p of places) {
          // Only places made of pieces someone built: the skating ice is found at bank tiles all along
          // the river (seasons' skatingSpots), many on a far bank no home reaches, and nobody built
          // it there or can move it (R2A's branch flagged it on four seeds).
          if (p.members.length === 0) continue;
          if (p.tiles.some((t) => reachesTile(reach, reader, t))) continue;
          live.add(p.id);
          const since = this.placeSince.get(p.id) ?? now;
          this.placeSince.set(p.id, since);
          if (now - since >= DAY_TICKS)
            out.push({
              kind: 'place-unreachable',
              id: 0,
              text: `the place ${p.id} cannot be walked to from any home's door`,
            });
        }
      }
    }
    for (const id of [...this.placeSince.keys()]) if (!live.has(id)) this.placeSince.delete(id);
  }

  /**
   * treats-unsold: read once a day after the evening closes. An outlet that sells Treats, has them
   * on the shelf and is listed by a place; the evening counts when those places had visitors, and
   * counts against it when they sold none. No visitors: neither counts nor resets, so a town where
   * nobody goes out stays quiet. A season of such evenings in a row flags it.
   */
  private checkTreatsUnsold(state: WorldState, out: HealthIssue[]): void {
    const now = state.tick;
    const day = dayIndex(now);
    if (hourOf(now) < content.places.homeHour || day === this.unsoldDay) return;
    this.unsoldDay = day;
    const byOutlet = new Map<number, Place[]>();
    for (const p of placeIndex(state).places)
      for (const id of p.outlets) {
        const list = byOutlet.get(id);
        if (list) list.push(p);
        else byOutlet.set(id, [p]);
      }
    // A household that went shopping first stops at the outlet itself (`shop:<id>`), which has no place
    // row: the sale is on the stop's flags, not on any row (hazel's tuned Village run flagged a stall
    // that sold 2 Treats at its own door on three of the six evenings).
    const soldAtDoor = new Map<number, number>();
    for (const r of state.residents)
      for (const stop of r.round ?? [])
        if (stop.place.startsWith('shop:') && (stop.flags & RoundFlags.treat) !== 0) {
          const id = Number(stop.place.slice(5));
          soldAtDoor.set(id, (soldAtDoor.get(id) ?? 0) + 1);
        }
    const live = new Set<number>();
    for (const b of state.buildings) {
      const mine = byOutlet.get(b.id);
      if (!mine || !sellsTreats(state, b) || !treatsOnShelf(state, b)) continue;
      live.add(b.id);
      let visitors = 0;
      let sold = soldAtDoor.get(b.id) ?? 0;
      for (const p of mine) {
        const row = placeState(state, p.id);
        if (!row) continue;
        visitors += row.visitors[row.visitors.length - 1] ?? 0;
        sold += row.sold[row.sold.length - 1] ?? 0;
      }
      if (visitors <= 0) continue;
      const run = sold > 0 ? 0 : (this.unsoldRun.get(b.id) ?? 0) + 1;
      this.unsoldRun.set(b.id, run);
      if (run >= DAYS_PER_SEASON)
        out.push({
          kind: 'treats-unsold',
          id: b.id,
          text: `${b.trade ?? b.def} #${b.id} has had Treats on the shelf and visitors at ${mine.length} place${mine.length === 1 ? '' : 's'} in reach for ${run} evenings and sold none`,
        });
    }
    // An outlet that lost its Treats or its places starts again.
    for (const id of [...this.unsoldRun.keys()]) if (!live.has(id)) this.unsoldRun.delete(id);
  }

  /** tier-unreachable: see the kind; checked once, at the first look at or past each gated tier's rank. */
  private checkTiers(state: WorldState, out: HealthIssue[]): void {
    for (const basket of content.baskets) {
      const gate = basket.evenings;
      const rank = TIER_RANK[basket.tier];
      if (gate === undefined || !rank || !rankAtLeast(state, rank)) continue;
      const key = `tier:${basket.tier}`;
      if (this.reported.has(key)) continue;
      const why = tierUnreachable(state, gate, rank);
      if (!why) continue;
      this.reported.add(key);
      out.push({
        kind: 'tier-unreachable',
        id: 0,
        text: `${basket.tier} wants evenings of ${gate} and ${why}`,
      });
    }
  }

  /** garden-grown: a garden lot with a building id, a building or site on its tiles, or a building grown on it. */
  private checkGardens(state: WorldState, out: HealthIssue[]): void {
    for (const lot of state.lots) {
      if (lot.kind !== 'garden') continue;
      const key = `lot:${lot.id}`;
      if (this.reported.has(key)) continue;
      let grown = lot.buildingId !== 0 || state.buildings.some((b) => b.lot === lot.id);
      for (let z = lot.z; !grown && z < lot.z + lot.d; z++)
        for (let x = lot.x; x < lot.x + lot.w; x++)
          if (state.map.occupant[z * MAP_SIZE + x]) {
            grown = true;
            break;
          }
      if (!grown) continue;
      this.reported.add(key);
      out.push({
        kind: 'garden-grown',
        id: lot.id,
        text: `garden lot #${lot.id} has a building or a site on it: gardens are never built on`,
      });
    }
  }

  /** The playability audit's checks: soft locks and dead ends that wait on time, not on one look. */
  private checkPlayability(state: WorldState, out: HealthIssue[]): void {
    const now = state.tick;

    // A site waits and nothing built can raise it.
    const waiting = state.buildings.some((b) => b.stage === 'construction');
    const hasBuilders = state.buildings.some(
      (b) => b.stage === 'built' && content.buildingById.get(b.def)?.jobs?.role === 'builder',
    );
    if (!waiting || hasBuilders) this.noBuildersSince = -1;
    else {
      if (this.noBuildersSince < 0) this.noBuildersSince = now;
      if (now - this.noBuildersSince >= DAY_TICKS)
        out.push({
          kind: 'no-builders',
          id: 0,
          text: "a site is waiting and the valley has no town hall or builder's yard to raise it",
        });
    }

    this.checkBusinesses(state, out);
    this.checkDemand(state, out);
    this.checkGrowthWait(state, out);
    this.checkSiteRules(state, out);
    this.checkLevels(state, out);

    // Voiced wishes the town could not meet by building anything.
    const wishes = new Set<number>();
    for (const w of state.wishes) {
      const t = content.wishById.get(w.template);
      if (!t || achievable(state, t.target)) continue;
      wishes.add(w.id);
      const since = this.deadSince.get(w.id) ?? now;
      this.deadSince.set(w.id, since);
      if (now - since >= DAY_TICKS)
        out.push({
          kind: 'wish-dead-end',
          id: w.id,
          text: `wish ${t.id} (#${w.id}) asks for something no one can do`,
        });
    }
    for (const id of [...this.deadSince.keys()]) if (!wishes.has(id)) this.deadSince.delete(id);

    // The guide's open tasks (every one on this valley's lists, they tick in any order) and any
    // waiting story step: the same walk as a wish's target.
    const tasks = new Set<number>();
    if (!state.guide.over) {
      for (let i = 0; i < content.guide.steps.length; i++) {
        const gStep = content.guide.steps[i]!;
        if ((state.guide.doneTicks[i] ?? 0) !== 0 || taskPlace(state, i) < 0) continue;
        if (achievable(state, gStep.goal)) continue;
        tasks.add(i);
        const since = this.guideSince.get(i) ?? now;
        this.guideSince.set(i, since);
        if (now - since >= DAY_TICKS)
          out.push({
            kind: 'guide-dead-end',
            id: i,
            text: `the guide's task "${gStep.id}" asks for something no one can do`,
          });
      }
    }
    for (const id of [...this.guideSince.keys()]) if (!tasks.has(id)) this.guideSince.delete(id);
    const stories = new Set<string>();
    for (const st of state.stories) {
      const step = st.step < 0 ? undefined : content.storyById.get(st.arc)?.steps[st.step];
      // The goal the step asks now: its solo one in a valley of one seat (stepAsk).
      if (!step || achievable(state, stepAsk(state, step).goal)) continue;
      const key = `${st.arc}:${st.step}`;
      stories.add(key);
      const since = this.storySince.get(key) ?? now;
      this.storySince.set(key, since);
      if (now - since >= DAY_TICKS)
        out.push({
          kind: 'story-dead-end',
          id: st.residentId,
          text: `${st.arc}'s step ${st.step + 1} asks for something no one can do`,
        });
    }
    for (const k of [...this.storySince.keys()]) if (!stories.has(k)) this.storySince.delete(k);

    // A festival plan that was current on the day but had not started by 19:00.
    if (isFestivalDay(state)) {
      const day = Math.floor(now / TICKS_PER_DAY);
      const hour = hourOf(now);
      if (this.festivalDay !== day) {
        this.festivalDay = day;
        this.festivalReported = false;
      }
      const plan = currentPlan(state);
      const started = state.festival.live || state.festival.outcome !== null;
      if (plan && hour > FESTIVAL.from && hour < FESTIVAL.to && !started && !this.festivalReported) {
        this.festivalReported = true;
        out.push({
          kind: 'festival-no-show',
          id: 0,
          text: `the ${plan.festival} plan was current but the festival never started by ${FESTIVAL.from}:01`,
        });
      }
    }
  }
}

/** The master goods' indexes, in good order (found once). */
const MASTER_GOODS: readonly number[] = content.goods.flatMap((_, i) => (isMasterGood(i) ? [i] : []));

/** The families a built outlet puts on its shelf (the tavern pours Treats; a stall or shop by its trade's level). */
function outletFamilies(b: Building): readonly string[] {
  const tags = content.buildingById.get(b.def)?.tags;
  if (!tags || b.stage !== 'built') return [];
  if (tags.includes('tavern')) return ['treats'];
  if (!tags.includes('outlet') || !tags.includes('market')) return [];
  const trade = content.tradeById.get(b.trade ?? (tags.includes('shop') ? 'shop' : ''));
  if (!trade?.sells) return ['food', 'fuel', 'materials', 'wares', 'treats'];
  return trade.sells[Math.max(1, Math.min(trade.sells.length, b.level ?? 1)) - 1]!;
}

function idleBuilders(state: WorldState): number {
  let n = 0;
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !b.rt || content.buildingById.get(b.def)?.jobs?.role !== 'builder') continue;
    for (const id of b.rt.workers) {
      const r = state.residents.find((x) => x.id === id);
      if (r && available(r, b)) n++;
    }
  }
  return n;
}

/** Zone ids behind each demand bar (Homes counts both densities). */
const ZONES_OF_BAR: Record<(typeof DEMAND_KINDS)[number], readonly string[]> = {
  homes: ['homes-low', 'homes-medium'],
  shops: ['shops'],
  workshops: ['crafts'],
  farmland: ['farms'],
};

/** True when the carrier's rule for the good's family lets it buy and a neighbor sells the good. */
function carrierMayBuy(state: WorldState, good: number): boolean {
  const def = content.goods[good];
  if (!def) return false;
  const family = state.carrier.families[familyIndex(def.family)];
  return (
    !!family && family.rule !== 'never' && content.neighbors.some((n) => n.sells.some(([x]) => x === def.id))
  );
}

/** True when some built building (not `except`) has a method that makes the good. */
function builtMakes(state: WorldState, good: string, except: number): boolean {
  return state.buildings.some(
    (o) => o.stage === 'built' && o.id !== except && !!methodOf(o)?.outputs.some(([g]) => g === good),
  );
}

/** The raw goods a method needs that nothing built makes and the carrier may not buy, as words, or null. */
function unmakeableInput(state: WorldState, b: Building, except: number): string | null {
  for (const [good] of methodOf(b)?.inputs ?? []) {
    const g = content.goodIndex.get(good);
    if (g === undefined || builtMakes(state, good, except) || carrierMayBuy(state, g)) continue;
    return good;
  }
  return null;
}

/**
 * Why a specialized building that keeps failing its day has no way out, or null when the town
 * has a route (a maker to build, a store to raise, a carrier to allow, a home to be built near).
 */
function levelDeadEnd(state: WorldState, b: Building, def: BuildingDef): string | null {
  const c = b.counters;
  switch (def.levels?.good) {
    case 'carried': {
      if (c?.shortToday) {
        const good = unmakeableInput(state, b, b.id);
        return good ? `short of ${good}, which nothing built makes and the carrier may not buy` : null;
      }
      const family = (def.methods?.[0]?.outputs ?? []).map(([g]) => content.goodById.get(g)?.family);
      // A store that names no families takes every one (the Market Square, the Trading Post).
      const taken = state.buildings.some((o) => {
        if (o.stage !== 'built' || o.id === b.id) return false;
        const d = content.buildingById.get(o.def);
        return !!d?.storage && (!d.stores || d.stores.some((f) => family.includes(f)));
      });
      return taken ? null : 'its goods have no built store in town to take them';
    }
    case 'customers': {
      const r = coverageAt(b, 'food', 14);
      const door = doorTile(b, def);
      const dx0 = door % MAP_SIZE;
      const dz0 = Math.floor(door / MAP_SIZE);
      const near = state.households.some((h) => {
        const home = state.buildings.find((o) => o.id === h.homeId);
        if (!home) return false;
        const d = doorTile(home);
        const dx = (d % MAP_SIZE) - dx0;
        const dz = Math.floor(d / MAP_SIZE) - dz0;
        return dx * dx + dz * dz <= r * r;
      });
      return near ? null : `no home's door lies within its food reach of ${r} tiles`;
    }
    case 'served': {
      for (const s of servedToday(state, b)) {
        if (!s.counters?.shortToday) continue;
        const good = unmakeableInput(state, s, s.id);
        if (good)
          return `a business it serves is short of ${good}, which nothing built makes and the carrier may not buy`;
      }
      return null;
    }
    case 'full': {
      // A store that names no families keeps every one (the Trading Post).
      const keeps = def.stores as readonly string[] | undefined;
      const made = state.buildings.some(
        (o) =>
          o.stage === 'built' &&
          o.id !== b.id &&
          !!methodOf(o)?.outputs.some(
            ([g]) => !keeps || keeps.includes(content.goodById.get(g)?.family ?? ''),
          ),
      );
      return made ? null : 'nothing built in town makes the goods it keeps';
    }
    default:
      return null;
  }
}

/**
 * What a specialized building's site lacks now, or null. Only the rules that can change after
 * placement are read (woods, open ground, road); deposits never deplete and the rest are set when
 * it is placed.
 */
function ruleBroken(state: WorldState, b: Building, def: BuildingDef, rule: PlacementRule): string | null {
  const [w, d] = footprintSize(def, b.rot);
  if (rule.kind === 'woods') {
    // A wood the Lodge has felled and replanted is regrowing, not gone (R1B's foresters plant
    // saplings in its range): only a wood with too few trees of any age is broken.
    // And a wood the town has grown into is planted back by its Lodge (production/forestry,
    // woodsThin): it is broken only when too few trees could ever stand there again.
    // Its woods are the ground it plants and fells, which grows with its level.
    const reader = worldIndex(state).reader;
    const within = atLevel(b, 'reach', rule.within);
    let n = 0;
    let mature = 0;
    let room = 0;
    for (let z = b.z - within; z < b.z + d + within; z++)
      for (let x = b.x - within; x < b.x + w + within; x++) {
        if (x < 0 || z < 0 || x >= MAP_SIZE || z >= MAP_SIZE) continue;
        const v = state.map.tree[z * MAP_SIZE + x]!;
        if (!v) {
          if (n + room < rule.trees && canPlantTree(reader, x, z).ok) room++;
          continue;
        }
        n++;
        if (treeStage(v) >= TREE_MATURE) mature++;
      }
    return n + room < rule.trees
      ? `${rule.trees} trees within ${within} tiles, young or grown, and no room to plant them (${n} left, ${mature} grown)`
      : null;
  }
  if (rule.kind === 'openGround') {
    for (let z = b.z - rule.clear; z < b.z + d + rule.clear; z++)
      for (let x = b.x - rule.clear; x < b.x + w + rule.clear; x++) {
        if (x < 0 || z < 0 || x >= MAP_SIZE || z >= MAP_SIZE) continue;
        const o = state.map.occupant[z * MAP_SIZE + x]!;
        if (o && o !== b.id) return `open ground (another building within ${rule.clear} tiles)`;
      }
    return null;
  }
  if (rule.kind === 'road') {
    const { front } = entranceTiles(def, b.x, b.z, b.rot);
    const r = state.map.road[front[1] * MAP_SIZE + front[0]]!;
    const kinds: number[] | undefined = rule.roads?.map((k) => Road[k]);
    return r && (!kinds || kinds.includes(r)) ? null : 'a road at its door';
  }
  return null;
}

/**
 * service-clustered: a service placed by hand (not grown on a lot) within half its reach of an
 * older one of its kind. A second service of a kind belongs where the first does not reach, or (for
 * a full well) beside it, never on top of it: the grown village's autoplayer stood seven wells on one
 * green, answering every far household's wish with a well at the town's middle. Storage reach
 * (porters) is left out: storehouses stand together for room.
 */
function checkClusters(state: WorldState, out: HealthIssue[]): void {
  const byDef = new Map<string, Building[]>();
  for (const b of state.buildings) {
    if (b.lot) continue;
    const reach = serviceReach(b.def);
    if (reach <= 0) continue;
    const list = byDef.get(b.def);
    if (list) list.push(b);
    else byDef.set(b.def, [b]);
  }
  for (const [def, list] of byDef) {
    const half = serviceReach(def) / 2;
    for (let i = 1; i < list.length; i++) {
      const b = list[i]!;
      for (let j = 0; j < i; j++) {
        const o = list[j]!;
        const dx = b.x - o.x;
        const dz = b.z - o.z;
        if (dx * dx + dz * dz >= half * half) continue;
        out.push({
          kind: 'service-clustered',
          id: b.id,
          text: `${def} #${b.id} stands within ${Math.ceil(half)} tiles of ${def} #${o.id}, half its reach`,
        });
        break;
      }
    }
  }
}

/** The widest household service a def gives (water, food, health, school, social), or 0. */
function serviceReach(defId: string): number {
  let r = 0;
  for (const c of content.buildingById.get(defId)?.coverage ?? [])
    if (c.kind !== 'logistics' && c.radius > r) r = c.radius;
  return r;
}

// --- The evening round's reads ----------------------------------------------------------------

type RankName = (typeof RANKS)[number];

/** The rank at which each gated tier can first be reached (the Charter that unlocks it). */
const TIER_RANK: Partial<Record<string, RankName>> = {
  craftsfolk: 'village',
  merchant: 'town',
  patron: 'marketTown',
};

/** The best evening content allows: the best stop's draw at its cap, plus a friend, a treat and a second kind. */
function bestEvening(): number {
  const p = content.places;
  const draw = Math.min(
    100,
    p.charmCap + p.siteBonus + p.pieceKindMax + p.waterBonus + p.litBonus + p.treatsBonus,
  );
  return Math.min(100, draw + p.friendScore + p.treatScore + p.secondKindScore);
}

/**
 * Why no town can build a tier's evenings gate, or null. Two reasons: the gate is above the best
 * evening content allows, or no seat is open to a town of that rank: a seat piece that is not
 * locked (or that a Charter or pattern of that rank or lower unlocks, or the town has unlocked), or
 * a host with seats whose own rank is not above it. Kept simple on purpose.
 */
function tierUnreachable(state: WorldState, gate: number, rank: RankName): string | null {
  if (gate > bestEvening()) return `no evening can score that high (the best is ${bestEvening()})`;
  const at = RANKS.indexOf(rank);
  const unlockable = new Set<string>(state.hearth.unlocked);
  for (const c of content.charters)
    if (RANKS.indexOf(c.rank) <= at) for (const u of c.unlocks) unlockable.add(u);
  for (const pat of content.patterns)
    if (RANKS.indexOf(pat.rank) <= at) for (const u of pat.unlocks) unlockable.add(u);
  if (content.decor.some((d) => isSeatPiece(d) && (!d.locked || unlockable.has(d.id)))) return null;
  const host = content.buildings.some(
    (b) => (b.host?.seats ?? 0) > 0 && (!b.requires?.rank || RANKS.indexOf(b.requires.rank) <= at),
  );
  return host ? null : `no seat piece or host is open to a ${rank} town`;
}

/** A piece grown-ups can sit on and that is not a festival's temporary. */
function isSeatPiece(d: DecorDef): boolean {
  return (d.seats ?? 0) > 0 && !d.childSeats && !d.festival;
}

/** Seat pieces this town may place now. */
function seatPieces(state: WorldState): DecorDef[] {
  return content.decor.filter(
    (d) => isSeatPiece(d) && (!d.locked || !isStandard(state) || state.hearth.unlocked.includes(d.id)),
  );
}

const manhattan = (a: number, b: number): number =>
  Math.abs((a % MAP_SIZE) - (b % MAP_SIZE)) + Math.abs(Math.floor(a / MAP_SIZE) - Math.floor(b / MAP_SIZE));

/** Tiles within `radius` (Manhattan, as places measure) of `tile`. */
function tilesWithin(tile: number, radius: number): number[] {
  const cx = tile % MAP_SIZE;
  const cz = Math.floor(tile / MAP_SIZE);
  const out: number[] = [];
  for (let z = Math.max(0, cz - radius); z <= Math.min(MAP_SIZE - 1, cz + radius); z++)
    for (let x = Math.max(0, cx - radius); x <= Math.min(MAP_SIZE - 1, cx + radius); x++)
      if (Math.abs(x - cx) + Math.abs(z - cz) <= radius) out.push(z * MAP_SIZE + x);
  return out;
}

/** True when some seat piece the town has could be placed on a tile within `radius` of `tile`. */
function seatFitsNear(state: WorldState, tile: number, radius: number): boolean {
  const reader = worldIndex(state).reader;
  const tiles = tilesWithin(tile, radius);
  for (const def of seatPieces(state))
    for (const t of tiles) {
      const x = t % MAP_SIZE;
      const z = (t - x) / MAP_SIZE;
      if (canPlaceDecor(reader, def, x * TILE_FP + TILE_FP / 2, z * TILE_FP + TILE_FP / 2, 0).ok) return true;
    }
  return false;
}

/** True when a Treats outlet could come to stand within `radius` of the tile (see gapClosable). */
function outletCouldStandNear(state: WorldState, tile: number, radius: number): boolean {
  const reader = worldIndex(state).reader;
  const tiles = tilesWithin(tile, radius);
  const shops = content.zoneById.get('shops');
  const shopsOpen = !!shops && (!shops.requires?.rank || rankAtLeast(state, shops.requires.rank));
  // A shops lot already cut and still empty near the place.
  if (shops && shopsOpen) {
    for (const l of state.lots) {
      if (l.kind === 'garden' || l.buildingId || l.zone !== shops.layerValue) continue;
      if (manhattan(l.z * MAP_SIZE + l.x, tile) <= radius) return true;
    }
  }
  // A stall (any hand-placed outlet host) that could stand within reach.
  for (const def of content.buildings) {
    if (!def.tags?.includes('outlet') || !def.host || !placeableNow(state, def)) continue;
    for (const t of tiles)
      for (const rot of [0, 1, 2, 3] as const)
        if (canPlaceBuilding(reader, def, t % MAP_SIZE, Math.floor(t / MAP_SIZE), rot).ok) return true;
  }
  // A tile where the shops zone could be painted: free ground beside a road, with the zone open.
  if (shopsOpen) {
    for (const t of tiles) {
      const x = t % MAP_SIZE;
      const z = (t - x) / MAP_SIZE;
      if (state.map.road[t] || state.map.occupant[t] || reader.water(x, z) || !reader.parcelUnlocked(x, z))
        continue;
      const beside = [t - 1, t + 1, t - MAP_SIZE, t + MAP_SIZE];
      if (beside.some((n) => n >= 0 && n < MAP_SIZE * MAP_SIZE && state.map.road[n])) return true;
    }
  }
  return false;
}

/**
 * Whether some command could close an open gap. Per kind (the R2 table in 19-evenings.md, Gaps):
 * - nothingToSell (subject a PlaceId): an outlet already within reach of the place (its shelf can be
 *   stocked), or one that could stand within `serveRadius`: an empty shops lot, a stall that fits, a
 *   free tile by a road where the zone could be painted. A place that is gone is no dead end.
 * - nobodyPasses (subject `building:<id>`): a place already within `placeNearShopRadius` of the door
 *   (it can be improved), or an unlocked seat piece that fits within that radius of the door.
 * - nowhereToGo (subject `street:<id>`): a place already within `PLACES.radius` of the street, or a
 *   seat piece that fits within that radius of its anchor.
 * - shortOfSupplies: R3A's rule (supplies' supplyGapClosable).
 * - darkDoor (subject `building:<id>`, P12B): the door front is watched tonight already, or a lantern
 *   the town has could stand on a tile that lights it (its own or one of the eight about it). A store
 *   that is gone is no dead end.
 * Any later kind is never flagged: true.
 */
export function gapClosable(state: WorldState, gap: Gap): boolean {
  const p = content.places;
  if (gap.kind === 'nothingToSell') {
    const place = placeIndex(state).byId.get(gap.subject);
    if (!place) return true;
    return place.outlets.length > 0 || outletCouldStandNear(state, place.tile, p.serveRadius);
  }
  if (gap.kind === 'nobodyPasses') {
    const id = Number(gap.subject.replace(/^building:/, ''));
    const shop = state.buildings.find((b) => b.id === id);
    if (!shop) return true;
    const door = doorFront(shop);
    if (placeIndex(state).places.some((pl) => manhattan(pl.tile, door) <= p.placeNearShopRadius)) return true;
    return seatFitsNear(state, door, p.placeNearShopRadius);
  }
  // The fourth gap's own rule.
  if (gap.kind === 'shortOfSupplies') return supplyGapClosable(state, gap);
  if (gap.kind === 'darkDoor') {
    const store = darkDoorStore(state, gap.subject);
    if (!store) return true;
    const front = darkDoorFront(store);
    return doorWatched(state, front) || lanternFitsBy(state, front);
  }
  if (gap.kind === 'nowhereToGo') {
    const id = Number(gap.subject.replace(/^street:/, ''));
    const street = state.streets.find((s) => s.id === id);
    if (!street) return true;
    if (placeIndex(state).places.some((pl) => manhattan(pl.tile, street.anchor) <= p.radius)) return true;
    return seatFitsNear(state, street.anchor, p.radius);
  }
  return true;
}
