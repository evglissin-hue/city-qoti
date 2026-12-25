// The first days, one thing at a time: what the card on the table asks for this very moment. A task is a small job
// in turns (take the tool up, use it, take a lane to its door, leave the rest to the town), and which turn it is is
// worked out from the valley as it stands, never remembered: whoever does the third part first, or does the whole of
// it before being asked, or comes back tomorrow, finds the card where the valley is. The words are content
// (`content.guide.steps[].coach`); what is chalked out on the ground for each comes from ui/firstDays/chalk.ts.
// Pure reads of the Mirror.
import { content, type BuildingDef, type Condition, type GuideStep } from '@qoti/content';
import {
  FIELD_GOOD_FERTILITY,
  MAP_SIZE,
  onFoundingPath,
  Road,
  TILE_FP,
  Water,
  type BuildingView,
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
  nearRiver,
  nearSpot,
  pathNear,
  pondFor,
  siteFor,
  spotFor,
  stretchFor,
  townMiddle,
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

/** What to take up for a turn: a tool, with the piece it is to hold, or a book. */
export type Take = { tool: string; variant?: string } | { panel: string };

export interface Turn {
  /**
   * `take`: the tool or the book is still on its shelf. `use`: it is in hand. `join`: what was built wants a lane to its
   * door. `wait`: the town has it now. `done`: that was the last of it, and the surveyor is on his way to tick it.
   */
  kind: 'take' | 'use' | 'join' | 'wait' | 'done';
  say: string;
  take?: Take;
  /** The controls that lead to it, by test id, the thing itself first. Empty once it is in hand. */
  targets: string[];
  chalk?: Chalk;
  /** [so far, wanted], for a number of something. */
  count?: [number, number];
  /** Paces of a way still to be laid. */
  paces?: number;
}

/** How a task stands in the valley, before anybody asks what is in whose hand. `later`: its time has not come yet. */
interface Job {
  stands: 'todo' | 'join' | 'under way' | 'later' | 'done';
  take?: Take;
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

/** Tiles of a zone that have a road beside them: where its first lots will be cut. */
function frontage(m: Mirror, zone: string): number {
  const value = zoneValue(zone);
  const { zone: zones, road, occupant } = m.layers;
  return countTiles((i) => {
    if (zones[i] !== value || occupant[i]) return false;
    const x = i % S;
    return !!(
      (x > 0 && road[i - 1]) ||
      (x < S - 1 && road[i + 1]) ||
      (i >= S && road[i - S]) ||
      (i < S * (S - 1) && road[i + S])
    );
  });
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

const STRETCH = {
  'homes-low': { deep: 3, long: 8, least: 4 },
  crafts: { deep: 3, long: 6, least: 3 },
  farms: { deep: 4, long: 5, least: 3, soil: true },
} as const;

/** A brush to be drawn along a road, and how much frontage is enough for the town to take it from there. */
function zoneJob(m: Mirror, zone: keyof typeof STRETCH, enough: number, begun: boolean): Job {
  if (begun || frontage(m, zone) >= enough) return { stands: 'under way' };
  return { stands: 'todo', take: { tool: 'zone', variant: zone }, chalk: () => stretchFor(m, STRETCH[zone]) };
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
      const job = zoneJob(m, 'homes-low', 4, grown.length >= param(params, 'built', 2));
      return { ...job, ...(task.count && job.stands === 'under way' && { count: task.count }) };
    }
    case 'guideWorkshop':
      return zoneJob(m, 'crafts', 3, buildingsWhere(m, (b) => b.def === 'workshop').length > 0);
    case 'guideFarmWorked':
      return zoneJob(m, 'farms', 3, buildingsWhere(m, (b) => b.def === 'farmstead').length > 0);
    case 'guideFarmland': {
      const farms = zoneValue('farms');
      const n = countTiles((i) => L.zone[i] === farms && L.fertility[i]! >= FIELD_GOOD_FERTILITY);
      return counted(task, n, param(params, 'tiles', 9), {
        take: { tool: 'zone', variant: 'farms' },
        chalk: () => stretchFor(m, STRETCH.farms),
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
  const begun = buildingsWhere(m, (b) => b.def === 'fishery' || b.def === 'farmstead').length > 0;
  const job = zoneJob(m, 'farms', 3, begun);
  return {
    ...job,
    alsoFits: (h) => h.tool === 'building' && h.variant === 'fishery',
    // (The food may be there before there is anybody at work on it.)
    ...(task.count && task.count[0] < task.count[1] && job.stands === 'under way' && { count: task.count }),
  };
}

function jobOf(m: Mirror, task: GuideTaskView, goal: Condition | undefined): Job {
  if (goal && 'all' in goal) return foodJob(m, task);
  if (goal && 'code' in goal) {
    const job = codeJob(m, task, goal);
    if (job) return job;
  }
  if (goal && 'count' in goal) {
    const { what, ref, atLeast = 1 } = goal.count;
    if (what === 'buildings' && ref) return buildJob(m, ref, (b) => b.def === ref, true);
    if (what === 'decor' && ref) return pieceJob(m, task, ref, atLeast);
    if (what === 'wishesGranted')
      return m.wishes.size === 0 ? { stands: 'later' } : { stands: 'todo', take: { panel: 'wishes' } };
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
  if ('panel' in take) return take.panel === 'wishes' ? 'hearth' : null;
  if (take.tool === 'building') {
    const def = content.buildingById.get(take.variant ?? '');
    return def ? lensOffering(def) : null;
  }
  if (take.tool === 'zone' || take.tool === 'lane' || take.tool === 'street') return 'ledger';
  return 'hearth';
}

function holds(h: Hands, take: Take): boolean {
  if ('panel' in take) return h.panel === take.panel;
  return h.tool === take.tool && (take.variant === undefined || h.variant === take.variant);
}

/** The controls that lead to a thing, the thing itself first and the way in last: whichever is on screen is it. */
function targetsFor(take: Take, h: Hands): string[] {
  const lens = lensFor(take);
  if (lens && h.lens !== lens) return [`lens-${lens}`];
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
  if (!take || 'panel' in take) return false;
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
  const say = stepOf(task.id)?.coach ?? {};
  const count = job.count && { count: job.count };
  if (job.stands === 'done')
    return { kind: 'done', say: say.wait ?? say.use ?? task.hint, targets: [], ...count };
  if (job.stands === 'under way' || job.stands === 'later')
    return { kind: 'wait', say: say.wait ?? say.use ?? task.hint, targets: [], ...count };
  const take = job.take;
  const inHand = !!take && (holds(h, take) || !!job.alsoFits?.(h));
  const held = inHand ? (h.variant ?? '') : '';
  const chalk = job.chalk && kept(m, `${task.id}:${job.stands}:${held}`, () => job.chalk!(h));
  const rest = {
    ...(take && { take }),
    targets: inHand || !take ? [] : targetsFor(take, h),
    ...(chalk && { chalk }),
    ...count,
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
 * good while, which are no reason to stand about.
 */
export function coachNow(
  m: Mirror,
  list: readonly GuideTaskView[],
  h: Hands,
  picked: string | null = null,
  late: ReadonlySet<string> = NOBODY,
): Now | null {
  const open = openTasks(list).map((task) => ({ task, job: jobOf(m, task, stepOf(task.id)?.goal) }));
  const waits = ({ task, job }: (typeof open)[number]) =>
    job.stands === 'under way' || job.stands === 'later' || (job.stands === 'done' && late.has(task.id));
  const now = open.find((o) => o.task.id === picked) ?? open.find((o) => !waits(o)) ?? open[0];
  if (!now) return null;
  return {
    task: now.task,
    turn: turnFrom(m, now.task, now.job, h),
    underWay: open
      .filter((o) => o !== now && o.job.stands === 'under way')
      .map(({ task, job }) => ({ task, ...(job.count && { count: job.count }) })),
  };
}
