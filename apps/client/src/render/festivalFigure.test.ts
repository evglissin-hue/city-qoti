// The figure of the festival's dance (festivalFigure.ts): down on the beat, hands joined all through it, and round the
// maypole in and out of each other without a touch.
import { HELD } from '@qoti/art';
import { describe, expect, it } from 'vitest';
import {
  FIGURE,
  handAt,
  ringFigure,
  ringWidth,
  skipAt,
  watchingAt,
  weaverAt,
  type CrowdAct,
} from './festivalFigure';
import { BREADTH } from './festivalFloor';

describe('a skip', () => {
  it('has a foot down on the beat, and is over and on to the next between beats', () => {
    for (const b of [0, 1, 7, 31, 640]) {
      expect(skipAt(b)).toEqual({ step: b, up: 0 });
      expect(skipAt(b + 0.1)).toEqual({ step: b, up: 0 });
      expect(skipAt(b + 0.5).up).toBeGreaterThan(0.9);
      expect(skipAt(b + 0.97)).toEqual({ step: b + 1, up: 0 });
    }
    let was = -1;
    for (let b = 0; b < 4; b += 0.01) {
      const { step } = skipAt(b);
      expect(step).toBeGreaterThanOrEqual(was);
      expect(step - was).toBeLessThan(1.1);
      was = step;
    }
  });
});

describe('the figure of a ring', () => {
  it('goes so far round, comes back as far, and goes in and out twice, all in whole beats', () => {
    expect(ringFigure(0)).toEqual({ round: 0, near: 0 });
    expect(ringFigure(8)).toEqual({ round: 8, near: 0 });
    expect(ringFigure(16)).toEqual({ round: 0, near: 0 });
    expect(ringFigure(20)).toEqual({ round: 0, near: 1 });
    expect(ringFigure(24)).toEqual({ round: 0, near: 0 });
    expect(ringFigure(28)).toEqual({ round: 0, near: 1 });
    expect(ringFigure(FIGURE)).toEqual(ringFigure(0));
    for (let s = 0; s < FIGURE; s += 0.1) {
      const [a, b] = [ringFigure(s), ringFigure(s + 0.1)];
      expect(Math.abs(a.round - b.round)).toBeLessThan(0.11);
      expect(Math.abs(a.near - b.near)).toBeLessThan(0.03);
    }
  });

  it('closes on its middle by as much as the arms come forward, so nobody lets go', () => {
    const [side, , fore] = HELD.ring.at;
    expect(handAt(0).side).toBeCloseTo(side, 2);
    expect(handAt(0).fore).toBeCloseTo(fore, 2);
    expect(handAt(1).side).toBeCloseTo(HELD.ringUp.at[0], 2);
    const size = 1.7;
    for (const n of [12, 30, 57]) {
      const half = Math.PI / n;
      const r = size * (fore + side / Math.tan(half));
      expect(ringWidth(r, 0, size)).toBeCloseTo(r, 1);
      for (let raise = 0; raise <= 1; raise += 0.05) {
        // Where the hand is, and where the next one's is: on the line half way between the two of them.
        const h = handAt(raise);
        const w = ringWidth(r, raise, size);
        const apart = 2 * Math.abs((w - size * h.fore) * Math.sin(half) - size * h.side * Math.cos(half));
        // Joined to half way up; from there the arms only rise, and cross by a hand's breadth at most.
        expect(apart, `${n} at ${raise.toFixed(2)}`).toBeLessThan(raise <= 0.5 ? 0.012 : 0.07);
      }
      expect(ringWidth(r, 1, size)).toBeLessThan(r * (n > 20 ? 0.86 : 0.95));
      expect(2 * ringWidth(r, 1, size) * Math.sin(half)).toBeGreaterThan(BREADTH);
    }
  });
});

describe('the maypole dance', () => {
  const at = (
    k: number,
    n: number,
    r: number,
    step: number,
  ): { x: number; z: number; heading: number; r: number } => {
    const w = weaverAt(k, n, r, step);
    return { x: Math.sin(w.angle) * w.r, z: Math.cos(w.angle) * w.r, heading: w.heading, r: w.r };
  };

  it('weaves nobody into anybody', () => {
    for (const [n, r] of [
      [6, 0.8],
      [10, 0.8],
      [12, 0.8],
      [16, 0.99],
    ] as const)
      for (let step = 0; step < FIGURE; step += 0.125) {
        const p = Array.from({ length: n }, (_, k) => at(k, n, r, step));
        for (let i = 0; i < n; i++)
          for (let j = 0; j < i; j++)
            expect(
              Math.hypot(p[i]!.x - p[j]!.x, p[i]!.z - p[j]!.z),
              `${i} and ${j} of ${n} at ${step}`,
            ).toBeGreaterThan(BREADTH * 1.5);
      }
  });

  it('passes one outside and the next inside, and ends with every ribbon as it was', () => {
    const n = 12;
    for (let k = 0; k < n; k++) {
      const out = [1, 3, 5, 7].map((s) => at(k, n, 0.8, s).r > 0.8);
      expect(out).toEqual(k % 2 ? [false, true, false, true] : [true, false, true, false]);
      const [a, b] = [at(k, n, 0.8, 0), at(k, n, 0.8, FIGURE)];
      expect(b.x).toBeCloseTo(a.x, 6);
      expect(b.z).toBeCloseTo(a.z, 6);
    }
    expect(weaverAt(3, n, 0.8, 14).passed).toBe(7);
  });

  it('faces the way it goes, and turns about on the spot', () => {
    for (let k = 0; k < 8; k++)
      for (let step = 0.5; step < FIGURE; step += 0.5) {
        const t = step % 16;
        const [a, b] = [at(k, 8, 0.8, step - 0.01), at(k, 8, 0.8, step + 0.01)];
        const [dx, dz] = [b.x - a.x, b.z - a.z];
        const go = Math.hypot(dx, dz);
        if (t > 14.1 && t < 15.9) expect(go).toBeLessThan(1e-6);
        else if (t < 13.9 && t > 0.1)
          expect((dx * Math.sin(b.heading) + dz * Math.cos(b.heading)) / go).toBeGreaterThan(0.99);
      }
  });
});

describe('those who watch', () => {
  it('clap, wave, look about and have a word, each at their own time, and nobody talks to nobody', () => {
    const seen = new Map<CrowdAct, number>();
    let both = 0;
    for (let id = 2; id < 80; id += 2)
      for (let beat = 0; beat < 320; beat += 3.3) {
        const [a, b] = [{ ...watchingAt(id, id + 1, beat) }, { ...watchingAt(id + 1, id, beat) }];
        seen.set(a.act, (seen.get(a.act) ?? 0) + 1);
        const talks = (w: { act: CrowdAct }): boolean => w.act === 'talk' || w.act === 'listen';
        expect(talks(a)).toBe(talks(b));
        if (talks(a)) {
          both++;
          expect(a.act).not.toBe(b.act);
        }
        expect(a.u).toBeGreaterThanOrEqual(0);
        expect(a.u).toBeLessThanOrEqual(1);
      }
    expect(both).toBeGreaterThan(100);
    for (const act of ['clap', 'stand', 'talk', 'listen', 'wave', 'look'] as const)
      expect(seen.get(act) ?? 0, act).toBeGreaterThan(20);
    expect(watchingAt(7, 0, 12).act).not.toBe('talk');
  });
});
