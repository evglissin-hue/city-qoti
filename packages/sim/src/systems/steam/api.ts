// The steam mill, coal and smoke (docs/build/i4-wave-notes.md, Rulings 19 to 22): what other systems
// ask of steam. Keep each cheap: charm asks for smoke tile by tile, and capacityOf asks for a mill's
// room for every specialized building on the day's checks.
//
// Everything here is derived from saved state when read (a seat joining from a snapshot reads what
// its partner reads). Two caches stand in front of it, each keyed on every input it reads:
//   the pairing   which engine drives which mill: the engines' and mills' ids, defs and places,
//                 which change only when a building is raised, moved or taken down (each bumps
//                 `networkVersion`)
//   the plumes    the works with smoke and the day's wind: the network version, the day and its
//                 weather, and dropped by the morning's settling, the one writer of `Building.smoke`
import { content } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { Building, EntityId, Rect, WeatherKind, WorldState } from '../../contracts';
import { DRIVEN_MILLS } from '../../rules/building';
import { footprintSize } from '../../rules/footprint';
import { dayIndex } from '../economy/time';
import { markChunks } from '../hearth/charm/dirty';
import { windDirOn, windOf } from '../weather/wind';

const STEAM = content.steam;
const S = MAP_SIZE;
/** The engine house's def. */
export const STEAM_MILL = 'steam-mill';
const COAL = content.goodIndex.get('coal') ?? -1;
/** A plume's length by the wind's strength (still to a gale), permille of `plumeLength` (tune). */
export const PLUME_LENGTH_BY_STRENGTH: readonly number[] = [500, 750, 1000, 1250];
/** The most works whose smoke charm reads (sorted by tile, so the bound is the same on every seat). */
export const MAX_WORKS = 64;
/** The longest plume any wind makes, in tiles, past the stack (for the charm marks). */
const MAX_LENGTH = (STEAM.plumeLength * Math.max(...PLUME_LENGTH_BY_STRENGTH)) / 1000;
/** Unit steps for the eight directions the wind blows toward (0 north, i.e. -z, then clockwise). */
const DIAG = Math.SQRT1_2;
const DIR_X: readonly number[] = [0, DIAG, 1, DIAG, 0, -DIAG, -1, -DIAG];
const DIR_Z: readonly number[] = [-1, -DIAG, 0, DIAG, 1, DIAG, 0, -DIAG];

const NONE: readonly [good: number, units: number][] = [];

// --- Which engine drives which mill -----------------------------------------------------------

interface Pairing {
  version: number;
  /** Every steam mill (any stage), by id. */
  engines: Building[];
  /** Mill id to the engine that drives it; engine id to the mill it drives. */
  driver: Map<EntityId, Building>;
  target: Map<EntityId, Building>;
}

const pairings = new WeakMap<WorldState, Pairing>();

/** Tiles from one footprint to the other (Chebyshev; 1 when they touch, 0 when they overlap). */
function gap(a: Building, b: Building): number {
  const da = content.buildingById.get(a.def);
  const db = content.buildingById.get(b.def);
  if (!da || !db) return Infinity;
  const [aw, ad] = footprintSize(da, a.rot);
  const [bw, bd] = footprintSize(db, b.rot);
  const gx = Math.max(0, b.x - (a.x + aw - 1), a.x - (b.x + bw - 1));
  const gz = Math.max(0, b.z - (a.z + ad - 1), a.z - (b.z + bd - 1));
  return Math.max(gx, gz);
}

/**
 * Engines in id order each take the nearest mill no earlier engine took, within the drive radius
 * (ties by id): one mill per engine, one engine per mill. Stage plays no part, so the pairing
 * moves only with the buildings themselves.
 */
function pairing(state: WorldState): Pairing {
  const hit = pairings.get(state);
  if (hit && hit.version === state.networkVersion) return hit;
  const engines: Building[] = [];
  const mills: Building[] = [];
  for (const b of state.buildings) {
    if (b.def === STEAM_MILL) engines.push(b);
    else if (DRIVEN_MILLS.has(b.def)) mills.push(b);
  }
  engines.sort((a, b) => a.id - b.id);
  mills.sort((a, b) => a.id - b.id);
  const driver = new Map<EntityId, Building>();
  const target = new Map<EntityId, Building>();
  for (const e of engines) {
    let best: Building | undefined;
    let bestGap = Infinity;
    for (const m of mills) {
      if (driver.has(m.id)) continue;
      const g = gap(e, m);
      if (g <= STEAM.driveRadius && g < bestGap) {
        best = m;
        bestGap = g;
      }
    }
    if (best) {
      driver.set(best.id, e);
      target.set(e.id, best);
    }
  }
  const p: Pairing = { version: state.networkVersion, engines, driver, target };
  pairings.set(state, p);
  return p;
}

