// Views: what the worker sends about seasons, weather, festivals, renown, commissions,
// the River Dock, nature, threats, the Watch, raids, trials and the guide. Pure: reads state.
// Owners extend their builders here (C5A weather and trials, C5B festivals, renown, commissions and
// the dock, C5C the Field Guide, C5D threats, the Watch and raids, C5H the guide).
import { content, type GuidePoint } from '@qoti/content';
import {
  DAYS_PER_SEASON,
  FESTIVAL,
  MAP_SIZE,
  PENNIES_PER_COIN,
  SEASON_NAMES,
  WATCH_MORALE_RAIDS,
} from '../constants';
import type {
  Commission,
  CommissionView,
  DockView,
  FestivalResultView,
  FestivalView,
  FieldGuideEntry,
  FieldGuideEntryView,
  FieldGuideHintView,
  FirstAskView,
  GuideTaskView,
  GuideView,
  RaidHeld,
  RaidHeldView,
  RaidRecord,
  RaidResultView,
  RaidView,
  RenownView,
  SeasonCardView,
  SeasonIndex,
  ThreatView,
  TrialView,
  WatchView,
  WeatherEvent,
  WeatherEventView,
  WeatherView,
  WorldState,
} from '../contracts';
import { decorTileX, decorTileZ } from '../conditions/geo';
import { findById } from '../state/entities';
import { placeState, shownName } from '../state/evenings';
import { landmarkPiece } from '../state/lean';
import { seasonAt } from '../state/seasons';
import { dayIndex } from '../systems/economy/time';
import { twistsOffered } from '../systems/festivals/twists';
import { taskCount } from '../systems/guide/counts';
import { askDef, askStands, guideFinished, taskPlace, taskSkipped, taskTicked } from '../systems/guide/tasks';
import { scoutHook } from '../systems/threats/scoutHook';
import { placeIndex } from '../systems/places';
import { comingDoors } from '../systems/projects/turnout';
import { holdingNow } from '../systems/raids/held';
import { placeNameFor } from '../systems/places/names';
import { weatherCardLines } from './season/weather';
import { floodExposed } from './bank';
import { pressureBand } from './season/threat';
import { raidsPossible } from '../systems/threats/pressure';
import { windOf } from '../systems/weather/wind';
import { isRiver } from '../systems/wilds/land';

const goodId = (i: number): string => content.goods[i]?.id ?? '';
const tileXZ = (t: number): [number, number] => [t % MAP_SIZE, Math.floor(t / MAP_SIZE)];

export function weatherEventView(state: WorldState, v: WeatherEvent): WeatherEventView {
  const view: WeatherEventView = {
    id: v.id,
    event: v.event,
    name: content.eventById.get(v.event)?.name ?? v.event,
    start: v.start,
    end: v.end,
    forecastTick: v.forecastTick,
    active: state.tick >= v.start && state.tick < v.end,
  };
  // A flood still to come names the buildings it would reach.
  if (v.event === 'flood' && state.tick < v.start) view.exposed = floodExposed(state, v);
  return view;
}

export function weatherView(state: WorldState): WeatherView {
  const w = state.weather;
  return {
    today: w.today,
    forecast: w.forecast.map((d) => [d.day, d.kind]),
    // The latest of each event is kept after it ends; the view shows those to come or on.
    events: w.events
      .filter((v) => v.forecastTick <= state.tick && v.end > state.tick)
      .map((v) => weatherEventView(state, v)),
    frozen: w.river.frozen,
    // The day's wind: the steam mills' smoke drifts with it, and the client's one wind follows it.
    wind: windOf(state),
  };
}

