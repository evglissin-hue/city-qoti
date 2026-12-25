import { TICKS_PER_SECOND } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { BirdsTime } from './birdsTime';

const FRAME = 1 / 60;

/** A game whose clock steps `ticks` every `turns` tenths of a second, watched for `seconds`. */
class Watch {
  readonly time = new BirdsTime();
  wall = 1_766_000_000;
  tick = 5000;
  private turn = 0;

  run(
    seconds: number,
    ticks: number,
    turns = 1,
    aloft: () => boolean = () => false,
  ): { rates: number[]; airs: number[] } {
    const rates: number[] = [];
    const airs: number[] = [];
    for (let k = 0; k < Math.round(seconds / FRAME); k++) {
      this.wall += FRAME;
      this.turn += FRAME * 10;
      while (this.turn >= turns) {
        this.turn -= turns;
        this.tick += ticks;
      }
      const [was, air] = [this.time.tick, this.time.air];
      this.time.step({ dt: FRAME, wall: this.wall, tick: this.tick, aloft: aloft() });
      if (was >= 0) {
        rates.push((this.time.tick - was) / FRAME);
        airs.push((this.time.air - air) / FRAME);
      }
    }
    return { rates, airs };
  }
}

describe('the time the birds keep', () => {
  it('keeps the air going at one pace through a pause, the dusk, an evening walk and 3x', () => {
    const w = new Watch();
    for (const [ticks, turns] of [
      [1, 1],
      [0, 1],
      [1, 2],
      [1, 3],
      [3, 1],
      [9, 1],
    ] as const)
      for (const a of w.run(3, ticks, turns).airs) expect(a).toBeCloseTo(1, 3);
  });

  it('follows the game smoothly at every speed it has, and never goes back', () => {
    for (const [ticks, turns] of [
      [1, 1],
      [3, 1],
      [9, 1],
      [1, 2],
      [1, 3],
    ] as const) {
      const w = new Watch();
      const mean = (ticks / turns) * 10;
      const { rates } = w.run(12, ticks, turns);
      const settled = rates.slice(240);
      expect(Math.min(...rates)).toBeGreaterThanOrEqual(0);
      expect(Math.min(...settled)).toBeGreaterThan(mean * 0.35);
      expect(Math.max(...settled)).toBeLessThan(mean * 1.7);
      expect(Math.abs(w.time.tick - w.tick)).toBeLessThan(Math.max(3, mean * 0.3));
    }
  });

  it('lets an errand be finished in a pause, then waits for the game to come up with it', () => {
    const w = new Watch();
    w.run(4, 1);
    const paused = w.tick;
    // Ten seconds of a flight are left when the game stops.
    const down = w.time.tick + 10 * TICKS_PER_SECOND;
    const flight = w.run(14, 0, 1, () => w.time.tick < down);
    for (const r of flight.rates.slice(30, 560)) expect(r).toBeCloseTo(TICKS_PER_SECOND, 1);
    expect(w.time.tick).toBeGreaterThan(paused + 95);
    const rest = w.time.tick;
    expect(flight.rates.slice(-60).every((r) => r === 0)).toBe(true);
    // The game goes on: nobody moves until it is as late as it was for the birds, and nobody goes back.
    w.run(6, 1);
    expect(w.time.tick).toBe(rest);
    const on = w.run(8, 1);
    expect(on.rates.every((r) => r >= 0)).toBe(true);
    expect(Math.abs(w.time.tick - w.tick)).toBeLessThan(3);
  });

  it('is at once where a loaded valley is, forward or back', () => {
    const w = new Watch();
    w.run(2, 1);
    w.tick = 91_000;
    w.run(0.1, 1);
    expect(Math.abs(w.time.tick - w.tick)).toBeLessThan(3);
    w.tick = 40;
    w.run(0.1, 1);
    expect(Math.abs(w.time.tick - w.tick)).toBeLessThan(3);
  });

  it('holds and skips for a picture', () => {
    const t = new BirdsTime();
    t.step({ dt: FRAME, wall: 100, tick: 50, aloft: false });
    t.step({ dt: FRAME, wall: 101, tick: 50, aloft: true, hold: true });
    expect(t.air).toBe(100);
    t.step({ dt: FRAME, wall: 102, tick: 50, aloft: false, skip: 7 });
    expect(t.air).toBe(108);
  });
});
