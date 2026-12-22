// I1 view builders. Their output never feeds back into state, so floats are fine here.
// Tracks may enrich these (C3A residents, C3B Hearth, C3C Ledger) without changing their shapes.
import { isFood, jobsOf, methodOf } from '../state/zones';
import { seasonAt } from '../state/seasons';
import { guideView } from './seasons';
import { type BuildingDef, type Condition, content } from '@qoti/content';
import { LEDGER_CATEGORIES, MAP_SIZE, MOOD_BAND_MIN, TIERS } from '../constants';
import type {
  AchievementView,
  BudgetLine,
  BudgetView,
  Building,
  BuildingRuntime,
  BuildingRuntimeView,
  ChronicleEntry,
  ChronicleEntryView,
  EntityId,
  Household,
  HouseholdView,
  LedgerPeriod,
  MoodBand,
  PatternView,
  Resident,
  ResidentView,
  StocksView,
  TownView,
  Wish,
  WishView,
  WorkforceView,
  WorldState,
} from '../contracts';
import { footprintSize } from '../rules/footprint';
import { findById } from '../state/entities';
import { cycleWork } from '../systems/production/cycle';
import { type Defs, usable } from '../systems/growth/defs';
import { townEvenings } from './evenings';
import { foodAtDoors } from './fullDoors';

export function moodBand(mood: number): MoodBand {
  let band = 0;
  for (let i = 0; i < MOOD_BAND_MIN.length; i++) if (mood >= MOOD_BAND_MIN[i]!) band = i + 1;
  return band as MoodBand;
}

/** "Clover Thistledown". */
export function residentName(r: Pick<Resident, 'given' | 'family'>): string {
  return `${r.given} ${r.family}`;
}

export function residentView(state: WorldState, r: Resident): ResidentView {
  const h = findById(state.households, r.householdId);
  return {
    id: r.id,
    given: r.given,
    family: r.family,
    species: r.species,
    stage: r.stage,
    traits: [...r.traits],
    householdId: r.householdId,
    homeId: h?.homeId ?? 0,
    jobId: r.jobId,
    tier: r.tier,
    wishId: r.wishId,
    moodBand: moodBand(r.mood),
    bond: r.bond,
    look: r.look,
    flags: r.flags,
    ...(r.partner ? { partner: r.partner } : {}),
    ...(r.stage === 'child' ? { bornDay: r.bornDay } : {}),
  };
}

export function householdView(h: Household): HouseholdView {
  let food = 0;
  for (let i = 0; i < content.goods.length; i++) if (isFood(i)) food += h.pantry[i] ?? 0;
  return {
    id: h.id,
    family: h.family,
    members: [...h.members],
    homeId: h.homeId,
    tier: h.tier,
    pantryFood: food,
    ...(h.savings ? { savings: h.savings } : {}),
  };
}

/** Nonzero entries of a per-good array as [good id, qty]. */
export function goodPairs(values: readonly number[]): [string, number][] {
  const out: [string, number][] = [];
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    if (v) out.push([content.goods[i]?.id ?? `good-${i}`, v]);
  }
  return out;
}

/** 0 staked, 1 foundation, 2 frame, 3 roof, from materials delivered and work done. */
export function constructionStage(rt: BuildingRuntime): 0 | 1 | 2 | 3 {
  const c = rt.construction;
  if (!c) return 3;
  const p = constructionProgress(rt);
  return p < 0.15 ? 0 : p < 0.45 ? 1 : p < 0.8 ? 2 : 3;
}

/** 0 to 1: half materials delivered, half work done. */
export function constructionProgress(rt: BuildingRuntime): number {
  const c = rt.construction;
  if (!c) return 1;
  let need = 0;
  let got = 0;
  for (let i = 0; i < c.needs.length; i++) {
    need += c.needs[i]! + c.delivered[i]!;
    got += c.delivered[i]!;
  }
  const mats = need > 0 ? got / need : 1;
  const work = c.work > 0 ? c.workDone / c.work : 1;
  return Math.min(1, 0.5 * mats + 0.5 * work);
}

