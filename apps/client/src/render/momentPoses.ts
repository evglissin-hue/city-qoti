// P5G: the moments' pose provider (render/poses.ts, priority 10: the festival outranks a moment, a
// moment outranks a doing by the hour). It stages the residents in the plans `moments.ts` makes from
// the shared Mirror: the couple and their friends on the wedding walk, a neighbor calling at a house
// with a new baby, the farm families seated at the harvest supper, the children round the snowmen on
// the first snow morning. Residents the sim has indoors join as extra figures where their pose is.
// Timing is the game's tick (shared), smoothed between turns with the local clock (motion only).
import { MOTION, type ExtraKind } from '@qoti/art';
import { AgentAnim } from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { hash2 } from './coords';
import { SEAT_DROP } from './gait';
import {
  along,
  momentsAt,
  WALK_PER_TICK,
  type BabyPlan,
  type MomentPlan,
  type MomentReads,
  type SnowPlan,
  type SupperPlan,
  type WeddingPlan,
} from './moments';
import type { ExtraFigure, PoseFrame, PoseProvider, StagedPose } from './poses';

const TAU = Math.PI * 2;
/** The agents layer's stride (tiles a walk cycle). */
const STRIDE = 0.36;
/** How high a seated figure's origin rides (the bench top less the rig's drop, `gait.ts` SEAT_DROP). */
export const SIT_LIFT = 0.12 - SEAT_DROP * 1.7;

type Role =
  | { kind: 'couple'; plan: WeddingPlan; slot: 0 | 1 }
  | { kind: 'guest'; plan: WeddingPlan; slot: number }
  | { kind: 'call'; plan: BabyPlan; call: number }
  | { kind: 'seat'; plan: SupperPlan; seat: number }
  | { kind: 'kid'; plan: SnowPlan; kid: number }
  | { kind: 'watch'; plan: SnowPlan; watcher: number };

/** Who has a part in which plan; a resident in two keeps the first (a wedding before a call). */
export function rolesOf(plans: readonly MomentPlan[]): Map<number, Role[]> {
  const roles = new Map<number, Role[]>();
  const add = (id: number, r: Role): void => {
    const list = roles.get(id);
    if (list) list.push(r);
    else roles.set(id, [r]);
  };
  for (const plan of plans) {
    if (plan.kind === 'wedding') {
      plan.couple.forEach((id, i) => add(id, { kind: 'couple', plan, slot: i as 0 | 1 }));
      plan.guests.forEach((id, i) => add(id, { kind: 'guest', plan, slot: i }));
    } else if (plan.kind === 'baby') plan.calls.forEach((c, i) => add(c.id, { kind: 'call', plan, call: i }));
    else if (plan.kind === 'supper') plan.seats.forEach((s, i) => add(s.id, { kind: 'seat', plan, seat: i }));
    else {
      plan.kids.forEach((k, i) => add(k.id, { kind: 'kid', plan, kid: i }));
      plan.watchers.forEach((w, i) => add(w.id, { kind: 'watch', plan, watcher: i }));
    }
  }
  return roles;
}

const facing = (x: number, z: number, tx: number, tz: number): number => Math.atan2(tx - x, tz - z);

/** The children's knit hat and scarf in the snow, in a bright wool that reads on white. */
const WINTER: readonly ExtraKind[] = ['hat:knit', 'scarf'];
const WOOLS = [0xd8433a, 0x2f6fb0, 0xe8b12e, 0x3f8f5a, 0xc2468a, 0xe0752e];
const winterTint = (id: number): number => WOOLS[(hash2(id, 7, 51) * WOOLS.length) | 0]!;

/** What the couple wear for the day: a flower crown and a posy; a buttonhole. */
const BRIDE: readonly ExtraKind[] = ['crown', 'bouquet'];
const GROOM: readonly ExtraKind[] = ['buttonhole'];

function weddingPose(
  p: WeddingPlan,
  role: 'couple' | 'guest',
  slot: number,
  t: number,
  now: number,
): StagedPose | null {
  const pose = walkPose(p, role, slot, t, now);
  if (pose && role === 'couple') pose.wear = slot === 0 ? BRIDE : GROOM;
  return pose;
}

