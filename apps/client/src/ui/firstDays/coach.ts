// The first days, one thing at a time: what the card on the table asks for this very moment. A task is a small job
// in turns (take the tool up, use it, take a lane to its door, leave the rest to the town), and which turn it is is
// worked out from the valley as it stands, never remembered: whoever does the third part first, or does the whole of
// it before being asked, or comes back tomorrow, finds the card where the valley is. The words are content
// (`content.guide.steps[].coach`), or those of whoever in the valley asked for it (`content.guide.asks`); what is
// chalked out on the ground for each comes from ui/firstDays/chalk.ts. How much of a turn is said, and when, is
// ui/firstDays/ladder.ts. Pure reads of the Mirror.
import { content, type BuildingDef, type Condition, type GuideStep } from '@qoti/content';
import {
  entranceTiles,
  FIELD_GOOD_FERTILITY,
  HOURS_PER_DAY,
  MAP_SIZE,
  onFoundingPath,
  Road,
  START_HOUR,
  TICKS_PER_HOUR,
  TILE_FP,
  Water,
  type BuildingView,
  type FirstAskView,
  type GuideTaskView,
  type Lens,
} from '@qoti/sim';
import { choiceGroup, hearthGroup, ledgerShelf, lensOffering } from '../../input/catalog';
import type { Mirror } from '../../state/mirror';
import { toolGroups } from '../toolGroups';
import {
  firstPaces,
  flowersAbout,
  groundRev,
  nearHouse,
  nearRiver,
  nearSpot,
  pathNear,
  pondFor,
  siteFor,
  spotFor,
  stretchFor,
  townMiddle,
  treeBy,
  treesAbout,
  wayFromDoor,
  wayTo,
  type Chalk,
  type Near,
  type Tile,
} from './chalk';

const S = MAP_SIZE;

/** What the player has in hand, and in front of them. */
export interface Hands {
  lens: Lens;
  /** The tool that is out; 'inspect' is none. */
  tool: string;
  /** The piece it holds. */
  variant?: string | undefined;
  /** The book that is open. */
  panel: string | null;
  /** The clock is stopped. */
  paused: boolean;
}

/** What to take up for a turn: a tool, with the piece it is to hold, a book, or somebody to go along with. */
export type Take = { tool: string; variant?: string } | { panel: string } | { follow: number };

export interface Turn {
  /**
   * `take`: the tool or the book is still on its shelf. `use`: it is in hand. `join`: what was built wants a lane to its
   * door. `go`: somebody is off, and one may go along. `wait`: the town has it now. `done`: that was the last of it, and
   * the surveyor is on his way to tick it.
   */
  kind: 'take' | 'use' | 'join' | 'go' | 'wait' | 'done';
  /** What is wanted, in the words of whoever wants it: nothing about tools. It is what the card says first. */
  want: string;
  /** How: where the tool is, what to do with it. */
  say: string;
  /** Whoever in the valley asked for it, for as long as they wait; of a `go`, whoever it is that goes. */
  ask?: FirstAskView;
  take?: Take;
  /** The controls that lead to it, by test id, the thing itself first. Empty once it is in hand. */
  targets: string[];
  chalk?: Chalk;
  /** [so far, wanted], for a number of something. */
  count?: [number, number];
  /** Paces of a way still to be laid. */
  paces?: number;
}

/**
 * How a task stands in the valley, before anybody asks what is in whose hand. `later`: its time has not come yet.
 * `now`: it has, and will not wait.
 */
interface Job {
  stands: 'todo' | 'join' | 'now' | 'under way' | 'later' | 'done';
  take?: Take;
  /** Whoever it is about, where that is not whoever asked for it. */
  who?: FirstAskView;
  /** Something else in hand that would do as well as `take`. */
  alsoFits?: (h: Hands) => boolean;
  /** Only asked for the task in hand: looking for a site takes a moment. A site goes by what is to stand on it. */
  chalk?: (h: Hands) => Chalk | null;
  /** What is chalked out is a way, and the card says how much of it is still to be laid. */
  way?: true;
  count?: [number, number];
}

