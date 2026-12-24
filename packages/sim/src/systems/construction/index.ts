// Construction sites (docs/spec/13-ledger.md, Construction). Porters bring a site's materials
// (logistics); builders from the town hall and builder's yards walk to the site and add work,
// which keeps pace with the materials delivered so far, so a site rises through its stages
// (staked plot, foundation, frame, roof) in order. Sites are served in placement order, raised
// sites first, then the sites of the season plan's "build first" zone or district. A district being
// restyled gives one builder a job a day (systems/districts/restyle): a task on a standing building,
// never a site. Builders with no site to work on repair worn buildings when the town can afford it.
import type { BuildingDef } from '@qoti/content';
import { MAP_SIZE, TICKS_PER_HOUR } from '../../constants';
import type { Building, Resident, System, TickCtx, WorldState } from '../../contracts';
import { footprintSize } from '../../rules/footprint';
import { findById } from '../../state/entities';
import { isStandard } from '../../state/hamlet';
import { constructionStage } from '../../view/hamlet';
import { economyDial } from '../economy/dial';
import { shareOut } from '../economy/money';
import { emitBuilding } from '../economy/emit';
import { isBuildTime } from '../economy/time';
import { markCharmDirty } from '../hearth/charm/dirty';
import { doorTile } from '../movement/api';
import { defOf } from '../logistics/stores';
import { available, finishTask, productivity, startTask, walkTo } from '../logistics/tasks';
import { storehouseReach } from '../logistics/range';
import { buildsFirst } from './first';
import { allowedWork, computeStatus, materialsDue } from '../production/status';
import { bumpPlaceInputs } from '../places/inputs';
import { announceCalled } from '../growth/calls';
import { restyleJobBuildings, restyleJobOn, workRestyle } from '../districts/restyle';
import { bend } from '../effects/api';

export const MAX_BUILDERS_PER_SITE = 3;
const MATCH_EVERY = 20;
const MATCH_OFFSET = 15;

export const construction: System = {
  id: 'construction',
  order: 20,
  every: 1,
  tick(state, ctx) {
    if (!isStandard(state)) return;
    const workTime = isBuildTime(state.tick);
    tickBuilders(state, ctx, workTime);
    if (workTime && state.tick % MATCH_EVERY === MATCH_OFFSET) matchBuilders(state);
  },
};

export function isBuilderPlace(def: BuildingDef | undefined): boolean {
  return def?.jobs?.role === 'builder';
}

/** What a builder can do at a building right now. */
function workAt(state: WorldState, b: Building): 'build' | 'repair' | 'restyle' | null {
  const rt = b.rt;
  if (!rt) return null;
  // A restyle job is paid for already: it goes on through a pause and lean times.
  if (b.stage === 'built' && restyleJobOn(state, b.id)) return 'restyle';
  if (rt.paused) return null;
  if (b.stage === 'construction')
    return rt.construction && rt.construction.workDone < allowedWork(rt) ? 'build' : null;
  return rt.condition < 100 && !state.economy.leanTimes ? 'repair' : null;
}

/**
 * Builder-ticks one builder adds this tick: 1 at 100% productivity (and whatever the town's rules do to
 * the pace of every builder), spread evenly otherwise.
 */
function workUnits(state: WorldState, r: Resident, tick: number): number {
  const p = bend(state, 'building', productivity(r));
  return Math.floor(p / 100) + ((tick + r.id) % 20 < (p % 100) / 5 ? 1 : 0);
}

function tickBuilders(state: WorldState, ctx: TickCtx, workTime: boolean): void {
  for (const r of state.residents) {
    if (r.activity.kind !== 'task' || r.activity.taskId >= 0) continue;
    const b = findById(state.buildings, -r.activity.taskId);
    const what = b && workTime ? workAt(state, b) : null;
    if (!b || !what) {
      finishTask(state, r, workTime);
      continue;
    }
    const at = walkTo(state, r, doorTile(b));
    if (at === null) {
      finishTask(state, r, workTime);
      continue;
    }
    if (!at) continue;
    if (what === 'build') build(state, ctx, b, workUnits(state, r, state.tick));
    else if (what === 'restyle') workRestyle(state, ctx, b, workUnits(state, r, state.tick));
    else repair(state, b, r);
  }
}

function build(state: WorldState, ctx: TickCtx, b: Building, units: number): void {
  const rt = b.rt!;
  const c = rt.construction!;
  const before = constructionStage(rt);
  c.workDone = Math.min(allowedWork(rt), c.workDone + units);
  if (c.workDone >= c.work && !materialsDue(rt)) {
    finish(state, ctx, b);
    return;
  }
  if (constructionStage(rt) !== before) emitBuilding(state, ctx, b);
}

function repair(state: WorldState, b: Building, r: Resident): void {
  const perHour = bend(state, 'building', economyDial(state.settings.economy).repairPerHour);
  const every = Math.max(1, Math.floor(TICKS_PER_HOUR / perHour));
  if ((state.tick + r.id) % every === 0) b.rt!.condition = Math.min(100, b.rt!.condition + 1);
}