export function runtimeView(
  defId: string,
  rt: BuildingRuntime,
  owner: Pick<Building, 'trade' | 'level'> = {},
): BuildingRuntimeView {
  const def = content.buildingById.get(defId);
  const b = { def: defId, ...owner };
  const method = methodOf(b);
  // Farms keep the average ripeness of their tended fields (0 to 255) as progress.
  const cycle = !method ? 0 : method.kind === 'farm' ? 255 : cycleWork(method);
  const view: BuildingRuntimeView = {
    jobs: jobsOf(b),
    workers: rt.workers.length,
    present: rt.present,
    status: rt.status,
    condition: rt.condition,
    paused: rt.paused,
    progress: cycle > 0 ? Math.min(1, rt.progress / cycle) : 0,
    input: goodPairs(rt.input),
    output: goodPairs(rt.output),
    store: goodPairs(rt.store),
  };
  // What a grown craft is making (a business's trade method), and a home upgrade under way.
  if (method && owner.trade) view.method = method.id;
  if (rt.upgrade && rt.upgrade.some((q) => q > 0)) view.upgrading = true;
  // Damage, a shut gate and flood water, for the art.
  if (rt.hp !== undefined) {
    const max = def?.defense?.hp ?? 0;
    const hp = max > 0 ? Math.min(100, Math.floor((rt.hp * 100) / max)) : rt.hp > 0 ? 100 : 0;
    if (hp < 100) view.hp = hp;
  }
  if (rt.open === false) view.open = false;
  if (rt.flooded !== undefined) view.flooded = rt.flooded;
  const c = rt.construction;
  if (c) {
    view.construction = {
      stage: constructionStage(rt),
      progress: constructionProgress(rt),
      needs: goodPairs(c.needs),
      delivered: goodPairs(c.delivered),
      priority: c.priority,
    };
  }
  return view;
}

/** True for a def whose buildings never hold goods in `store` or `output`: a home with no storage and no method. */
export function keepsNoGoods(def: BuildingDef | undefined): boolean {
  return !!def?.housing && !def.storage && !def.methods;
}

/**
 * True for a def whose goods are no part of the town's stock: the homes (which hold none), and the Town
 * Hall, whose store holds only the County's crate of candles (supplies/crate.ts), the lanterns' alone.
 */
export function keepsNoStock(def: BuildingDef | undefined): boolean {
  return keepsNoGoods(def) || def?.id === 'town-hall';
}

/** Town stock per good: storehouses, stalls and output buffers. */
export function townStock(state: WorldState, known?: Defs): number[] {
  const n = content.goods.length;
  const out = new Array<number>(n).fill(0);
  const buildings = state.buildings;
  const defs = usable(state, known);
  for (let k = 0; k < buildings.length; k++) {
    const b = buildings[k]!;
    const rt = b.rt;
    if (!rt || b.stage !== 'built') continue;
    // A home keeps its goods in the pantries, never in `store` or `output` (proved by r1x/home-stock.test.ts).
    const def = defs ? defs[k] : content.buildingById.get(b.def);
    if (keepsNoStock(def)) continue;
    addStock(out, rt);
  }
  return out;
}

/** Adds a runtime's store and output into a stock array (one entry a good): townStock's sum for one building. */
export function addStock(out: number[], rt: BuildingRuntime): void {
  const n = out.length;
  const store = rt.store;
  const output = rt.output;
  // Full-length arrays (the usual) take the plain loop; a short one falls back to the guarded sum.
  const m = Math.min(n, store.length, output.length);
  for (let i = 0; i < m; i++) out[i]! += store[i]! + output[i]!;
  for (let i = m; i < n; i++) out[i]! += (store[i] ?? 0) + (output[i] ?? 0);
}

export function stocksView(state: WorldState): StocksView {
  const stock = townStock(state);
  const e = state.economy;
  const atDoors = foodAtDoors(state);
  return {
    ...(atDoors && { foodAtDoors: atDoors }),
    lines: content.goods.map((g, i) => ({
      good: g.id,
      stock: stock[i]!,
      producedToday: e.today.produced[i] ?? 0,
      consumedToday: e.today.consumed[i] ?? 0,
      producedYesterday: e.yesterday.produced[i] ?? 0,
      consumedYesterday: e.yesterday.consumed[i] ?? 0,
      history: e.stockHistory.map((day) => day[i] ?? 0),
    })),
  };
}

/** The Workforce report: every building with jobs, and the town's totals. */
export function workforceView(state: WorldState): WorkforceView {
  const lines: WorkforceView['lines'] = [];
  let jobs = 0;
  let employed = 0;
  for (const b of state.buildings) {
    const def = content.buildingById.get(b.def);
    const count = jobsOf(b);
    if (!b.rt || count === 0) continue;
    lines.push({
      id: b.id,
      def: b.def,
      role: def?.jobs?.role ?? 'worker',
      jobs: count,
      workers: b.rt.workers.length,
      present: b.rt.present,
    });
    if (b.stage === 'built') jobs += count;
    employed += b.rt.workers.length;
  }
  let unemployed = 0;
  for (const r of state.residents) if (!r.jobId && (r.stage === 'adult' || r.stage === 'young')) unemployed++;
  return { lines, jobs, employed, unemployed, vacancies: Math.max(0, jobs - employed) };
}