const stepOf = (id: string): GuideStep | undefined => content.guide.steps.find((s) => s.id === id);

const param = (params: readonly [string, number][] | undefined, name: string, fallback: number): number =>
  params?.find(([k]) => k === name)?.[1] ?? fallback;

// --- What stands in the valley ------------------------------------------------------------------------------

/** A workplace of the players' own: not the hall, and not a storehouse. */
function isOwnWork(def: BuildingDef | undefined): boolean {
  return !!def?.jobs && def.category !== 'civic' && !def.tags?.includes('storehouse');
}

/** What a first work can be, as its hint has it. (Not a stall, which the shelf holds out by itself as it opens.) */
const FIRST_WORKS: readonly string[] = ['fishery', 'quarry', 'foresters-lodge'];

const buildingsWhere = (m: Mirror, is: (b: BuildingView) => boolean): BuildingView[] =>
  [...m.buildings.values()].filter(is);

/** Pieces of decor with a tag, near a place if one is named. What the valley was founded with is nobody's work. */
function pieces(m: Mirror, tag: string, near?: Near): number {
  let n = 0;
  for (const d of m.decor.values()) {
    const tags = content.decorById.get(d.def)?.tags;
    if (!tags?.includes(tag) || tags.includes('lean-landmark')) continue;
    if (!near || near(Math.floor(d.fx / TILE_FP), Math.floor(d.fz / TILE_FP))) n++;
  }
  return n;
}

function countTiles(is: (i: number) => boolean): number {
  let n = 0;
  for (let i = 0; i < S * S; i++) if (is(i)) n++;
  return n;
}

const zoneValue = (id: string): number => content.zoneById.get(id)?.layerValue ?? -1;

/** The tick past the hour at which the town goes round and cuts new land into lots (sim systems/zoning). */
const CUTS_AT = 70;

/** How much land of a zone there was when last looked at, and when that had changed. */
const painted = new WeakMap<Mirror, Map<string, { tiles: number; at: number }>>();

/** Whether the town has been round since the land of this zone last changed: until then nobody can say if it will do. */
function beenRound(m: Mirror, zone: string): boolean {
  const value = zoneValue(zone);
  const tiles = countTiles((i) => m.layers.zone[i] === value);
  let book = painted.get(m);
  if (!book) painted.set(m, (book = new Map()));
  const now = m.tick.value;
  const was = book.get(zone);
  // (Land that lay there before anybody looked has been gone round long since.)
  if (!was) book.set(zone, { tiles, at: -TICKS_PER_HOUR });
  else if (was.tiles !== tiles) book.set(zone, { tiles, at: now });
  if (tiles === 0) return true;
  const round = (tick: number) => Math.floor((tick - CUTS_AT) / TICKS_PER_HOUR);
  return round(now) > round(book.get(zone)!.at);
}

/** What the town says of a zone when the land it has of it is no use (ui/alerts.ts has the same in words). */
const NO_USE: readonly string[] = ['needsLand', 'noRoad', 'outOfReach', 'unsuitable'];
const BAR_OF: Readonly<Record<string, string>> = {
  'homes-low': 'homes',
  crafts: 'workshops',
  farms: 'farmland',
};

/** Plots of a zone that stand ready for somebody, or none at all where the town has no use for them as they lie. */
function plotsReady(m: Mirror, zone: string): number {
  const bar = m.demand.value?.bars.find((b) => b.kind === BAR_OF[zone]);
  const last = bar?.lit ? bar.reasons.at(-1)?.code : undefined;
  if (last !== undefined && NO_USE.includes(last)) return 0;
  let n = 0;
  for (const l of m.lots.values()) if (l.zone === zone && !l.buildingId && l.kind !== 'garden') n++;
  return n;
}

// --- What is chalked out, worked out once for each change of the valley ---------------------------------------

const chalked = new WeakMap<Mirror, Map<string, { rev: number; chalk: Chalk | null }>>();

function kept(m: Mirror, task: string, make: () => Chalk | null): Chalk | null {
  let book = chalked.get(m);
  if (!book) chalked.set(m, (book = new Map()));
  const rev = groundRev(m);
  const was = book.get(task);
  if (was?.rev === rev) return was.chalk;
  const chalk = make();
  book.set(task, { rev, chalk });
  return chalk;
}

