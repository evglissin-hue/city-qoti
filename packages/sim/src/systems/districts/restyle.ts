// Restyling a district (docs/spec/12-hearth.md, District styles; docs/build/i4-wave-notes.md,
// Ruling 29). A district set to restyle is turned to its style by the builders, a building a day
// (DistrictTuning.restylesPerDay), nearest the district's middle first. Each morning's pass opens the
// day's jobs: a job is paid for when it opens (the style's materials from the town's whole stock, as
// a decor piece is paid, and paint in coins booked as construction) and is then a builder's task, not
// a site, so the building keeps working and housing. With the stock or the coins short nothing opens
// and the restyle waits for the next morning; so it does while the town has no builder who can walk
// to the building (none at all, or a river in the way), and a building out of reach is passed over. Done, the building takes the style, the style's era
// and `restyled`. Landmarks, the Town Hall and defenses keep their look; an old town is never
// restyled; a building's own custom choices are not touched, so they win over the style's defaults.
//
// A paid job is kept, with its progress, through anything but its building going: a builder called
// away, a tile repainted, the building moved by hand (a site again until it stands), the district
// turned to another style (the job then finishes in the new one). It goes, with what was paid, when its building is removed, when the district is removed or
// when the restyle is called off. Nothing is refunded.
import { content, type DistrictStyleDef, type Era } from '@qoti/content';
import { MAP_SIZE, PENNIES_PER_COIN, TICKS_PER_HOUR } from '../../constants';
import type { Building, DistrictRow, RestyleJob, TickCtx, WorldState } from '../../contracts';
import { footprintSize } from '../../rules/footprint';
import { decorClosed, doorReached, townReach } from '../../rules/reach';
import { gateTiles } from '../../rules/wall';
import { findById } from '../../state/entities';
import { isStandard } from '../../state/hamlet';
import { worldIndex } from '../../state/worldIndex';
import { districtViews } from '../../view/districts';
import { book, spendBlocked } from '../economy/api';
import { storehouseStock, takeStock } from '../economy/decorCost';
import { emitBuilding, emitMoney } from '../economy/emit';
import { buildingEra } from '../era/api';
import { doorTile } from '../movement/api';
import { buildingTile } from './api';

const S = MAP_SIZE;
const TOWN_HALL = 'town-hall';

/** Builder-ticks a restyle takes. */
export function restyleWork(): number {
  return (content.districts.restyleWork ?? 4) * TICKS_PER_HOUR;
}

/** True when a restyle may touch the building: built, and not a landmark, the Town Hall or a defense. */
export function restylable(b: Building): boolean {
  if (b.stage !== 'built') return false;
  const def = content.buildingById.get(b.def);
  return !!def && def.category !== 'landmark' && def.category !== 'defense' && def.id !== TOWN_HALL;
}

/** True when the building already stands in the style, in the style's era. */
function inStyle(b: Building, style: DistrictStyleDef): boolean {
  return b.style === style.id && buildingEra(b) === (style.era ?? 'old');
}

/** The open job on a building, with its district's row, or null. Cheap in a valley with no restyle. */
export function restyleJobOn(
  state: WorldState,
  buildingId: number,
): { row: DistrictRow; job: RestyleJob } | null {
  for (const row of state.districts.list) {
    const jobs = row.restyle?.jobs;
    if (!jobs) continue;
    for (const job of jobs) if (job.building === buildingId) return { row, job };
  }
  return null;
}

/** Every open restyle job's building, in district then building order; empty in most valleys. */
export function restyleJobBuildings(state: WorldState): number[] {
  const out: number[] = [];
  for (const row of state.districts.list) for (const job of row.restyle?.jobs ?? []) out.push(job.building);
  return out;
}

/** What a restyle of the building to a style of `era` costs: paint in pennies and goods by index. */
export function restyleCost(
  b: Building,
  era: Era,
): { pennies: number; goods: [good: number, qty: number][] } {
  const def = content.buildingById.get(b.def);
  const [w, d] = def ? footprintSize(def, b.rot) : [1, 1];
  const tiles = w * d;
  const goods: [number, number][] = [];
  for (const [id, per] of content.districts.restyleGoods.find((r) => r.era === era)?.goods ?? []) {
    const g = content.goodIndex.get(id);
    if (g !== undefined) goods.push([g, per * tiles]);
  }
  return { pennies: content.districts.paintCoins * tiles * PENNIES_PER_COIN, goods };
}