/** The coming raid as both seats see it; `pressure` is for the Ledger lens only (P36). */
export function threatView(state: WorldState): ThreatView {
  const r = state.threats.scheduled;
  const today = dayIndex(state.tick);
  const shown = r !== null && state.tick >= r.telegraphTick;
  let daysLeft: number | null = null;
  if (r && shown) {
    const day = (r.year * 4 + r.season) * DAYS_PER_SEASON + (r.day - 1);
    daysLeft = Math.max(0, day - today);
  }
  const scoutPath = shown ? scoutHook.readers?.prints(state) : undefined;
  return {
    band: shown ? r!.band : null,
    side: shown ? r!.side : null,
    daysLeft,
    signs: shown ? [...r!.signs] : [],
    wolvesTonight: state.threats.wolves.includes(today),
    pressure: state.threats.pressure,
    // The pressure in words for both lenses, while raids can come at all.
    ...(raidsPossible(state) ? { pressureBand: pressureBand(state) } : {}),
    // Captured raiders waiting for bandit.decide, so either seat can decide after dawn.
    ...(state.threats.captives.length ? { captives: [...state.threats.captives] } : {}),
    // The unseen scout's footprints, until the raid comes.
    ...(scoutPath ? { scoutPath } : {}),
    // The doors it would make for, so a player who posts the Watch knows where.
    ...(shown ? { doors: comingDoors(state).map((b) => b.id) } : {}),
  };
}

/** This season's festival and the absolute day it is held. */
export function festivalOf(state: WorldState): {
  id: string;
  name: string;
  season: SeasonIndex;
  day: number;
} {
  const { season, year } = seasonAt(state.tick);
  const id = content.seasons[season]?.festival ?? '';
  return {
    id,
    name: content.festivalById.get(id)?.name ?? id,
    season: season as SeasonIndex,
    day: (year * 4 + season) * DAYS_PER_SEASON + (FESTIVAL.day - 1),
  };
}

export function seasonCardView(state: WorldState): SeasonCardView {
  const { season, year } = seasonAt(state.tick);
  const f = festivalOf(state);
  const steps: string[] = [];
  if (state.trial && state.trial.season === season && state.trial.year === year) {
    const def = content.charterById.get(state.trial.charter)?.trial;
    if (def) steps.push(def.blurb);
  }
  // From autumn on, the larder and the woodpile against the winter ahead.
  steps.push(...weatherCardLines(state));
  return {
    season: season as SeasonIndex,
    year,
    name: `${SEASON_NAMES[season]}, year ${year + 1}`,
    festival: { id: f.id, name: f.name, day: f.day },
    steps,
    weather: weatherView(state),
    threat: threatView(state),
  };
}

export function festivalView(state: WorldState): FestivalView {
  const f = festivalOf(state);
  const p = state.festival.plan;
  const reserved = (good: number): number => p?.reserved.find(([g]) => g === good)?.[1] ?? 0;
  return {
    festival: { id: f.id, name: f.name, season: f.season },
    day: f.day,
    plan: p
      ? {
          festival: p.festival,
          site: p.site
            ? 'rect' in p.site
              ? { rect: [...p.site.rect] }
              : { pattern: p.site.pattern, anchor: p.site.anchor }
            : null,
          menu: p.menu.map(([g, q]) => [goodId(g), q, reserved(g)]),
          twist: p.twist,
          music: p.music,
          musician: p.musician,
          by: p.by,
        }
      : null,
    pieces: [...state.festival.pieces],
    live: state.festival.live,
    offered: twistsOffered(state),
  };
}

/** The last festival's result, or null before the first. */
export function festivalResultView(state: WorldState): FestivalResultView | null {
  const o = state.festival.outcome;
  const h = state.festival.history[state.festival.history.length - 1];
  if (!o || !h) return null;
  return {
    festival: h.festival,
    season: h.season,
    year: h.year,
    attendance: o.attendance,
    joy: { ...o.joy },
    stars: o.stars,
    twist: h.twist,
    ...(o.invited !== undefined && { invited: o.invited }),
    ...(o.score !== undefined && { score: o.score }),
  };
}

