// What a riddle's errand is done to, and what it does (docs/spec/23-two-at-the-table.md, 4). Each deed has
// a site, found when the riddle is picked and looked for again each night, since the town may have moved
// it: where they go, by which stops, and what stands there. Doing it changes the state for real: the
// candle leaves the store, the coin goes into the till, the loaf lands on another house's shelf.
import { content, POSY_WORDS, type RiddleDef } from '@qoti/content';
import { MAP_SIZE, PENNIES_PER_COIN, TILE_FP } from '../../constants';
import type { Building, Decor, EntityId, Resident, Riddle, TickCtx, WorldState } from '../../contracts';
import { Terrain } from '../../map/layers';
import { findById } from '../../state/entities';
import { shownName } from '../../state/evenings';
import { emitMoney } from '../economy/emit';
import { pay } from '../economy/money';
import { isMarket, isStorehouse } from '../logistics/stores';
import { doorTile } from '../movement/api';
import { walkGrid } from '../movement/grid';
import { streetDistance } from '../places/streets';
import { manhattan, wellsOf } from '../residents/places';
import { townHallOf } from '../supplies/crate';
import { emptyHomes, type Folk, isEmpty, type Soul } from './people';

const S = MAP_SIZE;

export interface Site {
  /** Where it is done (a tile), and what it is done to (a building or a piece, 0 for bare ground). */
  tile: number;
  thing: EntityId;
  /** The stops of the walk before the way home, [tile, ticks they stay], and the one it is done at. */
  stops: [tile: number, stay: number][];
  at: number;
  /** What it is called in a clue, there and from outside it, and the words that come with it. */
  spot: string;
  step: string;
  words: [name: string, value: string][];
  /** Where that is, as folk would say it: "on Mill Lane", "by the well". */
  where: string;
}

// --- Finding it -------------------------------------------------------------------------------------

/** A tile to stand on at `tile`: itself, or the nearest one beside it that can be walked. */
export function standingAt(state: WorldState, tile: number): number {
  const { cost } = walkGrid(state);
  if (cost[tile]! > 0) return tile;
  const x = tile % S;
  const z = (tile - x) / S;
  for (const [dx, dz] of [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
  ] as const) {
    const nx = x + dx;
    const nz = z + dz;
    if (nx < 0 || nz < 0 || nx >= S || nz >= S) continue;
    if (cost[nz * S + nx]! > 0) return nz * S + nx;
  }
  return -1;
}

/** The tile a piece stands on. */
export const pieceAt = (d: Pick<Decor, 'fx' | 'fz'>): number =>
  Math.floor(d.fz / TILE_FP) * S + Math.floor(d.fx / TILE_FP);

const FLOWERS = new Map(POSY_WORDS);

/** Flowers by somebody's door, close enough to go and pick in the dark: the nearest piece, by id when level. */
export function flowersNear(state: WorldState, door: number, reach: number): Decor | null {
  let best: Decor | null = null;
  let least = reach + 1;
  for (const d of state.decor) {
    if (!FLOWERS.has(d.def)) continue;
    const steps = manhattan(pieceAt(d), door);
    if (steps < least) {
      least = steps;
      best = d;
    }
  }
  return best;
}

export const FLOWER_REACH = 14;

/** Where a tile is: the street it is on (or by), else what it is by. */
export function whereabouts(state: WorldState, tile: number, how: 'on' | 'by'): string {
  const x = tile % S;
  const z = Math.floor(tile / S);
  let best: string | null = null;
  let least = 5;
  for (const street of state.streets) {
    const d = streetDistance(state, street, x, z);
    if (d < least) {
      least = d;
      best = shownName(street);
    }
  }
  if (best) return `${how} ${best}`;
  let near: { d: number; name: string } | null = null;
  for (const b of state.buildings) {
    if (b.stage !== 'built') continue;
    const d = Math.abs(b.x - x) + Math.abs(b.z - z);
    if (!near || d < near.d)
      near = { d, name: content.buildingById.get(b.def)?.name.toLowerCase() ?? 'house' };
  }
  return near ? `by the ${near.name}` : 'at the edge of town';
}