// --- The jobs ---------------------------------------------------------------------------------------------------

/** Paces from a building's door to the road: none for one that is on it, null for one no road can be laid to. */
const pacesToRoad = (m: Mirror, b: BuildingView): number | null => wayFromDoor(m, b)?.tiles.length ?? null;

/** A building, and the lane to its door: `finished` when it only counts once its roof is on. */
function buildJob(m: Mirror, def: string, is: (b: BuildingView) => boolean, finished: boolean): Job {
  const mine = buildingsWhere(m, is);
  const joined = mine.filter((b) => pacesToRoad(m, b) === 0);
  if (joined.length > 0) {
    if (finished && !joined.some((b) => b.stage === 'built')) return { stands: 'under way' };
    return { stands: 'done' };
  }
  // (One with no way to it at all is left where it stands: the next one goes somewhere better.)
  const left = mine.find((b) => pacesToRoad(m, b));
  if (left) return { stands: 'join', take: { tool: 'lane' }, chalk: () => wayFromDoor(m, left), way: true };
  const what = content.buildingById.get(def);
  return {
    stands: 'todo',
    take: { tool: 'building', variant: def },
    chalk: () => (what ? siteFor(m, what) : null),
  };
}

/** What is chalked out for a brush, the best first: room for more than one of them, on ground that takes a lot. */
const STRETCH = {
  'homes-low': [
    { deep: 3, long: 8, least: 6 },
    { deep: 3, long: 5, least: 4 },
  ],
  crafts: [
    { deep: 3, long: 6, least: 4 },
    { deep: 3, long: 4, least: 3 },
  ],
  // (A farm is a yard of nine tiles, and a dozen more for its first hand to dig.)
  farms: [
    { deep: 4, long: 8, least: 6, soil: true },
    { deep: 5, long: 6, least: 5, soil: true },
    { deep: 3, long: 8, least: 4, soil: true },
    { deep: 3, long: 6, least: 3, soil: true },
  ],
} as const;

/** The first of them there is room for where the porters go, or else the first there is room for anywhere. */
function stretchOf(m: Mirror, zone: keyof typeof STRETCH): Chalk | null {
  for (const served of [true, false])
    for (const ask of STRETCH[zone]) {
      const at = stretchFor(m, { ...ask, served });
      if (at) return at;
    }
  return null;
}

/**
 * A brush to be drawn along a road, until the town can take it from there: `begun` of the `wanted` stand or are going
 * up, and there are plots for the rest. Land that was painted and came to too few plots (a slope, somebody's door, the
 * end of a road) is no reason to stand and wait: a second stretch is chalked out.
 */
function zoneJob(m: Mirror, zone: keyof typeof STRETCH, wanted: number, begun: number): Job {
  // (Asked either way, so that the change is seen as it is made.)
  const been = beenRound(m, zone);
  if (begun >= wanted || !been || begun + plotsReady(m, zone) >= wanted) return { stands: 'under way' };
  return { stands: 'todo', take: { tool: 'zone', variant: zone }, chalk: () => stretchOf(m, zone) };
}

/** A place the goals name: the river, or what the valley was founded with. */
function placeOf(m: Mirror, task: GuideTaskView, place: string, by: number): { near: Near; at: Tile } {
  const at = task.point?.tile ?? townMiddle(m);
  return { near: place === 'bank' ? nearRiver(m, by) : nearSpot(at, by), at };
}

/** So many of a thing: `count` as the valley has it now, or as the simulation last said where that is further. */
function counted(task: GuideTaskView, so: number, of: number, rest: Omit<Job, 'stands' | 'count'>): Job {
  const n = Math.min(of, Math.max(so, task.count?.[0] ?? 0));
  return { stands: n >= of ? 'done' : 'todo', ...(of > 1 && { count: [n, of] }), ...rest };
}

