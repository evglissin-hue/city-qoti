// The land advisor: the Ledger's ground, the way a sensible player plays the zones-first
// Ledger (docs/spec/13-ledger.md, Land and specialized buildings; Zoning and growth). It lays the
// first street on founding day and another ahead of growth, paints the zone whose demand bar is lit
// along open frontage, and sites the specialized buildings: a Forester's Lodge by the woods, a quarry
// on stone, a fishery on the river (with a storehouse out toward it when every spot lies beyond the
// porters), a windmill on open high ground once Farmland grows grain, a granary and storehouses as
// the town grows, and at Village rank the Trading Post and the Market Square, the Sawmill and the
// Brickworks when their innovations open, the Cart Shed with Carts. Everything else grows by itself
// on the zoned land: the advisor builds no business and places no decor (the Hearth dresses the
// streets). It replaces the street advisor and the specialized wants the hamlet and village
// advisors made in R1.0.
import { content } from '@qoti/content';
import {
  BuildingStatus,
  calendar,
  canPlaceBuilding,
  doorTile,
  entranceTiles,
  familyIndex,
  hasInnovation,
  isFrozen,
  jobsOf,
  meetsRequires,
  overdraftLimit,
  PENNIES_PER_COIN,
  rankAtLeast,
  stocksView,
  TICKS_PER_DAY,
  townStock,
  worldIndex,
  townReachesDoor,
  type Building,
  type Rot4,
  type WorldState,
  Zone,
} from '@qoti/sim';
import { LODGE_TREES, matureTreesNear } from '../hamlet';
import { materialsPressing } from '../labor';
import {
  costOf,
  MONEY_RESERVE,
  pathToRoad,
  URGENT,
  VILLAGE_MARGIN,
  type Budget,
  type Planner,
  type Want,
} from '../planner';
import { count, countTrade, FOODS, G, growableLots, S, townAhead } from '../town';
import {
  BAR_ZONES,
  BLOCK_SIDES,
  frontageFor,
  nearestSide,
  planBlock,
  planHighStreet,
  promoteToVillage,
  farFrontages,
  standingStreet,
  storehouseSpot,
  towardFarLots,
  unreachedLots,
  zoneBlock,
  zoneHighStreet,
  zoneStreetFor,
} from '../village';
import { walkFrontage } from './shops';
import { NEWCOMER_FIRST_WORK, NEWCOMER_LUMP_EVERY, NEWCOMER_ZONES_FROM } from '../newcomer';
import type { Advisor, AdvisorDef, AutoplayOptions, Visit } from './types';

/** Streets the Ledger lays at most, the high street included. */
const MAX_STREETS = 16;
/** Streets more a Town lays: it opens far more jobs than its first sixteen streets house hands for. */
const TOWN_STREETS = 10;
/** Tiles of frontage that answer a bar for a while (a few lots); less, and a street is laid too. */
const ENOUGH_FRONTAGE = 24;
/** Coins a tile of lane costs. */
const LANE_COINS = content.roadById.get('lane')?.cost?.coins ?? 2;
/** Coins and stone a tile of cobbled street costs (`street` in the road content). */
const STREET_COINS = content.roadById.get('street')?.cost?.coins ?? 4;
/** Stone kept in store after cobbling (the quarry's urgent mark: homes and lodges wait on it). */
const STONE_KEEP = 30;
/** A street's length in tiles: 22 when the treasury allows, never under 8 (a short lane still answers a bar). */
const STREET_TILES = 30;
const SHORT_STREET = 8;
/** The shortest lane a lit bar is answered with when coins are short (a lot or two of frontage). */
const BAR_STUB = 4;
/** Mornings a bar is lit before its lane may spend the reserve and be a stub. */
const BAR_WAIT_DAYS = 2;
/** Idle lots repainted for a lit bar no street can answer, at most. */
const IDLE_LOTS = 3;
/** The Hamlet's build queue for specialized buildings (I1's three). */
const QUEUE = 3;
/** Food in store a resident before a granary goes up. */
const GRANARY_FOOD_DAYS = 4;
/** Residents a granary or two storehouses serve (13-ledger.md: one granary and one storehouse to every 150, tune). */
const GRANARY_RESIDENTS = 150;
/** Tiles from a full door within which its granary is looked for: the porters' 24 (`LOGISTICS_RANGE`), less a doorstep. */
const GRANARY_NEAR = 20;
/** Levels above the ground around it at which a windmill serves four bakers, not two (`raisedCapacity`). */
const HIGH_GROUND = content.buildingById.get('windmill')?.raisedCapacity?.[0] ?? 4;

/** Buildings tied to a resource on the ground, looked for further out than the rest. */
const GROUND = new Set(['foresters-lodge', 'quarry', 'fishery', 'brickworks', 'sawmill']);
/** Places open at the fisheries that a Town's Ledger fills before it builds another. */
const SPARE_OARS = 4;

const day = (w: WorldState) => Math.floor(w.tick / TICKS_PER_DAY) + 1;

/** Whether a def exists and the valley may place it now (its rank and innovation). */
function open(w: WorldState, def: string): boolean {
  const d = content.buildingById.get(def);
  return !!d && meetsRequires(w, d.requires, d.id);
}