function budgetLines(p: LedgerPeriod): BudgetLine[] {
  return LEDGER_CATEGORIES.map((c, i) => ({ category: c.id, kind: c.kind, pennies: p.money[i] ?? 0 }));
}

export function budgetView(state: WorldState): BudgetView {
  const e = state.economy;
  return {
    treasury: e.treasury,
    leanTimes: e.leanTimes,
    today: budgetLines(e.today),
    yesterday: budgetLines(e.yesterday),
    season: budgetLines(e.season),
    lastSeason: e.lastSeason ? budgetLines(e.lastSeason) : null,
  };
}

/**
 * Fills {name}, {place} and {species} in a template variant. A value that lands right after a
 * sentence end gets its first letter capitalized ("the founders" becomes
 * "The founders" after "First edition. ").
 */
export function fillText(text: string, params: readonly [string, string][]): string {
  let out = text;
  for (const [k, v] of params) {
    const parts = out.split(`{${k}}`);
    if (parts.length === 1) continue;
    let acc = parts[0]!;
    for (let i = 1; i < parts.length; i++) {
      const atStart = /[.!?] $/.test(acc);
      acc += (atStart ? v.charAt(0).toUpperCase() + v.slice(1) : v) + parts[i]!;
    }
    out = acc;
  }
  return out;
}

export function wishView(state: WorldState, w: Wish): WishView {
  const t = content.wishById.get(w.template);
  const r = findById(state.residents, w.residentId);
  const home = findById(state.buildings, w.home);
  const sp = r ? content.speciesById.get(r.species) : undefined;
  const work = findById(state.buildings, w.work);
  const raw = t?.text[w.variant % Math.max(1, t.text.length)] ?? w.template;
  const text = fillText(raw, [
    ['name', r ? r.given : 'Someone'],
    ['family', r ? r.family : 'neighbor'],
    ['place', home ? (content.buildingById.get(home.def)?.name.toLowerCase() ?? 'home') : 'home'],
    ['work', work ? (content.buildingById.get(work.def)?.name.toLowerCase() ?? 'work') : 'work'],
    // A folk name ("Riverfolk"), capitalized like a people's name and the same for one or many.
    ['species', sp?.name ?? 'neighbor'],
  ]);
  return {
    id: w.id,
    template: w.template,
    residentId: w.residentId,
    text,
    lane: t?.lane ?? 'hearth',
    homeId: w.home,
    area: wishArea(state, w, t?.target),
    createdTick: w.createdTick,
    expiresTick: w.expiresTick,
  };
}

/** Center and half size of a building's footprint, in tiles. */
function buildingCenter(b: Building): { x: number; z: number; half: number } {
  const def = content.buildingById.get(b.def);
  const [fw, fd] = def ? footprintSize(def, b.rot) : [1, 1];
  return { x: b.x + fw / 2, z: b.z + fd / 2, half: Math.max(fw, fd) / 2 };
}

/**
 * The soft area a wish's target lives in, for the ghost highlight: the reach around home for
 * "near home" wishes, the commute for route wishes, the market for stock wishes.
 */
export function wishArea(state: WorldState, w: Wish, target: Condition | undefined): WishView['area'] {
  const home = findById(state.buildings, w.home);
  if (!home) return null;
  const h = buildingCenter(home);
  const around = (radius: number) => ({ x: h.x, z: h.z, radius: Math.round((h.half + radius) * 10) / 10 });
  const visit = (c: Condition | undefined): WishView['area'] | undefined => {
    if (!c) return undefined;
    if ('all' in c || 'any' in c) {
      for (const child of 'all' in c ? c.all : c.any) {
        const a = visit(child);
        if (a) return a;
      }
      return undefined;
    }
    if ('near' in c && c.near.of === 'home') return around(c.near.within);
    if ('charm' in c && c.charm.of === 'home') return around(Math.max(2, c.charm.radius ?? 0));
    if ('stock' in c && c.stock.at === 'nearestMarket') {
      const m = findById(state.buildings, w.market);
      if (!m) return null;
      const mc = buildingCenter(m);
      return { x: mc.x, z: mc.z, radius: mc.half + 1 };
    }
    if ('code' in c) {
      const job = findById(state.buildings, w.work);
      if (!job) return around(4);
      const j = buildingCenter(job);
      const dx = j.x - h.x;
      const dz = j.z - h.z;
      const half = Math.sqrt(dx * dx + dz * dz) / 2;
      return { x: (h.x + j.x) / 2, z: (h.z + j.z) / 2, radius: Math.round((half + 2) * 10) / 10 };
    }
    return undefined;
  };
  return visit(target) ?? around(4);
}

