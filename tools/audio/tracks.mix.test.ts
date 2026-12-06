import { describe, expect, it } from 'vitest';
import { clapBeats, clapTrack, deinterleave, fillLoop, splice, trimGain, type Stereo } from './tracks.mix';

const RATE = 32000;

function sine(freq: number, seconds: number, amp = 0.5): Stereo {
  const n = Math.floor(seconds * RATE);
  const L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = amp * Math.sin((2 * Math.PI * freq * i) / RATE);
  return { L, R: L.slice() };
}

describe('the Old Age preview mix', () => {
  it('deinterleaves and trims a track to its play span at its gain', () => {
    const s = deinterleave(Float32Array.from([1, -1, 2, -2, 3, -3, 4, -4]));
    expect(Array.from(s.L)).toEqual([1, 2, 3, 4]);
    expect(Array.from(s.R)).toEqual([-1, -2, -3, -4]);
    const t = trimGain(sine(100, 2), 0.5, 1.5, 0.5, RATE);
    expect(t.L.length).toBe(RATE);
    expect(Math.max(...t.L)).toBeLessThanOrEqual(0.25 + 1e-6);
  });

  it('splices a set into its outro on the beat with a 30 ms equal-power crossfade', () => {
    const a = sine(440, 4);
    const b = sine(660, 3);
    const cut = 2;
    const bStart = 0.5;
    const out = splice(a, cut, b, bStart, 3, RATE);
    expect(out.L.length).toBe(cut * RATE + 2.5 * RATE);
    // Before the crossfade it is the set; after it, the outro, aligned so b's `bStart` lands on the cut.
    expect(out.L[Math.floor(1.5 * RATE)]).toBe(a.L[Math.floor(1.5 * RATE)]);
    const i = Math.floor(2.2 * RATE);
    expect(out.L[i]).toBe(b.L[i - cut * RATE + bStart * RATE]);
    // The crossfade is 30 ms and no louder than either side.
    let changed = 0;
    for (let k = Math.floor(1.9 * RATE); k < Math.floor(2.1 * RATE); k++) {
      const asA = out.L[k] === a.L[k];
      const asB = out.L[k] === b.L[k - cut * RATE + bStart * RATE];
      if (!asA && !asB) changed++;
      expect(Math.abs(out.L[k]!)).toBeLessThan(0.8);
    }
    expect(changed).toBeGreaterThan(0.025 * RATE);
    expect(changed).toBeLessThan(0.035 * RATE);
  });

  it('fills a gap with a loop, in over 2 s and out over 3 s, without a jump at the seam', () => {
    const loop = sine(100, 6, 0.5).L;
    const out = fillLoop(loop, 0.5, 5.5, 20, RATE);
    expect(out.length).toBe(20 * RATE);
    expect(Math.abs(out[0]!)).toBeLessThan(0.01);
    expect(Math.abs(out[out.length - 1]!)).toBeLessThan(0.01);
    // Full level between the fades; a sine of 100 Hz moves at most 0.5 * 2 pi 100 / 32000 a sample.
    let peak = 0;
    let step = 0;
    for (let i = 3 * RATE; i < 16 * RATE; i++) {
      peak = Math.max(peak, Math.abs(out[i]!));
      step = Math.max(step, Math.abs(out[i]! - out[i - 1]!));
    }
    expect(peak).toBeGreaterThan(0.45);
    expect(step).toBeLessThan(0.5 * ((2 * Math.PI * 100) / RATE) * 1.5);
    // The fade-in is 2 s: a quarter of the way in it is a quarter of the level.
    let early = 0;
    for (let i = Math.floor(0.45 * RATE); i < Math.floor(0.55 * RATE); i++)
      early = Math.max(early, Math.abs(out[i]!));
    expect(early).toBeLessThan(0.2);
  });

  it('claps on each beat of every other phrase (8 bars), the first phrase plain', () => {
    // Two beats a bar: a phrase is 16 beats of 0.5 s, 8 s.
    const beats = clapBeats(1, 0.5, 2, 0, 41);
    expect(beats[0]).toBeCloseTo(9);
    expect(beats.length).toBe(32);
    expect(beats.every((t) => (t >= 9 && t < 17) || (t >= 25 && t < 33))).toBe(true);
    const claps = clapTrack(beats, 41, RATE);
    const at = (t: number): number => {
      let m = 0;
      for (let i = Math.floor(t * RATE); i < Math.floor((t + 0.12) * RATE); i++)
        m = Math.max(m, Math.abs(claps[i]!));
      return m;
    };
    expect(at(9)).toBeGreaterThan(0.01);
    expect(at(5)).toBe(0);
  });
});