/** Average height of a footprint less the average of the ring two tiles round it. */
function raisedBy(w: WorldState, x: number, z: number, wd: number, dp: number): number {
  let inner = 0;
  let n = 0;
  for (let tz = z; tz < z + dp; tz++)
    for (let tx = x; tx < x + wd; tx++) {
      inner += w.map.height[tz * S + tx]!;
      n++;
    }
  let outer = 0;
  let m = 0;
  for (let tz = z - 3; tz < z + dp + 3; tz++)
    for (let tx = x - 3; tx < x + wd + 3; tx++) {
      if (tx >= x && tx < x + wd && tz >= z && tz < z + dp) continue;
      if (tx < 0 || tz < 0 || tx >= S || tz >= S) continue;
      outer += w.map.height[tz * S + tx]!;
      m++;
    }
  return n && m ? inner / n - outer / m : 0;
}

class Land implements Advisor {
  /** Streets laid and zoned so far (the high street first). */
  private streets = 0;
  /** The Village's street (shops and townhouses) is laid. */
  private villageStreet = false;
  /** Lane tiles of a village or shop street laid before Cobbles opened, to be cobbled when it does. */
  private lanes: [number, number][] = [];
  /** The village street's tiles, where a closed block is sought near. */
  private core: [number, number][] = [];
  /** Closed blocks (a ring of street with lots inside it) laid, and the day one was last sought in vain. */
  private blocks = 0;
  private blockTried = 0;
  /** Day each zone was last painted for its bar. */
  private readonly painted = new Map<string, number>();
  /** The first morning each bar was seen lit, while it stays lit. */
  private readonly litSince = new Map<string, number>();

  /** Playing as a newcomer pair (`newcomer.ts`). */
  private readonly newcomer: boolean;

  constructor(
    readonly p: Planner,
    opts: AutoplayOptions = {},
  ) {
    this.newcomer = !!opts.newcomer;
  }

  get w(): WorldState {
    return this.p.w;
  }

  // --- Streets and zones -----------------------------------------------------------------------

  /** Lays a street off the lanes and zones it (the first becomes the high street). */
  private lay(label: string, zones?: readonly string[], forBar = false): boolean {
    const p = this.p;
    const village = rankAtLeast(p.w, 'village');
    // As long as the treasury allows, keeping the planner's reserve (a Hamlet down to fifty
    // coins still lays a short lane for the homes its bar asks for).
    // A Village may lay its lanes on the County Bank's credit, as its services go up: growth
    // waited for coins while the Homes bar asked for land for days.
    // In a Hamlet (no credit), a lane a lit bar has asked for two mornings may spend the
    // reserve, which is there for such things; a Village keeps it (spent on credit it ran willow
    // into ten lean days).
    const credit = overdraftLimit(p.w) / PENNIES_PER_COIN;
    const means = p.coins() + credit - (forBar && !village ? 0 : MONEY_RESERVE);
    // The village core (the Village's street, and later streets that carry shops or townhouses)
    // is cobbled when Cobbles is open and the coins and stone allow; every other street is a lane.
    const core = (village && !zones) || !!zones?.some((z) => z === 'shops' || z === 'homes-medium');
    const stone = townStock(p.w)[G('stone')]! - STONE_KEEP;
    const cobbled =
      core && hasInnovation(p.w, 'cobbles')
        ? Math.min(STREET_TILES, Math.floor((p.coins() - MONEY_RESERVE) / STREET_COINS), stone)
        : 0;
    const asStreet = cobbled >= SHORT_STREET;
    const length = asStreet ? cobbled : Math.min(STREET_TILES, Math.floor(means / LANE_COINS));
    // A lit bar takes a stub of a lane (a lot or two of frontage) when that is all there is.
    const least = forBar && !village ? BAR_STUB : SHORT_STREET;
    if (length < least) return false;
    let street = planHighStreet(p.w, length);
    // A town filled in near its middle may fit only a shorter street: try shorter ones down to
    // the least it lays (hazel's Village audit: the Homes bar lit seven days while only a 30-tile
    // street was asked for and a 12-tile one fitted every day).
    // A bar lit two mornings (`forBar`) takes a stub of BAR_STUB even in a Village: hazel's last
    // fitting street was 4 tiles, with the Homes bar lit seven days.
    const floor = forBar ? BAR_STUB : least;
    for (const shorter of [22, 16, 12, 8, floor]) {
      if (street) break;
      if (shorter < length && shorter >= floor) street = planHighStreet(p.w, shorter);
    }
    if (!street) {
      p.actions.push(`no room for ${label}`);
      return false;
    }
    let kind: 'lane' | 'street' = asStreet ? 'street' : 'lane';
    if (!p.do(`lay ${label}`, [{ t: 'road.paint', kind, tiles: street.tiles }])) {
      // The stone may sit in a place the road cannot draw from: a lane instead.
      if (kind === 'lane') return false;
      kind = 'lane';
      street = planHighStreet(p.w, Math.min(STREET_TILES, Math.floor(means / LANE_COINS))) ?? street;
      if (!p.do(`lay ${label}`, [{ t: 'road.paint', kind, tiles: street.tiles }])) return false;
    }
    if (core && kind === 'lane') this.lanes.push(...street.tiles);
    p.street ??= street;
    this.streets++;
    if (village && !zones) {
      this.villageStreet = true;
      this.core = street.tiles;
    }
    p.do(`zone ${label}`, zones ? zoneStreetFor(p.w, street, zones) : zoneHighStreet(p.w, street, village));
    for (const z of zones ?? []) this.painted.set(z, day(p.w));
    return true;
  }