/** The couple's middle and the way they face at tick `t` on the wedding walk, or null (the petals). */
export function coupleAt(p: WeddingPlan, t: number): { x: number; z: number; pause: boolean } | null {
  const a = walkPose(p, 'couple', 0, t, 0);
  const b = walkPose(p, 'couple', 1, t, 0);
  if (!a || !b) return null;
  const e = t - p.from;
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, pause: e >= p.outTicks && e < p.outTicks + p.pauseTicks };
}

function walkPose(
  p: WeddingPlan,
  role: 'couple' | 'guest',
  slot: number,
  t: number,
  now: number,
): StagedPose | null {
  const e = t - p.from;
  if (e < 0 || t >= p.to) return null;
  const len = p.cum[p.cum.length - 1]!;
  const pauseAt = p.outTicks;
  const backAt = p.outTicks + p.pauseTicks;
  if (e >= pauseAt && e < backAt) {
    // At the hall's door: the couple side by side facing it, then turned to each other; the friends
    // in a little arc behind them, clapping.
    const late = e - pauseAt > p.pauseTicks * 0.5;
    if (role === 'couple') {
      // Facing the door, then turned to each other for the second half.
      const g = p.gather[slot]!;
      const o = p.gather[1 - slot]!;
      const heading = late ? facing(g.x, g.z, o.x, o.z) : g.heading;
      return { x: g.x, z: g.z, heading, motion: late ? MOTION.talk : AgentAnim.idle, phase: (now * 3) % TAU };
    }
    const g = p.gather[2 + slot]!;
    return { x: g.x, z: g.z, heading: g.heading, motion: MOTION.clap, phase: (now * 4.5 + slot) % TAU };
  }
  // Walking: out to the hall, then home again; the couple lead, the friends two by two behind.
  const back = e >= backAt;
  const d = back ? len - (e - backAt) * WALK_PER_TICK : e * WALK_PER_TICK;
  const lag = role === 'couple' ? 0 : 0.75 + 0.45 * Math.floor(slot / 2);
  const s = along(p.path, p.cum, back ? d + lag : d - lag);
  const heading = back ? s.heading + Math.PI : s.heading;
  const side = role === 'couple' ? (slot === 0 ? 0.1 : -0.1) : slot % 2 === 0 ? 0.16 : -0.16;
  const x = s.x + Math.cos(s.heading) * side;
  const z = s.z - Math.sin(s.heading) * side;
  // Before their turn to set off (and after they are home) they wait at the door.
  const moving = back ? d + lag < len && d + lag > 0 : d - lag > 0 && d - lag < len;
  const phase = ((back ? len - d : d) / STRIDE) * TAU;
  return {
    x,
    z,
    heading,
    motion: moving ? AgentAnim.walk : AgentAnim.idle,
    phase: phase % TAU,
    lift: role === 'couple' && back && moving ? 0.02 * Math.abs(Math.sin(phase)) : 0,
  };
}