export function renownView(state: WorldState): RenownView {
  const r = state.renown;
  const def = content.renown[r.level];
  const next = content.renown[r.level + 1];
  return {
    points: r.points,
    level: r.level,
    name: def?.name ?? '',
    next: next ? next.points : null,
    log: r.log.map((e) => ({ ...e })),
  };
}

export function commissionView(c: Commission): CommissionView {
  const def = content.commissionById.get(c.def);
  let ask = def?.name ?? c.def;
  if (def && 'goods' in def.ask) {
    ask = def.ask.goods.map(([g, q]) => `${q} ${content.goodById.get(g)?.label ?? g}`).join(', ');
  }
  return {
    id: c.id,
    def: c.def,
    name: def?.name ?? c.def,
    from: c.from,
    status: c.status,
    offeredTick: c.offeredTick,
    deadlineTick: c.deadlineTick,
    progress: c.progress,
    ask,
  };
}

export function dockView(state: WorldState): DockView {
  return {
    boats: state.dock.boats.map((b) => ({
      id: b.id,
      neighbor: b.neighbor,
      selling: b.selling.map(([g, q]) => [goodId(g), q]),
      buying: b.buying.map(([g, q]) => [goodId(g), q]),
      arriveTick: b.arriveTick,
      departTick: b.departTick,
      moored: b.tile >= 0,
    })),
    frozen: state.weather.river.frozen,
    built: state.buildings.some((b) => b.def === 'river-dock' && b.stage === 'built'),
  };
}

/** The Field Guide's hints, in nature.hints order. */
export function fieldGuideHintsView(state: WorldState): FieldGuideHintView[] {
  const out: FieldGuideHintView[] = [];
  for (const id of state.nature.hints) {
    const def = content.wildlifeById.get(id);
    if (def) out.push({ species: id, name: def.name, kind: def.kind, hint: def.hint ?? '' });
  }
  return out;
}

export function fieldGuideEntryView(e: FieldGuideEntry): FieldGuideEntryView {
  const def = content.wildlifeById.get(e.species);
  return {
    species: e.species,
    name: def?.name ?? e.species,
    kind: def?.kind ?? '',
    firstTick: e.firstTick,
    seats: [...e.seats],
    count: e.count,
    flavor: def?.flavor ?? '',
  };
}

export function watchView(state: WorldState): WatchView {
  const w = state.watch;
  return {
    members: [...w.members],
    target: w.target,
    training: w.training,
    morale: w.morale,
    posture: w.posture.map(tileXZ),
    duty: [...w.duty],
    budget: w.budget / PENNIES_PER_COIN,
    strength: Math.round((w.members.length * w.training * w.morale) / 10000),
    ...(state.threats.history.length > 0 && {
      raids: state.threats.history.slice(-WATCH_MORALE_RAIDS).map((h) => h.repelled),
    }),
  };
}

/** The live raid, or null outside one. */
export function raidView(state: WorldState): RaidView | null {
  const r = state.raid;
  if (!r) return null;
  return {
    id: r.id,
    side: r.side,
    band: r.band,
    raiders: r.raiders.filter((x) => x.state === 'approach' || x.state === 'loot').length,
    fled: r.raiders.filter((x) => x.state === 'flee' || x.state === 'gone').length,
    captured: r.raiders.filter((x) => x.state === 'captured').length,
    bell: r.bell,
    lanterns: r.lanterns,
    captures: [...state.threats.captives],
    held: heldViews(state, holdingNow(state)),
  };
}

/** A held spot's name for the raid's card: the place's own, or the kept door's store. */
function heldName(state: WorldState, id: string): string {
  if (id.startsWith('door:')) {
    const b = findById(state.buildings, Number(id.slice(5)));
    const name = b ? content.buildingById.get(b.def)?.name : undefined;
    return name ? `the ${name.toLowerCase()} door` : 'a kept door';
  }
  const row = placeState(state, id);
  if (row) return shownName(row);
  // A place the evenings have not met yet has no row: its generated name, as a row would take it.
  const place = placeIndex(state).byId.get(id);
  return place ? placeNameFor(state, place, new Set()) : 'a corner of the town';
}