  /**
   * Cobbles is open now: cobble the core's lane tiles (one decision), as many as the coins and
   * stone allow from the junction outward, keeping the planner's reserves.
   */
  private cobble(): void {
    const p = this.p;
    if (this.lanes.length === 0 || !hasInnovation(p.w, 'cobbles')) return;
    const n = Math.min(
      this.lanes.length,
      Math.floor((p.coins() - MONEY_RESERVE) / STREET_COINS),
      townStock(p.w)[G('stone')]! - STONE_KEEP,
    );
    if (n < Math.min(SHORT_STREET, this.lanes.length)) return;
    const tiles = this.lanes.slice(0, n);
    if (p.do('cobble the village street', [{ t: 'road.paint', kind: 'street', tiles }]))
      this.lanes = this.lanes.slice(n);
  }

  /**
   * One closed block at the village core, as a sensible pair lays one: a ring of street near the
   * village street, the inside zoned homes-medium (shops on the side nearest the street when shops
   * are open), so the lots cut inside close a hollow (gardens) and the ring's corners are corner lots.
   * Cobbles, coins in hand and stone allow it, as for the village street; a second only once the
   * first is grown and the Homes bar is lit.
   */
  private block(): void {
    const p = this.p;
    const w = this.w;
    if (this.core.length === 0 || this.blocks >= 2 || !hasInnovation(w, 'cobbles')) return;
    // The village street first: every tile of it cobbled.
    const streetValue = content.roadById.get('street')?.layerValue ?? 3;
    if (this.core.some(([x, z]) => w.map.road[z * S + x]! < streetValue) || day(w) < this.blockTried + 3)
      return;
    if (this.blocks === 1 && (!w.demand.lit[0] || growableLots(w).some((l) => !l.buildingId))) return;
    const tiles = 4 * (Math.max(...BLOCK_SIDES) - 1);
    if (
      p.coins() - MONEY_RESERVE < tiles * STREET_COINS ||
      townStock(w)[G('stone')]! - STONE_KEEP < tiles + 2
    )
      return;
    const block = planBlock(w, this.core);
    if (!block) {
      this.blockTried = day(w);
      p.actions.push('no room for a block');
      return;
    }
    if (!p.do('lay a block of streets', [{ t: 'road.paint', kind: 'street', tiles: block.ring }])) {
      this.blockTried = day(w);
      return;
    }
    this.blocks++;
    const shops = !!w.demand.lit[1] || count(w, 'market-square') > 0;
    p.do('zone the block', zoneBlock(block, shops, nearestSide(block, this.core)));
  }

  /**
   * Playing on from a save: the high street and the core as they stand, and as many of the Ledger's
   * streets counted as laid as the town has names for, so a grown town does not start over.
   */
  resume(): void {
    const w = this.w;
    const street = standingStreet(w);
    this.p.street = street;
    if (!street) return;
    this.streets = Math.max(1, Math.min(MAX_STREETS, w.streets.length));
    if (rankAtLeast(w, 'village')) {
      this.villageStreet = true;
      this.core = street.tiles;
      this.blocks = 1;
    }
  }

  /** The Village chapter: another street, with shops and townhouses now they are open. */
  rankUp(): void {
    promoteToVillage(this.p.w);
    if (this.streets < MAX_STREETS) this.lay('the village street');
  }

  /**
   * A lit demand bar asks for land: paint its zone along open frontage by a road, or lay a new street
   * for the bars no frontage can answer (or only answer with a lot or two). A bar is answered once a
   * day at most, and only while no empty lot of its zone is offered now (the bar is read at 01:00,
   * and the land painted since may already answer it).
   */
  private answerBars(): void {
    const p = this.p;
    const w = this.w;
    const today = day(w);
    const left: string[] = [];
    // With the Town Charter on the board the Ledger builds for it as a Town does.
    const town = townAhead(w);
    const beyond = new Set(town ? farFrontages(w) : []);
    BAR_ZONES.forEach((zone, i) => {
      if (!w.demand.lit[i]) this.litSince.delete(zone);
      else if (!this.litSince.has(zone)) this.litSince.set(zone, today);
      if (!w.demand.lit[i] || this.painted.get(zone) === today) return;
      const def = content.zoneById.get(zone);
      if (!def || !meetsRequires(w, def.requires)) return;
      const z = def.layerValue;
      // A garden lot is never an empty lot something could grow on. Nor, in a Town, is one no porter
      // reaches: willow and rowan stood at 140 residents with 70 jobs open for the sake of three such lots.
      if (
        growableLots(w).some(
          (l) =>
            !l.buildingId &&
            !beyond.has(l.frontage) &&
            (l.zone === z || (i === 0 && l.zone === Zone.homesMedium)),
        )
      )
        return;
      // Shops go along the walks once there is footfall or a live place; else as before.
      const tiles = (zone === 'shops' ? walkFrontage(w) : null) ?? frontageFor(w, zone);
      if (tiles && p.do(`zone ${zone} for its bar`, [{ t: 'zone.paint', zone, tiles }])) {
        this.painted.set(zone, today);
        if (tiles.length >= ENOUGH_FRONTAGE) return;
      }
      left.push(zone);
    });
    // A lane the treasury cannot pay for yet is saved for (the planner's laneReserve), so a
    // broke Hamlet's lit bar is answered in a day or two instead of never.
    if (left.length > 0 && this.streets < MAX_STREETS + (town ? TOWN_STREETS : 0)) {
      // The reserve and a stub only for a bar lit two mornings running: most days the coins come
      // and a full lane follows (stubs every day cost oak eight more decisions than its limit).
      const waited = left.some((z) => today - (this.litSince.get(z) ?? today) >= BAR_WAIT_DAYS);
      const laid = this.lay('another street', left, waited);
      p.laneReserve = laid ? 0 : BAR_STUB * LANE_COINS;
      // No street fits (a town zoned out to its edge): a lit Homes bar takes the empty lots of
      // a zone nobody asks for, repainted, as a player does with ground left idle (hazel/village).
      if (!laid && left.includes('homes-low')) this.repaintIdle('homes-low');
    } else p.laneReserve = 0;
  }

