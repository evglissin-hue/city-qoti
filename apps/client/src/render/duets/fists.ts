// Where a figure's hands are while a driven task is under way (@qoti/art `tasks.ts`), worked out here as the
// residents' rig draws them, so what an act puts in a hand stays in it.
import {
  armPoint,
  BOW_HIPS,
  RIG,
  RIG_PIVOTS,
  SPINE_PIVOT,
  spineTurn,
  TASKS,
  type ArmPose,
  type TaskKind,
  type V3,
} from '@qoti/art';
import { FIGURE_HEAD_TOP, FIGURE_SCALE } from '../layers/agents';

/** How high over the ground a name hangs over whoever it is: just clear of a hat, so it is nobody else's. */
export const nameAt = (): number => FIGURE_HEAD_TOP * FIGURE_SCALE + 0.05;

/** The middle of a fist, `u` of the way through a task, in the figure's own frame (1 the left hand, -1 the right). */
export function fistAt(task: TaskKind, side: 1 | -1, u: number): V3 {
  const def = TASKS[task];
  const mix = (a: number, b: number): number => a + (b - a) * u;
  const [a, b] = side > 0 ? def.left : def.right;
  const pose: ArmPose = {
    ax: mix(a.ax, b.ax),
    ay: mix(a.ay, b.ay),
    az: mix(a.az, b.az),
    elbow: mix(a.elbow, b.elbow),
  };
  const lean = mix(def.lean[0], def.lean[1]);
  const hips = lean * BOW_HIPS;
  const hip = RIG_PIVOTS[RIG.legL][1];
  const hand = armPoint(side, pose, [side * 0.0365, 0.1225, 0.0015]);
  // As the rig draws it: the spine's share of the bow, then the hips' (tasks.test.ts, `drawn`).
  const p = spineTurn(hand, [lean * (1 - BOW_HIPS), 0, 0], SPINE_PIVOT);
  const y = p[1] + (Math.cos(hips) - 1) * hip;
  const z = p[2] - Math.sin(hips) * hip;
  return [p[0], y * Math.cos(hips) - z * Math.sin(hips), y * Math.sin(hips) + z * Math.cos(hips)];
}

/** Halfway between the two of them. */
export function fistsAt(task: TaskKind, u: number): V3 {
  const [l, r] = [fistAt(task, 1, u), fistAt(task, -1, u)];
  return [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2, (l[2] + r[2]) / 2];
}

/** A point of a figure's own frame where it stands: `at` on the ground, facing `heading`. */
export function onFigure(at: { x: number; z: number; heading: number }, y: number, p: V3): V3 {
  const c = Math.cos(at.heading) * FIGURE_SCALE;
  const s = Math.sin(at.heading) * FIGURE_SCALE;
  return [at.x + p[0] * c + p[2] * s, y + p[1] * FIGURE_SCALE, at.z - p[0] * s + p[2] * c];
}