/** The spots holding tonight, as the raid's card shows them (sorted by id, as held). */
export function heldViews(state: WorldState, held: readonly RaidHeld[]): RaidHeldView[] {
  return held.map((h) => ({
    id: h.id,
    name: heldName(state, h.id),
    tiles: [...h.tiles],
    folk: h.folk.length,
  }));
}

/** A finished raid's card. C5D adds what was stolen and the renown and morale it moved. */
export function raidResultView(rec: RaidRecord): RaidResultView {
  return {
    tick: rec.tick,
    band: rec.band,
    side: rec.side,
    stolen: [],
    damage: 0,
    captured: rec.captured,
    repelled: rec.repelled,
    renown: 0,
    morale: 0,
  };
}

/** The trial on hand, or null. */
export function trialView(state: WorldState): TrialView | null {
  const t = state.trial;
  if (!t) return null;
  const def = content.charterById.get(t.charter)?.trial;
  return {
    kind: t.kind,
    name: def?.name ?? '',
    blurb: def?.blurb ?? '',
    charter: t.charter,
    season: t.season,
    year: t.year,
    status: t.status,
    measured: t.measured.map(([k, v]) => [k, v]),
  };
}

/**
 * A guide point's place on this valley's map: the start area, the valley gate, a storehouse, the river bank nearest
 * the hall, or what the valley was founded with (a valley with neither has them at the hall).
 */
function guideTile(state: WorldState, place: NonNullable<GuidePoint['tile']>): [number, number] | undefined {
  if (place === 'gate') return [...state.meta.valleyGate];
  const [x0, z0, x1, z1] = state.meta.startArea;
  const start: [number, number] = [Math.floor((x0 + x1) / 2), Math.floor((z0 + z1) / 2)];
  if (place === 'start') return start;
  if (place === 'landmark') {
    const mark = landmarkPiece(state);
    return mark ? [decorTileX(mark), decorTileZ(mark)] : start;
  }
  if (place === 'bank') return nearestBank(state, start) ?? start;
  const b = state.buildings.find((x) => content.buildingById.get(x.def)?.tags?.includes('storehouse'));
  return b ? [b.x, b.z] : undefined;
}

/** The dry tile beside the river nearest a tile, or undefined in a valley without one. */
function nearestBank(state: WorldState, from: [number, number]): [number, number] | undefined {
  const { water } = state.map;
  let best: [number, number] | undefined;
  let near = Infinity;
  for (let z = 1; z < MAP_SIZE - 1; z++)
    for (let x = 1; x < MAP_SIZE - 1; x++) {
      const i = z * MAP_SIZE + x;
      const dx = x - from[0];
      const dz = z - from[1];
      const d = dx * dx + dz * dz;
      if (d >= near || water[i]) continue;
      if (![i - 1, i + 1, i - MAP_SIZE, i + MAP_SIZE].some((j) => isRiver(water[j]!))) continue;
      near = d;
      best = [x, z];
    }
  return best;
}

/** A task's Show me target, resolved to this valley's tiles. */
function guidePoint(state: WorldState, p: GuidePoint | undefined): GuideView['point'] {
  if (!p) return undefined;
  const { tile, ...rest } = p;
  const at = tile ? guideTile(state, tile) : undefined;
  return { ...rest, ...(at && { tile: at }) };
}

/** What the founding families asked for, while it stands. */
function firstAsks(state: WorldState): FirstAskView[] {
  return state.guide.asks.filter(askStands).flatMap((a): FirstAskView[] => {
    const def = askDef(state, a);
    const r = findById(state.residents, a.residentId);
    if (!def || !r) return [];
    return [
      {
        lens: a.lens,
        task: def.task,
        residentId: r.id,
        name: r.given,
        wish: a.wish,
        homeId: findById(state.households, a.householdId)?.homeId ?? 0,
        said: def.said,
        thanks: def.thanks,
        ...(a.at >= 0 && { at: [a.at % MAP_SIZE, Math.floor(a.at / MAP_SIZE)] as [number, number] }),
        evening: a.evening >= 0,
      },
    ];
  });
}

