// P7C: the musicians' pose provider (render/poses.ts, priority 15: the festival and a moment such as
// a wedding outrank it, it outranks a doing by the hour). It stages the residents of the plan
// `musicians.ts` makes from the shared Mirror: the day's players at their places with their
// instruments, and on winter evenings the carolers on their round with lanterns and each household
// at its door. Residents the sim has indoors join as extra figures. Timing is the game's tick
// (shared), smoothed between turns with the local clock (motion only).
import { MOTION } from '@qoti/art';
import { AgentAnim } from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { inMoment } from './momentPoses';
import { along } from './moments';
import {
  buskersAt,
  carolAt,
  musicianDoing,
  musicTick,
  planMusicians,
  type Busker,
  type CarolPlan,
  type MusicPlan,
  type MusicReads,
} from './musicians';
import type { ExtraFigure, PoseFrame, PoseProvider, StagedPose } from './poses';

const TAU = Math.PI * 2;
/** The agents layer's stride (tiles a walk cycle). */
const STRIDE = 0.36;
/** A singer's place in the file between doors: this far behind the one ahead, and off the middle. */
const FILE_GAP = 0.3;
const FILE_SIDE = 0.11;
/** The household claps for this many ticks before the carolers move on. */
const CLAP_TICKS = 12;

/** A player at their place. The phase runs on the local clock: a tune's beat is each seat's own. */
export function buskerPose(b: Busker, now: number): StagedPose {
  const pose: StagedPose = {
    x: b.x,
    z: b.z,
    heading: b.heading,
    motion: MOTION.play,
    phase: (now * 2.4 + b.who) % TAU,
    kind: b.kind,
  };
  if (b.prop) pose.prop = b.prop;
  return pose;
}

/** Singer `k` of the carolers at tick `t`: in the arc at a door, or in file on the way to the next. */
export function singerPose(p: CarolPlan, k: number, t: number, now: number): StagedPose | null {
  const at = carolAt(p, t);
  if (!at) return null;
  if (at.stop >= 0) {
    const s = p.stops[at.stop]!.singers[k]!;
    // Humming: the head and shoulders sway (the rig's talk), each a little out of step.
    return {
      x: s.x,
      z: s.z,
      heading: s.heading,
      motion: MOTION.talk,
      phase: (now * 2 + k) % TAU,
      prop: 'lantern',
    };
  }
  const leg = p.legs[at.leg]!;
  const d = at.d - k * FILE_GAP;
  const s = along(leg.path, leg.cum, d);
  const side = k % 2 ? FILE_SIDE : -FILE_SIDE;
  return {
    x: s.x + Math.cos(s.heading) * side,
    z: s.z - Math.sin(s.heading) * side,
    heading: s.heading,
    motion: d > 0 ? AgentAnim.walk : AgentAnim.idle,
    phase: ((Math.max(0, d) / STRIDE) * TAU) % TAU,
    prop: 'lantern',
  };
}

/** A member of the household at `stop`'s door at tick `t`: listening, and clapping at the end. */
export function listenerPose(
  p: CarolPlan,
  stop: number,
  i: number,
  t: number,
  now: number,
): StagedPose | null {
  const s = p.stops[stop]!;
  // They come to the door a moment after the singing starts.
  if (t < s.from + 4 || t >= s.to || t >= p.to) return null;
  const l = s.listeners[i]!;
  const clap = t >= s.to - CLAP_TICKS;
  return {
    x: l.x,
    z: l.z,
    heading: l.heading,
    motion: clap ? MOTION.clap : AgentAnim.idle,
    phase: clap ? (now * 4.5 + i) % TAU : 0,
  };
}

type Role =
  | { kind: 'busker'; b: Busker }
  | { kind: 'singer'; k: number }
  | { kind: 'listener'; stop: number; i: number };

/** Who has a part today; a resident with two keeps them in order (a player by day, a listener by night). */
export function rolesOf(plan: MusicPlan): Map<number, Role[]> {
  const roles = new Map<number, Role[]>();
  const add = (id: number, r: Role): void => {
    const list = roles.get(id);
    if (list) list.push(r);
    else roles.set(id, [r]);
  };
  for (const b of plan.buskers) add(b.who, { kind: 'busker', b });
  if (plan.carol) {
    plan.carol.singers.forEach((id, k) => add(id, { kind: 'singer', k }));
    plan.carol.stops.forEach((s, stop) =>
      s.listeners.forEach((l, i) => add(l.id, { kind: 'listener', stop, i })),
    );
  }
  return roles;
}

export function poseOf(
  plan: MusicPlan,
  list: readonly Role[] | undefined,
  t: number,
  now: number,
): StagedPose | null {
  if (!list) return null;
  for (const r of list) {
    let p: StagedPose | null;
    if (r.kind === 'busker') p = t >= r.b.from && t < r.b.to ? buskerPose(r.b, now) : null;
    else if (!plan.carol) p = null;
    else if (r.kind === 'singer') p = singerPose(plan.carol, r.k, t, now);
    else p = listenerPose(plan.carol, r.stop, r.i, t, now);
    if (p) return p;
  }
  return null;
}

// --- The provider ------------------------------------------------------------------------------

let plan: MusicPlan | null = null;
let roles = new Map<number, Role[]>();
let tickF = 0;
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

/** The plan and the smoothed tick the provider staged its last frame at (the layer follows them). */
export function musicNow(): { plan: MusicPlan | null; tick: number } {
  return { plan, tick: tickF };
}

/**
 * What a resident staged as a musician is doing, as of the last frame, in the card's words: the sim
 * has them at home, so the card would say so while they play at the market. Null when the plan has
 * them nowhere, or a moment (a wedding, a supper) stages them instead.
 */
export function stagedMusicianDoing(id: number): string | null {
  if (!plan || inMoment(id)) return null;
  return musicianDoing(plan, tickF, id);
}

/** The plan for a Mirror now, as the provider and the layer both read it. */
export function musicPlanOf(m: Mirror): MusicPlan {
  return planMusicians(
    m as unknown as MusicReads,
    musicTick(m.tick.value),
    m.revision.value * 100003 + m.hamletRevision.value,
  );
}

export const musicianPoses: PoseProvider = {
  id: 'musicians',
  priority: 15,
  frame(f: PoseFrame): boolean {
    const m = f.mirror;
    tickF = musicTick(smoothTick(m, f.now));
    const next = musicPlanOf(m);
    if (next !== plan) {
      plan = next;
      roles = rolesOf(next);
    }
    if (buskersAt(next, tickF).length) return true;
    return next.carol !== null && tickF >= next.carol.from && tickF < next.carol.to;
  },
  pose(id: number, _x: number, _z: number, f: PoseFrame): StagedPose | null {
    return plan ? poseOf(plan, roles.get(id), tickF, f.now) : null;
  },
  extras(f: PoseFrame, out: ExtraFigure[]): void {
    if (!plan) return;
    for (const [id, list] of roles) {
      if (f.outdoors.has(id) || !f.mirror.residents.has(id)) continue;
      const p = poseOf(plan, list, tickF, f.now);
      if (p) out.push({ id, x: p.x, z: p.z, heading: p.heading });
    }
  },
};
