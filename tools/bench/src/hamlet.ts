// Economy scenarios: the standard valley's starting town with its first households, and a
// 40-resident hamlet for the per-tick budget (docs/spec/22-quality.md).
//
// Until C3A's residents system lands, a small stand-in plays its part: it hires, sends workers in
// at 08:00 and home at 17:00, feeds everyone at 07:00 and shops in the evening, teleporting like
// the C3.0 movement stub. Once C3A drives residents (it also books breakfast), set STAND_IN to
// false and the scenarios run on the real thing.
import type { BuildingDef } from '@qoti/content';
import { content } from '@qoti/content';
import {
  applyTurn,
  canPlaceBuilding,
  createTickCtx,
  createValley,
  defaultSettings,
  doorTile,
  findById,
  insertBuilding,
  isStandard,
  jobsOf,
  MAP_SIZE,
  NEED_IDS,
  nearestOutletWithFood,
  PANTRY_CAPACITY,
  pathFor,
  START_HOUR,
  takeFromOutlet,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  TILE_FP,
  TREE_MATURE,
  townReachesDoor,
  treeStage,
  type Building,
  type Command,
  type EntityId,
  type Household,
  type Resident,
  type Rot4,
  type SimCtx,
  type SimEvent,
  type Turn,
  type ValleySettings,
  type WorldState,
  worldIndex,
} from '@qoti/sim';
import { townAhead } from './town';

/** Flip to false once C3A's residents system is merged: the two must not both drive residents. */
export const STAND_IN = false;

const FOODS = content.goods.flatMap((g, i) => (g.family === 'food' ? [i] : []));

export interface StandInStats {
  meals: number;
  /** Residents who found nothing in the pantry at breakfast. */
  hungry: number;
  /** Units carried home from outlets. */
  shopped: number;
}

export interface Hamlet {
  world: WorldState;
  ctx: SimCtx;
  stats: StandInStats;
  standIn: boolean;
  /** When set, every non-empty turn `command` sends is appended (a golden script's turns). */
  record?: Turn[];
  /** Whose hand sends what a seat would: with one of the two away, or never there, it is the other's. */
  handOf?: (seat: 0 | 1) => 0 | 1;
  /** Hears everything the town says, a turn at a time (`pair/`): the list is emptied after. */
  heard?: (events: readonly SimEvent[]) => void;
  /** What the two at the table would not have done just now (`pair/`): a turn with any of it in it is not sent. */
  holds?: ((cmd: Command) => boolean) | undefined;
}

// ------------------------------------------------------------------------------------------------
// The stand-in for C3A

/** Job preference: builders, two porters per storehouse, food, then the rest. */
function jobRank(b: Building, filled: number): number {
  switch (b.def) {
    case 'town-hall':
    case 'builders-yard':
      return 0;
    case 'storehouse':
      return filled < 2 ? 1 : 7;
    case 'fishery':
    case 'farmstead':
      return 2;
    case 'windmill':
    case 'workshop':
      return 3;
    case 'market-stall':
      return 4;
    case 'foresters-lodge':
    case 'quarry':
      return 5;
    default:
      return 6;
  }
}

function rankOf(world: WorldState, r: Resident): number {
  const b = r.jobId ? findById(world.buildings, r.jobId) : undefined;
  return b ? jobRank(b, b.rt!.workers.indexOf(r.id)) : Infinity;
}

/** Fills the best vacancy for each resident of working age; spare porters move to better jobs. */
function hire(world: WorldState): void {
  for (const r of world.residents) {
    if (r.stage !== 'adult' && r.stage !== 'young') continue;
    if (r.activity.kind === 'task') continue;
    const current = rankOf(world, r);
    let best: Building | null = null;
    let bestRank = current;
    for (const b of world.buildings) {
      const count = jobsOf(b);
      if (b.stage !== 'built' || !b.rt || b.rt.workers.length >= count || b.id === r.jobId) continue;
      const rank = jobRank(b, b.rt.workers.length);
      if (rank < bestRank && (current === Infinity || current === 7)) {
        bestRank = rank;
        best = b;
      }
    }
    if (!best) continue;
    const old = r.jobId ? findById(world.buildings, r.jobId) : undefined;
    if (old?.rt) old.rt.workers = old.rt.workers.filter((id) => id !== r.id);
    r.jobId = best.id;
    best.rt!.workers.push(r.id);
    best.rt!.workers.sort((a, b) => a - b);
  }
}

