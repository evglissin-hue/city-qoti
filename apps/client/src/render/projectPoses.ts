// P7I: a work day on a Village project (docs/build/cycle-p7i-projects.md). A pose provider
// (render/poses.ts, priority 15: under the festival and the moments, over the doings). On the work
// day, from 09:00 to 16:00, the residents the sim has standing round the site (its volunteers: the
// schedule override sends them to stand within two tiles of the footprint) face the site and work:
// hammering, carrying a plank to the stack and back, planing a board, holding a post steady. Who
// does what comes from the shared Mirror alone (ids and a half hour of sim time, through
// `hash2`), so both players see the same crew; the local clock only drives the motion.
import { MOTION } from '@qoti/art';
import { content } from '@qoti/content';
import {
  AGENT_STRIDE,
  AgentAnim,
  footprintSize,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type Rot4,
} from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { hash2 } from './coords';
import { doingsTick, GAME_SLOT, hourOfTick } from './doingPoses';
import type { PoseFrame, PoseProvider, StagedPose } from './poses';

/** Under the festival (0) and the moments (10), over the doings (20). */
export const PROJECT_POSE_PRIORITY = 15;
/** The work day's hours (the sim's WORK_FROM and WORK_TO). */
export const WORK_FROM = 9;
export const WORK_TO = 16;
/** Folk this close to the footprint (tiles, edge to figure) are on the crew. */
export const CREW_REACH = 2.6;
/** The figure's walk cycle (tiles, as the agents layer's STRIDE) and its pace carrying a plank. */
const STRIDE = 0.36;
const PACE = 0.6;
/** A carrier's round: out with the plank, a beat to set it down, back, a beat to pick the next. */
const BEAT = 0.8;

export type Job = 'hammer' | 'plank' | 'plane' | 'post';

/** One of the crew this slot: where they stand, and which way is the site. */
export interface CrewPlan {
  id: number;
  job: Job;
  /** The nearest point of the footprint (the way they face) and the walk a carrier makes toward it. */
  tx: number;
  tz: number;
  reach: number;
  /** A beat of their own, in seconds, so a crew does not move as one. */
  offset: number;
}

/** Whether the work day is on: the called day, 09:00 up to 16:00. */
export function workWindow(hour: number): boolean {
  return hour >= WORK_FROM && hour < WORK_TO;
}

/** The job a resident takes for a half hour of sim time (the same for both players). */
export function jobFor(id: number, slot: number, canCarry: boolean): Job {
  const r = hash2(id, slot, 71);
  if (r < 0.34) return 'hammer';
  if (r < 0.6) return canCarry ? 'plank' : 'hammer';
  if (r < 0.82) return 'plane';
  return 'post';
}

/** The nearest point of a rect [x0, z0, x1, z1] (tiles, the far edge exclusive) to a point. */
function nearest(rect: readonly [number, number, number, number], x: number, z: number): [number, number] {
  return [Math.max(rect[0], Math.min(rect[2], x)), Math.max(rect[1], Math.min(rect[3], z))];
}

const crew = new Map<number, CrewPlan>();
let planTick = -1;
let planSim: Float32Array | null = null;
let planProject: unknown = null;

/** The site's footprint as a rect, or null when there is no project to work on. */
export function siteRect(mirror: Mirror): [number, number, number, number] | null {
  const p = mirror.project.value;
  if (!p) return null;
  const b = mirror.buildings.get(p.siteId);
  const def = b ? content.buildingById.get(b.def) : undefined;
  if (!b || !def || b.stage !== 'construction') return null;
  const [w, d] = footprintSize(def, b.rot as Rot4);
  return [b.x, b.z, b.x + w, b.z + d];
}

