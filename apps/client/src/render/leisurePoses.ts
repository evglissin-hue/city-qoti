// The pose provider for the things people do (render/poses.ts, priority 21: after the festival,
// the moments, the town's music, the band, the gatherings and the doorstep doings, so any of those
// wins). It stages the plans `leisure.ts` makes (out of the door, along the way, at the doing, home
// again), the farm hands' field work by the season (`fieldWork.ts`), the round's sitters on their
// seats (`sitting.ts`) and two acquaintances greeting in passing (`greetings.ts`). The plans come
// from the shared Mirror and tick; the local clock only walks the figures and drives the motion.
// It also publishes the doings' sound spots and gives the resident's card its line.
//
// The poses are the rig's things people do (`MOTION.task` with its `TASK` kinds, `MOTION.sleep`, a
// greeting on the walking wave) with the tools from the hand props kit.
import { GREET, MOTION, SIT_GROUND, SLEEP, SLEEP_LIFT, TASK, type PropKind } from '@qoti/art';
import { gatheringById } from '@qoti/content';
import { AgentAnim, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR, type GatheringView } from '@qoti/sim';
import { spotRange, wetDamp } from '../audio/street';
import type { Mirror } from '../state/mirror';
import { stagedBandDoing } from './bandstandPoses';
import { hash2 } from './coords';
import { doingsState, doingsTick } from './doingPoses';
import {
  FIELD_ORDER,
  FIELD_SOUNDS,
  FIELD_WORDS,
  planFieldWork,
  type FieldPlan,
  type FieldWork,
} from './fieldWork';
import { actWords, picnicPlayer, picnicTune, tunePlaying } from './gatheringActs';
import { gatheringSeats, seatedAct } from './gatherings';
import { planGreetings, type GreetPlan } from './greetings';
import {
  frameRows,
  GROUND_LIFT,
  pathLength,
  planLeisure,
  TRADE_ORDER,
  type FrameRow,
  type LeisureKind,
  type LeisurePlan,
  type TradeWork,
} from './leisure';
import { inMoment } from './momentPoses';
import { stagedMusicianDoing } from './musicianPoses';
import type { ExtraFigure, PoseFrame, PoseProvider, StagedPose } from './poses';
import { crewState } from './projectPoses';
import { handsState } from './turnOutPoses';
import { planSitting, type SitPlan } from './sitting';
import { registerSoundSpots, type SoundSpot, type SpotQuery } from './soundSpots';

/** After the doorstep doings (20): a doing by the hour there wins over one here. */
export const LEISURE_PRIORITY = 21;
/** Walking pace out and home (tiles a second, local), as the doorstep doings step out. */
export const LEISURE_PACE = 0.55;
/** A figure walking back to where the sim has them catches up at this pace. */
const CHASE_PACE = 1.1;
/** The figure's walk cycle (tiles, as the agents layer's STRIDE). */
const STRIDE = 0.36;
const TAU = Math.PI * 2;
/** A sit's kind 1: both hands held in front (the bench's newspaper pose), here with nothing in them. */
const SIT_HANDS = 1;

// ------------------------------------------------------------------------------------- the words

/** Words for the flower beds and planters on the card. */
const BED_WORD: Readonly<Record<string, string>> = {
  'flower-bed': 'flower bed',
  'flower-trellis': 'roses on the trellis',
  'herb-planter': 'herbs',
  planter: 'planter',
  'planter-wall': 'trough on the wall',
};