function rolePose(role: Role, t: number, now: number): StagedPose | null {
  switch (role.kind) {
    case 'couple':
    case 'guest':
      return weddingPose(role.plan, role.kind, role.slot, t, now);
    case 'call': {
      const c = role.plan.calls[role.call]!;
      if (t < c.from || t >= c.to) return null;
      return {
        x: c.at.x,
        z: c.at.z,
        heading: c.at.heading,
        motion: MOTION.talk,
        phase: (now * 3 + role.call) % TAU,
      };
    }
    case 'seat': {
      const p = role.plan;
      if (t < p.seatFrom || t >= p.seatTo) return null;
      const s = p.seats[role.seat]!;
      return { x: s.x, z: s.z, heading: s.heading, motion: MOTION.sit, phase: 0, lift: SIT_LIFT };
    }
    case 'kid': {
      const p = role.plan;
      if (t < p.from || t >= p.to) return null;
      const k = p.kids[role.kid]!;
      if (k.play === 'chase') {
        // Round and round the snowman at a run.
        const a = k.a + ((t - p.from) * 0.07) / k.r;
        const x = k.x + Math.sin(a) * k.r;
        const z = k.z + Math.cos(a) * k.r;
        return {
          x,
          z,
          heading: a + Math.PI / 2,
          motion: AgentAnim.walk,
          phase: ((a * k.r) / STRIDE) * TAU * 1.4,
          lift: 0.02 * Math.abs(Math.sin(a * 6)),
          wear: WINTER,
          wearTint: winterTint(k.id),
        };
      }
      // A little way off, turned to the others, an arm up to throw now and then.
      const x = k.x + Math.sin(k.a) * (k.r + 0.08);
      const z = k.z + Math.cos(k.a) * (k.r + 0.08);
      return {
        x,
        z,
        heading: facing(x, z, k.x, k.z),
        motion: MOTION.waveStill,
        phase: (now * 2.5 + role.kid) % TAU,
        wear: WINTER,
        wearTint: winterTint(k.id),
      };
    }
    case 'watch': {
      const p = role.plan;
      if (t < p.from || t >= p.to) return null;
      const w = p.watchers[role.watcher]!;
      return { x: w.x, z: w.z, heading: w.heading, motion: AgentAnim.idle, phase: 0 };
    }
  }
}

// --- The provider ------------------------------------------------------------------------------

let plans: MomentPlan[] = [];
let roles = new Map<number, Role[]>();
let tickF = 0;

/** The smoothed tick the provider staged its last frame at (the petals layer follows it). */
export function momentTick(): number {
  return tickF;
}

/** Whether a moment stages this resident as of the last frame (it outranks the musicians and the doings). */
export function inMoment(id: number): boolean {
  return poseAt(roles.get(id), tickF, 0) !== null;
}
let lastTick = -1;
let lastAt = 0;

/** The game tick smoothed between turns (the local clock only fills the gap until the next turn). */
function smoothTick(m: Mirror, now: number): number {
  const tick = m.tick.value;
  if (tick !== lastTick) {
    lastTick = tick;
    lastAt = now;
  }
  const speed = m.clock.value.speed;
  return tick + Math.min(Math.max(0, now - lastAt) * 10 * speed, 1.5 * speed);
}

/** Whether anyone in the plans has a part at tick `t`. */
function anyLive(t: number): boolean {
  for (const p of plans) {
    if (p.kind === 'wedding' && t >= p.from && t < p.to) return true;
    if (p.kind === 'baby' && p.calls.some((c) => t >= c.from && t < c.to)) return true;
    if (p.kind === 'supper' && t >= p.seatFrom && t < p.seatTo && p.seats.length) return true;
    if (p.kind === 'snow' && t >= p.from && t < p.to && (p.kids.length || p.watchers.length)) return true;
  }
  return false;
}

/** The first of a resident's parts that is on at tick `t`. */
export function poseAt(list: readonly Role[] | undefined, t: number, now: number): StagedPose | null {
  if (!list) return null;
  for (const r of list) {
    const p = rolePose(r, t, now);
    if (p) return p;
  }
  return null;
}

export const momentPoses: PoseProvider = {
  id: 'moments',
  priority: 10,
  frame(f: PoseFrame): boolean {
    const m = f.mirror;
    tickF = smoothTick(m, f.now);
    const next = momentsAt(
      m as unknown as MomentReads,
      m.tick.value,
      m.revision.value * 100003 + m.hamletRevision.value,
    );
    if (next !== plans) {
      plans = next;
      roles = rolesOf(plans);
    }
    return plans.length > 0 && anyLive(tickF);
  },
  pose(id: number, _x: number, _z: number, f: PoseFrame): StagedPose | null {
    return poseAt(roles.get(id), tickF, f.now);
  },
  extras(f: PoseFrame, out: ExtraFigure[]): void {
    const m = f.mirror;
    for (const [id, list] of roles) {
      if (f.outdoors.has(id) || !m.residents.has(id)) continue;
      const p = poseAt(list, tickF, f.now);
      if (p) out.push({ id, x: p.x, z: p.z, heading: p.heading });
    }
  },
};
