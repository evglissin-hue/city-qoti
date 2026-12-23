// What whoever is out in the small hours is seen doing: a lantern or what they went for in hand, bent to a
// flower bed on the way, at it at the spot, and never on a bench.
import { MOTION, TASK } from '@qoti/art';
import { AGENT_STRIDE, AgentAnim, AgentField, type RiddleScene } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import type { PoseFrame } from './poses';
import { inHand, riddlePoses } from './riddlePoses';

const night = (deed: string, more: Partial<RiddleScene> = {}): RiddleScene => ({
  riddle: 'flowers-at-the-well',
  deed,
  tile: 100,
  thing: 3,
  did: [],
  nights: [1],
  home: 5,
  out: 50,
  back: -1,
  who: 7,
  there: false,
  ...more,
});

/** Somebody at 10.5, 20.5, and what the provider makes of them when they would be drawn somewhere else. */
function seen(scene: RiddleScene, anim: number, id = 7) {
  const latest = new Float32Array(AGENT_STRIDE);
  latest[AgentField.id] = 7;
  latest[AgentField.x] = 10.5;
  latest[AgentField.z] = 20.5;
  latest[AgentField.anim] = anim;
  const frame = {
    now: 1,
    mirror: { riddle: { peek: () => ({ scene }) }, agents: { latest } },
  } as unknown as PoseFrame;
  return riddlePoses.frame(frame) ? riddlePoses.pose(id, 12.2, 20.4, frame) : null;
}

describe('somebody out in the small hours', () => {
  it('carries a lantern, and what goes somewhere once they have it', () => {
    expect(inHand(night('posy'))).toBe('lantern');
    expect(inHand(night('posy', { has: true }))).toBe('flowers');
    expect(inHand(night('loaf', { has: true }))).toBe('crust');
    expect(inHand(night('candle'))).toBe('lantern');
    expect(inHand(night('mend'))).toBe('hammer');
    expect(seen(night('posy', { has: true }), AgentAnim.walk)).toMatchObject({
      motion: AgentAnim.walk,
      prop: 'flowers',
      x: 12.2,
    });
  });

  it('bends to the flower bed where the sim has them, whatever bench is near', () => {
    expect(seen(night('posy'), AgentAnim.idle)).toMatchObject({
      x: 10.5,
      z: 20.5,
      motion: MOTION.task,
      kind: TASK.bind,
    });
  });

  it('is doing it at the spot, for every deed there is', () => {
    for (const deed of ['posy', 'candle', 'loaf', 'bell', 'dance', 'mend', 'coin', 'light'])
      expect(seen(night(deed, { there: true }), AgentAnim.idle), deed).not.toBeNull();
    expect(seen(night('bell', { there: true }), AgentAnim.idle)).toMatchObject({ prop: 'rope' });
  });

  it('is nobody else, and nobody once they are home', () => {
    expect(seen(night('posy'), AgentAnim.walk, 8)).toBeNull();
    expect(seen(night('posy', { who: 0 }), AgentAnim.walk)).toBeNull();
  });
});