/** What a plan looks like to anyone passing, in the game's voice; `n` picks a variant. */
export function leisureWords(p: LeisurePlan, n: number): string {
  const s = p.site;
  const pick = (list: readonly string[]): string => list[Math.floor(n * list.length) % list.length]!;
  switch (p.kind) {
    case 'fish':
      return pick([
        `Fishing by ${s.name}`,
        `Fishing by ${s.name}, patiently`,
        `Fishing by ${s.name}. Nothing yet.`,
      ]);
    case 'ducks':
      return p.second
        ? 'Feeding the ducks, mostly the one duck'
        : pick([`Feeding the ducks on ${s.name}`, 'Feeding the ducks, who expected more']);
    case 'garden': {
      const bed = BED_WORD[s.what] ?? 'flower bed';
      return p.variant === 0 ? `Watering the ${bed}` : `Snipping at the ${bed}`;
    }
    case 'well':
      return pick(['Drawing water at the well', 'Fetching a bucket from the well']);
    case 'chop':
      return pick(['Splitting firewood for the winter', 'Chopping wood, warming up twice']);
    case 'trade':
      return tradeWords(p, pick);
    case 'market':
      return pick([
        'Browsing the market stalls',
        'At the market, basket on the arm',
        'Having a word with the stallholder',
      ]);
    case 'nap':
      return `Asleep under ${s.name}, hat first`;
    case 'shelter':
      return s.what === 'awning'
        ? "Sheltering under a stall's awning"
        : s.what === 'eaves'
          ? 'Sheltering under the eaves'
          : `Sheltering under ${s.name}`;
    case 'warm':
      return s.what === 'bonfire'
        ? 'Warming their hands at the bonfire'
        : 'Warming their hands at the brazier';
    case 'rest':
      return s.what === 'wall' ? 'Sitting on the low wall, watching the street' : 'Sitting on the doorstep';
    case 'field':
      return pick(FIELD_WORDS[FIELD_ORDER[p.variant] ?? 'hoe']);
  }
}

/** An outdoor trade's words, by its work (and, for the saw, the yard or the site). */
function tradeWords(p: LeisurePlan, pick: (list: readonly string[]) => string): string {
  const s = p.site;
  switch (TRADE_ORDER[p.variant]) {
    case 'saw':
      return s.what === 'site'
        ? `Sawing planks for the new ${(s.name ?? 'building').toLowerCase()}`
        : pick(["Sawing planks at the builders' yard", 'Sawing planks, measured twice']);
    case 'chop':
      return pick(["Splitting logs by the foresters' lodge", 'Splitting logs, aiming for the middle']);
    case 'stack':
      return pick(['Stacking split logs by the lodge', 'Stacking firewood, the neat way']);
    case 'fish':
      return pick(['Fishing for the fishery, which counts as work', 'Casting off the bank for the fishery']);
    case 'nets':
      return pick(["Mending the fishery's nets", 'Mending nets, one knot at a time']);
    case 'keep':
      return pick(['Minding the stall', 'Minding the stall and the gossip']);
    case 'pick':
      return pick(['Picking fruit in the orchard', 'Picking fruit, one for the basket, one for later']);
    case 'hives':
      return pick(['Seeing to the hives', 'Seeing to the hives, slowly and politely']);
    default:
      return 'Busy at work outside';
  }
}

/** The sound of each outdoor trade's work (P9M's spot sounds), or null for a quiet one. */
export const TRADE_SOUNDS: Readonly<Record<TradeWork, string | null>> = {
  saw: 'saw-wood',
  chop: 'axe-chop',
  stack: null,
  fish: 'fishing-cast',
  nets: null,
  keep: 'market-haggle',
  pick: null,
  hives: null,
};

/** The card's words for someone greeting a friend. */
export function greetWords(given: string): string {
  return `Saying hello to ${given}`;
}

// ------------------------------------------------------------------------------------- the sounds

/** Each doing's sound (P9M's spot sounds and P9M2's; the player picks a take of each id). */
export const LEISURE_SOUNDS: Readonly<Record<LeisureKind, string | null>> = {
  fish: 'fishing-cast',
  ducks: 'duck-feed',
  garden: 'watering-pour',
  well: 'well-draw',
  chop: 'axe-chop',
  market: 'market-haggle',
  nap: 'snore-soft',
  shelter: 'awning-rain',
  warm: 'brazier-crackle',
  rest: null,
  // By the work (FIELD_SOUNDS), one a farm: see `leisureSoundSpots`.
  field: null,
  // By the work (TRADE_SOUNDS).
  trade: null,
};

/** A figure is at its doing (not walking to or from it). */
type AtDoing = (p: LeisurePlan) => boolean;