function homeOf(world: WorldState, r: Resident): Building | undefined {
  const h = findById(world.households, r.householdId);
  return h ? findById(world.buildings, h.homeId) : undefined;
}

/** Workers in at work hours, everyone else at home; residents on a Ledger task are left alone. */
function presence(world: WorldState, workTime: boolean): void {
  for (const r of world.residents) {
    if (r.activity.kind === 'task') continue;
    const work = r.jobId ? findById(world.buildings, r.jobId) : undefined;
    const at = workTime && work && work.stage === 'built' ? work : homeOf(world, r);
    if (!at || r.inside === at.id) continue;
    r.inside = at.id;
    r.tile = doorTile(at);
    r.move = null;
    r.activity = at === work ? { kind: 'work', at: at.id } : { kind: 'home' };
  }
  for (const b of world.buildings) {
    if (!b.rt) continue;
    let n = 0;
    for (const id of b.rt.workers) if (findById(world.residents, id)?.inside === b.id) n++;
    b.rt.present = n;
  }
}

function eat(world: WorldState, stats: StandInStats): void {
  const e = world.economy;
  for (const h of world.households) {
    for (const _ of h.members) {
      let pick = -1;
      for (const g of FOODS) {
        if (!h.pantry[g]) continue;
        // Variety: the food eaten longest ago, then the one there is most of.
        const age = h.recentFoods.lastIndexOf(g);
        const best = pick < 0 ? Infinity : h.recentFoods.lastIndexOf(pick);
        if (pick < 0 || age < best || (age === best && h.pantry[g]! > h.pantry[pick]!)) pick = g;
      }
      if (pick < 0) {
        stats.hungry++;
        continue;
      }
      h.pantry[pick]! -= 1;
      h.recentFoods.push(pick);
      if (h.recentFoods.length > 9) h.recentFoods.shift();
      e.today.consumed[pick]! += 1;
      e.season.consumed[pick]! += 1;
      stats.meals++;
    }
  }
}

function pantryFood(h: Household): number {
  let n = 0;
  for (const g of FOODS) n += h.pantry[g]!;
  return n;
}

/** Households under two days of food walk to the nearest outlet, 4 units a trip, until full. */
function shop(world: WorldState, stats: StandInStats): void {
  for (const h of world.households) {
    const home = findById(world.buildings, h.homeId);
    if (!home || pantryFood(h) >= 2 * h.members.length) continue;
    for (let trip = 0; trip < 4 && pantryFood(h) < PANTRY_CAPACITY; trip++) {
      const outlet = nearestOutletWithFood(world, doorTile(home));
      if (!outlet) break;
      let carried = 0;
      for (const g of [...FOODS].sort((a, b) => h.pantry[a]! - h.pantry[b]! || a - b)) {
        const want = Math.min(4 - carried, PANTRY_CAPACITY - pantryFood(h));
        if (want <= 0) break;
        const got = takeFromOutlet(world, outlet, g, Math.min(want, 2));
        h.pantry[g]! += got;
        carried += got;
      }
      stats.shopped += carried;
      if (carried === 0) break;
    }
  }
}