  /**
   * Repaints up to `IDLE_LOTS` empty lots of zones whose own bar is not lit (nearest the town's
   * middle, porters' reach first) to `zone`, for a lit bar no street can answer.
   */
  private repaintIdle(zone: string): void {
    const w = this.w;
    const target = content.zoneById.get(zone)?.layerValue;
    if (target === undefined) return;
    const asked = new Set<number>();
    BAR_ZONES.forEach((z, i) => {
      if (w.demand.lit[i]) asked.add(content.zoneById.get(z)?.layerValue ?? -1);
    });
    const far = new Set(farFrontages(w));
    const idle = growableLots(w)
      .filter((l) => !l.buildingId && l.zone !== target && l.zone !== Zone.homesMedium && !asked.has(l.zone))
      .filter((l) => !far.has(l.frontage))
      .sort((a, b) => a.id - b.id)
      .slice(0, IDLE_LOTS);
    if (idle.length === 0) return;
    const tiles: [number, number][] = [];
    for (const l of idle)
      for (let z = l.z; z < l.z + l.d; z++) for (let x = l.x; x < l.x + l.w; x++) tiles.push([x, z]);
    if (
      this.p.do(`repaint ${idle.length} idle lots as ${zone} for its bar`, [{ t: 'zone.paint', zone, tiles }])
    )
      this.painted.set(zone, day(w));
  }

  /**
   * A storehouse toward lots no porter reaches, raised to the front (one site at a time). `first`: before
   * any more land is zoned, on the last of the coins, as the Farmland bar asks while its lots lie too far
   * (farmsOutOfReach).
   */
  private reachLots(first = false): void {
    const p = this.p;
    const w = this.w;
    if (!p.street || unreachedLots(w) < 2) return;
    if (w.buildings.some((b) => b.def === 'storehouse' && b.stage === 'construction')) return;
    const def = content.buildingById.get('storehouse')!;
    if (p.coins() < (def.cost?.coins ?? 0) + (first ? 0 : MONEY_RESERVE)) return;
    const stock = townStock(w);
    for (const [g, q] of def.cost?.goods ?? []) if (stock[G(g)]! < q) return;
    const at = storehouseSpot(w, p.street);
    // No priority bump (a chore the decisions count paid for); porters reach it in turn.
    if (at) p.buildAt('storehouse for the far lots', 'storehouse', at[0], at[1], at[2]);
  }

  /**
   * The Farmland bar is lit and says its free lots lie too far from any storehouse. Birch's pair answered
   * with more streets of Farmland out there, thirty-four lots of it in the end, and half its homes had no
   * breakfast at the thaw.
   */
  private farmsOutOfReach(): boolean {
    const i = BAR_ZONES.indexOf('farms');
    return !!this.w.demand.lit[i] && this.w.demand.reasons[i]!.some((r) => r.code === 'outOfReach');
  }

  // --- Specialized buildings --------------------------------------------------------------------

  /**
   * Proposes a specialized building. A Hamlet's wants join a queue of three and count against the
   * turn's two starts (`budget`); a Village's are priced with the Village margin and join a queue
   * of five, as the R1.0 hamlet and village advisors did.
   */
  private want(
    def: string,
    o: {
      urgent?: boolean;
      pressing?: boolean;
      town?: boolean;
      priority?: number;
      budget?: Budget;
      tally?: number[];
      only?: (x: number, z: number, wd: number, dp: number) => boolean;
    } = {},
  ): Building | null {
    const want = this.wantOf(def, o);
    return want ? this.p.propose(want) : null;
  }

  /** The want `want` proposes (null when the def is not open to the valley). */
  private wantOf(def: string, o: Parameters<Land['want']>[1] = {}): Want | null {
    if (!open(this.w, def)) return null;
    const village = rankAtLeast(this.w, 'village');
    return {
      def,
      priority: o.urgent ? URGENT : (o.priority ?? (village ? 5 : QUEUE)),
      cost: costOf(def, village ? VILLAGE_MARGIN : 0),
      pressing: !!o.pressing || materialsPressing(this.w, def),
      essential: ['foresters-lodge', 'quarry', 'fishery', 'storehouse'].includes(def),
      town: o.town,
      tally: o.tally,
      budget: o.budget,
      only: o.only,
      // Ground buildings go where their ground is: a valley's stone or river may lie far out.
      radius: GROUND.has(def) ? 60 : undefined,
    };
  }

