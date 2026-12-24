// The beat over a real wire: two screens of one valley, each with its own clock, up to a quarter of a second
// from the relay and with turns that do not arrive evenly. Whoever pulls as the word lands on their own
// screen is on the beat, however far away they are.
import { applyTurn, createTickCtx, FRAME_AT, type Command, type SeatId, type WorldState } from '@qoti/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { DuetClock, type DuetReads } from './clock';
import { playOnScreens, village, type Watcher } from './kit';

function send(state: WorldState, seat: SeatId, cmd: Command): void {
  const ctx = createTickCtx(state);
  applyTurn(state, { t: state.lastTurn + 1, cmds: [{ seat, seq: 1, cmd }] }, ctx);
  const no = ctx.events.find((e) => e.e === 'command.rejected');
  if (no) throw new Error(JSON.stringify(no));
}

/** Pulls as the word comes down on their screen, give or take a hand's own unsteadiness. */
function pulls(seat: SeatId, wire: number): Watcher {
  let done = 0;
  return {
    seat,
    wire,
    hand(d, count) {
      const made = d.data[FRAME_AT.made]!;
      if (d.call < 0 || made === done || count < d.call + ((made * (seat + 3)) % 3) - 1) return null;
      done = made;
      return 1;
    },
  };
}

// The first village a file builds takes by far the longest: no one test has to pay for it.
beforeAll(() => void village('frame+pair'), 90_000);

describe('a frame raised over two wires', () => {
  it.each([
    [0, 0],
    [100, 100],
    [15, 250],
    [250, 250],
  ])('is raised in eight heaves with one of them %i ms away and the other %i', (a, b) => {
    const state = village('frame+pair');
    send(state, 0, { t: 'duet.begin', act: 'frame' });
    send(state, 1, { t: 'duet.join' });
    playOnScreens(state, [pulls(0, a), pulls(1, b)]);
    const row = state.duets.done[0]!;
    expect(row.act).toBe('frame');
    expect(row.missed).toBe(0);
    expect(row.took).toBeLessThan(600);
  });
});

describe('the clock on a screen', () => {
  const reads = (count: number, turn: number, lastTurn: number, over = {}): DuetReads =>
    ({
      duets: { value: { now: { act: 'frame', count, turn, slack: 0, ...over } } },
      lastTurn: { value: lastTurn },
      clock: { value: { speed: 1 } },
    }) as unknown as DuetReads;

  it('never goes back and never jumps while turns arrive unevenly', () => {
    const c = new DuetClock();
    let now = 1000;
    let last = c.read(reads(0, 50, 50), now);
    // Turns that come in pairs, the second of each most of a turn late.
    for (let turn = 51; turn < 120; turn++) {
      const gap = turn % 2 ? 160 : 40;
      for (let t = 0; t < gap; t += 16) {
        now += 16;
        const v = c.read(reads(0, 50, turn), now);
        expect(v).toBeGreaterThanOrEqual(last);
        expect(v - last).toBeLessThan(0.3);
        last = v;
      }
    }
    expect(Math.abs(last - 69)).toBeLessThan(2);
  });

  it('holds its breath while everything is held', () => {
    const c = new DuetClock();
    c.read(reads(20, 50, 50), 0);
    const v = c.read(reads(20, 50, 51), 100);
    expect(c.read(reads(20, 50, 60, { slack: 4 }), 1000)).toBe(v);
  });

  it('is nothing at all with nobody at it', () => {
    const c = new DuetClock();
    expect(c.read(reads(-1, 50, 50), 0)).toBe(-1);
  });
});
