// P12D: a turn-out's hands carry sandbags against a flood, straw against a frost, and keep the door
// (one with a lantern) on a raid night; the plan reads the view's spots alone.
import { AgentAnim, AGENT_STRIDE, MAP_SIZE, START_HOUR, TICKS_PER_HOUR, type TurnOutView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../state/mirror';
import { handJob, handPose, planHands, type HandPlan } from './turnOutPoses';

function plan(kind: HandPlan['kind'], job: HandPlan['job'], offset = 1): HandPlan {
  return { id: 1, kind, job, tx: 10.5, tz: 10.5, reach: 1, offset };
}

describe('the turn-out poses', () => {
  it('carry the trouble own things', () => {
    expect(handPose(plan('flood', 'plank'), 10, 12, 0.1).prop).toBe('seedbag');
    expect(handPose(plan('frost', 'plank'), 10, 12, 0.1).prop).toBe('sheaf');
    const setting = handPose(plan('flood', 'hammer'), 10, 12, 0.1);
    expect(setting.ground).toBe('seedbag');
    expect(setting.prop).toBeUndefined();
    expect(handJob('raid', 3, 0, true)).toBe('post');
    expect(handPose(plan('raid', 'post', 1), 10, 12, 0).prop).toBe('lantern');
    expect(handPose(plan('raid', 'post', 6), 10, 12, 0).prop).toBeUndefined();
  });

  it('plan the hands standing at their spots on the day, from the view alone', () => {
    const m = new Mirror();
    const stand = 12 * MAP_SIZE + 10;
    const work = 10 * MAP_SIZE + 10;
    const v: TurnOutView = {
      offers: [],
      active: {
        kind: 'flood',
        calledBy: 0,
        calledTick: 0,
        day: 0,
        troubleDay: 1,
        volunteers: [7, 8],
        buildings: [],
        tiles: [],
      },
      lastSeason: 0,
      at: [
        [7, stand, work],
        [8, stand, work],
      ],
    };
    m.turnOut.value = v;
    const frame = new Float32Array(AGENT_STRIDE * 2);
    // Resident 7 idles at the spot; 8 is still walking there.
    frame.set([7, 10.5, 12.5], 0);
    frame[5] = AgentAnim.idle;
    frame.set([8, 10.5, 12.5], AGENT_STRIDE);
    frame[AGENT_STRIDE + 5] = AgentAnim.walk;
    const out = new Map<number, HandPlan>();
    const tick = (10 - START_HOUR) * TICKS_PER_HOUR;
    planHands(m, frame, tick, out);
    expect([...out.keys()]).toEqual([7]);
    expect(out.get(7)).toMatchObject({ kind: 'flood', tx: 10.5, tz: 10.5 });
    // Another day: nobody.
    planHands(m, frame, tick + 24 * TICKS_PER_HOUR, out);
    expect(out.size).toBe(0);
  });
});