  private sites(): void {
    const p = this.p;
    const w = this.w;
    const stock = townStock(w);
    const pop = w.residents.length;
    const village = rankAtLeast(w, 'village');
    const stored = FOODS.reduce((n, g) => n + stock[g]!, 0);
    const pantries = w.households.reduce((n, h) => n + FOODS.reduce((m, g) => m + (h.pantry[g] ?? 0), 0), 0);
    const made = FOODS.reduce((n, g) => n + (w.economy.yesterday.produced[g] ?? 0), 0);
    // Materials already promised to sites are not free.
    const free = [...stock];
    for (const b of w.buildings) {
      const c = b.rt?.construction;
      if (c) for (let g = 0; g < free.length; g++) free[g]! -= c.needs[g] ?? 0;
    }
    const budget: Budget = { left: 2 };
    const turn = { budget, tally: free };

    // Timber first: a lodge needs only timber and stone, and everything else needs timber.
    this.lodges(pop, turn);
    // Stone next, urgent while the town has almost none (homes and lodges wait on it).
    if (count(w, 'quarry') === 0 && stock[G('stone')]! < 16)
      this.withOutpost('quarry', { urgent: true, ...turn });
    else if (stock[G('stone')]! < 60 && count(w, 'quarry') < 1 + Math.floor(pop / 40))
      this.withOutpost('quarry', turn);

    // Food: the fishery is the one hand-placed food building; the rest grows on Farmland.
    this.fisheries(pop, stored + pantries, stored, made, turn);

    // The windmill once Farmland grows grain, on open high ground where it can serve four bakers.
    if (
      countTrade(w, 'grain-farm') > 0 &&
      count(w, 'windmill') === 0 &&
      !this.want('windmill', { ...turn, only: (x, z, wd, dp) => raisedBy(w, x, z, wd, dp) >= HIGH_GROUND })
    )
      this.want('windmill', turn);
    // A granary once Food stocks grow, one to every 150 residents; and one wherever food stands at a full
    // door with none in reach, as the feed says.
    if (
      pop >= 15 &&
      stored >= pop * GRANARY_FOOD_DAYS &&
      count(w, 'granary') < 1 + Math.floor(pop / GRANARY_RESIDENTS)
    )
      this.want('granary', turn);
    else this.farGranary(turn);
    this.storehouses(pop);
    this.materialsRule();
    if (!village) return;

    // The Village's buildings, three starts a turn.
    const vb: Budget = { left: 3 };
    if (count(w, 'trading-post') === 0 && p.coins() > 150) this.want('trading-post', { budget: vb });
    // pressing. The square is the one shelf that holds Wares and Treats for every home within
    // twenty tiles (a stall takes Food and Treats only, and a shop stocks what its zone's makers
    // bring), and a Village in debt never had 80 coins in hand on the turn it asked: none stood in
    // any of the four seeds by day 70, and Wares blocked Craftsfolk homes in three of them.
    if (count(w, 'market-square') === 0 && pop >= 40)
      this.want('market-square', { budget: vb, pressing: true });
    if (hasInnovation(w, 'water-wheel') && count(w, 'sawmill') === 0) this.want('sawmill', { budget: vb });
    if (hasInnovation(w, 'brick-kiln') && count(w, 'brickworks') < 1 + Math.floor(pop / 80))
      this.withOutpost('brickworks', {
        budget: vb,
        pressing: stock[G('brick')]! < 20,
        // A Town's Steam Engine waits on bricks fired since the age turned, so the first is a Town's own.
        town: rankAtLeast(w, 'town') && count(w, 'brickworks') === 0,
      });
    if (hasInnovation(w, 'carts') && count(w, 'cart-shed') === 0) this.want('cart-shed', { budget: vb });
  }

  /**
   * The carrier's Materials rule: Essentials (the default) brings only what an open site waits for,
   * so a valley with no spot for a quarry (birch's deposits lie out of reach) or a lodge has no
   * stone or timber for the town's own growth to start a site with. Then the Ledger sets Materials
   * to Always, and back to Essentials once the valley makes both again: one lever, not a chore.
   */
  private materialsRule(): void {
    const w = this.w;
    const f = w.carrier.families[familyIndex('materials')];
    if (!f) return;
    const makes = (def: string) => count(w, def, true) > 0;
    const stock = townStock(w);
    const short =
      (!makes('quarry') && stock[G('stone')]! < 16 && this.p.blocked('quarry')) ||
      (!makes('foresters-lodge') && stock[G('timber')]! < 16 && this.p.blocked('foresters-lodge'));
    const rule = short ? 'always' : makes('quarry') && makes('foresters-lodge') ? 'essentials' : f.rule;
    if (rule !== f.rule)
      this.p.do(`Materials to ${rule}`, [{ t: 'carrier.setRule', family: 'materials', rule, sell: f.sell }]);
  }

  /** `def`, or a storehouse out toward a spot for it when none lies within the porters' reach. */
  private withOutpost(def: string, o: Parameters<Land['want']>[1] = {}): void {
    if (!this.want(def, o) && this.p.blocked(def)) this.outpost(def);
  }

  /**
   * Forester's Lodges: the first at once, a new one when the last working lodge's wood thins, and
   * more while timber runs short as the town grows. A felled lodge is kept, since it replants
   * its own wood; retiring it was a chore of the stand-in lodge.
   */
  private lodges(pop: number, turn: { budget: Budget; tally: number[] }): void {
    const w = this.w;
    const timberIn = (b: Building) => {
      const c = b.rt?.construction;
      return !c || (c.needs[G('timber')] ?? 0) === 0;
    };
    const felled = (b: Building) => b.stage === 'built' && (b.rt!.status & BuildingStatus.noTrees) !== 0;
    const lodges = w.buildings.filter((b) => b.def === 'foresters-lodge');
    const healthy = lodges.filter((b) =>
      b.stage !== 'built' ? timberIn(b) : !felled(b) && matureTreesNear(w, b.x, b.z, 8) >= LODGE_TREES,
    ).length;
    const rising = lodges.some((b) => b.stage === 'construction');
    if (lodges.length === 0) this.want('foresters-lodge', turn);
    else if (lodges.some((b) => b.stage === 'built') && healthy === 0 && !rising)
      this.want('foresters-lodge', { urgent: true, ...turn });
    else if (
      pop >= 12 &&
      townStock(w)[G('timber')]! < (rankAtLeast(w, 'village') ? 100 : 40) &&
      lodges.length < 1 + Math.floor(pop / 30)
    )
      this.withOutpost('foresters-lodge', turn);
    // The next lodge's site is raised, so the porters bring it its timber first.
    for (const b of lodges)
      if (b.stage === 'construction' && !timberIn(b) && !b.rt?.construction?.priority)
        this.p.do('raise the lodge', [{ t: 'build.setPriority', id: b.id, priority: true }]);
  }