/** The name of a building as folk say it: its custom name, or what it is ("the well"). */
export function sayBuilding(b: Building): string {
  const def = content.buildingById.get(b.def);
  return `the ${def?.name.toLowerCase() ?? 'place'}`;
}

/** A town good in a building's stores, by good index. */
export function heldIn(b: Building, good: number): number {
  return (b.rt?.store[good] ?? 0) + (b.rt?.output[good] ?? 0);
}

function nearest(list: readonly Building[], from: number, near: (b: Building) => number): Building | null {
  let best: Building | null = null;
  let least = Infinity;
  for (const b of list) {
    const n = near(b);
    if (n < least) {
      least = n;
      best = b;
    }
  }
  return best && least <= from ? best : null;
}

const CANDLES = content.goodIndex.get('candles') ?? -1;
const BREAD = content.goodIndex.get('bread') ?? -1;

/** What is done in the hall is found out about at its door. */
const HALL_DOOR = 'the hall door';

/** Where a deed would be done by somebody, and for whom, or null when the town has nothing for it. */
export function siteFor(
  state: WorldState,
  folk: Folk,
  def: RiddleDef,
  s: Pick<Soul, 'door' | 'home'>,
  other: Resident | null,
  reach: number,
): Site | null {
  const site = findSite(state, folk, def, s, other, reach);
  return (
    site && {
      ...site,
      step: site.step ?? site.spot,
      where: whereabouts(state, site.tile, def.deed === 'dance' ? 'by' : 'on'),
    }
  );
}

function findSite(
  state: WorldState,
  folk: Folk,
  def: RiddleDef,
  s: Pick<Soul, 'door' | 'home'>,
  other: Resident | null,
  reach: number,
): (Omit<Site, 'where' | 'step'> & { step?: string }) | null {
  const built = state.buildings.filter((b) => b.stage === 'built' && b.rt);
  const byDoor = (b: Building): number => manhattan(doorTile(b), s.door);
  switch (def.deed) {
    case 'posy': {
      const beside = other ? (folk.doorOf.get(other.id) ?? s.door) : s.door;
      const well = nearest(
        wellsOf(state).filter((b) => b.stage === 'built' && byDoor(b) <= reach),
        reach * 2,
        (b) => manhattan(doorTile(b), beside),
      );
      if (!well) return null;
      const tile = doorTile(well);
      const patch = flowersNear(state, s.door, FLOWER_REACH);
      return {
        tile,
        thing: well.id,
        ...stopsFor(state, def, s.door, tile, -1),
        spot: sayBuilding(well),
        words: patch ? [['flower', patch.def]] : [],
      };
    }
    case 'candle': {
      // The storehouse for choice; a market, a candle maker's shelf or the hall's own crate will do.
      const holding = built.filter((b) => heldIn(b, CANDLES) >= 2 && byDoor(b) <= reach);
      const store =
        nearest(
          holding.filter((b) => isStorehouse(content.buildingById.get(b.def))),
          reach,
          byDoor,
        ) ?? nearest(holding, reach, byDoor);
      if (!store) return null;
      const tile = doorTile(store);
      return {
        tile,
        thing: store.id,
        ...stopsFor(state, def, s.door, tile, -1),
        spot: sayBuilding(store),
        words: [],
      };
    }
    case 'loaf': {
      if (!other) return null;
      // The baker's own shelf for choice, then wherever there is bread to spare.
      const holding = built.filter((b) => heldIn(b, BREAD) >= 2 && byDoor(b) <= reach);
      const from =
        nearest(
          holding.filter((b) => b.trade === 'baker'),
          reach,
          byDoor,
        ) ?? nearest(holding, reach, byDoor);
      const to = folk.doorOf.get(other.id) ?? -1;
      if (!from || to < 0) return null;
      const tile = doorTile(from);
      return {
        tile,
        thing: from.id,
        ...stopsFor(state, def, s.door, tile, to),
        spot: sayBuilding(from),
        words: [],
      };
    }
    case 'bell': {
      const hall = townHallOf(state);
      if (!hall || byDoor(hall) > reach) return null;
      const tile = doorTile(hall);
      return {
        tile,
        thing: hall.id,
        ...stopsFor(state, def, s.door, tile, -1),
        spot: 'the bell',
        step: HALL_DOOR,
        words: [],
      };
    }
    case 'dance': {
      const tile = dancingGround(state, s.door);
      if (tile < 0) return null;
      return {
        tile,
        thing: 0,
        ...stopsFor(state, def, s.door, tile, -1),
        spot: 'the grass',
        step: 'the edge of the grass',
        words: [],
      };
    }
    case 'mend': {
      const piece = fenceNear(state, s.door, reach);
      if (piece) {
        const tile = standingAt(state, pieceAt(piece));
        if (tile < 0) return null;
        return {
          tile,
          thing: piece.id,
          ...stopsFor(state, def, s.door, tile, -1),
          spot: 'the fence',
          words: [],
        };
      }
      // No fence set down by hand: a farm has one round its beds, and rails that come off it.
      const farm = nearest(
        built.filter((b) => b.trade && content.tradeById.get(b.trade)?.zone === 'farms'),
        reach,
        byDoor,
      );
      if (!farm) return null;
      const tile = doorTile(farm);
      return {
        tile,
        thing: farm.id,
        ...stopsFor(state, def, s.door, tile, -1),
        spot: 'the fence',
        words: [],
      };
    }
    case 'coin': {
      const hall = townHallOf(state);
      const till =
        hall && byDoor(hall) <= reach
          ? hall
          : nearest(
              built.filter((b) => isMarket(content.buildingById.get(b.def))),
              reach,
              byDoor,
            );
      if (!till) return null;
      const tile = doorTile(till);
      return {
        tile,
        thing: till.id,
        ...stopsFor(state, def, s.door, tile, -1),
        spot: 'the till',
        step: till === hall ? HALL_DOOR : 'the market stall',
        words: [],
      };
    }
    case 'light': {
      const near = emptyHomes(state)
        .map((h) => ({ h, d: manhattan(h.door, s.door) }))
        .filter((x) => x.d <= reach && x.h.building.id !== s.home.id)
        .sort((a, b) => a.d - b.d || a.h.building.id - b.h.building.id)[0]?.h;
      if (!near) return null;
      return {
        tile: near.door,
        thing: near.building.id,
        ...stopsFor(state, def, s.door, near.door, -1),
        spot: 'the empty house',
        words: [],
      };
    }
  }
}

