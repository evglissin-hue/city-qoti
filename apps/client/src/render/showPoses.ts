// P7J: the County Show's pose provider (render/poses.ts, priority 12: after the moments, before the
// doings by the hour). It stages the judge (a figure of its own, `JUDGE_ID`, in a top hat with a
// clipboard) along the walk `show.ts` plans from the shared Mirror, and the residents who gather at
// each stop and in front of the town hall for the results, clapping when they come in at 21:00.
// Timing is the game's tick (shared), smoothed between turns with the local clock (motion only).
import { MOTION, type ExtraKind } from '@qoti/art';
import { AgentAnim } from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import type { ExtraFigure, PoseFrame, PoseProvider, StagedPose } from './poses';
import type { SoundSpot } from './soundSpots';
import {
  JUDGE_ID,
  JUDGE_PACE,
  judgeAt,
  planJudge,
  type JudgePlan,
  type JudgeStop,
  type ShowReads,
} from './show';
import { dayOf, tickAt } from './moments';

const TAU = Math.PI * 2;
/** The agents layer's stride (tiles a walk cycle). */
const STRIDE = 0.36;
/** The judge's good coat: a top hat and a buttonhole, in bottle green. */
const JUDGE_WEAR: readonly ExtraKind[] = ['hat:top', 'buttonhole'];
const JUDGE_TINT = 0x2f4a3e;

let plan: JudgePlan | null = null;
/** Debug and e2e: the judge staged today in this client, its clock shifted to an hour (`__qoti.judge`). */
let forced: { day: number; shift: number } | null = null;
let planDay = -2;
let planKey = '';
let tickF = 0;
let lastTick = -1;
let lastAt = 0;
/** Who has a part: resident id to their stop and place in its crowd. */
let roles = new Map<number, { stop: JudgeStop; slot: number }[]>();

function smoothTick(m: Mirror, now: number): number {
  const tick = m.tick.value;
  if (tick !== lastTick) {
    lastTick = tick;
    lastAt = now;
  }
  const speed = m.clock.value.speed;
  return tick + Math.min(Math.max(0, now - lastAt) * 10 * speed, 1.5 * speed);
}

/**
 * The day's plan, made once a day (the walk does not move under the judge's feet when a building goes
 * up mid-walk), again when the weather turns, and dropped the day after.
 */
export function currentJudgePlan(m: Mirror): JudgePlan | null {
  const tick = m.tick.value;
  const day = dayOf(tick);
  const storm = m.weather.value?.today === 'storm';
  const key = `${day}:${storm ? 's' : ''}:${forced ? forced.day : ''}`;
  if (key !== planKey || day !== planDay) {
    planKey = key;
    planDay = day;
    plan = planJudge(m as unknown as ShowReads, tick, forced?.day);
    roles = new Map();
    if (plan)
      for (const s of plan.stops)
        s.crowd.forEach((c, slot) => {
          const list = roles.get(c.id);
          if (list) list.push({ stop: s, slot });
          else roles.set(c.id, [{ stop: s, slot }]);
        });
  }
  return plan;
}

/**
 * Debug and e2e: stages the show's judge today in this client's view, as the clock would show them at
 * `hour` (the sim never hears of it); null stops it. Returns the plan.
 */
export function forceJudge(m: Mirror, hour: number | null): JudgePlan | null {
  const tick = m.tick.value;
  forced = hour === null ? null : { day: dayOf(tick), shift: tickAt(dayOf(tick), hour) - tick };
  resetJudge();
  return currentJudgePlan(m);
}

/** The plan's clock: the shared tick, shifted while the judge is forced. */
const clockOf = (t: number): number => t + (forced?.shift ?? 0);

/** Debug and tests: forget the plan, so the next frame plans afresh. */
export function resetJudge(): void {
  plan = null;
  planKey = '';
  planDay = -2;
  roles = new Map();
}