/**
 * The sound spots of the things people do: a figure at its doing now and then (quiet, sparse, with
 * cooldowns), the snore very quiet; a brazier crackles and an awning drums in the rain while someone
 * is there (loops, one a place); the field work by the season, one a farm; a picnic's tune while
 * its guest plays (live music, only when recorded). The audio side skips a sound id it does not
 * have (audio/spots.ts `resolve`), so a missing recording is silence, never an error.
 */
export function leisureSoundSpots(
  plans: Iterable<LeisurePlan>,
  at: AtDoing,
  fields: Iterable<FieldPlan>,
  gatherings: readonly GatheringView[],
  tick: number,
  damp: number,
  q: SpotQuery,
): SoundSpot[] {
  const out: SoundSpot[] = [];
  const loops = new Set<number>();
  const farms = new Set<number>();
  const fieldSpot = (farm: number, work: FieldWork, x: number, z: number): void => {
    const sound = FIELD_SOUNDS[work];
    if (!sound || farms.has(farm)) return;
    farms.add(farm);
    out.push({
      key: `leisure:field:${farm}`,
      sound,
      x,
      z,
      play: 'every',
      every: work === 'scythe' ? [5, 12] : [10, 24],
      gain: 0.24 * damp,
      range: spotRange(9, q.distance),
    });
  };
  for (const p of plans) {
    if (!at(p) || p.second) continue;
    if (p.kind === 'field') {
      const work = FIELD_ORDER[p.variant];
      if (work && p.site.farm) fieldSpot(p.site.farm, work, p.site.x, p.site.z);
      continue;
    }
    const work = p.kind === 'trade' ? TRADE_ORDER[p.variant] : undefined;
    const sound = work
      ? TRADE_SOUNDS[work]
      : p.kind === 'garden' && p.variant === 1
        ? 'shears-snip'
        : LEISURE_SOUNDS[p.kind];
    if (!sound) continue;
    const base = { x: p.site.x, z: p.site.z };
    if (p.kind === 'warm' || p.kind === 'shelter') {
      // A loop for the place (the fire, the awning), once however many stand there.
      if (p.kind === 'shelter' && p.site.what !== 'awning') continue;
      const k = Math.floor(p.site.key / 8);
      if (loops.has(k)) continue;
      loops.add(k);
      out.push({
        key: `leisure:${p.kind}:${k}`,
        sound,
        ...base,
        play: 'loop',
        gain: 0.32 * (p.kind === 'warm' ? 1 : damp),
        range: spotRange(7, q.distance),
      });
      continue;
    }
    // A trade's work sounds as the doing of that name does (the yard's saw as the site's).
    const k = work === 'chop' ? 'chop' : work === 'saw' ? 'saw' : p.kind;
    const quiet = k === 'nap' ? 0.12 : k === 'chop' || k === 'saw' ? 0.32 : 0.26;
    const every: readonly [number, number] =
      k === 'chop' ? [4, 9] : k === 'nap' ? [7, 14] : k === 'saw' ? [8, 18] : [12, 30];
    out.push({
      key: `leisure:${p.kind}:${p.id}`,
      sound,
      ...base,
      play: 'every',
      every,
      gain: quiet * damp,
      range: spotRange(k === 'nap' ? 4 : k === 'chop' ? 12 : 8, q.distance),
    });
    if (p.kind === 'well')
      out.push({
        key: `leisure:bucket:${p.id}`,
        sound: 'bucket-splash',
        ...base,
        play: 'every',
        every: [18, 36],
        gain: 0.22 * damp,
        range: spotRange(6, q.distance),
      });
  }
  for (const f of fields) fieldSpot(f.farm, f.work, f.x, f.z);
  for (const g of gatherings) {
    if (g.state !== 'on' || !tunePlaying(g, tick)) continue;
    const sound = picnicTune(g.day);
    const def = gatheringById.get(g.kind);
    const who = picnicPlayer(g);
    if (!sound || !def || who < 0) continue;
    const seat = def.seats[who % def.seats.length]!;
    out.push({
      key: `leisure:picnic-tune:${g.id}`,
      sound,
      x: g.x + 0.5 + seat[0],
      z: g.z + 0.5 + seat[1],
      play: 'loop',
      gain: 0.5,
      range: 16,
      music: true,
      priority: 3,
    });
  }
  return out;
}

