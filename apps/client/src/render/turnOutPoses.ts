// P12D: a turn-out's hands at work (docs/build/cycle-p12-one-valley.md, Turn-out days). A pose
// provider beside the project work day's (same priority, the same crew poses): the sim's schedule
// override stands each hand at its spot (the view's `at`: where each stands and the tile they work
// at), and here they work it. Against a flood they carry sandbags (the seed sack) to the building's
// front and set them down; against a frost they carry straw (a sheaf) to the wheat; on a raid night
// they keep the door, one with a lantern. Who does what comes from the Mirror alone (ids and a half
// hour of sim time), so both players see the same crew.
import { AgentAnim, AGENT_STRIDE, MAP_SIZE, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@qoti/sim';
import type { TurnOutView } from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { hash2 } from './coords';
import { doingsTick, GAME_SLOT } from './doingPoses';
import type { PoseFrame, PoseProvider, StagedPose } from './poses';
import { crewPose, PROJECT_POSE_PRIORITY, type CrewPlan, type Job } from './projectPoses';

/** The project work day's own: under the festival and the moments, over the doings. */
export const TURN_OUT_POSE_PRIORITY = PROJECT_POSE_PRIORITY;
/** A hand this close to their stand tile's middle (tiles) is at work; further, still on the way. */
export const AT_SPOT = 1.2;

/** One hand this slot: the crew plan, and what they carry. */
export interface HandPlan extends CrewPlan {
  kind: TurnOutView['offers'][number]['kind'];
}

/** The job a hand takes for a half hour of sim time: carrying, mostly, and setting down. */
export function handJob(kind: HandPlan['kind'], id: number, slot: number, canCarry: boolean): Job {
  if (kind === 'raid') return 'post';
  const r = hash2(id, slot, 79);
  if (r < 0.6 && canCarry) return 'plank';
  return 'hammer';
}

/** The pose of one hand now: the project crew's, with the turn-out's things in hand. */
export function handPose(h: HandPlan, x: number, z: number, now: number): StagedPose {
  const p = crewPose(h, x, z, now);
  if (h.kind === 'raid') return h.offset < 3.5 ? { ...p, prop: 'lantern' } : p;
  const carried = h.kind === 'flood' ? 'seedbag' : 'sheaf';
  if (p.prop === 'plank') return { ...p, prop: carried };
  if (h.job === 'hammer') {
    // Setting down and squaring off: bent to the work, the pile at their feet.
    const { prop: _hammer, ...rest } = p;
    return { ...rest, ground: carried };
  }
  return p;
}

const crew = new Map<number, HandPlan>();
let planTick = -1;
let planSim: Float32Array | null = null;
let planView: unknown = null;

/** The hands at their spots this tick, into `out` (cleared first). */
export function planHands(
  mirror: Mirror,
  frame: Float32Array,
  tick: number,
  out: Map<number, HandPlan>,
): void {
  out.clear();
  const v = mirror.turnOut.value;
  const a = v?.active;
  if (!v || !a || v.at.length === 0) return;
  const today = Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
  if (a.day !== today) return;
  const spots = new Map<number, [number, number]>();
  for (const [id, stand, work] of v.at) spots.set(id, [stand, work]);
  const slot = Math.floor(tick / GAME_SLOT);
  for (let o = 0; o + AGENT_STRIDE <= frame.length; o += AGENT_STRIDE) {
    if (frame[o + 5] !== AgentAnim.idle) continue;
    const id = frame[o]!;
    const spot = spots.get(id);
    if (!spot) continue;
    const x = frame[o + 1]!;
    const z = frame[o + 2]!;
    const sx = (spot[0] % MAP_SIZE) + 0.5;
    const sz = Math.floor(spot[0] / MAP_SIZE) + 0.5;
    if (Math.hypot(sx - x, sz - z) > AT_SPOT) continue;
    const tx = (spot[1] % MAP_SIZE) + 0.5;
    const tz = Math.floor(spot[1] / MAP_SIZE) + 0.5;
    const d = Math.hypot(tx - x, tz - z);
    const reach = Math.max(0, Math.min(1.1, d - 0.45));
    out.set(id, {
      id,
      kind: a.kind,
      job: handJob(a.kind, id, slot, reach > 0.4),
      tx,
      tz,
      reach,
      offset: hash2(id, slot, 83) * 7,
    });
  }
}

export const turnOutPoses: PoseProvider = {
  id: 'turn-out',
  priority: TURN_OUT_POSE_PRIORITY,
  frame(f: PoseFrame): boolean {
    const mirror = f.mirror;
    const sim = mirror.agents.latest;
    const tick = doingsTick(mirror);
    const v = mirror.turnOut.value;
    if (tick !== planTick || sim !== planSim || v !== planView) {
      planTick = tick;
      planSim = sim;
      planView = v;
      planHands(mirror, sim, tick, crew);
    }
    return crew.size > 0;
  },
  pose(id: number, x: number, z: number, f: PoseFrame): StagedPose | null {
    const h = crew.get(id);
    return h ? handPose(h, x, z, f.now) : null;
  },
};

/** The hands now (the leisure poses leave them be). */
export function handsState(): ReadonlyMap<number, HandPlan> {
  return crew;
}

/** Tests: forget the plan. */
export function resetTurnOutPoses(): void {
  crew.clear();
  planTick = -1;
  planSim = null;
  planView = null;
}