function judgePose(p: JudgePlan, t: number, now: number): StagedPose | null {
  const at = judgeAt(p, t);
  if (!at) return null;
  const base = { wear: JUDGE_WEAR, wearTint: JUDGE_TINT, prop: 'paper' as const };
  if (at.walking) {
    // The walk cycle from the distance walked: the phase runs on the shared tick.
    const d = (t - p.from) * JUDGE_PACE;
    return {
      ...base,
      x: at.spot.x,
      z: at.spot.z,
      heading: at.spot.heading,
      motion: AgentAnim.walk,
      phase: ((d / STRIDE) * TAU) % TAU,
    };
  }
  const s = at.stop!;
  // At a stop: looking and writing, now and then a word with the crowd; at the hall, a speech.
  const talking = s.kind === 'hall' ? t < resultsTick(p) : Math.floor((t - s.from) / 40) % 3 === 2;
  return {
    ...base,
    x: s.at.x,
    z: s.at.z,
    heading: s.at.heading,
    motion: talking ? MOTION.talk : MOTION.hold,
    phase: (now * 3) % TAU,
  };
}

function resultsTick(p: JudgePlan): number {
  return tickAt(p.day, 21);
}

function crowdPose(
  list: { stop: JudgeStop; slot: number }[] | undefined,
  p: JudgePlan,
  t: number,
  now: number,
): StagedPose | null {
  if (!list) return null;
  for (const { stop, slot } of list) {
    if (t < stop.from || t >= stop.to) continue;
    const c = stop.crowd[slot]!;
    const results = resultsTick(p);
    // At the hall the crowd claps when the results come in; at a stop they watch and chat.
    const clap = stop.kind === 'hall' && t >= results && t < results + 40;
    const chat = !clap && Math.floor((t - stop.from) / 30 + slot) % 4 === 0;
    return {
      x: c.x,
      z: c.z,
      heading: c.heading,
      motion: clap ? MOTION.clap : chat ? MOTION.talk : AgentAnim.idle,
      phase: (now * (clap ? 4.5 : 3) + slot) % TAU,
    };
  }
  return null;
}

export const showPoses: PoseProvider = {
  id: 'show',
  priority: 12,
  frame(f: PoseFrame): boolean {
    const p = currentJudgePlan(f.mirror);
    if (!p) return false;
    tickF = clockOf(smoothTick(f.mirror, f.now));
    return tickF >= p.from && tickF < p.to;
  },
  pose(id: number, _x: number, _z: number, f: PoseFrame): StagedPose | null {
    if (!plan) return null;
    if (id === JUDGE_ID) return judgePose(plan, tickF, f.now);
    return crowdPose(roles.get(id), plan, tickF, f.now);
  },
  extras(f: PoseFrame, out: ExtraFigure[]): void {
    if (!plan) return;
    const j = judgePose(plan, tickF, f.now);
    if (j) out.push({ id: JUDGE_ID, x: j.x, z: j.z, heading: j.heading });
    const m = f.mirror;
    for (const [id, list] of roles) {
      if (f.outdoors.has(id) || !m.residents.has(id)) continue;
      const p = crowdPose(list, plan, tickF, f.now);
      if (p) out.push({ id, x: p.x, z: p.z, heading: p.heading });
    }
  },
};

/**
 * The show's sound spots (render/soundSpots.ts): the crowd's cheer at the town hall when the results
 * come in, and the judge's pencil at each stop. Sounds the master records (`show-cheer`,
 * `show-scribble`); until then the spot player has nothing to play.
 */
export function showSpots(m: Mirror): readonly SoundSpot[] {
  const p = currentJudgePlan(m);
  if (!p) return [];
  const t = clockOf(m.tick.value);
  if (t < p.from || t >= p.to) return [];
  const out: SoundSpot[] = [];
  const hall = p.stops[p.stops.length - 1]!;
  const results = resultsTick(p);
  if (t >= results && t < results + 60)
    out.push({
      key: `show:cheer:${p.day}`,
      sound: 'show-cheer',
      x: hall.at.x,
      z: hall.at.z,
      play: 'once',
      range: 30,
      priority: 2,
    });
  const at = judgeAt(p, t);
  if (at && !at.walking && at.stop && at.stop.kind !== 'hall')
    out.push({
      key: `show:scribble:${p.day}`,
      sound: 'show-scribble',
      x: at.spot.x,
      z: at.spot.z,
      play: 'every',
      every: [6, 14],
      gain: 0.6,
      range: 10,
    });
  return out;
}