/** One tick of the stand-in; call after every tick. */
export function standInTick(world: WorldState, stats: StandInStats): void {
  const tod = (world.tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY;
  const hour = Math.floor(tod / TICKS_PER_HOUR);
  if (tod % TICKS_PER_HOUR === 30) hire(world);
  if (tod === 7 * TICKS_PER_HOUR) eat(world, stats);
  if (tod % 10 === 0) presence(world, hour >= 8 && hour < 17);
  if (tod === 17 * TICKS_PER_HOUR + 100) shop(world, stats);
}

// ------------------------------------------------------------------------------------------------
// Building the scenarios

function addHousehold(world: WorldState, home: Building, family: string, species: string): void {
  const sp = content.speciesById.get(species)!;
  const traits = content.traits.map((t) => t.id);
  const h: Household = {
    id: world.nextId++,
    family,
    members: [],
    homeId: home.id,
    pantry: new Array<number>(content.goods.length).fill(0),
    recentFoods: [],
    savings: 0,
    tier: 'settler',
    arrivedDay: 0,
    lowMoodDays: 0,
  };
  h.pantry[content.goodIndex.get('bread')!] = 2;
  h.pantry[content.goodIndex.get('vegetables')!] = 2;
  world.households.push(h);
  const stages: Resident['stage'][] = ['adult', 'adult', 'young', 'child'];
  stages.forEach((stage, k) => {
    const r: Resident = {
      id: world.nextId++,
      given: sp.givenNames[(h.id + k) % sp.givenNames.length]!,
      family,
      species,
      stage,
      bornDay: stage === 'child' ? -30 : stage === 'young' ? -120 : -300,
      traits: [traits[(h.id + k) % traits.length]!, traits[(h.id + k + 5) % traits.length]!],
      householdId: h.id,
      jobId: 0,
      tier: 'settler',
      mood: 65,
      needs: NEED_IDS.map(() => 70),
      modifiers: [],
      bond: 1,
      friends: [],
      activity: { kind: 'home' },
      move: null,
      tile: doorTile(home),
      inside: home.id,
      carry: null,
      wishId: 0,
      history: [],
      flags: 0,
      look: (world.nextId * 2654435761) >>> 0,
    };
    world.residents.push(r);
    h.members.push(r.id);
  });
}

function center(world: WorldState): [number, number] {
  const th = world.buildings.find((b) => b.def === 'town-hall');
  if (th) return [th.x + 2, th.z + 2];
  const [x0, z0, x1, z1] = world.meta.startArea;
  return [(x0 + x1) >> 1, (z0 + z1) >> 1];
}

function crowded(world: WorldState, x0: number, z0: number, w: number, d: number): boolean {
  for (let z = z0 - 1; z <= z0 + d; z++) {
    for (let x = x0 - 1; x <= x0 + w; x++) {
      if (x < 0 || z < 0 || x >= MAP_SIZE || z >= MAP_SIZE) continue;
      if (world.map.occupant[z * MAP_SIZE + x]) return true;
      // Hand-placed buildings leave zoned land to grow.
      if (world.map.zone[z * MAP_SIZE + x]) return true;
    }
  }
  return false;
}

export function matureTreesNear(world: WorldState, x: number, z: number, r: number): number {
  let n = 0;
  for (let tz = z - r; tz <= z + r; tz++) {
    for (let tx = x - r; tx <= x + r; tx++) {
      if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) continue;
      const v = world.map.tree[tz * MAP_SIZE + tx]!;
      if (v && treeStage(v) >= TREE_MATURE) n++;
    }
  }
  return n;
}

/** Mature trees a Forester's Lodge wants within 8 tiles (its site rule; R1B checks it in the sim). */
export const LODGE_TREES = 12;

/**
 * The new site rules R1.0 declared and the sim does not check yet (R1B does): woods, open
 * ground, the river's edge and a road at the door. The valley road is left to the sim.
 */
function r1Site(
  world: WorldState,
  def: BuildingDef,
  tiles: readonly (readonly [number, number])[],
  x: number,
  z: number,
  w: number,
  d: number,
  noRoad: boolean,
): boolean {
  const wet = (tx: number, tz: number) =>
    tx >= 0 && tz >= 0 && tx < MAP_SIZE && tz < MAP_SIZE && world.map.water[tz * MAP_SIZE + tx]! > 0;
  for (const rule of def.placement ?? []) {
    if (rule.kind === 'woods' && matureTreesNear(world, x, z, rule.within) < rule.trees) return false;
    if (rule.kind === 'openGround' && !openAround(world, x, z, w, d, rule.clear)) return false;
    if (rule.kind === 'road' && noRoad) return false;
    if (
      rule.kind === 'river' &&
      !tiles.some(([tx, tz]) => wet(tx + 1, tz) || wet(tx - 1, tz) || wet(tx, tz + 1) || wet(tx, tz - 1))
    )
      return false;
  }
  return true;
}

/** No building within `r` tiles of the footprint (the windmill's open ground, its site rule). */
function openAround(world: WorldState, x0: number, z0: number, w: number, d: number, r: number): boolean {
  for (let z = z0 - r; z < z0 + d + r; z++) {
    for (let x = x0 - r; x < x0 + w + r; x++) {
      if (x < 0 || z < 0 || x >= MAP_SIZE || z >= MAP_SIZE) continue;
      if (world.map.occupant[z * MAP_SIZE + x]) return false;
    }
  }
  return true;
}

