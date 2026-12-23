// Whoever is out on the season's riddle in the small hours, as the street sees them: a lantern in one hand,
// or what they went for (the flowers on the way there, a loaf on the way on), and at the spot the thing they
// do: bent to a jam jar, hand over hand on the bell rope, hammering at a rail, dancing with nobody. The sim
// walks them (`RiddleScene`); this only says what is in their hands.
import { MOTION, TASK, type PropKind } from '@qoti/art';
import { AGENT_STRIDE, AgentAnim, AgentField, type RiddleScene } from '@qoti/sim';
import type { PoseFrame, PoseProvider, StagedPose } from './poses';

/** What goes somewhere, in hand once they have it (`RiddleScene.has`), and a tool that goes there and back. */
const HAS: Readonly<Record<string, PropKind>> = { posy: 'flowers', loaf: 'crust' };
const TOOL: Readonly<Record<string, PropKind>> = { mend: 'hammer' };

/** What is in their hand on the street: that, or the lantern. */
export const inHand = (scene: RiddleScene): PropKind =>
  (scene.has && HAS[scene.deed]) || TOOL[scene.deed] || 'lantern';

/** Bent to the ground: to a flower bed, a jam jar, somebody's step. */
const bent = (x: number, z: number, heading: number): StagedPose => ({
  x,
  z,
  heading,
  motion: MOTION.task,
  kind: TASK.bind,
  phase: 0,
});

/** What they do at the spot. */
export function atTheSpot(deed: string, now: number, x: number, z: number, heading: number): StagedPose {
  switch (deed) {
    case 'posy':
      return bent(x, z, heading);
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
    case 'loaf':
      return { x, z, heading, motion: MOTION.reach, phase: 0 };
    default:
      return standing(x, z, heading);
  }
}

/** Standing, with the lantern: nobody out at this hour sits down on a bench or stops for a chat. */
const standing = (x: number, z: number, heading: number): StagedPose => ({
  x,
  z,
  heading,
  motion: AgentAnim.idle,
  phase: 0,
  prop: 'lantern',
});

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
    let o = 0;
    while (o + AGENT_STRIDE <= rows.length && rows[o + AgentField.id] !== id) o += AGENT_STRIDE;
    if (o + AGENT_STRIDE > rows.length) return null;
    const heading = rows[o + AgentField.heading]!;
    if (rows[o + AgentField.anim] === AgentAnim.walk)
      return { x, z, heading, motion: AgentAnim.walk, phase: 0, prop: inHand(scene) };
    // Stopped: where the sim has them, whatever bench is near.
    const sx = rows[o + AgentField.x]!;
    const sz = rows[o + AgentField.z]!;
    if (scene.there) return atTheSpot(scene.deed, f.now, sx, sz, heading);
    return HAS[scene.deed] ? bent(sx, sz, heading) : standing(sx, sz, heading);
  },
};