// ------------------------------------------------------------------------------------- the state

/** A figure's outing (local: the walk out, the doing, the walk back). */
interface Run {
  plan: LeisurePlan;
  /** Distance walked along the plan's path (tiles). */
  d: number;
  /** Total walked (tiles), for the legs' phase. */
  walked: number;
  /** The market: distance walked along the way to the next stall (tiles). */
  leg: number;
  /** Walking back: home (down the path), or after the sim's position ('chase'). */
  back: false | 'path' | 'chase';
  /** Where the figure is now (tiles) and which way it faces. */
  x: number;
  z: number;
  heading: number;
}

const plans = new Map<number, LeisurePlan>();
const fields = new Map<number, FieldPlan>();
const sits = new Map<number, SitPlan>();
const greets = new Map<number, GreetPlan>();
const runs = new Map<number, Run>();
/** Greeters' local walk phase (their legs, while the sim walks them). */
const greetWalk = new Map<number, { x: number; z: number; walked: number }>();
let rows = new Map<number, FrameRow>();
let planTick = -1;
let planSim: Float32Array | null = null;
let lastNow = -1;
let dt = 0;
let spotMirror: Mirror | null = null;
let offSpots: (() => void) | null = null;

/** Who another scene has now: the moments, the town's music, the band, the gatherings, the doings, a crew, a turn-out's hands. */
function othersBusy(m: Mirror): { has(id: number): boolean } {
  const set = new Set<number>();
  const d = doingsState();
  for (const id of d.doors.keys()) set.add(id);
  for (const id of d.games.keys()) set.add(id);
  for (const id of crewState().keys()) set.add(id);
  for (const id of handsState().keys()) set.add(id);
  for (const g of m.gatherings.value) if (g.state !== 'over') for (const id of g.guests) set.add(id);
  for (const id of gatheringSeats().keys()) set.add(id);
  return {
    has: (id) =>
      set.has(id) || inMoment(id) || stagedBandDoing(id) !== null || stagedMusicianDoing(id) !== null,
  };
}

function walkPose(x: number, z: number, heading: number, walked: number, prop?: PropKind): StagedPose {
  return { x, z, heading, motion: AgentAnim.walk, phase: (walked / STRIDE) * TAU, ...(prop ? { prop } : {}) };
}

/**
 * What a figure carries on the way to a doing or home from it, in the right hand: the basket to
 * market and back, a full bucket home from the well, the snipped flowers home from the beds.
 */
export function carried(p: LeisurePlan, home: boolean): PropKind | undefined {
  if (p.kind === 'market') return 'marketbasket';
  if (!home) return undefined;
  if (p.kind === 'well') return 'bucket';
  if (p.kind === 'garden' && p.variant === 1) return 'flowers';
  return undefined;
}

/** The point and heading at distance `d` along a path. */
function onPath(path: readonly [number, number][], d: number): { x: number; z: number; heading: number } {
  let left = Math.max(0, d);
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1]!;
    const [bx, bz] = path[i]!;
    const seg = Math.hypot(bx - ax, bz - az);
    if (left <= seg || i === path.length - 1) {
      const t = seg > 0 ? Math.min(1, left / seg) : 1;
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, heading: Math.atan2(bx - ax, bz - az) };
    }
    left -= seg;
  }
  const [x, z] = path[0]!;
  return { x, z, heading: 0 };
}

/** Whether a run's figure is at its doing (arrived and not on its way back). */
function arrived(r: Run): boolean {
  return !r.back && r.d >= pathLength(r.plan.path) - 1e-6;
}

// ------------------------------------------------------------------------------------- the poses