/** Rings past the nearest spot a pair playing for a Town looks through for one beside a road. */
const HANDY_RINGS = 4;
/** What a road within `PATH_FREE` steps of the door adds to a spot's score (over any without). */
const HANDY = 2;
/** Steps from door to road that need no path of their own (`Planner.connect`). */
const PATH_FREE = 2;

/** A road tile within `PATH_FREE` steps of a door. */
function roadNear(world: WorldState, door: number): boolean {
  const x = door % MAP_SIZE;
  const z = Math.floor(door / MAP_SIZE);
  for (let dz = -PATH_FREE; dz <= PATH_FREE; dz++)
    for (let dx = -PATH_FREE; dx <= PATH_FREE; dx++) {
      if (Math.abs(dx) + Math.abs(dz) > PATH_FREE) continue;
      const tx = x + dx;
      const tz = z + dz;
      if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) continue;
      if (world.map.road[tz * MAP_SIZE + tx]) return true;
    }
  return false;
}

/**
 * The nearest valid spot to the town center for a building, with a tile of space around it and,
 * for a Forester's Lodge, 12+ mature trees within 8 tiles (the woodcutter's 40-tree search
 * before); a windmill keeps 2 tiles of open ground round it. Null when nothing fits within `radius`.
 * The R1 site rules the sim does not check yet (woods, open ground) are checked here (R1B checks
 * them in the sim).
 *
 * A pair playing for a Town looks a little further out (`HANDY_RINGS`) for a spot with a road within a
 * step or two of its door before it takes the nearest: a Town raises a dozen works more, and a path of
 * its own for each is a second decision every time.
 */
export function findSpot(
  world: WorldState,
  defId: string,
  radius = 40,
  /** Only spots this accepts (footprint min corner and turned size). */
  only?: (x: number, z: number, w: number, d: number) => boolean,
): [number, number, Rot4] | null {
  const def = content.buildingById.get(defId)!;
  const [cx, cz] = center(world);
  const reader = worldIndex(world).reader;
  const handyRings = townAhead(world) ? HANDY_RINGS : 0;
  let nearest: [number, number, Rot4] | null = null;
  let shut: ReadonlySet<number> | undefined;
  let last = radius;
  for (let r = 3; r <= last; r++) {
    let best: [number, number, Rot4] | null = null;
    let bestScore = -Infinity;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        for (let rot = 0 as Rot4; rot < 4; rot = (rot + 1) as Rot4) {
          const x = cx + dx;
          const z = cz + dz;
          const p = canPlaceBuilding(reader, def, x, z, rot);
          if (!p.ok) continue;
          const [w, d] = rot % 2 === 0 ? def.size : [def.size[1], def.size[0]];
          if (crowded(world, x, z, w, d)) continue;
          if (only && !only(x, z, w, d)) continue;
          if (!nearStorehouse(world, def, x, z, rot)) continue;
          // Never a door that opens onto the water (porters cannot walk into the river).
          const door = doorTile({ def: defId, x, z, rot } as Building, def);
          if (world.map.water[door]) continue;
          // build.place refuses a site nobody can walk to (CUT_OFF), so never offer one: hazel's
          // well went to one such spot on six days running.
          if (isStandard(world) && !townReachesDoor(world, { def: defId, x, z, rot })) continue;
          if (!clearOfKind(world, defId, x, z)) continue;
          let score = p.warnings.includes('NO_ROAD') ? 0 : 1;
          if (!r1Site(world, def, p.tiles, x, z, w, d, p.warnings.includes('NO_ROAD'))) score = -1;
          else if (handyRings > 0 && roadNear(world, door)) score += HANDY;
          // Nor a door whose every way in is shut by decor. CUT_OFF ignores decor, so the
          // beekeeper's second apiary went down with its door in the cherry trees the story had set
          // round Juniper's home, and stood at 0 of 600 work with two builders free (the audit's
          // builders-idle on hazel).
          if (
            score > bestScore &&
            isStandard(world) &&
            doorShut(world, defId, x, z, rot, (shut ??= shutTiles(world)))
          )
            continue;
          if (score > bestScore) {
            bestScore = score;
            best = [x, z, rot];
          }
        }
      }
    }
    if (best && (bestScore >= HANDY || (bestScore >= 0 && handyRings === 0))) return best;
    if (best && bestScore >= 0 && !nearest) {
      nearest = best;
      last = Math.min(radius, r + handyRings);
    }
  }
  return nearest;
}