/** A site becomes a building: runtime reset to working order, builders head back. */
export function finish(state: WorldState, ctx: TickCtx, b: Building): void {
  const rt = b.rt!;
  b.stage = 'built';
  bumpPlaceInputs(state);
  // Once the Village is sealed its builders are its own folk: what the town paid for the building is
  // their pay, between the households, when it is done (an unfinished site's coins are refunded instead).
  // While they left for good, a growing town's homes shared a coin or two each and none could put six by.
  if (state.charter.sealed?.includes('village')) shareOut(state, 'outside', rt.construction?.paid ?? 0, null);
  rt.construction = null;
  rt.condition = 100;
  rt.progress = 0;
  const def = defOf(b);
  if (def) {
    const [w, d] = footprintSize(def, b.rot);
    markCharmDirty(state, [b.x - 1, b.z - 1, b.x + w, b.z + d]);
    rt.status = computeStatus(state, b, def, storehouseReach(state));
  }
  emitBuilding(state, ctx, b);
  // A business opening by a place that called its trade is news.
  if (b.trade) announceCalled(state, ctx, b);
  const door = doorTile(b);
  ctx.events.push({
    e: 'notify',
    kind: 'built',
    text: finishedLine(def),
    at: [door % MAP_SIZE, Math.floor(door / MAP_SIZE)],
  });
}

const FINISHED: readonly [id: string, text: string][] = [
  ['builders-yard', "The builder's yard is open. Everyone suddenly has opinions about fences."],
  ['cottage', 'A new cottage is finished. The paint is dry, mostly.'],
  ['fishery', 'The fishery is finished. The river has been warned.'],
  ['foresters-lodge', "The forester's lodge is finished. The nearest trees look nervous."],
  ['granary', 'The granary is finished. It smells of sacks and good intentions.'],
  ['market-stall', 'A market stall is up. The awning is already doing its best.'],
  ['quarry', 'The quarry is open. It will be loud, and it will be worth it.'],
  ['storehouse', 'The new storehouse is finished. It echoes, for now.'],
  ['well', 'The well is finished. The water tastes faintly of achievement.'],
  ['windmill', 'The windmill is finished and turning, slowly, like it means it.'],
];

function finishedLine(def: BuildingDef | undefined): string {
  if (!def) return 'Something new is finished.';
  return FINISHED.find(([id]) => id === def.id)?.[1] ?? `The ${def.name.toLowerCase()} is finished.`;
}

/** Idle builders in id order take the first site that wants work, raised sites first. */
function matchBuilders(state: WorldState): void {
  const idle: { r: Resident; home: Building }[] = [];
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !b.rt || !isBuilderPlace(defOf(b))) continue;
    for (const id of b.rt.workers) {
      const r = findById(state.residents, id);
      if (r && available(r, b)) idle.push({ r, home: b });
    }
  }
  if (idle.length === 0) return;
  idle.sort((a, b) => a.r.id - b.r.id);

  const crews = new Map<number, number>();
  for (const r of state.residents) {
    if (r.activity.kind === 'task' && r.activity.taskId < 0) {
      crews.set(-r.activity.taskId, (crews.get(-r.activity.taskId) ?? 0) + 1);
    }
  }
  const sites = state.buildings
    .filter((b) => b.stage === 'construction' && workAt(state, b) === 'build')
    .sort(
      (a, b) =>
        Number(b.rt!.construction!.priority) - Number(a.rt!.construction!.priority) ||
        Number(buildsFirst(state, b)) - Number(buildsFirst(state, a)) ||
        a.id - b.id,
    );
  // The day's restyle jobs (a district being turned to its style), one builder each.
  const restyles: Building[] = [];
  for (const id of restyleJobBuildings(state)) {
    const b = findById(state.buildings, id);
    if (b && workAt(state, b) === 'restyle') restyles.push(b);
  }
  const worn = state.economy.leanTimes
    ? []
    : state.buildings
        .filter((b) => b.stage === 'built' && b.rt && b.rt.condition < 100)
        .sort((a, b) => a.rt!.condition - b.rt!.condition || a.id - b.id);

  // Playtest round three: a site a builder cannot walk to is skipped for the rest of this round,
  // so one cut-off site never keeps every builder from the others.
  const unreachable = new Set<number>();
  for (const { r } of idle) {
    for (;;) {
      // A restyle job takes one builder ahead of the sites: it is a few hours' work, paid for at
      // dawn, and a town that is always building would otherwise never get to it.
      let target = restyles.find((s) => !unreachable.has(s.id) && !crews.has(s.id));
      target ??= sites.find((s) => !unreachable.has(s.id) && (crews.get(s.id) ?? 0) < MAX_BUILDERS_PER_SITE);
      target ??= worn.find((s) => !unreachable.has(s.id) && !crews.has(s.id));
      if (!target) return;
      if (startTask(state, r, -target.id, doorTile(target)) === 'unreachable') {
        finishTask(state, r, false);
        unreachable.add(target.id);
        continue;
      }
      crews.set(target.id, (crews.get(target.id) ?? 0) + 1);
      break;
    }
  }
}