function pieceJob(m: Mirror, task: GuideTaskView, tag: string, of: number): Job {
  const fits = (h: Hands) =>
    h.tool === 'decor' && !!content.decorById.get(h.variant ?? '')?.tags.includes(tag);
  if (tag === 'flower') {
    const n = pieces(m, tag);
    return counted(task, n, of, {
      take: { tool: 'flowers' },
      alsoFits: fits,
      chalk: () => flowersAbout(m, Math.max(1, of - n)),
    });
  }
  const def = task.point?.variant ?? 'bench';
  return counted(task, pieces(m, tag), of, {
    take: { tool: 'decor', variant: def },
    alsoFits: fits,
    chalk: () => spotFor(m, def, townMiddle(m), () => true, 16),
  });
}

function codeJob(m: Mirror, task: GuideTaskView, goal: Extract<Condition, { code: string }>): Job | null {
  const { params, ref } = goal;
  const L = m.layers;
  switch (goal.code) {
    case 'guideLane': {
      if (ref) return buildJob(m, ref, (b) => b.def === ref, false);
      const job = buildJob(m, 'fishery', (b) => isOwnWork(content.buildingById.get(b.def)), false);
      if (job.stands !== 'todo') return job;
      const chosen = (h: Hands) =>
        h.tool === 'building' && FIRST_WORKS.includes(h.variant ?? '') ? h.variant : undefined;
      return {
        ...job,
        alsoFits: (h) => !!chosen(h),
        chalk: (h) => siteFor(m, content.buildingById.get(chosen(h) ?? 'fishery')!),
      };
    }
    case 'guideHomes': {
      const grown = buildingsWhere(m, (b) => !!b.lot && content.buildingById.get(b.def)?.category === 'home');
      const job = zoneJob(m, 'homes-low', param(params, 'built', 2), grown.length);
      return { ...job, ...(task.count && job.stands === 'under way' && { count: task.count }) };
    }
    case 'guideWorkshop':
      return zoneJob(m, 'crafts', 1, buildingsWhere(m, (b) => b.def === 'workshop').length);
    case 'guideFarmWorked':
      return zoneJob(m, 'farms', 1, buildingsWhere(m, (b) => b.def === 'farmstead').length);
    case 'guideEvening':
      return eveningJob(m);
    case 'guideFarmland': {
      const farms = zoneValue('farms');
      const n = countTiles((i) => L.zone[i] === farms && L.fertility[i]! >= FIELD_GOOD_FERTILITY);
      return counted(task, n, param(params, 'tiles', 9), {
        take: { tool: 'zone', variant: 'farms' },
        chalk: () => stretchOf(m, 'farms'),
      });
    }
    case 'guidePath': {
      const of = param(params, 'tiles', 6);
      const n = countTiles((i) => L.road[i] === Road.path && !onFoundingPath(m, i % S, Math.floor(i / S)));
      return counted(task, n, of, { take: { tool: 'path' }, chalk: () => firstPaces(m, of) });
    }
    case 'guidePathTo': {
      const { near } = placeOf(m, task, ref ?? 'bank', param(params, 'within', 3));
      const tiles = param(params, 'tiles', 6);
      if (pathNear(m, near, tiles)) return { stands: 'done' };
      return { stands: 'todo', take: { tool: 'path' }, chalk: () => wayTo(m, near, tiles), way: true };
    }
    case 'guideDecorAt': {
      const [tag = '', place = ''] = (ref ?? '').split('@');
      const by = param(params, 'within', 3);
      const { near, at } = placeOf(m, task, place, by);
      const def = task.point?.variant ?? 'bench';
      return {
        stands: pieces(m, tag, near) >= param(params, 'n', 1) ? 'done' : 'todo',
        take: { tool: 'decor', variant: def },
        alsoFits: (h) => h.tool === 'decor' && !!content.decorById.get(h.variant ?? '')?.tags.includes(tag),
        chalk: () => spotFor(m, def, at, near, by + 4),
      };
    }
    case 'guidePlanted': {
      const of = param(params, 'trees', 3);
      const n = task.count?.[0] ?? 0;
      return counted(task, n, of, {
        take: { tool: 'tree' },
        chalk: () => treesAbout(m, Math.max(1, of - n)),
      });
    }
    case 'guidePond': {
      const n = countTiles((i) => L.water[i] === Water.pond);
      return counted(task, n, param(params, 'tiles', 4), {
        take: { tool: 'pond' },
        chalk: () => pondFor(m),
      });
    }
    default:
      return null;
  }
}