/** Tiles a piece of decor that blocks walking stands on, as the walk grid has them. */
export function shutTiles(world: WorldState): Set<number> {
  const out = new Set<number>();
  for (const e of world.decor) {
    if (!content.decorById.get(e.def)?.blocksWalking) continue;
    out.add(Math.floor(e.fz / TILE_FP) * MAP_SIZE + Math.floor(e.fx / TILE_FP));
  }
  return out;
}

/**
 * True when decor shuts every way onto the door of a building set down here: each tile a
 * walker could step onto the door from (beside it, not under the building, dry or bridged, free, no
 * more than a level off) holds decor that blocks walking. The sim's CUT_OFF check (townReachesDoor)
 * ignores decor. A door with no such tile at all is no decor matter, and is left to that check.
 */
export function doorShut(
  world: WorldState,
  defId: string,
  x: number,
  z: number,
  rot: Rot4,
  shut: ReadonlySet<number> = shutTiles(world),
): boolean {
  const d = content.buildingById.get(defId);
  if (!d || shut.size === 0) return false;
  const door = doorTile({ def: defId, x, z, rot } as Building, d);
  const [fw, fd] = rot % 2 === 0 ? d.size : [d.size[1], d.size[0]];
  const m = world.map;
  const dx = door % MAP_SIZE;
  let ways = 0;
  for (const n of [door + 1, door - 1, door + MAP_SIZE, door - MAP_SIZE]) {
    if (n < 0 || n >= MAP_SIZE * MAP_SIZE) continue;
    const tx = n % MAP_SIZE;
    const tz = Math.floor(n / MAP_SIZE);
    if (Math.abs(tx - dx) > 1) continue;
    if (tx >= x && tx < x + fw && tz >= z && tz < z + fd) continue;
    if (m.occupant[n] || (m.water[n] && !m.road[n])) continue;
    const dh = m.height[n]! - m.height[door]!;
    if (dh >= 2 || dh <= -2) continue;
    if (!shut.has(n)) return false;
    ways++;
  }
  return ways > 0;
}

/**
 * Whether builders can walk from the town hall to the door of a building set down here. The
 * sim's own CUT_OFF check (townReachesDoor) ignores decor, so a bed set beside a flower bed the
 * Hearth had put on its door tile passed it and then stood cut off, every material in, for days
 * (the audit's site-stalled on oak, newcomer, and willow's garden bed). The real walk grid knows.
 * True when the town has no hall to walk from. (moved here from the Planner, unchanged.)
 */
export function doorWalkable(world: WorldState, defId: string, x: number, z: number, rot: Rot4): boolean {
  const d = content.buildingById.get(defId);
  const hall = world.buildings.find((b) => b.def === 'town-hall' && b.stage === 'built');
  if (!d || !hall) return true;
  const door = doorTile({ def: defId, x, z, rot } as Building, d);
  const [fw, fd] = rot % 2 === 0 ? d.size : [d.size[1], d.size[0]];
  const inside = (t: number): boolean => {
    const tx = t % MAP_SIZE;
    const tz = Math.floor(t / MAP_SIZE);
    return tx >= x && tx < x + fw && tz >= z && tz < z + fd;
  };
  const m = world.map;
  const shut = shutTiles(world);
  const from = doorTile(hall);
  // The step onto the door may come from any side but the building itself, which does not yet
  // stand (its own tiles are no way in once it does); the walker may then step onto the door. A tile
  // a walker can stand on is free, dry (or bridged) and with no piece of decor that blocks walking.
  for (const n of [door + 1, door - 1, door + MAP_SIZE, door - MAP_SIZE]) {
    if (n < 0 || n >= MAP_SIZE * MAP_SIZE || inside(n)) continue;
    if (m.occupant[n] || (m.water[n] && !m.road[n]) || shut.has(n)) continue;
    const path = pathFor(world, from, n, 'walk');
    if (path !== null && !path.some(inside)) return true;
  }
  return false;
}