export function patternView(state: WorldState, id: string): PatternView {
  const d = state.hearth.discovered.find((p) => p.pattern === id);
  const view: PatternView = {
    id,
    discovered: !!d,
    hinted: state.hearth.hints.includes(id),
    sites: state.hearth.sites
      .filter((s) => s.pattern === id)
      .map((s) => ({
        x: s.anchor % MAP_SIZE,
        z: Math.floor(s.anchor / MAP_SIZE),
        members: [...s.members],
        tiles: [...s.tiles],
      })),
  };
  if (d) {
    view.tick = d.tick;
    view.seat = d.seat;
    view.together = d.together;
  }
  return view;
}

export function chronicleView(c: ChronicleEntry): ChronicleEntryView {
  const v: ChronicleEntryView = {
    id: c.id,
    tick: c.tick,
    kind: c.kind,
    text: c.text,
    refs: [...c.refs],
    seats: [...c.seats],
  };
  if (c.snapshot) v.snapshot = { focus: [...c.snapshot.focus], radius: c.snapshot.radius };
  return v;
}

export function achievementView(state: WorldState, id: string): AchievementView {
  const a = state.achievements.find((x) => x.id === id);
  return a ? { id, unlocked: true, tick: a.tick, seats: [...a.seats] } : { id, unlocked: false };
}

function coldHouseholds(state: WorldState): number {
  let n = 0;
  const hs = state.households;
  for (let i = 0; i < hs.length; i++) {
    const w = hs[i]!.warmth;
    if (w && w.coldHours > 0) n++;
  }
  return n;
}

function festivalsHeld(state: WorldState): number {
  let n = 0;
  const c = state.chronicle;
  for (let i = 0; i < c.length; i++) if (c[i]!.kind === 'festival') n++;
  return n;
}

export function townView(state: WorldState): TownView {
  return {
    population: state.residents.length,
    households: state.households.length,
    treasury: state.economy.treasury,
    leanTimes: state.economy.leanTimes,
    attractiveness: state.stats.attractiveness,
    unlocked: [...state.hearth.unlocked],
    wishesGranted: state.stats.wishesGranted,
    rank: state.charter.rank,
    charter: charterTally(state),
    tiers: tierCounts(state),
    season: seasonAt(state.tick),
    weather: state.weather.today,
    renownLevel: state.renown.level,
    coldHouseholds: coldHouseholds(state),
    threatBand:
      state.threats.scheduled && state.tick >= state.threats.scheduled.telegraphTick
        ? state.threats.scheduled.band
        : null,
    festivals: {
      held: festivalsHeld(state),
      bestStars: state.seasons.bestStars,
    },
    ...(!state.guide.over && { guide: guideView(state) }),
    // Absent before the first evening.
    ...(townEvenings(state) && { evenings: townEvenings(state) }),
  };
}

/** Residents per tier, in TIERS order. */
export function tierCounts(state: WorldState): number[] {
  const out = TIERS.map(() => 0);
  const first = TIERS[0];
  const rs = state.residents;
  for (let k = 0; k < rs.length; k++) {
    const tier = rs[k]!.tier;
    if (tier === first) {
      out[0]! += 1;
      continue;
    }
    const i = TIERS.indexOf(tier);
    if (i >= 0) out[i]! += 1;
  }
  return out;
}

/** Charter goals met of total, and whether the claim is open. */
function charterTally(state: WorldState): { done: number; total: number; ready: boolean } {
  const goals = content.charterById.get(state.charter.charter)?.goals ?? [];
  let done = 0;
  goals.forEach((g, i) => {
    if ((state.charter.progress[i] ?? 0) >= g.target) done++;
  });
  return { done, total: goals.length, ready: state.charter.ready };
}

/** The resident's display name, or '' when gone. */
export function nameOf(state: WorldState, id: EntityId): string {
  const r = findById(state.residents, id);
  return r ? residentName(r) : '';
}