/** A task's name: as the family puts it while one of them is asking for it, else the surveyor's. */
function titleOf(state: WorldState, id: string, title: string): string {
  for (const a of state.guide.asks) {
    const def = askStands(a) ? askDef(state, a) : undefined;
    if (def?.task !== id) continue;
    const r = findById(state.residents, a.residentId);
    if (r) return def.title.replace('{name}', r.given);
  }
  return title;
}

/** Every task there is, in the content guide's order, with its place on this valley's lists. */
function guideTasks(state: WorldState): GuideTaskView[] {
  const g = state.guide;
  return content.guide.steps.map((s, i) => {
    const place = taskPlace(state, i);
    // (Another kind of valley's task points nowhere here.)
    const point = place < 0 ? undefined : guidePoint(state, s.point);
    const done = (g.doneTicks[i] ?? 0) > 0;
    // Left off the lists: another kind of valley's, the together task of a lone seat, or one the finished guide
    // closed.
    const skipped = place < 0 || (!done && (taskSkipped(state, i) || taskTicked(g, i)));
    const count = taskCount(state, i);
    return {
      id: s.id,
      lens: s.lens,
      title: titleOf(state, s.id, s.title ?? s.id),
      hint: s.hint,
      ...(point && { point }),
      done,
      ...(skipped && { skipped }),
      ...(place >= 0 && { place }),
      ...(count && { count }),
    };
  });
}

/** The first open task in the order this valley takes them up, by its index in the content's list; -1 with none. */
function openTask(tasks: readonly GuideTaskView[]): number {
  let open = -1;
  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[i]!;
    if (!t.done && !t.skipped && (open < 0 || t.place! < tasks[open]!.place!)) open = i;
  }
  return open;
}

/**
 * The guide's lists, each task's Show me target resolved to this valley's tools, panels and
 * tiles. `id` to `point` are the first open task in list order, for readers of the one-step guide.
 */
export function guideView(state: WorldState): GuideView {
  const g = state.guide;
  const steps = content.guide.steps;
  // Once every task is done, the surveyor's farewell hands over to Pippa Quill's letters.
  if (guideFinished(g)) return guideFarewell(state);
  const tasks = guideTasks(state);
  const open = openTask(tasks);
  const s = steps[open < 0 ? steps.length - 1 : open];
  const point = guidePoint(state, s?.point);
  const asks = firstAsks(state);
  return {
    step: tasks.filter((t) => t.done && !t.skipped).length,
    of: tasks.filter((t) => !t.skipped).length,
    id: s?.id ?? '',
    lens: s?.lens ?? 'both',
    letter: s?.letter ?? '',
    hint: s?.hint ?? '',
    ...(point && { point }),
    done: tasks.map((t) => t.done),
    tasks,
    ...(asks.length > 0 && { asks }),
    hidden: [...g.hidden],
    over: g.over,
  };
}

/** The guide's last letter: what is next is Pippa Quill, or her letters if she is here. */
function guideFarewell(state: WorldState): GuideView {
  const g = state.guide;
  const def = content.guide;
  const pippa = state.stories.some((st) => st.arc === 'inventor' && st.residentId);
  const tasks = guideTasks(state);
  const of = tasks.filter((t) => !t.skipped).length;
  return {
    step: of,
    of,
    id: 'farewell',
    lens: 'both',
    letter: (pippa ? def.farewellAfterPippa : def.farewell) ?? '',
    hint: '',
    done: tasks.map((t) => t.done),
    tasks,
    hidden: [...g.hidden],
    over: g.over,
  };
}