/** A service's reach (its widest coverage but porters'), as the health watch's service-clustered check reads it. */
function serviceReach(defId: string): number {
  let r = 0;
  for (const c of content.buildingById.get(defId)?.coverage ?? [])
    if (c.kind !== 'logistics' && c.radius > r) r = c.radius;
  return r;
}

/**
 * A service (a well, a stall, a school, a tavern) never goes within half its reach of another
 * of its kind placed by hand, the sim's `service-clustered` rule, measured as it measures (corner to
 * corner). The hamlet advisor's second well went wherever one first fit from the town's middle, four
 * tiles from the first; every spot the autoplayer picks now keeps the rule, whichever advisor asks.
 */
export function clearOfKind(world: WorldState, defId: string, x: number, z: number): boolean {
  const half = serviceReach(defId) / 2;
  if (half <= 0) return true;
  for (const o of world.buildings) {
    if (o.def !== defId || o.lot) continue;
    if ((o.x - x) * (o.x - x) + (o.z - z) * (o.z - z) < half * half) return false;
  }
  return true;
}

/** Keeps new buildings within porter range (22 of 24 tiles) of a storehouse door. */
function nearStorehouse(world: WorldState, def: BuildingDef, x: number, z: number, rot: Rot4): boolean {
  const houses = world.buildings.filter((b) => b.def === 'storehouse');
  if (houses.length === 0) return true;
  const door = doorTile({ x, z, rot, def: def.id } as Building, def);
  return houses.some((h) => {
    const d = doorTile(h);
    return (
      Math.abs((d % MAP_SIZE) - (door % MAP_SIZE)) +
        Math.abs(Math.floor(d / MAP_SIZE) - Math.floor(door / MAP_SIZE)) <=
      22
    );
  });
}

/** Applies commands as one turn (seat 0) and returns whether each was accepted. */
export function command(h: Hamlet, cmds: Command[], seat: 0 | 1 = 0): boolean[] {
  if (h.holds && cmds.some(h.holds)) return cmds.map(() => false);
  const before = h.ctx.events.length;
  const by = h.handOf?.(seat) ?? seat;
  const turn: Turn = {
    t: h.world.lastTurn + 1,
    cmds: cmds.map((cmd, i) => ({ seat: by, seq: i + 1, cmd })),
  };
  if (cmds.length > 0) h.record?.push(turn);
  applyTurn(h.world, turn, h.ctx);
  const rejected = new Set<number>();
  for (const e of h.ctx.events.slice(before)) if (e.e === 'command.rejected') rejected.add(e.seq);
  h.heard?.(h.ctx.events);
  h.ctx.events.length = 0;
  return cmds.map((_, i) => !rejected.has(i + 1));
}

/** Places a building as a construction site, as a player would. Returns its id or 0. */
export function build(h: Hamlet, defId: string): EntityId {
  const spot = findSpot(h.world, defId);
  if (!spot) return 0;
  const [ok] = command(h, [{ t: 'build.place', def: defId, x: spot[0], z: spot[1], rot: spot[2] }]);
  return ok ? h.world.buildings[h.world.buildings.length - 1]!.id : 0;
}

function newHamlet(
  seed: string,
  economy: ValleySettings['economy'],
  standIn: boolean,
  lean?: ValleySettings['lean'],
): Hamlet {
  const world = createValley(seed, {
    ...defaultSettings(),
    mode: 'standard',
    economy,
    ...(lean && { lean }),
  });
  world.time.connected = [0];
  world.time.desired = [1, 1, 1, 1];
  return { world, ctx: createTickCtx(world), stats: { meals: 0, hungry: 0, shopped: 0 }, standIn };
}

