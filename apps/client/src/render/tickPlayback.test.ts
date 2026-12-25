import { TURN_MS } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { TickPlayback } from './tickPlayback';

describe('the tick the picture is at', () => {
  it('runs evenly between the ticks of a slow clock', () => {
    const p = new TickPlayback();
    let last = Number.NaN;
    for (let q = 0; q < 400; q++) {
      const turn = Math.floor(q / 6);
      p.push(turn, 16_000_000 + Math.floor(turn / 3));
      const now = p.advance(TURN_MS / 6000);
      if (q > 150) {
        expect(now - last).toBeGreaterThan(0.03);
        expect(now - last).toBeLessThan(0.09);
      }
      last = now;
    }
  });

  it('jumps with a clock that jumps, and stands while it is stopped', () => {
    const p = new TickPlayback();
    for (let t = 0; t < 10; t++) p.push(t, 100 + t);
    p.advance(0.1);
    for (let t = 10; t < 30; t++) {
      p.push(t, 109);
      p.advance(0.1);
    }
    expect(p.advance(0.1)).toBe(109);
    p.push(31, 5000);
    expect(p.advance(0.1)).toBe(5000);
  });
});
