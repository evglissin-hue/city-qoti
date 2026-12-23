// The people in a thing that takes two (docs/spec/23-two-at-the-table.md, 8): the two of you, whoever lent a
// hand in the place of one of you, whoever says when, and those of the town who came to look. A pose provider
// (render/poses.ts) that outranks everything, the festival included, for the minute it takes; each act's
// scene says who stands where (render/duets/<act>/scene.ts), and it is the same scene the tackle is drawn
// from, so hands and rope move as one.
import type { Duet } from '@qoti/sim';
import type { Player, Scene } from './duets/scene';
import { stepStage } from './duets/stage';
import type { ExtraFigure, PoseFrame, PoseProvider, StagedPose } from './poses';

/** Before the festival (0): nobody dances off with a rope in their hands. */
export const DUET_POSE_PRIORITY = -10;

let of: Scene | null = null;
let hands = '';
const players = new Map<number, Player>();

function cast(f: PoseFrame, scene: Scene, d: Duet): void {
  const key = `${d.hands.join()}:${d.helper}`;
  if (of === scene && key === hands) return;
  of = scene;
  hands = key;
  players.clear();
  for (const p of scene.people(f.mirror, d)) if (!players.has(p.id)) players.set(p.id, p);
}

export const duetPoses: PoseProvider = {
  id: 'duets',
  priority: DUET_POSE_PRIORITY,

  frame(f: PoseFrame): boolean {
    const { duet, scene } = stepStage(f.mirror, true);
    if (!duet || !scene) {
      resetDuetPoses();
      return false;
    }
    cast(f, scene, duet);
    return true;
  },

  pose(id: number, _x: number, _z: number, f: PoseFrame): StagedPose | null {
    return players.get(id)?.pose(f) ?? null;
  },

  extras(_f: PoseFrame, out: ExtraFigure[]): void {
    for (const p of players.values()) out.push(p);
  },
};

/** Forgets who is in it: when it is over, and between tests. */
export function resetDuetPoses(): void {
  of = null;
  hands = '';
  players.clear();
}