  /**
   * Fisheries: one jumps the queue when the town has under three days of food; then one to every
   * eight residents while a day's eating does not come in each day; before winter, while the
   * larder is short of the season plan's mark (`larderShort`, the plan advisor's). Never while
   * the river is frozen, and with a storehouse out by the river when every spot is out of reach.
   */
  private fisheries(
    pop: number,
    food: number,
    stored: number,
    made: number,
    turn: { budget: Budget; tally: number[] },
  ): void {
    const p = this.p;
    const w = this.w;
    if (isFrozen(w)) return;
    const fisheries = count(w, 'fishery');
    const rising = w.buildings.some((b) => b.def === 'fishery' && b.stage === 'construction');
    const { season, day: d } = calendar(w.tick);
    const short = food < pop * 3;
    const larder = !rankAtLeast(w, 'village') && pop >= 25 && stored < pop * 6 && made < pop * 1.4;
    // The last two days of autumn are too late for a new fishery to pay for its timber.
    const beforeWinter = p.larderShort && !(season === 2 && d >= 5) && made < pop * 1.15;
    // A pair playing for a Town crews the fisheries it has before it puts up another (hazel had eleven at
    // a hand or two each); short of food it builds all the same, since then every food job fills first.
    const crewed =
      !townAhead(w) ||
      w.buildings.reduce(
        (n, b) =>
          n + (b.def === 'fishery' && b.stage === 'built' && b.rt ? jobsOf(b) - b.rt.workers.length : 0),
        0,
      ) < SPARE_OARS;
    const want =
      (short && !rising) ||
      (crewed && made < pop + 4 && fisheries * 8 < pop + 6) ||
      larder ||
      (crewed && beforeWinter && fisheries < 1 + Math.floor(pop / 8));
    if (!want) return;
    if (
      !this.want('fishery', { urgent: short || larder, pressing: short || larder || beforeWinter, ...turn })
    )
      if (p.blocked('fishery')) this.outpost('fishery');
  }

  /**
   * A granary out by the full doors the feed names (`StocksView.foodAtDoors`): food goes to no storehouse,
   * so a fishery beside one stands full till a granary is in reach too, and one more fishery would stand
   * beside it. Where it reaches three of them, else one; a granary at a time.
   */
  private farGranary(turn: { budget: Budget; tally: number[] }): boolean {
    const w = this.w;
    if (w.buildings.some((b) => b.def === 'granary' && b.stage === 'construction')) return false;
    const named = new Set(stocksView(w).foodAtDoors?.noStore ?? []);
    const doors = w.buildings.filter((b) => named.has(b.id)).map((b) => doorTile(b));
    if (doors.length === 0) return false;
    const near = (n: number) => (x: number, z: number, wd: number, dp: number) =>
      doors.filter(
        (d) => Math.abs((d % S) - (x + wd / 2)) + Math.abs(Math.floor(d / S) - (z + dp / 2)) <= GRANARY_NEAR,
      ).length >= n;
    for (const n of new Set([Math.min(3, doors.length), 1]))
      if (this.want('granary', { ...turn, pressing: true, only: near(n) })) return true;
    return false;
  }

  /**
   * Storehouses: two as soon as the town has twenty residents, then one per twenty (their porters
   * carry the town), and another raised to the front whenever three workplaces sit with their
   * output full while every storehouse has its porters (with porter seats open, the hands are
   * what is short, and another storehouse is only more seats; willow's targets run sent 153
   * decisions against 150 on such storehouses).
   */
  private storehouses(pop: number): void {
    const w = this.w;
    const backed = w.buildings.filter((b) => (b.rt?.status ?? 0) & BuildingStatus.outputFull).length;
    const rising = w.buildings.some((b) => b.def === 'storehouse' && b.stage === 'construction');
    const portersOpen = w.buildings.some(
      (b) => b.def === 'storehouse' && b.stage === 'built' && b.rt && b.rt.workers.length < jobsOf(b),
    );
    const few = pop >= 20 && count(w, 'storehouse') < Math.max(2, 1 + Math.floor(pop / 20));
    if (!few && !(backed >= 3 && !rising && !portersOpen)) return;
    const o = { urgent: !rankAtLeast(w, 'village'), pressing: backed >= 3 };
    // Toward the lots no porter reaches, when there are some: at a spot there that fits, else
    // one a short path would give a road at its door.
    const far = towardFarLots(w);
    if (far && (this.want('storehouse', { ...o, only: far }) || this.pathedStore(o))) return;
    this.want('storehouse', o);
  }

