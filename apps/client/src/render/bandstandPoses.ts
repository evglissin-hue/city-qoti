// P9H: the bandstand's pose provider (render/poses.ts, priority 16: the festival and the moments
// outrank it, the town's musicians are cast elsewhere, and it outranks a doing by the hour). It stages
// the plan `bandstand.ts` makes from the shared Mirror: the three players up on the deck with their
// instruments, and the listeners standing before the steps, clapping as each tune ends. Residents
// the sim has indoors join as extra figures. Timing is the game's tick (shared), smoothed between
// turns with the local clock (motion only).
import { MOTION } from '@qoti/art';
import { AgentAnim, type Rot4 } from '@qoti/sim';
import { Matrix4 } from 'three';
import type { Mirror } from '../state/mirror';
import {
  bandDoing,
  bandPlaying,
  DECK,
  planBand,
  tuneEnding,
  type BandListener,
  type BandPlan,
  type BandPlayer,
} from './bandstand';
import { buildingMatrix, standLevel } from './kitGeometry';
import { inMoment } from './momentPoses';
import { musicPlanOf } from './musicianPoses';
import { musicTick, type MusicReads } from './musicians';
import type { ExtraFigure, PoseFrame, PoseProvider, StagedPose } from './poses';
import { groundY } from './surface';

const TAU = Math.PI * 2;

/** A player on the deck: the rig's play motion for their instrument, lifted onto the boards. */
export function playerPose(p: BandPlayer, now: number, lift: number): StagedPose {
  return {
    x: p.x,
    z: p.z,
    heading: p.heading,
    motion: MOTION.play,
    phase: (now * 2.4 + p.who) % TAU,
    kind: p.kind,
    lift,
  };
}

/** A listener at `tick`: standing and listening, clapping as a tune ends; null when not there. */
export function listenerPose(
  plan: BandPlan,
  l: BandListener,
  i: number,
  tick: number,
  now: number,
): StagedPose | null {
  if (!bandPlaying(plan, tick) || tick < l.from || tick >= l.to) return null;
  const clap = tuneEnding(plan, tick);
  return {
    x: l.x,
    z: l.z,
    heading: l.heading,
    motion: clap ? MOTION.clap : AgentAnim.idle,
    phase: clap ? (now * 4.5 + i) % TAU : 0,
  };
}

// --- The provider ------------------------------------------------------------------------------

let plan: BandPlan | null = null;
let tickF = 0;
let lastTick = -1;
let lastAt = 0;
/** Each player's lift onto the deck, by resident, for the current plan. */
let lifts = new Map<number, number>();
let liftKey = '';
const mtx = new Matrix4();

function smoothTick(m: Mirror, now: number): number {
  const tick = m.tick.value;
  if (tick !== lastTick) {
    lastTick = tick;
    lastAt = now;
  }
  const speed = m.clock.value.speed;
  return tick + Math.min(Math.max(0, now - lastAt) * 10 * speed, 1.5 * speed);
}

/** The band's plan for a Mirror now, with the day's town musicians kept out of it. */
export function bandPlanOf(m: Mirror): BandPlan {
  const music = musicPlanOf(m);
  const busy = new Set(music.buskers.map((b) => b.who));
  return planBand(m as unknown as MusicReads, musicTick(m.tick.value), busy, m.hamletRevision.value);
}

/** The plan and the smoothed tick the provider staged its last frame at (the layer follows them). */
export function bandNow(): { plan: BandPlan | null; tick: number } {
  return { plan, tick: tickF };
}

/** What a resident staged by the band is doing, as of the last frame, in the card's words (or null). */
export function stagedBandDoing(id: number): string | null {
  if (!plan || inMoment(id)) return null;
  return bandDoing(plan, tickF, id);
}

function liftsFor(m: Mirror, p: BandPlan): void {
  const b = p.stand !== null ? m.buildings.get(p.stand) : undefined;
  const key = `${p.key}|${m.revision.value}`;
  if (key === liftKey) return;
  liftKey = key;
  lifts = new Map();
  if (!b) return;
  const rot = b.rot as Rot4;
  buildingMatrix(b.def, b.x, b.z, rot, standLevel(m, b.def, b.x, b.z, rot), mtx);
  const deck = mtx.elements[13]! + DECK.y;
  for (const q of p.players) lifts.set(q.who, Math.max(0, deck - groundY(m, q.x, q.z)));
}

function poseOf(id: number, now: number): StagedPose | null {
  if (!plan || !bandPlaying(plan, tickF)) return null;
  const q = plan.players.find((p) => p.who === id);
  if (q) return playerPose(q, now, lifts.get(id) ?? DECK.y);
  const i = plan.listeners.findIndex((l) => l.who === id);
  return i >= 0 ? listenerPose(plan, plan.listeners[i]!, i, tickF, now) : null;
}

export const bandstandPoses: PoseProvider = {
  id: 'bandstand',
  priority: 16,
  frame(f: PoseFrame): boolean {
    const m = f.mirror;
    tickF = musicTick(smoothTick(m, f.now));
    plan = bandPlanOf(m);
    if (!bandPlaying(plan, tickF)) return false;
    liftsFor(m, plan);
    return true;
  },
  pose(id: number, _x: number, _z: number, f: PoseFrame): StagedPose | null {
    return poseOf(id, f.now);
  },
  extras(f: PoseFrame, out: ExtraFigure[]): void {
    if (!plan || !bandPlaying(plan, tickF)) return;
    const ids = [...plan.players.map((p) => p.who), ...plan.listeners.map((l) => l.who)];
    for (const id of ids) {
      if (f.outdoors.has(id) || !f.mirror.residents.has(id)) continue;
      const p = poseOf(id, f.now);
      if (p) out.push({ id, x: p.x, z: p.z, heading: p.heading });
    }
  },
};