/** The pose of a figure at its doing (`t` local seconds into it, `tick` the shared tick). */
export function doingPose(p: LeisurePlan, t: number, tick: number): StagedPose {
  const s = p.site;
  const beat = hash2(p.id, s.key % 100003, 17);
  const at = (motion: number, phase = 0, extra: Partial<StagedPose> = {}): StagedPose => ({
    x: s.x,
    z: s.z,
    heading: s.heading,
    motion,
    phase,
    ...extra,
  });
  const task = (kind: number, prop?: PropKind, extra: Partial<StagedPose> = {}): StagedPose =>
    at(MOTION.task, 0, { kind, ...(prop ? { prop } : {}), ...extra });
  switch (p.kind) {
    case 'fish':
      // The rod held low over the water, cast now and then.
      return task(TASK.cast, 'rod');
    case 'ducks':
      // Crumbs from a crust, underarm (a second hand at the pond has a crust of their own).
      return task(TASK.scatter, 'crust');
    case 'garden':
      // Watering the bed, or snipping at it with the shears.
      return p.variant === 0
        ? task(TASK.pour, 'can', { heading: s.heading + Math.sin(t * 0.3) * 0.25 })
        : task(TASK.snip, 'shears', { heading: s.heading + Math.sin(t * 0.4) * 0.2 });
    case 'well':
      // Hand over hand on the rope (the well's own bucket comes up; theirs goes home full).
      return task(TASK.draw);
    case 'chop':
      return task(TASK.chop, 'axe');
    case 'trade':
      switch (TRADE_ORDER[p.variant]) {
        case 'saw':
          // At a sawhorse, the teeth along the plank on it.
          return task(TASK.saw, 'saw', { ground: 'sawhorse' });
        case 'chop':
          return task(TASK.chop, 'axe');
        case 'stack':
          // Bending to the split logs and squaring them on the pile.
          return task(TASK.bind);
        case 'fish':
          return task(TASK.cast, 'rod');
        case 'nets':
          // Sat on the bank with the net across the knees, the hands at a knot.
          return at(MOTION.sit, 0, { kind: SIT_HANDS + SIT_GROUND, noHabit: true, lift: GROUND_LIFT });
        case 'keep':
          // Talking over the counter with whoever stops, looking about between.
          return at(MOTION.talk, beat * TAU, { heading: s.heading + Math.sin(t * 0.25 + beat * 6) * 0.35 });
        case 'pick':
          // Both hands up in the branches.
          return at(MOTION.reach, beat * TAU, { heading: s.heading + Math.sin(t * 0.2 + beat * 6) * 0.3 });
        case 'hives':
          // A frame held up to the light, turned slowly.
          return at(MOTION.hold, 0, { heading: s.heading + Math.sin(t * 0.15 + beat * 6) * 0.25 });
        default:
          return at(AgentAnim.idle);
      }
    case 'market':
      // The basket on the arm, a hand to the goods now and then.
      return task(TASK.browse, 'marketbasket');
    case 'nap': {
      // Against the trunk with the chin down, or (one in three) flat out alongside the tree where the
      // place has room for the whole body (`Site.flat`: no wall, water, bed or trunk at either end).
      const flat = beat > 0.66 && s.flat !== undefined;
      return at(MOTION.sleep, 0, {
        kind: flat ? SLEEP.flat : SLEEP.trunk,
        heading: flat ? (s.flat ?? s.heading) : s.heading,
        // The folk's scale (the agents layer's FIGURE_SCALE) times the rig's lift, figure units.
        lift: (flat ? SLEEP_LIFT[1] : SLEEP_LIFT[0]) * 1.7,
      });
    }
    case 'shelter':
      // Standing out of the rain, looking out at it.
      return at(AgentAnim.idle, 0, { heading: s.heading + Math.sin(t * 0.2 + beat * 6) * 0.3 });
    case 'warm':
      // Both hands out to the fire, rubbed now and then.
      return task(TASK.warm);
    case 'rest':
      return at(MOTION.sit, 0, { lift: s.lift, heading: s.heading + Math.sin(t * 0.15 + beat * 6) * 0.2 });
    case 'field':
      return fieldPose(p.id, s.heading, s.x, s.z, t, FIELD_ORDER[p.variant] ?? 'hoe');
  }
  void tick;
  return at(AgentAnim.idle);
}

/** What each field work is done with. */
const FIELD_TASK: Readonly<Record<FieldWork, { kind: number; prop: PropKind }>> = {
  sow: { kind: TASK.sow, prop: 'seedbag' },
  hoe: { kind: TASK.hoe, prop: 'hoe' },
  scythe: { kind: TASK.scythe, prop: 'scythe' },
  bind: { kind: TASK.bind, prop: 'sheaf' },
};

