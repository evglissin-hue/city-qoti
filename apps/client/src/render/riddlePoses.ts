// Whoever is out on the season's riddle in the small hours, as the street sees them: a lantern in one hand,
// or what they went for (the flowers on the way there, a loaf on the way on), and at the spot the thing they
// do: bent to a jam jar, hand over hand on the bell rope, hammering at a rail, dancing with nobody. The sim
// walks them (`RiddleScene`); this only says what is in their hands.
import { MOTION, TASK, type PropKind } from '@qoti/art';
import { AGENT_STRIDE, AgentAnim, AgentField, type RiddleScene } from '@qoti/sim';
import type { PoseFrame, PoseProvider, StagedPose } from './poses';

/** What is carried there, and what is carried on or home. */
const CARRIES: Readonly<Record<string, readonly [there: PropKind, after: PropKind]>> = {
  posy: ['flowers', 'lantern'],
  loaf: ['lantern', 'crust'],
  mend: ['hammer', 'hammer'],
};

/** Whether tonight's is done already. */
export const doneTonight = (scene: RiddleScene): boolean => {
  const last = scene.did[scene.did.length - 1];
  return last !== undefined && last >= scene.out;
};

/** What they do at the spot, or null for standing there. */
export function atTheSpot(
  deed: string,
  now: number,
  x: number,
  z: number,
  heading: number,
): StagedPose | null {
  switch (deed) {
    case 'posy':
      return { x, z, heading, motion: MOTION.task, kind: TASK.bind, phase: 0 };
    case 'bell':
      return { x, z, heading, motion: MOTION.task, kind: TASK.draw, phase: 0, prop: 'rope' };
    case 'mend':
      return { x, z, heading, motion: AgentAnim.work, phase: now * 4, kind: 0, prop: 'hammer' };
    case 'dance': {
      // Round and round, a step out from the middle, and one arm out for whoever is not there.
      const a = now * 0.8;
      return {
        x: x + Math.cos(a) * 0.82,
        z: z + Math.sin(a) * 0.82,
        heading: -a,
        motion: MOTION.dance,
        phase: now * 5,
      };
    }
    case 'coin':
    case 'candle':
      return { x, z, heading, motion: MOTION.reach, phase: 0 };
    default:
      return null;
  }
}

let scene: RiddleScene | undefined;

export const riddlePoses: PoseProvider = {
  id: 'riddle',
  // Under the festival and before anybody's doings by the hour: nothing else happens at that hour.
  priority: 6,
  frame(f: PoseFrame) {
    scene = f.mirror.riddle.peek()?.scene;
    return !!scene && scene.who !== 0;
  },
  pose(id, x, z, f) {
    if (!scene || scene.who !== id) return null;
    const rows = f.mirror.agents.latest;
    let anim: number = AgentAnim.idle;
    let heading = 0;
    for (let o = 0; o + AGENT_STRIDE <= rows.length; o += AGENT_STRIDE) {
      if (rows[o + AgentField.id] !== id) continue;
      anim = rows[o + AgentField.anim]!;
      heading = rows[o + AgentField.heading]!;
      break;
    }
    if (scene.there && anim !== AgentAnim.walk) return atTheSpot(scene.deed, f.now, x, z, heading);
    if (anim !== AgentAnim.walk) return null;
    const held = CARRIES[scene.deed] ?? (['lantern', 'lantern'] as const);
    return { x, z, heading, motion: AgentAnim.walk, phase: 0, prop: held[doneTonight(scene) ? 1 : 0] };
  },
};