  /**
   * A storehouse toward the far lots whose door needs a path first, as a player paints one and
   * then sets the storehouse down. Every spot by willow's far home lots was zoned or had no road at
   * its door, so its second storehouse went up north of town and those lots stood empty for a week
   * with timber in store. The spot keeps off zoned land, and so does the path (at most 12 tiles);
   * its door is in reach of a standing storehouse (whose porters bring the planks) and of two far lots.
   */
  private pathedStore(o: { urgent: boolean; pressing: boolean }): boolean {
    const p = this.p;
    const w = this.w;
    const far = farFrontages(w);
    const def = content.buildingById.get('storehouse')!;
    const want = this.wantOf('storehouse', o);
    if (far.length < 2 || !want || !p.allows(want)) return false;
    const reader = worldIndex(w).reader;
    const man = (a: number, x: number, z: number) => Math.abs((a % S) - x) + Math.abs(Math.floor(a / S) - z);
    const stores = w.buildings
      .filter((b) => b.def === 'storehouse' && b.stage === 'built')
      .map((b) => doorTile(b));
    const zoned = (x: number, z: number) => w.map.zone[z * S + x] !== 0 || w.map.lot[z * S + x] !== 0;
    const ex = Math.round(far.reduce((n, f) => n + (f % S), 0) / far.length);
    const ez = Math.round(far.reduce((n, f) => n + Math.floor(f / S), 0) / far.length);
    // Every spot within 20 tiles of the far lots' middle, the most far lots reached first (then the
    // nearest); paths are only sought for the best few.
    const spots: [x: number, z: number, rot: Rot4, reached: number, r: number, ok: boolean][] = [];
    for (let r = 1; r <= 20; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          for (let rot = 0 as Rot4; rot < 4; rot = (rot + 1) as Rot4) {
            const x = ex + dx;
            const z = ez + dz;
            const at = canPlaceBuilding(reader, def, x, z, rot);
            if (!at.ok && at.reason !== 'NEEDS_ROAD') continue;
            if (at.tiles.some(([tx, tz]) => zoned(tx, tz))) continue;
            const door = doorTile({ def: 'storehouse', x, z, rot } as Building, def);
            const fx = door % S;
            const fz = Math.floor(door / S);
            if (!stores.some((d) => man(d, fx, fz) <= 22)) continue;
            const reached = far.filter((f) => man(f, fx, fz) <= 22).length;
            if (reached >= 2) spots.push([x, z, rot, reached, r, at.ok]);
          }
        }
      }
    }
    spots.sort((a, b) => b[3] - a[3] || a[4] - b[4]);
    for (const [x, z, rot, , , ok] of spots.slice(0, 24)) {
      if (ok) return !!p.buildAt('storehouse for the far lots', 'storehouse', x, z, rot);
      const { front } = entranceTiles(def, x, z, rot);
      const path = pathToRoad(w, front[1] * S + front[0]);
      if (!path || path.length === 0 || path.length > 12 || path.some(([tx, tz]) => zoned(tx, tz))) continue;
      if (!p.do('path for the far storehouse', [{ t: 'road.paint', kind: 'path', tiles: path }]))
        return false;
      return !!p.buildAt('storehouse for the far lots', 'storehouse', x, z, rot);
    }
    return false;
  }

  /**
   * No spot for `def` within the porters' reach: a storehouse between the nearest storehouse and a
   * spot that fits, so the next turn finds `def` a place (one outpost under way at a time).
   */
  private outpost(def: string): void {
    const w = this.w;
    if (w.buildings.some((b) => b.def === 'storehouse' && b.stage === 'construction')) return;
    if (count(w, 'storehouse') >= 2 + Math.floor(w.residents.length / 20)) return;
    const reader = worldIndex(w).reader;
    const d = content.buildingById.get(def)!;
    const store = content.buildingById.get('storehouse')!;
    const town = rankAtLeast(w, 'town');
    // Building for a Town, the Ledger looks further round for the ground a storehouse stands on: birch's
    // stone lies across a bend of the river from every spot midway, and it bought stone for ninety days.
    const wide = townAhead(w) ? 12 : 6;
    const doors = w.buildings
      .filter((b) => b.def === 'storehouse' && b.stage === 'built')
      .map((b) => doorTile(b));
    const man = (a: number, b: number) =>
      Math.abs((a % S) - (b % S)) + Math.abs(Math.floor(a / S) - Math.floor(b / S));
    const fits = (x: number, z: number) => {
      for (let rot = 0; rot < 4; rot++) {
        const r = rot as 0 | 1 | 2 | 3;
        if (!canPlaceBuilding(reader, d, x, z, r).ok) continue;
        if (w.map.water[doorTile({ def, x, z, rot: r } as Building, d)]) continue;
        if (def === 'foresters-lodge' && matureTreesNear(w, x, z, 8) < LODGE_TREES) continue;
        // A Town goes out only for ground it can walk to: willow's nearest clay lies over the river, and
        // its Ledger aimed for it every morning and never built the brickworks its engine waits on.
        if (town && !townReachesDoor(w, { def, x, z, rot: r })) continue;
        return true;
      }
      return false;
    };
    for (const from of doors) {
      const fx = from % S;
      const fz = Math.floor(from / S);
      for (let r = 12; r <= 44; r++) {
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
            const x = fx + dx;
            const z = fz + dz;
            if (x < 2 || z < 2 || x > S - 4 || z > S - 4 || !fits(x, z)) continue;
            const mx = (fx + x) >> 1;
            const mz = (fz + z) >> 1;
            for (let k = 0; k <= wide; k++) {
              for (let oz = -k; oz <= k; oz++) {
                for (let ox = -k; ox <= k; ox++) {
                  if (Math.max(Math.abs(ox), Math.abs(oz)) !== k) continue;
                  const sx = mx + ox;
                  const sz = mz + oz;
                  if (!canPlaceBuilding(reader, store, sx, sz, 0).ok) continue;
                  const door = doorTile({ def: 'storehouse', x: sx, z: sz, rot: 0 } as Building, store);
                  if (man(door, from) > 22 || man(door, z * S + x) > 20) continue;
                  // A storehouse wants a road at its door: only where a path can reach one (birch's
                  // outpost stood out in the grass with no way to the road).
                  if (!pathToRoad(w, door)) continue;
                  this.p.buildAt(`storehouse toward the ${def}`, 'storehouse', sx, sz, 0, true);
                  return;
                }
              }
            }
          }
        }
      }
    }
    // Nowhere for a storehouse on the way: for a Town, the long walk beats buying every stone. Birch's
    // four sites waited on stone for sixty days with a quarry's ground fourteen tiles from its porters.
    if (!town && w.charter.charter !== 'town') return;
    let best: [far: number, x: number, z: number, rot: Rot4] | null = null;
    for (const from of doors) {
      const fx = from % S;
      const fz = Math.floor(from / S);
      for (let z = Math.max(2, fz - 30); z <= Math.min(S - 4, fz + 30); z++)
        for (let x = Math.max(2, fx - 30); x <= Math.min(S - 4, fx + 30); x++) {
          const far = Math.abs(x - fx) + Math.abs(z - fz);
          if (best && far >= best[0]) continue;
          for (let rot = 0 as Rot4; rot < 4; rot = (rot + 1) as Rot4) {
            if (!canPlaceBuilding(reader, d, x, z, rot).ok) continue;
            if (w.map.water[doorTile({ def, x, z, rot } as Building, d)]) continue;
            if (def === 'foresters-lodge' && matureTreesNear(w, x, z, 8) < LODGE_TREES) continue;
            if (!townReachesDoor(w, { def, x, z, rot })) continue;
            best = [far, x, z, rot];
            break;
          }
        }
    }
    if (best && this.p.coins() >= costOf(def).coins)
      this.p.buildAt(`a ${def} out past the storehouses`, def, best[1], best[2], best[3], true);
  }

  /**
   * A newcomer pair's Ledger. The first morning: the lane out to the first work, zoned for
   * Workshops and Farmland only, and the workplaces set down all at once (no homes yet). Homes are
   * zoned from NEWCOMER_ZONES_FROM, and the bars are answered only every NEWCOMER_LUMP_EVERY days,
   * in a lump: a person looks at the zones now and then, not every morning. The rest (lodges,
   * quarries, fisheries, stores, the Village's buildings) as the land advisor reads the town, but
   * with no labor sums and several sites at once (the planner's newcomer rules).
   */
  private newcomerVisit(v: Visit): void {
    const p = this.p;
    const w = this.w;
    const today = day(w);
    if (!p.street) {
      if (v.afternoon || w.settings.mode !== 'standard') return;
      this.lay('the first lane', ['crafts', 'farms']);
      for (const def of NEWCOMER_FIRST_WORK) this.want(def, { urgent: true, pressing: true });
      return;
    }
    const lump = today >= NEWCOMER_ZONES_FROM && (today - NEWCOMER_ZONES_FROM) % NEWCOMER_LUMP_EVERY === 0;
    if (lump && !v.afternoon) {
      if (rankAtLeast(w, 'village') && !this.villageStreet && this.streets < MAX_STREETS)
        this.lay('the village street');
      // The first lump zones Homes whether or not its bar is lit (the guide's second letter).
      if (today === NEWCOMER_ZONES_FROM) this.zoneHomes();
      this.cobble();
      this.block();
      this.answerBars();
      this.reachLots();
    }
    this.sites();
  }

  /** The newcomer's first Homes: along open frontage by a road, or a lane of their own. */
  private zoneHomes(): void {
    const tiles = frontageFor(this.w, 'homes-low');
    if (tiles && this.p.do('zone homes-low at last', [{ t: 'zone.paint', zone: 'homes-low', tiles }])) {
      this.painted.set('homes-low', day(this.w));
      if (tiles.length >= ENOUGH_FRONTAGE) return;
    }
    if (this.streets < MAX_STREETS) this.lay('a lane for homes', ['homes-low']);
  }

  visit(v: Visit): void {
    if (this.newcomer) {
      this.newcomerVisit(v);
      return;
    }
    const p = this.p;
    const w = this.w;
    // Founding day: the first street, laid and zoned with Homes, Workshops and Farmland (a street
    // refused, for want of coins or room, is tried each morning).
    if (!p.street) {
      if (!v.afternoon && w.settings.mode === 'standard') this.lay('the high street');
    } else if (!v.afternoon) {
      // A Village whose rank-up morning found no room for its street tries again.
      if (rankAtLeast(w, 'village') && !this.villageStreet && this.streets < MAX_STREETS)
        this.lay('the village street');
      if (this.farmsOutOfReach()) this.reachLots(true);
      this.cobble();
      this.block();
      this.answerBars();
    }
    this.reachLots();
    this.sites();
  }
}

export const land: AdvisorDef = {
  id: 'land',
  lane: 'ledger',
  // Where the street advisor was: after the Village's services (10), before the charter (30).
  slot: 20,
  plays: () => true,
  create: (p, opts) => new Land(p, opts),
};
