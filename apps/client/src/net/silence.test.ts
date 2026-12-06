import { describe, expect, it } from 'vitest';
import { SILENCE_MS, SilenceClock, TICK_MS } from './silence';

/** Looks every `step` ms from `from` to `to` (inclusive), returning the first look that called the socket silent. */
function look(clock: SilenceClock, from: number, to: number, step = TICK_MS): number | null {
  for (let t = from; t <= to; t += step) if (clock.tick(t)) return t;
  return null;
}

describe('SilenceClock', () => {
  it('stays quiet while frames arrive', () => {
    const clock = new SilenceClock(0);
    for (let t = 100; t <= 20_000; t += 100) {
      clock.frame(t);
      if (t % TICK_MS === 0) expect(clock.tick(t)).toBe(false);
    }
  });

  it('calls a socket silent once no frame came for SILENCE_MS', () => {
    const clock = new SilenceClock(0);
    expect(look(clock, 1_000, 2_000)).toBeNull();
    clock.frame(2_050);
    expect(look(clock, 3_000, 30_000)).toBe(2_050 + SILENCE_MS + 950);
  });

  it("does not count the page's own freeze, whose frames wait unread behind it", () => {
    const clock = new SilenceClock(0);
    expect(look(clock, 1_000, 2_000)).toBeNull();
    clock.frame(2_050);
    // A long task held the main thread from 2.1 s to 22.1 s; the look due at 3 s runs first after it,
    // before the frames that came meanwhile are read.
    expect(clock.tick(22_100)).toBe(false);
    // Another freeze right after it (a readback, 5.5 s), the look first again, and one more on time
    // with the frames still unread.
    expect(clock.tick(27_600)).toBe(false);
    expect(clock.tick(28_100)).toBe(false);
    // Then the frames are read, and keep coming, and the looks find the socket alive.
    for (let t = 28_110; t <= 40_110; t += 100) {
      clock.frame(t);
      if (t % TICK_MS === 110) expect(clock.tick(t)).toBe(false);
    }
  });

  it('replaces a socket that died across a sleep a few seconds after waking', () => {
    const clock = new SilenceClock(0);
    clock.tick(1_000);
    clock.frame(1_900);
    // The socket died at 1.9 s; the machine slept from 2 s to 60 s, which counts as two seconds.
    expect(look(clock, 60_000, 70_000)).toBe(64_000);
  });

  it('replaces a dead socket on a page that is slow all along, and keeps a live one', () => {
    // A look every 2.6 s (each frame of the page takes that long).
    const dead = new SilenceClock(0);
    expect(look(dead, 2_600, 30_000, 2_600)).toBe(7_800);
    const live = new SilenceClock(0);
    for (let t = 2_600; t <= 30_000; t += 2_600) {
      live.frame(t - 100);
      expect(live.tick(t)).toBe(false);
    }
  });

  it('judges at once when the tab comes back into view', () => {
    const clock = new SilenceClock(0);
    clock.frame(1_000);
    clock.tick(1_000);
    expect(clock.silent(1_000 + SILENCE_MS)).toBe(false);
    expect(clock.silent(1_001 + SILENCE_MS)).toBe(true);
  });
});