/** Anybody who grows food or catches it, or somewhere for them to begin. */
function foodJob(m: Mirror, task: GuideTaskView): Job {
  const begun = buildingsWhere(m, (b) => b.def === 'fishery' || b.def === 'farmstead').length;
  const job = zoneJob(m, 'farms', 1, begun);
  return {
    ...job,
    alsoFits: (h) => h.tool === 'building' && h.variant === 'fishery',
    // (The food may be there before there is anybody at work on it.)
    ...(task.count && task.count[0] < task.count[1] && job.stands === 'under way' && { count: task.count }),
  };
}

// --- What the families asked for ------------------------------------------------------------------------------

/** Whoever asked for a task, while they are still waiting for it. */
export function askerOf(m: Mirror, task: GuideTaskView): FirstAskView | undefined {
  if (task.done) return undefined;
  return m.guide.value?.asks?.find((a) => a.task === task.id && !a.at);
}

/** What content says of an ask beyond the view's own words: which of the surveyor's tasks it is, and how it is done. */
function askWords(m: Mirror, ask: FirstAskView) {
  const kind = m.settings.value.lean ?? 'ordinary';
  const rows = content.guide.asks?.[kind] ?? content.guide.asks?.ordinary;
  return rows?.[ask.lens].find((d) => d.wish === ask.wish && d.task === ask.task);
}

/**
 * The job of a thing somebody wants: by their own door, if it is a piece or a tree, and otherwise the surveyor's task
 * that it stands in for. Null for a wish of any other kind, which is the Wishes book's.
 */
function askJob(m: Mirror, ask: FirstAskView): Job | null {
  const target = content.wishById.get(ask.wish)?.target;
  const home = m.buildings.get(ask.homeId);
  if (target && 'near' in target && home) {
    const near = nearHouse(home, target.near.within);
    const def = content.buildingById.get(home.def);
    const door: Tile = def ? entranceTiles(def, home.x, home.z, home.rot).front : [home.x, home.z];
    const reach = target.near.within + 4;
    if ('tree' in target.near)
      return { stands: 'todo', take: { tool: 'tree' }, chalk: () => treeBy(m, door, near, reach) };
    if ('tag' in target.near) {
      const { tag } = target.near;
      return {
        stands: 'todo',
        take: { tool: 'decor', variant: tag },
        alsoFits: (h) => h.tool === 'decor' && !!content.decorById.get(h.variant ?? '')?.tags.includes(tag),
        chalk: () => spotFor(m, tag, door, near, reach),
      };
    }
  }
  const covers = askWords(m, ask)?.covers;
  const own = covers && m.guide.value?.tasks?.find((t) => t.id === covers);
  const goal = own && stepOf(own.id)?.goal;
  return goal && 'code' in goal ? codeJob(m, own, goal) : null;
}

/** The hour of the valley's day, whole. */
const hourOn = (m: Mirror): number => Math.floor(m.tick.value / TICKS_PER_HOUR + START_HOUR) % HOURS_PER_DAY;

/** The first evening: nobody's business until five, and from then until they are home the one thing that will not wait. */
function eveningJob(m: Mirror): Job {
  const ask = m.guide.value?.asks?.find((a) => a.lens === 'hearth');
  const hour = hourOn(m);
  const { eveningHour, homeHour } = content.places;
  if (!ask?.at || hour < eveningHour || hour >= homeHour) return { stands: 'later' };
  return { stands: 'now', take: { follow: ask.residentId }, who: ask };
}