/** The standard starting town with its two households (8 residents) at home. */
export function startingTown(
  seed: string,
  opts: {
    standIn?: boolean;
    economy?: ValleySettings['economy'];
    /** Record every turn, and build the world only from `createValley` plus recorded turns. */
    record?: Turn[];
    threat?: ValleySettings['threat'];
    /** The valley's lean. */
    lean?: ValleySettings['lean'];
  } = {},
) {
  if (opts.record) {
    const settings: ValleySettings = {
      ...defaultSettings(),
      mode: 'standard',
      economy: opts.economy ?? 'standard',
      threat: opts.threat ?? 'peaceful',
      ...(opts.lean && { lean: opts.lean }),
    };
    const world = createValley(seed, settings);
    const h: Hamlet = {
      world,
      ctx: createTickCtx(world),
      stats: { meals: 0, hungry: 0, shopped: 0 },
      standIn: false,
      record: opts.record,
    };
    command(h, [{ t: 'sys.seatJoined', seat: 0 }]);
    return h;
  }
  const h = newHamlet(seed, opts.economy ?? 'standard', opts.standIn ?? STAND_IN, opts.lean);
  if (h.standIn) {
    const cottages = h.world.buildings.filter((b) => b.def === 'cottage');
    addHousehold(h.world, cottages[0]!, content.familyNames[0]!, 'rabbit');
    addHousehold(h.world, cottages[1]!, content.familyNames[1]!, 'otter');
  }
  // Otherwise the founders walk in through the valley gate at 08:00.
  return h;
}

/** A saved valley to play on: both seats' clocks running, as `startingTown` leaves a new one. */
export function resumedTown(world: WorldState): Hamlet {
  world.time.connected = [0];
  world.time.desired = [1, 1, 1, 1];
  return {
    world,
    ctx: createTickCtx(world),
    stats: { meals: 0, hungry: 0, shopped: 0 },
    standIn: false,
  };
}

/** Runs ticks at speed 1, the stand-in after each. Returns the ms spent inside the sim. */
export function runTicks(h: Hamlet, n: number, each?: (h: Hamlet) => void): number {
  let ms = 0;
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    applyTurn(h.world, { t: h.world.lastTurn + 1, cmds: [] }, h.ctx);
    ms += performance.now() - t0;
    h.heard?.(h.ctx.events);
    h.ctx.events.length = 0;
    h.ctx.dirty.clear();
    if (h.standIn) standInTick(h.world, h.stats);
    each?.(h);
  }
  return ms;
}

/** What a player adds to the standard start on day 1 for food, timber and a stall (no plot or woodcutter). */
export const FIRST_DAY_BUILDS: readonly string[] = ['fishery', 'market-stall', 'foresters-lodge'];

/**
 * The workplaces of the 40-resident hamlet: the Hamlet's specialized buildings, and
 * businesses as [def, trade] (built here directly, as growth would on a lot).
 */
export const HAMLET_WORKPLACES: readonly (readonly [def: string, trade?: string])[] = [
  ['builders-yard'],
  ['storehouse'],
  ['market-stall'],
  ['market-stall'],
  ['well'],
  ['fishery'],
  ['farmstead', 'market-garden'],
  ['farmstead', 'market-garden'],
  ['farmstead', 'grain-farm'],
  ['windmill'],
  ['workshop', 'baker'],
  ['foresters-lodge'],
  ['quarry'],
  ['granary'],
];

/**
 * A 40-resident hamlet: the starting town grown to ten cottages, its specialized buildings and a
 * few businesses (food, bread, timber, stone), with two sites under construction, all built
 * directly into state.
 */
export function fortyResidentHamlet(seed: string): Hamlet {
  const h = newHamlet(seed, 'standard', STAND_IN);
  const w = h.world;
  const put = (defId: string, trade?: string): Building | null => {
    const spot = findSpot(w, defId);
    if (!spot) return null;
    const def = content.buildingById.get(defId)!;
    return insertBuilding(w, null, def, spot[0], spot[1], spot[2], 0, { site: false, trade });
  };
  for (let i = 0; i < 8; i++) put('cottage');
  for (const [id, trade] of HAMLET_WORKPLACES) put(id, trade);
  const homes = w.buildings.filter((b) => b.def === 'cottage');
  homes.forEach((home, i) =>
    addHousehold(
      w,
      home,
      content.familyNames[i % content.familyNames.length]!,
      content.species[i % content.species.length]!.id,
    ),
  );
  // The grain farm's fields are the sim's to lay (a farmstead is not a hand-painted farm; R1B).
  const store = w.buildings.find((b) => b.def === 'storehouse')!;
  for (const [good, qty] of [
    ['timber', 60],
    ['stone', 30],
    ['grain', 20],
  ] as const) {
    store.rt!.store[content.goodIndex.get(good)!]! += qty;
  }
  build(h, 'cottage');
  build(h, 'cottage');
  return h;
}
