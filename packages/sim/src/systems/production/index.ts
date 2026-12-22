// Production (docs/spec/13-ledger.md, I1 buildings). Each tick, every built, unpaused producer
// with workers inside adds their work to its cycle; a cycle completes when its work is done, its
// inputs are in the input buffer and its output buffer has room. Kinds:
//   craft   inputs to outputs (a baker's or weaver's business, the Brickworks)
//   gather  outputs from nothing (quarry, fishery, a market garden or dairy)
//   fell    a mature tree in range becomes timber (Forester's Lodge)
//   plant   a sapling in range
//   farm    painted field tiles grow and are harvested for grain (a grain farm), in steps
// A building runs one method, methodOf(b): its trade's for a business, else its def's.
import type { BuildingDef, ProductionMethod } from '@qoti/content';
import { content } from '@qoti/content';
import { BuildingStatus, TICKS_PER_HOUR } from '../../constants';
import type { Building, BuildingRuntime, EntityId, System, TickCtx, WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { atLevel, jobsOf, methodOf } from '../../state/zones';
import { isWorkTime, tickOfDay } from '../economy/time';
import { countShort } from '../levels/counters';
import { defOf, outputCap } from '../logistics/stores';
import { CROP_STEP_TICKS, tendFields } from './fields';
import {
  FORESTRY_RANGE,
  fellTree,
  lodgeYield,
  plantBack,
  plantSapling,
  treeToFell,
  woodsThin,
} from './forestry';
import { masterWork } from './master';
import { yieldPermille } from './modifiers';
import { conditionPercent, consume, crewPower, cycleWork, heightPercent, produce } from './produce';
import { inputsShort, outputBlocked, refreshAllStatus } from './status';
import { engineMayBurn, noteBurned, STEAM_MILL } from '../steam/api';

const FARM_OFFSET = 7;
const STATUS_OFFSET = 20;

export const production: System = {
  id: 'production',
  order: 30,
  every: 1,
  tick(state, ctx) {
    if (!isStandard(state)) return;
    const farmStep = state.tick % CROP_STEP_TICKS === FARM_OFFSET;
    for (const b of state.buildings) {
      const rt = b.rt;
      if (!rt || b.stage !== 'built' || rt.paused) continue;
      const def = defOf(b);
      const method = methodOf(b);
      if (!def || !method) continue;
      if (method.kind === 'farm') {
        if (farmStep) farm(state, ctx, b, def, rt, method);
      } else {
        work(state, ctx, b, def, rt, method);
      }
    }
    if (tickOfDay(state.tick) % TICKS_PER_HOUR === STATUS_OFFSET) refreshAllStatus(state, ctx);
  },
};

/**
 * Hands that count: a business's crew at its level (a bigger crew, never a multiplier), or a
 * specialized building's at its level, else the method's.
 */
function crewCap(b: Building, method: ProductionMethod): number {
  return Math.max(1, b.trade || content.buildingById.get(b.def)?.levels?.crew ? jobsOf(b) : method.workers);
}

/** Work per tick from the crew inside, after condition and the height bonus. */
export function crewWork(
  state: WorldState,
  b: Building,
  def: BuildingDef,
  rt: BuildingRuntime,
  method: ProductionMethod,
  skip: EntityId = 0,
): number {
  const crew = crewPower(state, b, rt, crewCap(b, method), skip);
  if (crew === 0) return 0;
  const work = Math.floor((crew * conditionPercent(rt) * heightPercent(state, b, def, method)) / 10000);
  // Weather, pollinators, pests and the like, through the yield hook.
  const p = yieldPermille(state, b, def, method);
  return p === 1000 ? work : Math.floor((work * p) / 1000);
}

function canRun(
  state: WorldState,
  b: Building,
  rt: BuildingRuntime,
  def: BuildingDef,
  method: ProductionMethod,
): boolean {
  if (method.kind === 'craft' && inputsShort(rt, method)) {
    // Hands present and no raw good: the day does not count as reliable (levels).
    if (rt.present > 0 && isWorkTime(state.tick)) countShort(b);
    return false;
  }
  if (method.kind === 'fell' && rt.status & BuildingStatus.noTrees) return false;
  // A steam mill burns its day's coal and no more, and only with a mill to drive.
  if (b.def === STEAM_MILL && !engineMayBurn(state, b)) return false;
  return !outputBlocked(def, rt, method);
}

function work(
  state: WorldState,
  ctx: TickCtx,
  b: Building,
  def: BuildingDef,
  rt: BuildingRuntime,
  method: ProductionMethod,
): void {
  // A master's own lane first; while it runs the master's hands are not the trade's.
  const skip = masterWork(state, ctx, b, def, rt);
  if (!canRun(state, b, rt, def, method)) return;
  const power = crewWork(state, b, def, rt, method, skip);
  if (power === 0) return;
  const cycle = cycleWork(method);
  rt.progress += power;
  if (rt.progress < cycle) return;
  rt.progress = finishCycle(state, ctx, b, def, rt, method) ? rt.progress - cycle : cycle;
}

/** Completes a cycle. False when it could not (a fell with no tree to take and no ground to plant). */
function finishCycle(
  state: WorldState,
  ctx: TickCtx,
  b: Building,
  def: BuildingDef,
  rt: BuildingRuntime,
  method: ProductionMethod,
): boolean {
  if (method.kind === 'fell') {
    const range = atLevel(b, 'reach', method.range ?? FORESTRY_RANGE);
    // Woods the town has grown into are planted back before any more is felled. With no ground left to
    // plant the crew stops and the building says why (lodgeHasWork): it neither plants nothing for ever
    // nor fells the last trees the wood could come back from.
    const thin = woodsThin(state, b, def);
    if (thin && plantBack(state, ctx, b, def, range, ctx.rng('misc'))) return true;
    const tile = thin ? -1 : treeToFell(state, b, def, range);
    if (tile < 0) {
      rt.status |= BuildingStatus.noTrees;
      return false;
    }
    // The lodge makes timber or firewood by the Fuel mark (lodgeYield), falls back to the other
    // when the first has no room, and plants a sapling for the tree it took.
    const [id, qty] = lodgeYield(state, b);
    const other = method.outputs.find(([o]) => o !== id);
    const pick = (gid: string): number => content.goodIndex.get(gid) ?? -1;
    let g = pick(id);
    let n = qty;
    if (g >= 0 && rt.output[g]! + n > outputCap(def) && other) {
      g = pick(other[0]);
      n = other[1];
    }
    if (g < 0 || rt.output[g]! + n > outputCap(def)) return false;
    fellTree(state, ctx, tile);
    plantSapling(state, ctx, b, def, range, ctx.rng('misc'));
    produce(state, ctx, b, g, n);
    return true;
  }
  if (method.kind === 'plant') {
    plantSapling(state, ctx, b, def, atLevel(b, 'reach', method.range ?? FORESTRY_RANGE), ctx.rng('misc'));
    return true;
  }
  for (const [id, qty] of method.inputs) {
    const g = content.goodIndex.get(id);
    if (g === undefined) continue;
    rt.input[g]! -= qty;
    consume(state, g, qty);
    noteBurned(b, g, qty);
  }
  for (const [id, qty] of method.outputs) {
    const g = content.goodIndex.get(id);
    if (g !== undefined) produce(state, ctx, b, g, qty);
  }
  return true;
}

function farm(
  state: WorldState,
  ctx: TickCtx,
  b: Building,
  def: BuildingDef,
  rt: BuildingRuntime,
  method: ProductionMethod,
): void {
  const crew = crewPower(state, b, rt, crewCap(b, method));
  if (crew === 0) return;
  const grain = content.goodIndex.get(method.outputs[0]?.[0] ?? 'grain');
  if (grain === undefined) return;
  const work = Math.floor((crew * conditionPercent(rt)) / 100);
  const p = yieldPermille(state, b, def, method);
  tendFields(state, ctx, b, def, p === 1000 ? work : Math.floor((work * p) / 1000), grain);
}
