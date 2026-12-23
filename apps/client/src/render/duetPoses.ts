// The people in a thing that takes two (docs/spec/23-two-at-the-table.md, 8): the two of you on the ropes,
// whoever lent a hand in the place of one of you, the foreman between, and those of the town who came to look.
// A pose provider (render/poses.ts) that outranks everything, the festival included, for the minute it takes;
// it goes by the same stage the tackle is drawn from (duets/stage.ts), so hands and rope move as one.
import { MOTION, TASK } from '@qoti/art';
import { AgentAnim, type Duet } from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { crowd, type Watcher } from './duets/crowd';
import { founderId, scarf } from './duets/founders';
import { type FrameLayout, type FrameMotion, toWorld } from './duets/frameScene';
import { stage, stepStage } from './duets/stage';
import { shears } from '@qoti/art';
import type { ExtraFigure, PoseFrame, PoseProvider, StagedPose } from './poses';

/** Before the festival (0): nobody dances off with a rope in their hands. */
export const DUET_POSE_PRIORITY = -10;

/** Where people stand to watch a frame go up, in its own ground: two loose groups, clear of the ropes. */
function watchSpots(l: FrameLayout): (readonly [number, number])[] {
  const w = l.bent.w / 2;
  const out: [number, number][] = [];
  for (const [x, z] of [
    [0.75, 0.55],
    [0.62, 1.2],
    [1.12, 0.95],
    [1.05, 0.05],
    [1.55, 0.6],
    [1.4, 1.45],
  ] as const)
    for (const side of [1, -1]) out.push([side * (w + x), z]);
  return out;
}

interface Cast {
  key: string;
  /** Who stands where, by id. */
  hands: [number, number];
  tints: [number | null, number | null];
  foreman: number;
  watchers: Map<number, Watcher>;
}

let cast: Cast | null = null;
let layout: FrameLayout | null = null;
let motion: FrameMotion | null = null;

/** The figure a hand belongs to: a founder's own, or the resident who lent theirs. */
function figureOf(d: Duet, hand: 0 | 1): number {
  const h = d.hands[hand];
  return h === null ? 0 : h === -1 ? d.helper : founderId(h);
}

function castOf(m: Mirror, d: Duet, l: FrameLayout): Cast {
  const hands: [number, number] = [figureOf(d, 0), figureOf(d, 1)];
  const foreman = d.things[0] ?? 0;
  const key = `${d.act}:${d.tile}:${hands.join()}:${foreman}:${l.heading}`;
  if (cast?.key === key) return cast;
  const tint = (i: 0 | 1): number | null => {
    const h = d.hands[i];
    return h === null || h === -1 ? null : (m.seats.value.find((s) => s.seat === h)?.color ?? 0xd9822b);
  };
  const watchers = new Map<number, Watcher>();
  for (const w of crowd(m, l, watchSpots(l), [0, 0.3], new Set([...hands, foreman]))) watchers.set(w.id, w);
  return { key, hands, tints: [tint(0), tint(1)], foreman, watchers };
}

/** Everybody in it, for the agents layer to draw whether the sim has them out of doors or not. */
function* everybody(): Generator<ExtraFigure> {
  if (!cast || !layout) return;
  for (const i of [0, 1] as const) {
    if (!cast.hands[i]) continue;
    const [x, z] = toWorld(layout, ...layout.haul[i]);
    yield { id: cast.hands[i], x, z, heading: layout.heading + Math.PI };
  }
  if (cast.foreman) {
    const [x, z] = toWorld(layout, ...layout.foreman);
    yield { id: cast.foreman, x, z, heading: layout.heading };
  }
  for (const w of cast.watchers.values()) yield w;
}

function hauler(i: 0 | 1, l: FrameLayout, m: FrameMotion, tint: number | null, now: number): StagedPose {
  const [hx, hz] = l.haul[i];
  const block = shears(l.kind).blocks[i];
  const face = Math.atan2(block[0] - hx, block[2] - hz);
  const [x, z] = toWorld(l, hx, hz);
  const worn = tint === null ? {} : scarf(tint);
  if (m.up > 1.5)
    return {
      x,
      z,
      heading: l.heading + face,
      motion: m.up > 4.6 ? AgentAnim.idle : MOTION.waveStill,
      phase: 0,
      ...worn,
    };
  // A breath in the arms while they wait for the word.
  const idle = m.pull[i] < 0.2 ? Math.sin(now * 2.1 + i * 2) * 0.012 : 0;
  return {
    x,
    z,
    heading: l.heading + face,
    motion: MOTION.task,
    kind: TASK.haul,
    phase: Math.max(0, m.pull[i] + idle),
    ...worn,
  };
}

export const duetPoses: PoseProvider = {
  id: 'duets',
  priority: DUET_POSE_PRIORITY,

  frame(f: PoseFrame): boolean {
    const s = stepStage(f.mirror, true);
    if (!s.duet || !s.frame) {
      cast = null;
      layout = null;
      motion = null;
      return false;
    }
    layout = s.frame.layout;
    motion = s.frame.motion;
    cast = castOf(f.mirror, s.duet, layout);
    return true;
  },

  pose(id: number, _x: number, _z: number, f: PoseFrame): StagedPose | null {
    if (!cast || !layout || !motion) return null;
    if (id === cast.hands[0]) return hauler(0, layout, motion, cast.tints[0], f.now);
    if (id === cast.hands[1]) return hauler(1, layout, motion, cast.tints[1], f.now);
    if (id === cast.foreman) {
      const [x, z] = toWorld(layout, ...layout.foreman);
      if (motion.up > 0.8) return { x, z, heading: layout.heading + Math.PI, motion: MOTION.clap, phase: 0 };
      return {
        x,
        z,
        heading: layout.heading,
        motion: MOTION.task,
        kind: TASK.call,
        phase: motion.arm,
      };
    }
    const w = cast.watchers.get(id);
    if (!w) return null;
    // They clap one that landed, for a moment, and the last one for a good while.
    const claps =
      (motion.up > 0.3 + w.own * 0.4 && motion.up < 7 + w.own * 3) ||
      (stage.duet?.struck?.why === 'true' && motion.moved > 0.3 + w.own * 0.3 && motion.moved < 1.5);
    return {
      x: w.x,
      z: w.z,
      heading: w.heading,
      motion: claps ? (w.own > 0.82 ? MOTION.waveStill : MOTION.clap) : AgentAnim.idle,
      phase: 0,
    };
  },

  extras(_f: PoseFrame, out: ExtraFigure[]): void {
    for (const e of everybody()) out.push(e);
  },
};

/** Tests: forget who is in it. */
export function resetDuetPoses(): void {
  cast = null;
  layout = null;
  motion = null;
}
