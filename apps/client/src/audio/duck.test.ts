import { describe, expect, it } from 'vitest';
import { DUCKS, DuckStack } from './duck';

describe('the duck stack', () => {
  it('sits at 1 with nothing held, and at the lowest level of the reasons held', () => {
    const d = new DuckStack();
    expect(d.target().level).toBe(1);
    d.hold('card');
    expect(d.target().level).toBe(0.3);
    d.hold('stinger');
    expect(d.target().level).toBe(0.2);
    d.hold('live');
    expect(d.target().level).toBe(0);
    d.release('live');
    expect(d.target().level).toBe(0.2);
    d.release('stinger');
    d.release('card');
    expect(d.target().level).toBe(1);
  });

  it('goes down at the attack of the reason that sets the level and up at the release of the one let go', () => {
    const d = new DuckStack();
    d.hold('letter');
    expect(d.target()).toEqual({ level: 0.3, tau: 0.15 });
    d.hold('stinger');
    expect(d.target()).toEqual({ level: 0.2, tau: 0.1 });
    // A hold that does not lower it changes nothing.
    d.hold('card');
    expect(d.target().tau).toBe(0.1);
    d.release('stinger');
    expect(d.target()).toEqual({ level: 0.3, tau: 0.8 });
    d.release('card');
    d.release('letter');
    expect(d.target()).toEqual({ level: 1, tau: 0.6 });
    d.hold('live');
    expect(d.target()).toEqual({ level: 0, tau: 1.4 });
    d.release('live');
    expect(d.target()).toEqual({ level: 1, tau: 2.8 });
  });

  it('counts holds per reason and clamps a stray release at zero', () => {
    const d = new DuckStack();
    d.release('raid');
    expect(d.target().level).toBe(1);
    d.hold('raid');
    d.hold('raid');
    d.release('raid');
    expect(d.held()).toEqual(['raid']);
    d.release('raid');
    d.release('raid');
    d.hold('raid');
    expect(d.held()).toEqual(['raid']);
    d.release('raid');
    expect(d.held()).toEqual([]);
  });

  it('releases a timed hold on the audio clock, never early', () => {
    const d = new DuckStack();
    d.holdFor('letter', 2.5, 10);
    expect(d.step(12.4)).toBe(false);
    expect(d.target().level).toBe(0.3);
    expect(d.step(12.5)).toBe(true);
    expect(d.target().level).toBe(1);
    expect(d.step(13)).toBe(false);
  });

  it("keeps the rank-up's two ducks from ending each other (the bug: the 2.5 s one ended the 3 s one)", () => {
    // The 'rank-up' cue holds 3 s and the rank-up change holds 2.5 s, on the same reason.
    const d = new DuckStack();
    d.holdFor('rank-up', 3, 100);
    d.holdFor('rank-up', 2.5, 100.02);
    d.step(102.6);
    expect(d.target().level).toBe(0.3);
    d.step(102.99);
    expect(d.target().level).toBe(0.3);
    d.step(103);
    expect(d.target().level).toBe(1);
  });

  it('keeps a raid low through a horn and its end, and a letter through a stinger', () => {
    const d = new DuckStack();
    d.hold('raid');
    d.holdFor('raid', 2.5, 5);
    d.step(8);
    expect(d.held()).toEqual(['raid']);
    d.hold('letter');
    d.holdFor('stinger', 4, 8);
    d.step(12);
    expect(d.held()).toEqual(['letter', 'raid']);
  });

  it('lowers live music for every reason but its own: a stinger over a tune takes it down and gives it back', () => {
    const d = new DuckStack();
    d.hold('live');
    expect(d.target().level).toBe(0);
    expect(d.liveTarget()).toEqual({ level: 1, tau: DUCKS.card.release });
    d.holdFor('stinger', 6, 10);
    // The soundtrack is already out (no change there); the tune goes down at the stinger's attack.
    expect(d.target().level).toBe(0);
    expect(d.liveTarget()).toEqual({ level: DUCKS.stinger.level, tau: DUCKS.stinger.attack });
    d.step(16);
    expect(d.liveTarget()).toEqual({ level: 1, tau: DUCKS.stinger.release });
    expect(d.target().level).toBe(0);
    d.release('live');
    expect(d.target()).toEqual({ level: 1, tau: DUCKS.live.release });
  });

  it('has the levels and time constants the brief gives', () => {
    for (const r of ['card', 'letter', 'rank-up', 'raid'] as const)
      expect(DUCKS[r]).toEqual({ level: 0.3, attack: 0.15, release: 0.6 });
    expect(DUCKS.stinger).toEqual({ level: 0.2, attack: 0.1, release: 0.8 });
    // (P15: a street's tune takes over slowly and hands back more slowly still.)
    expect(DUCKS.live).toEqual({ level: 0, attack: 1.4, release: 2.8 });
  });
});