/** True when the engine burned coal yesterday (its smoke for today stands). */
export function engineRan(engine: Building): boolean {
  return (engine.smoke ?? 0) > 0;
}

/** The windmill or sawmill a steam mill drives, or undefined (none near enough, or taken). */
export function engineTarget(state: WorldState, engine: Building): Building | undefined {
  if (engine.def !== STEAM_MILL) return undefined;
  return pairing(state).target.get(engine.id);
}

/** The steam mill that drives a windmill or sawmill, whether it ran yesterday or not. */
export function millDriver(state: WorldState, mill: Building): Building | undefined {
  if (!DRIVEN_MILLS.has(mill.def)) return undefined;
  return pairing(state).driver.get(mill.id);
}

/** Room a steam mill gives the windmill or sawmill it drives (bakers or carpenters); 0 when none drives it. */
export function steamRoom(state: WorldState, specialized: Building): number {
  if (!DRIVEN_MILLS.has(specialized.def) || state.era.now === 'old') return 0;
  const e = pairing(state).driver.get(specialized.id);
  return e && engineRan(e) ? STEAM.room : 0;
}

/**
 * True while a built engine may burn: it has a mill to drive and has not burned its day's coal
 * since the morning's settling (production's check before its cycle runs).
 */
export function engineMayBurn(state: WorldState, engine: Building): boolean {
  if ((engine.rt?.burned ?? 0) >= STEAM.coalPerDay) return false;
  return !!engineTarget(state, engine);
}

/** Production's note of coal a works burned (the settling turns it into tomorrow's smoke). */
export function noteBurned(b: Building, good: number, qty: number): void {
  if (good !== COAL || !b.rt || qty <= 0) return;
  b.rt.burned = (b.rt.burned ?? 0) + qty;
}

/**
 * Coal the works want bought today as an essential: [good index, units], enough for `coalDays`
 * days of every engine at work that drives a mill, less what their bunkers hold. The carrier
 * buys what the stores lack of it (so a winter's closed pass, at most four days, finds it in store).
 */
export function worksWants(state: WorldState): readonly [good: number, units: number][] {
  // No steam mill stands before the Age of Steam (its def lists the era): nothing to scan.
  if (COAL < 0 || state.era.now === 'old') return NONE;
  const p = pairing(state);
  if (p.engines.length === 0) return NONE;
  let want = 0;
  for (const e of p.engines) {
    const rt = e.rt;
    // Unstaffed too: an engine with no coal reads stuck and hires last, so its coal comes first.
    if (e.stage !== 'built' || !rt || rt.paused || !p.target.has(e.id)) continue;
    want += STEAM.coalDays * STEAM.coalPerDay - (rt.input[COAL] ?? 0) - (rt.reservedIn[COAL] ?? 0);
  }
  return want > 0 ? [[COAL, want]] : NONE;
}

// --- Smoke ---------------------------------------------------------------------------------------