function jobOf(m: Mirror, task: GuideTaskView, goal: Condition | undefined): Job {
  const ask = task.id === 'first-wish' ? askerOf(m, task) : undefined;
  const asked = ask && askJob(m, ask);
  if (asked) return asked;
  if (goal && 'all' in goal) return foodJob(m, task);
  if (goal && 'code' in goal) {
    const job = codeJob(m, task, goal);
    if (job) return job;
    // Nobody asked on the way in, or they have let it go: anybody's wish will do, on the day somebody has one.
    if (goal.code === 'guideAsked')
      return m.wishes.size === 0 ? { stands: 'later' } : { stands: 'todo', take: { panel: 'wishes' } };
  }
  if (goal && 'count' in goal) {
    const { what, ref, atLeast = 1 } = goal.count;
    if (what === 'buildings' && ref) return buildJob(m, ref, (b) => b.def === ref, true);
    if (what === 'decor' && ref) return pieceJob(m, task, ref, atLeast);
  }
  // What two of them do together: one draws it, the other says yes.
  if (task.lens === 'both')
    return [...m.plans.values()].some((p) => p.status === 'open')
      ? { stands: 'under way' }
      : { stands: 'todo', take: { panel: 'plans' } };
  // Anything content adds without a word here is still pointed at, by its own point.
  const p = task.point;
  if (p?.tool) return { stands: 'todo', take: { tool: p.tool, ...(p.variant && { variant: p.variant }) } };
  if (p?.panel) return { stands: 'todo', take: { panel: p.panel } };
  return { stands: 'todo' };
}

// --- What is in hand, and the way to what is not --------------------------------------------------------------

/** The lens a thing is taken up in, or null for one both have. */
export function lensFor(take: Take): Lens | null {
  if ('follow' in take) return null;
  if ('panel' in take) return take.panel === 'wishes' ? 'hearth' : null;
  if (take.tool === 'building') {
    const def = content.buildingById.get(take.variant ?? '');
    return def ? lensOffering(def) : null;
  }
  if (take.tool === 'zone' || take.tool === 'lane' || take.tool === 'street') return 'ledger';
  return 'hearth';
}

function holds(h: Hands, take: Take): boolean {
  if ('follow' in take) return false;
  if ('panel' in take) return h.panel === take.panel;
  return h.tool === take.tool && (take.variant === undefined || h.variant === take.variant);
}

/** The controls that lead to a thing, the thing itself first and the way in last: whichever is on screen is it. */
function targetsFor(take: Take, h: Hands): string[] {
  const lens = lensFor(take);
  if (lens && h.lens !== lens) return [`lens-${lens}`];
  if ('follow' in take) return [];
  if ('panel' in take) return [`book-${take.panel}`, 'books'];
  const { tool, variant } = take;
  const group = toolGroups.find((g) => g.members.some(([id]) => id === tool));
  const button = [`tool-${tool}`, ...(group ? [`tool-group-${group.id}`] : [])];
  if (tool === 'zone') return [`brush-${variant}`, 'group-zones', 'tool-building'];
  if (tool === 'building') {
    const def = content.buildingById.get(variant ?? '');
    const shelf = def && (lens === 'hearth' ? hearthGroup(def) : ledgerShelf(def));
    return [`variant-${variant}`, ...(shelf ? [`group-${shelf}`] : []), 'tool-building'];
  }
  if (tool === 'decor' && variant) {
    const def = content.decorById.get(variant);
    const shelf = def && choiceGroup({ def, locked: false, hint: '' });
    return [`variant-${variant}`, ...(shelf ? [`decor-group-${shelf}`] : []), ...button];
  }
  return button;
}

/** Whether what is out belongs to the turn: nothing, the thing itself, or another from the same shelf on the way to it. */
export function onTheWay(h: Hands, turn: Turn): boolean {
  if (h.tool === 'inspect') return true;
  const take = turn.take;
  if (!take || !('tool' in take)) return false;
  if (take.tool === h.tool) return true;
  const build = (id: string) => id === 'building' || id === 'zone';
  if (build(take.tool) && build(h.tool)) return true;
  return toolGroups.some(
    (g) => g.members.some(([id]) => id === take.tool) && g.members.some(([id]) => id === h.tool),
  );
}

// --- The turn ------------------------------------------------------------------------------------------------

/** What a task asks for now. */
export function turnOf(m: Mirror, task: GuideTaskView, h: Hands): Turn {
  return turnFrom(m, task, jobOf(m, task, stepOf(task.id)?.goal), h);
}