/** Fences and low walls near enough to hear them bang: the nearest piece, by id when level. */
function fenceNear(state: WorldState, door: number, reach: number): Decor | null {
  let best: Decor | null = null;
  let least = reach + 1;
  for (const d of state.decor) {
    if (d.festival || !content.decorById.get(d.def)?.tags.includes('fence')) continue;
    const steps = manhattan(pieceAt(d), door);
    if (steps < least) {
      least = steps;
      best = d;
    }
  }
  return best;
}

/**
 * Open grass nobody has built on, planted or fenced in, nearest a door but not at it: five tiles across,
 * for choice, so that a ring in the middle of it is seen, or three.
 */
function dancingGround(state: WorldState, door: number): number {
  const { terrain, occupant, road, tree, fieldOwner, lot, water } = state.map;
  const dx = door % S;
  const dz = (door - dx) / S;
  const busy = new Set(state.decor.map(pieceAt));
  const clear = (i: number): boolean =>
    (terrain[i] === Terrain.grass || terrain[i] === Terrain.meadow) &&
    !occupant[i] &&
    !road[i] &&
    !tree[i] &&
    !fieldOwner[i] &&
    !lot[i] &&
    !water[i] &&
    !busy.has(i);
  const nearestOpen = (reach: number): number => {
    let best = -1;
    let least = Infinity;
    for (let z = Math.max(reach, dz - 20); z <= Math.min(S - 1 - reach, dz + 20); z++)
      for (let x = Math.max(reach, dx - 20); x <= Math.min(S - 1 - reach, dx + 20); x++) {
        const steps = Math.abs(x - dx) + Math.abs(z - dz);
        if (steps < 5 || steps >= least) continue;
        let open = true;
        for (let j = -reach; j <= reach && open; j++)
          for (let i = -reach; i <= reach && open; i++) open = clear((z + j) * S + x + i);
        if (open) {
          least = steps;
          best = z * S + x;
        }
      }
    return best;
  };
  const wide = nearestOpen(2);
  return wide >= 0 ? wide : nearestOpen(1);
}