/** The market's second stall: halfway through the window they move on to it. */
function marketLeg(p: LeisurePlan, tick: number): number {
  return p.kind === 'market' && p.site.next && tick >= (p.t0 + p.t1) / 2 ? 1 : 0;
}

function fieldPose(
  id: number,
  heading: number,
  x: number,
  z: number,
  now: number,
  work: FieldWork,
): StagedPose {
  // The season's work: seed from the bag at the hip, the hoe, the scythe swept from the hips, a
  // sheaf gathered and tied; facing a little this way and that along the row.
  const w = FIELD_TASK[work];
  return {
    x,
    z,
    heading: heading + Math.sin(now * 0.3 + id) * (work === 'scythe' ? 0.05 : 0.15),
    motion: MOTION.task,
    phase: 0,
    kind: w.kind,
    prop: w.prop,
  };
}

function greetPose(g: GreetPlan, x: number, z: number): StagedPose | null {
  const o = rows.get(g.other);
  const w = greetWalk.get(g.id);
  if (!o || !w) return null;
  const face = Math.atan2(o.x - x, o.z - z);
  const self = rows.get(g.id);
  const along = self ? self.heading : face;
  // Head and shoulders turned toward the friend, still walking on: a hand to the hat's brim (the
  // agents layer makes it a nod for a bare head).
  const d = Math.atan2(Math.sin(face - along), Math.cos(face - along));
  return {
    x,
    z,
    heading: along + d * 0.55,
    motion: MOTION.wave,
    phase: (w.walked / STRIDE) * TAU,
    kind: 4 * GREET.hat,
  };
}

function runPose(r: Run, id: number, x: number, z: number, f: PoseFrame): StagedPose | null {
  const p = r.plan;
  if (r.back === 'chase') {
    // Back to where the sim has them, then let go.
    const dx = x - r.x;
    const dz = z - r.z;
    const len = Math.hypot(dx, dz);
    const step = Math.min(len, dt * CHASE_PACE);
    if (len < 0.08) {
      runs.delete(id);
      return null;
    }
    r.x += (dx / len) * step;
    r.z += (dz / len) * step;
    r.walked += step;
    r.heading = Math.atan2(dx, dz);
    return walkPose(r.x, r.z, r.heading, r.walked);
  }
  const total = pathLength(p.path);
  const tick = doingsTick(f.mirror);
  const n = p.site.next;
  if (r.back === 'path' && r.leg > 0 && n) {
    // Back along the stalls' fronts to the first stall, then home.
    const at = onPath(n.path, r.leg);
    r.x = at.x;
    r.z = at.z;
    r.heading = at.heading + Math.PI;
    return walkPose(r.x, r.z, r.heading, r.walked, 'marketbasket');
  }
  if (!arrived(r)) {
    const at = onPath(p.path, r.d);
    r.x = at.x;
    r.z = at.z;
    r.heading = r.back ? at.heading + Math.PI : at.heading;
    return walkPose(r.x, r.z, r.heading, r.walked, carried(p, r.back === 'path'));
  }
  if (marketLeg(p, tick) === 1 && n) {
    // On to the next stall along the fronts (never through a stall), then browsing there.
    const len = pathLength(n.path);
    if (r.leg < len) {
      r.leg = Math.min(len, r.leg + dt * LEISURE_PACE);
      r.walked += dt * LEISURE_PACE;
      const at = onPath(n.path, r.leg);
      r.x = at.x;
      r.z = at.z;
      r.heading = at.heading;
      return walkPose(r.x, r.z, r.heading, r.walked, 'marketbasket');
    }
    return doingPose({ ...p, site: { ...p.site, x: n.x, z: n.z, heading: n.heading } }, f.now, tick);
  }
  r.x = p.site.x;
  r.z = p.site.z;
  void total;
  return doingPose(p, f.now, tick);
}

// ------------------------------------------------------------------------------------- the provider