/** The crew on the site this tick, into `out` (cleared first). */
export function planCrew(
  mirror: Mirror,
  frame: Float32Array,
  tick: number,
  out: Map<number, CrewPlan>,
): void {
  out.clear();
  const p = mirror.project.value;
  const rect = siteRect(mirror);
  if (!p || !rect || p.volunteers <= 0) return;
  const today = Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
  if (p.workDay !== today || !workWindow(hourOfTick(tick))) return;
  const ids = p.volunteerIds ? new Set(p.volunteerIds) : null;
  const near: { id: number; x: number; z: number; d: number }[] = [];
  for (let o = 0; o + AGENT_STRIDE <= frame.length; o += AGENT_STRIDE) {
    if (frame[o + 5] !== AgentAnim.idle) continue;
    const x = frame[o + 1]!;
    const z = frame[o + 2]!;
    const [nx, nz] = nearest(rect, x, z);
    const d = Math.hypot(nx - x, nz - z);
    // Standing on the footprint itself is no place for a crew; the ring round it is.
    if (d < 0.2 || d > CREW_REACH) continue;
    // The sim's own list when the view carries it (P7I's additive volunteerIds).
    if (ids && !ids.has(frame[o]!)) continue;
    near.push({ id: frame[o]!, x, z, d });
  }
  // No more than the count the sim says came: the nearest of those standing round the site.
  near.sort((a, b) => a.d - b.d || a.id - b.id);
  const slot = Math.floor(tick / GAME_SLOT);
  for (const n of near.slice(0, p.volunteers)) {
    const [tx, tz] = nearest(rect, n.x, n.z);
    const reach = Math.max(0, Math.min(1.1, n.d - 0.45));
    out.set(n.id, {
      id: n.id,
      job: jobFor(n.id, slot, reach > 0.4),
      tx,
      tz,
      reach,
      offset: hash2(n.id, slot, 73) * 7,
    });
  }
}

function pose(
  x: number,
  z: number,
  heading: number,
  motion: number,
  phase: number,
  extra?: Partial<StagedPose>,
): StagedPose {
  return { x, z, heading, motion, phase, ...extra };
}

/** The pose of one of the crew at (x, z) now. */
export function crewPose(c: CrewPlan, x: number, z: number, now: number): StagedPose {
  const face = Math.atan2(c.tx - x, c.tz - z);
  const t = now + c.offset;
  switch (c.job) {
    case 'hammer':
      return pose(x, z, face + Math.sin(t * 0.5) * 0.08, AgentAnim.work, 0, { kind: 0, prop: 'hammer' });
    case 'plane':
      return pose(x, z, face + Math.sin(t * 0.3) * 0.12, AgentAnim.work, 0, { kind: 3 });
    case 'post':
      return pose(x, z, face, MOTION.hold, 0);
    default: {
      // Out to the stack at the site's edge with a plank, a beat, back with empty hands, a beat.
      const dx = c.tx - x;
      const dz = c.tz - z;
      const len = Math.hypot(dx, dz) || 1;
      const walk = c.reach / PACE;
      const round = 2 * (walk + BEAT);
      const u = t % round;
      const at = (f: number): [number, number] => [
        x + (dx / len) * c.reach * f,
        z + (dz / len) * c.reach * f,
      ];
      if (u < walk) {
        const [px, pz] = at(u / walk);
        return pose(px, pz, face, AgentAnim.walk, (u * PACE * Math.PI * 2) / STRIDE, { prop: 'plank' });
      }
      if (u < walk + BEAT) {
        const [px, pz] = at(1);
        return pose(px, pz, face, MOTION.hold, 0, { prop: 'plank' });
      }
      if (u < 2 * walk + BEAT) {
        const [px, pz] = at(1 - (u - walk - BEAT) / walk);
        return pose(px, pz, face + Math.PI, AgentAnim.walk, (u * PACE * Math.PI * 2) / STRIDE);
      }
      return pose(x, z, face, AgentAnim.idle, 0);
    }
  }
}

export const projectPoses: PoseProvider = {
  id: 'projects',
  priority: PROJECT_POSE_PRIORITY,
  frame(f: PoseFrame): boolean {
    const mirror = f.mirror;
    const sim = mirror.agents.latest;
    const tick = doingsTick(mirror);
    const p = mirror.project.value;
    if (tick !== planTick || sim !== planSim || p !== planProject) {
      planTick = tick;
      planSim = sim;
      planProject = p;
      planCrew(mirror, sim, tick, crew);
    }
    return crew.size > 0;
  },
  pose(id: number, x: number, z: number, f: PoseFrame): StagedPose | null {
    const c = crew.get(id);
    return c ? crewPose(c, x, z, f.now) : null;
  },
};

/** Tests: forget the plan. */
export function resetProjectPoses(): void {
  crew.clear();
  planTick = -1;
  planSim = null;
  planProject = null;
}

/** Tests and debug: the crew now. */
export function crewState(): ReadonlyMap<number, CrewPlan> {
  return crew;
}