function turnFrom(m: Mirror, task: GuideTaskView, job: Job, h: Hands): Turn {
  const ask = askerOf(m, task);
  const words = ask && askWords(m, ask);
  // (How it is done is the surveyor's to say: his own words for the same thing, where somebody else is asking.)
  const say = { ...(stepOf(words?.covers ?? task.id)?.coach ?? {}), ...(words?.use && { use: words.use }) };
  const own = stepOf(task.id)?.coach?.want;
  const head = {
    want: ask?.said ?? own ?? task.hint,
    ...(ask && { ask }),
    ...(job.count && { count: job.count }),
  };
  if (job.stands === 'done')
    return { kind: 'done', say: say.wait ?? say.use ?? task.hint, targets: [], ...head };
  if (job.stands === 'under way' || job.stands === 'later')
    return { kind: 'wait', say: say.wait ?? say.use ?? task.hint, targets: [], ...head };
  const take = job.take;
  if (job.stands === 'now')
    return {
      kind: 'go',
      say: say.use ?? task.hint,
      targets: [],
      ...(take && { take }),
      ...head,
      ...(job.who && { ask: job.who }),
    };
  const inHand = !!take && (holds(h, take) || !!job.alsoFits?.(h));
  const held = inHand ? (h.variant ?? '') : '';
  const chalk = job.chalk && kept(m, `${task.id}:${job.stands}:${held}`, () => job.chalk!(h));
  const rest = {
    ...(take && { take }),
    targets: inHand || !take ? [] : targetsFor(take, h),
    ...(chalk && { chalk }),
    ...head,
    ...(job.way && chalk && { paces: chalk.tiles.length }),
  };
  if (job.stands === 'join') return { kind: 'join', say: say.join ?? task.hint, ...rest };
  return inHand
    ? { kind: 'use', say: say.use ?? say.take ?? task.hint, ...rest }
    : { kind: 'take', say: say.take ?? task.hint, ...rest };
}

/** The tasks of a list that are still to be done, in the order they are taken up. */
export function openTasks(list: readonly GuideTaskView[]): GuideTaskView[] {
  return list.filter((t) => !t.done && !t.skipped).sort((a, b) => (a.place ?? 0) - (b.place ?? 0));
}

const NOBODY: ReadonlySet<string> = new Set();

export interface Now {
  task: GuideTaskView;
  turn: Turn;
  /** The tasks the town is seeing to meanwhile, with how far along each is where that is a number. */
  underWay: { task: GuideTaskView; count?: [number, number] }[];
}

/**
 * The one task the card asks for: the first there is something to do about, since a town that is raising two roofs
 * needs nobody to watch it. With nothing left but waiting, the first of those. `picked` is one the player chose from
 * the list, for as long as it is open; `late` are the ones that look done from here and have not been ticked in a
 * good while, which are no reason to stand about; `held` is the one they have a tool out for, which nothing else on
 * the list turns out of their hands. What will not wait (an evening) comes before anything for whoever has them free,
 * until it has been offered for a while: then it is `late` as well.
 */
export function coachNow(
  m: Mirror,
  list: readonly GuideTaskView[],
  h: Hands,
  picked: string | null = null,
  late: ReadonlySet<string> = NOBODY,
  held: string | null = null,
): Now | null {
  const open = openTasks(list).map((task) => ({ task, job: jobOf(m, task, stepOf(task.id)?.goal) }));
  const waits = ({ task, job }: (typeof open)[number]) =>
    job.stands === 'under way' ||
    job.stands === 'later' ||
    ((job.stands === 'done' || job.stands === 'now') && late.has(task.id));
  const free = h.tool === 'inspect';
  const now =
    open.find((o) => o.task.id === picked) ??
    open.find((o) => (free ? o.job.stands === 'now' : o.task.id === held) && !waits(o)) ??
    open.find((o) => !waits(o)) ??
    open[0];
  if (!now) return null;
  return {
    task: now.task,
    turn: turnFrom(m, now.task, now.job, h),
    underWay: open
      .filter((o) => o !== now && o.job.stands === 'under way')
      .map(({ task, job }) => ({ task, ...(job.count && { count: job.count }) })),
  };
}