function plan(m: Mirror, tick: number, sim: Float32Array): void {
  rows = frameRows(sim);
  const busy = othersBusy(m);
  planLeisure(m, tick, sim, busy, plans);
  planFieldWork(m, rows, tick, fields);
  planSitting(m, rows, sits);
  const taken = { has: (id: number) => busy.has(id) || plans.has(id) || fields.has(id) || sits.has(id) };
  planGreetings(m.residents, rows, tick, taken, greets);
}

function publishSpots(m: Mirror): void {
  spotMirror = m;
  if (offSpots) return;
  offSpots = registerSoundSpots('leisure', (q) => {
    const mm = spotMirror;
    if (!mm) return [];
    const at: AtDoing = (p) => {
      const r = runs.get(p.id);
      return !!r && arrived(r);
    };
    return leisureSoundSpots(
      plans.values(),
      at,
      fields.values(),
      mm.gatherings.value,
      mm.tick.value,
      wetDamp(mm.weather.value?.today),
      q,
    );
  });
}

export const leisurePoses: PoseProvider = {
  id: 'leisure',
  priority: LEISURE_PRIORITY,
  frame(f: PoseFrame): boolean {
    const m = f.mirror;
    const sim = m.agents.latest;
    const tick = doingsTick(m);
    dt = lastNow < 0 ? 0 : Math.max(0, Math.min(0.1, f.now - lastNow));
    lastNow = f.now;
    publishSpots(m);
    if (tick !== planTick || sim !== planSim) {
      planTick = tick;
      planSim = sim;
      plan(m, tick, sim);
    }
    // Outings: new ones start at the door (or where they stand), finished ones head back.
    for (const [id, p] of plans) {
      const r = runs.get(id);
      if (!r) {
        const [x, z] = p.path[0]!;
        runs.set(id, { plan: p, d: 0, walked: 0, leg: 0, back: false, x, z, heading: 0 });
      } else if (r.back) continue;
      else if (r.plan.kind === p.kind && r.plan.site.key === p.site.key) r.plan = p;
      // Wanted elsewhere: back from here first, and out again to there.
      else r.back = r.plan.from === 'out' || rows.has(id) ? 'chase' : 'path';
    }
    for (const [id, r] of runs) {
      const outdoors = rows.has(id);
      if (!plans.has(id) && !r.back) r.back = r.plan.from === 'out' || outdoors ? 'chase' : 'path';
      // The sim brought a walker from home out of doors: follow it from where they are.
      if (r.back === 'path' && outdoors) r.back = 'chase';
      if (r.back === 'chase' && (!outdoors || f.there?.(id) === false)) {
        // Gone indoors under us (the sim's own walk ended at a door), or off on a walk of their own (pace.ts), which
        // ends far from here: nothing to chase.
        runs.delete(id);
        continue;
      }
      if (r.back === 'chase') continue;
      const total = pathLength(r.plan.path);
      if (r.back === 'path') {
        // From the second stall: back along the fronts first.
        if (r.leg > 0) r.leg = Math.max(0, r.leg - dt * LEISURE_PACE);
        else r.d = Math.max(0, Math.min(r.d, total) - dt * LEISURE_PACE);
        r.walked += dt * LEISURE_PACE;
        if (r.d <= 0) runs.delete(id);
      } else if (r.d < total && (r.d > 0 || (f.there?.(id) ?? true))) {
        // (Nobody sets out, from home either, while they are still to be seen on the way there.)
        r.d = Math.min(total, r.d + dt * LEISURE_PACE);
        r.walked += dt * LEISURE_PACE;
      }
    }
    // Greeters' legs keep their own pace from where the sim walks them.
    for (const id of [...greetWalk.keys()]) if (!greets.has(id)) greetWalk.delete(id);
    for (const id of greets.keys()) {
      const row = rows.get(id);
      if (!row) continue;
      const w = greetWalk.get(id);
      if (!w) greetWalk.set(id, { x: row.x, z: row.z, walked: hash2(id, 5, 3) * STRIDE });
    }
    return runs.size > 0 || fields.size > 0 || sits.size > 0 || greets.size > 0;
  },
  extras(f: PoseFrame, out: ExtraFigure[]): void {
    for (const [id, r] of runs) {
      if (r.plan.from !== 'home' || r.back === 'chase' || f.outdoors.has(id) || !f.mirror.residents.has(id))
        continue;
      if (!arrived(r)) {
        const at = onPath(r.plan.path, r.d);
        out.push({ id, x: at.x, z: at.z, heading: at.heading });
      } else out.push({ id, x: r.plan.site.x, z: r.plan.site.z, heading: r.plan.site.heading });
    }
  },
  pose(id: number, x: number, z: number, f: PoseFrame): StagedPose | null {
    const r = runs.get(id);
    if (r) return runPose(r, id, x, z, f);
    const fp = fields.get(id);
    if (fp) return fieldPose(fp.id, fp.heading, x, z, f.now, fp.work);
    const s = sits.get(id);
    if (s) return { x: s.x, z: s.z, heading: s.heading, motion: MOTION.sit, phase: 0, lift: s.lift };
    const g = greets.get(id);
    if (g) {
      const w = greetWalk.get(id);
      if (w) {
        w.walked += Math.hypot(x - w.x, z - w.z);
        w.x = x;
        w.z = z;
      }
      return greetPose(g, x, z);
    }
    return null;
  },
};