/** What the town is short of for a restyle of the building: a good id, 'coins', or null when it can pay. */
export function restyleShort(state: WorldState, b: Building, era: Era): string | null {
  if (!isStandard(state)) return null;
  const cost = restyleCost(b, era);
  for (const [g, qty] of cost.goods) if (storehouseStock(state, g) < qty) return content.goods[g]!.id;
  return cost.pennies > 0 && spendBlocked(state, cost.pennies) ? 'coins' : null;
}

/** Pays for a restyle: goods out of the town's stock, paint from the treasury. */
function payRestyle(state: WorldState, ctx: TickCtx, b: Building, era: Era): void {
  if (!isStandard(state)) return;
  const cost = restyleCost(b, era);
  if (cost.pennies > 0) book(state, 'construction', cost.pennies);
  for (const [g, qty] of cost.goods) {
    const used = qty - takeStock(state, g, qty);
    state.economy.today.consumed[g]! += used;
    state.economy.season.consumed[g]! += used;
  }
  emitMoney(state, ctx);
}

/** A district's buildings as a restyle sees them. */
export interface RestyleCount {
  /** Buildings a restyle may touch that stand in the style already. */
  done: number;
  /** Buildings still to turn, those being worked on among them; nearest the district's middle first. */
  left: Building[];
}

/**
 * What a restyle of each district has done and has left, by district id. One walk of the layer (for
 * each district's middle) and one of the buildings; only districts with a restyle under way are read.
 */
export function restyleCounts(state: WorldState): Map<number, RestyleCount> {
  const out = new Map<number, RestyleCount>();
  const styles = new Map<number, DistrictStyleDef>();
  for (const row of state.districts.list) {
    const style = row.restyle ? content.styleById.get(row.restyle.style) : undefined;
    if (!style) continue;
    styles.set(row.id, style);
    out.set(row.id, { done: 0, left: [] });
  }
  if (out.size === 0) return out;
  // Each district's middle: the mean of its tiles, in half tiles.
  const sumX = new Map<number, number>();
  const sumZ = new Map<number, number>();
  const count = new Map<number, number>();
  const layer = state.map.district;
  for (let i = 0; i < layer.length; i++) {
    const id = layer[i]!;
    if (id === 0 || !out.has(id)) continue;
    const x = i % S;
    sumX.set(id, (sumX.get(id) ?? 0) + x);
    sumZ.set(id, (sumZ.get(id) ?? 0) + (i - x) / S);
    count.set(id, (count.get(id) ?? 0) + 1);
  }
  const far = new Map<number, number>();
  for (const b of state.buildings) {
    if (!restylable(b)) continue;
    const tile = buildingTile(b);
    const id = layer[tile]!;
    const c = id === 0 ? undefined : out.get(id);
    if (!c) continue;
    if (inStyle(b, styles.get(id)!)) {
      c.done++;
      continue;
    }
    c.left.push(b);
    // Squared distance from the middle, scaled by the tile count so it stays whole.
    const n = count.get(id)!;
    const dx = (tile % S) * n - sumX.get(id)!;
    const dz = Math.floor(tile / S) * n - sumZ.get(id)!;
    far.set(b.id, dx * dx + dz * dz);
  }
  for (const c of out.values()) c.left.sort((p, q) => far.get(p.id)! - far.get(q.id)! || p.id - q.id);
  return out;
}

/**
 * Where a builder can walk to from the builders' places that have builders (1 a tile), or null when
 * the town has no builder: one flood of the map, as the town's own reach is read (rules/reach.ts).
 */
export function builderReach(state: WorldState): Uint8Array | null {
  const doors: number[] = [];
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !b.rt || b.rt.workers.length === 0) continue;
    const def = content.buildingById.get(b.def);
    if (def?.jobs?.role === 'builder') doors.push(doorTile(b, def));
  }
  if (doors.length === 0) return null;
  return townReach(worldIndex(state).reader, doors, gateTiles(state.buildings), decorClosed(state.decor));
}

/** True when a builder can walk to the building's door. */
function reachable(state: WorldState, reach: Uint8Array | null, b: Building): boolean {
  return !!reach && doorReached(reach, worldIndex(state).reader, b);
}

/**
 * The next building a restyle would open a job on (the nearest of `left` with no job that a builder
 * can walk to), and what holds it back: a good the town is short of, 'coins', or 'builders' when the
 * town has no builder who can reach any of them. Both null when nothing waits.
 */