/**
 * The stops of the walk to `tile` from `door`, and the one it is done at: flowers are picked on the way to a
 * well, a loaf goes on from the shelf to the doorstep it is for (`to`).
 */
export function stopsFor(
  state: WorldState,
  def: RiddleDef,
  door: number,
  tile: number,
  to: number,
): Pick<Site, 'stops' | 'at'> {
  if (def.deed === 'posy') {
    const patch = flowersNear(state, door, FLOWER_REACH);
    const pick = patch ? standingAt(state, pieceAt(patch)) : -1;
    if (pick >= 0 && pick !== tile)
      return {
        stops: [
          [pick, 30],
          [tile, def.stay],
        ],
        at: 1,
      };
  }
  if (def.deed === 'loaf' && to >= 0)
    return {
      stops: [
        [tile, def.stay],
        [to, 20],
      ],
      at: 0,
    };
  return { stops: [[tile, def.stay]], at: 0 };
}

/** The errand's stops tonight, or null when what it is done to, or whoever does it, is no longer there. */
export function tonight(
  state: WorldState,
  folk: Folk,
  def: RiddleDef,
  r: Riddle,
): Pick<Site, 'stops' | 'at'> | null {
  const s = folk.byId.get(r.culprit);
  if (!s) return null;
  if (r.thing) {
    if (def.deed === 'mend' && !findById(state.buildings, r.thing)) {
      if (!findById(state.decor, r.thing)) return null;
    } else {
      const thing = findById(state.buildings, r.thing);
      if (!thing || thing.stage !== 'built') return null;
      if (def.deed === 'light' && !isEmpty(state, r.thing)) return null;
      if (def.deed === 'candle' && heldIn(thing, CANDLES) < 1) return null;
      if (def.deed === 'loaf' && heldIn(thing, BREAD) < 1) return null;
    }
  }
  const to = r.other ? (folk.doorOf.get(r.other) ?? -1) : -1;
  if (def.deed === 'loaf' && to < 0) return null;
  return stopsFor(state, def, s.door, r.tile, to);
}

// --- Doing it ---------------------------------------------------------------------------------------

/** Takes `n` of a good out of a building, from its store first, then its shelf. Returns what came out. */
function takeFrom(b: Building, good: number, n: number): number {
  const rt = b.rt!;
  let got = 0;
  for (const shelf of [rt.store, rt.output]) {
    const take = Math.min(n - got, shelf[good] ?? 0);
    if (take > 0) {
      shelf[good]! -= take;
      got += take;
    }
  }
  return got;
}

/** Does it, at the spot, now. False when there turned out to be nothing to do it to. */
export function perform(state: WorldState, ctx: TickCtx, def: RiddleDef, r: Riddle): boolean {
  const who = findById(state.residents, r.culprit);
  if (!who) return false;
  switch (def.deed) {
    case 'posy':
    case 'bell':
    case 'dance':
    case 'mend':
    case 'light':
      return true;
    case 'candle':
    case 'loaf': {
      const store = findById(state.buildings, r.thing);
      if (!store?.rt) return false;
      const good = def.deed === 'candle' ? CANDLES : BREAD;
      if (takeFrom(store, good, 1) < 1) return false;
      // The loaf is only moved: it is eaten where it lands. The candle is burned tonight.
      if (def.deed === 'candle') {
        state.economy.today.consumed[good]! += 1;
        state.economy.season.consumed[good]! += 1;
      }
      return true;
    }
    case 'coin': {
      // Into the till and into no book: the coin too many is there for whoever counts.
      const paid = pay(state, { household: who.householdId }, 'treasury', PENNIES_PER_COIN, null);
      if (paid > 0) emitMoney(state, ctx);
      return paid > 0;
    }
  }
}

/** The loaf, on the doorstep of whoever it is for: it goes on their shelf in the morning. */
export function deliverLoaf(state: WorldState, r: Riddle): void {
  const other = findById(state.residents, r.other);
  const h = other ? findById(state.households, other.householdId) : undefined;
  if (h) h.pantry[BREAD] = (h.pantry[BREAD] ?? 0) + 1;
}