// ------------------------------------------------------------------------------------- the card

const dayOf = (tick: number): number => Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);

/**
 * What a resident is seen doing by the things people do, as of the last frame, in the card's words
 * (or null): a doing (on the way there, at it, or on the way home), the season's field work, a
 * greeting, or what they do at a gathering. `simDoing` is the sim's own line (the gathering's
 * "At the picnic" is only replaced while they are seated there).
 */
export function stagedLeisureDoing(m: Mirror, id: number, simDoing?: string | null): string | null {
  if (inMoment(id)) return null;
  const tick = m.tick.value;
  const r = runs.get(id);
  if (r && r.back !== 'chase') {
    const n = hash2(id, dayOf(tick), 29);
    if (r.back === 'path' && r.plan.kind === 'well') return 'Carrying a bucket home, slopping a little';
    if (r.back === 'path' && r.plan.kind === 'field') return 'Back to the farm, boots first';
    if (r.back === 'path' && r.plan.kind === 'trade') return 'Back indoors to work';
    if (r.back === 'path') return 'Heading home';
    if (r.plan.kind === 'field' && !arrived(r)) return 'Off out to the field';
    if (r.plan.kind === 'trade' && !arrived(r)) return 'Stepping out to work, tools and all';
    return leisureWords(r.plan, n);
  }
  const f = fields.get(id);
  if (f) {
    const list = FIELD_WORDS[f.work];
    return list[Math.floor(hash2(id, dayOf(tick), 31) * list.length)]!;
  }
  const g = greets.get(id);
  if (g) {
    const o = m.residents.get(g.other);
    if (o) return greetWords(o.given);
  }
  const act = seatedAct(id, tick);
  if (act) {
    const seated = gatheringById.get(act.gathering.kind)?.doing;
    if (!simDoing || simDoing === seated) return actWords(act.gathering.kind, act.act);
  }
  return null;
}

// ------------------------------------------------------------------------------------- debug and tests

/** Debug: whether a resident's figure has reached its doing (not walking to or from it). */
export function leisureArrived(id: number): boolean {
  const r = runs.get(id);
  return !!r && arrived(r);
}

/** Debug (shots): every outing on its way out is put at its place now. */
export function leisureArriveAll(): void {
  for (const r of runs.values()) if (!r.back) r.d = pathLength(r.plan.path);
}

/** Tests and debug: the plans and figures now. */
export function leisureState(): {
  plans: ReadonlyMap<number, LeisurePlan>;
  fields: ReadonlyMap<number, FieldPlan>;
  sits: ReadonlyMap<number, SitPlan>;
  greets: ReadonlyMap<number, GreetPlan>;
  runs: number;
} {
  return { plans, fields, sits, greets, runs: runs.size };
}

/** Tests and a new valley: forget every plan and outing. */
export function resetLeisurePoses(): void {
  plans.clear();
  fields.clear();
  sits.clear();
  greets.clear();
  runs.clear();
  greetWalk.clear();
  rows = new Map();
  planTick = -1;
  planSim = null;
  lastNow = -1;
  offSpots?.();
  offSpots = null;
  spotMirror = null;
}