export function nextRestyle(
  state: WorldState,
  row: DistrictRow,
  left: readonly Building[],
  reach: Uint8Array | null = builderReach(state),
): { next: Building | null; short: string | null } {
  const style = row.restyle ? content.styleById.get(row.restyle.style) : undefined;
  if (!style) return { next: null, short: null };
  let waiting = false;
  for (const b of left) {
    if (row.restyle!.jobs?.some((j) => j.building === b.id)) continue;
    waiting = true;
    if (!reachable(state, reach, b)) continue;
    return { next: b, short: restyleShort(state, b, style.era ?? 'old') };
  }
  return { next: null, short: waiting ? 'builders' : null };
}

/** Drops a row's `jobs` when the list is empty, and keeps it sorted by building. */
function tidyJobs(row: DistrictRow): void {
  const r = row.restyle;
  if (!r?.jobs) return;
  if (r.jobs.length === 0) delete r.jobs;
  else r.jobs.sort((a, b) => a.building - b.building);
}

/**
 * The morning's pass: drops jobs whose building is gone, ends a restyle with nothing left to turn
 * (and any restyle of an old town), and opens the day's jobs where the town can pay for them.
 */
export function restylePass(state: WorldState, ctx: TickCtx): void {
  let changed = false;
  let counts: Map<number, RestyleCount> | null = null;
  let reach: Uint8Array | null | undefined;
  for (const row of state.districts.list) {
    const r = row.restyle;
    if (!r) continue;
    const style = content.styleById.get(r.style);
    // An old town is never restyled, and a style the content no longer has cannot be built.
    if (!style || row.policy === 'old-town') {
      delete row.restyle;
      changed = true;
      continue;
    }
    if (r.jobs) {
      const before = r.jobs.length;
      // A job goes only with its building. One moved by hand is a site again for a while: its job
      // waits, with what was done, until it stands.
      r.jobs = r.jobs.filter((j) => !!findById(state.buildings, j.building));
      if (r.jobs.length !== before) changed = true;
    }
    counts ??= restyleCounts(state);
    const left = counts.get(row.id)?.left ?? [];
    const era = style.era ?? 'old';
    // A sandbox valley has no builders and no books: the district turns at once.
    if (!isStandard(state)) {
      for (const b of left) applyStyle(state, ctx, b, style);
      delete row.restyle;
      changed = true;
      continue;
    }
    if (reach === undefined) reach = builderReach(state);
    // A job whose building no builder can walk to this morning (a bridge gone) keeps its progress
    // and does not hold the day's job back.
    let open = 0;
    for (const j of r.jobs ?? []) {
      const b = findById(state.buildings, j.building);
      if (b && b.stage === 'built' && reachable(state, reach, b)) open++;
    }
    while (open < content.districts.restylesPerDay) {
      // The nearest building a builder can reach; it waits for its materials, and no farther one
      // jumps the line. A town with no builders opens nothing, so it pays for nothing.
      const { next, short } = nextRestyle(state, row, left, reach);
      if (!next || short) break;
      payRestyle(state, ctx, next, era);
      (r.jobs ??= []).push({ building: next.id, work: 0 });
      open++;
      changed = true;
    }
    tidyJobs(row);
    if (left.length === 0 && !r.jobs) {
      delete row.restyle;
      changed = true;
      ctx.events.push({
        e: 'notify',
        kind: 'restyled',
        text: `${row.name} is restyled in ${style.name}. The builders say it always looked like that.`,
      });
    }
  }
  if (changed) ctx.events.push({ e: 'districts.updated', d: districtViews(state) });
}

/**
 * A builder's tick of work on a restyle job. Returns true when the job finished: the building has
 * taken the style, its era and `restyled`, and the job is off the row.
 */
export function workRestyle(state: WorldState, ctx: TickCtx, b: Building, units: number): boolean {
  const found = restyleJobOn(state, b.id);
  if (!found) return false;
  const { row, job } = found;
  job.work += units;
  if (job.work < restyleWork()) return false;
  const r = row.restyle!;
  const style = content.styleById.get(r.style);
  r.jobs = r.jobs!.filter((j) => j !== job);
  tidyJobs(row);
  if (style) applyStyle(state, ctx, b, style);
  ctx.events.push({ e: 'districts.updated', d: districtViews(state) });
  return true;
}

/** The building takes the style, the style's era and `restyled`; its own custom choices stay. */
function applyStyle(state: WorldState, ctx: TickCtx, b: Building, style: DistrictStyleDef): void {
  b.style = style.id;
  const era = style.era ?? 'old';
  if (era === 'old') delete b.era;
  else b.era = era;
  b.restyled = true;
  emitBuilding(state, ctx, b);
}
