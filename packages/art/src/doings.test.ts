// P5E: the doings' rig motions and props (materials.ts MOTION, kits/residents.ts props). Motion ids
// are additive (the old ones keep their numbers); props are small, and the held ones swing with the
// arm that holds them.
import { describe, expect, it } from 'vitest';
import { HOLD_UP, MOTION } from './materials';
import { PROP_KINDS, propGeometry } from './kits/residents';
import { RIG } from './rig';

describe('the doings', () => {
  it('add motions after the old ones without moving them', () => {
    expect(MOTION).toMatchObject({
      talk: 16,
      wave: 17,
      waveStill: 18,
      sit: 19,
      dance: 20,
      clap: 21,
      play: 22,
    });
    expect(MOTION).toMatchObject({ reach: 23, throw: 24, skip: 25, puff: 26, turn: 27, hold: 28 });
    const ids = Object.values(MOTION);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toBeGreaterThanOrEqual(16);
    // The umbrella's hand is a hold value of its own, after the couples' two hands.
    expect(HOLD_UP).toBe(3);
  });

  it('build every prop small, and bind the held ones to the right hand (P9E0: its forearm)', () => {
    for (const kind of PROP_KINDS) {
      const g = propGeometry(kind);
      const tris = g.getAttribute('position').count / 3;
      expect(tris, kind).toBeGreaterThan(4);
      expect(tris, kind).toBeLessThan(700);
      const rig = g.getAttribute('rig').array as ArrayLike<number>;
      const onHand = Array.from(rig).some((r) => r === RIG.forearmR);
      expect(onHand, kind).toBe(['broom', 'can', 'hammer', 'pipe'].includes(kind));
      // A held thing rides the hand, so it stays in it when the elbow bends: none on the upper arm.
      expect(
        Array.from(rig).some((r) => r === RIG.armR || r === RIG.armL),
        kind,
      ).toBe(false);
    }
  });
});