/** A works' plume today, in tiles. */
interface Plume {
  /** The stack: the footprint's middle. */
  sx: number;
  sz: number;
  ux: number;
  uz: number;
  length: number;
  /** Noise at the stack. */
  peak: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

interface Plumes {
  version: number;
  day: number;
  weather: WeatherKind;
  list: Plume[];
  /** The tiles any plume touches, as one box (a tile outside it reads 0 at once). */
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

const plumeCache = new WeakMap<WorldState, Plumes>();
let lastState: WorldState | null = null;
let lastPlumes: Plumes | null = null;

/** The middle of a building's footprint, in tiles. */
function stack(b: Building): [number, number] {
  const def = content.buildingById.get(b.def);
  const [w, d] = def ? footprintSize(def, b.rot) : [1, 1];
  return [b.x + w / 2, b.z + d / 2];
}

/** Half the plume's width this far downwind (it spreads as it goes). */
function halfWidth(along: number, length: number): number {
  return 0.5 + (STEAM.plumeSpread * along) / length;
}

/** The tiles a plume from a stack covers, blowing toward `dir` for `length` tiles. */
function plumeRect(sx: number, sz: number, dir: number, length: number): Rect {
  const ex = sx + DIR_X[dir]! * length;
  const ez = sz + DIR_Z[dir]! * length;
  const pad = STEAM.plumeSpread + 1.5;
  return [
    Math.floor(Math.min(sx, ex) - pad),
    Math.floor(Math.min(sz, ez) - pad),
    Math.ceil(Math.max(sx, ex) + pad),
    Math.ceil(Math.max(sz, ez) + pad),
  ];
}

function buildPlumes(state: WorldState): Plumes {
  const wind = windOf(state);
  const length =
    (STEAM.plumeLength * PLUME_LENGTH_BY_STRENGTH[Math.max(0, Math.min(3, wind.strength))]!) / 1000;
  const works: { tile: number; b: Building }[] = [];
  for (const b of state.buildings) {
    if (!b.smoke || b.smoke <= 0) continue;
    const [sx, sz] = stack(b);
    works.push({ tile: Math.floor(sz) * S + Math.floor(sx), b });
  }
  works.sort((a, b) => a.tile - b.tile || a.b.id - b.b.id);
  const out: Plumes = {
    version: state.networkVersion,
    day: dayIndex(state.tick),
    weather: state.weather.today,
    list: [],
    x0: Infinity,
    z0: Infinity,
    x1: -Infinity,
    z1: -Infinity,
  };
  for (let k = 0; k < works.length && k < MAX_WORKS; k++) {
    const b = works[k]!.b;
    const [sx, sz] = stack(b);
    const [x0, z0, x1, z1] = plumeRect(sx, sz, wind.dir, length);
    out.list.push({
      sx,
      sz,
      ux: DIR_X[wind.dir]!,
      uz: DIR_Z[wind.dir]!,
      length,
      peak: (STEAM.noiseAtStack * Math.min(100, b.smoke!)) / 100,
      x0,
      z0,
      x1,
      z1,
    });
    out.x0 = Math.min(out.x0, x0);
    out.z0 = Math.min(out.z0, z0);
    out.x1 = Math.max(out.x1, x1);
    out.z1 = Math.max(out.z1, z1);
  }
  return out;
}

function plumesOf(state: WorldState): Plumes {
  let p = state === lastState ? lastPlumes : (plumeCache.get(state) ?? null);
  if (
    !p ||
    p.version !== state.networkVersion ||
    p.weather !== state.weather.today ||
    p.day !== dayIndex(state.tick)
  ) {
    p = buildPlumes(state);
    plumeCache.set(state, p);
  }
  lastState = state;
  lastPlumes = p;
  return p;
}

/** Drops the cached plumes (the settling wrote new smoke). */
export function forgetPlumes(state: WorldState): void {
  plumeCache.delete(state);
  if (lastState === state) {
    lastState = null;
    lastPlumes = null;
  }
}

/**
 * Charm noise over a tile today from the works' plumes (Building.smoke drifting with windOf): each
 * plume runs downwind from its stack, spreading and fading to nothing at its end, its noise at the
 * stack `noiseAtStack` for smoke 100. Nothing upwind of a stack. Charm counts it as noise before
 * the muffle, so hedges, walls and grown trees beside a tile screen it.
 */
export function smokeAt(state: WorldState, x: number, z: number): number {
  // Nothing smokes before the Age of Steam: charm's hot loop returns at once.
  if (state.era.now === 'old') return 0;
  const p = plumesOf(state);
  if (p.list.length === 0 || x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) return 0;
  const px = x + 0.5;
  const pz = z + 0.5;
  let noise = 0;
  for (const q of p.list) {
    if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1) continue;
    const vx = px - q.sx;
    const vz = pz - q.sz;
    const along = vx * q.ux + vz * q.uz;
    if (along < 0 || along >= q.length) continue;
    const across = Math.abs(vx * q.uz - vz * q.ux);
    const side = 1 - across / (halfWidth(along, q.length) + 1);
    if (side <= 0) continue;
    noise += (q.peak * (q.length - along) * side) / q.length;
  }
  return noise;
}

/**
 * Marks for charm the chunks a works' plume may lie over today or lay over yesterday, at the
 * longest any wind blows it: before its smoke changes, moves or goes (a plume can reach past
 * CHARM_REACH, which the usual marks cover).
 */
export function markPlume(state: WorldState, b: Building, yesterdayToo = false): void {
  if (!b.smoke || b.smoke <= 0) return;
  const [sx, sz] = stack(b);
  const today = dayIndex(state.tick);
  markChunks(state, plumeRect(sx, sz, windDirOn(state, today), MAX_LENGTH));
  if (yesterdayToo) {
    const dir = windDirOn(state, today - 1);
    if (dir !== windDirOn(state, today)) markChunks(state, plumeRect(sx, sz, dir, MAX_LENGTH));
  }
  forgetPlumes(state);
}

/** A Printing Press stands, built (more guests come: TourismTuning.pressMore). */
export function printingPressStands(state: WorldState): boolean {
  for (const b of state.buildings) if (b.def === 'printing-press' && b.stage === 'built') return true;
  return false;
}
