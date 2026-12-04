// Pure mixing helpers for the Old Age listening preview (old-age.ts): trimming a track to its play
// span at its gain, splicing a festival set into its own ending on a beat, fading a town loop in
// and out of a gap, and the crowd's claps on the beat grid. Float samples, no ffmpeg.
import { seededRand } from '../../apps/client/src/audio/rng';

export interface Stereo {
  L: Float32Array;
  R: Float32Array;
}

/** Splits interleaved stereo samples. */
export function deinterleave(x: Float32Array): Stereo {
  const n = x.length >> 1;
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    L[i] = x[2 * i]!;
    R[i] = x[2 * i + 1]!;
  }
  return { L, R };
}

/** A track's play span (lead to tail) at its gain. */
export function trimGain(s: Stereo, lead: number, tail: number, gain: number, rate: number): Stereo {
  const a = Math.max(0, Math.floor(lead * rate));
  const b = Math.min(s.L.length, Math.floor(tail * rate));
  const L = s.L.slice(a, b);
  const R = s.R.slice(a, b);
  for (let i = 0; i < L.length; i++) {
    L[i] = L[i]! * gain;
    R[i] = R[i]! * gain;
  }
  return { L, R };
}

/**
 * Splices `a` into `b` on a beat: `a` plays up to `aCut` seconds, `b` takes over from `bStart` so
 * that its sample at `bStart` falls at `aCut`, with an equal-power crossfade `fade` seconds long
 * centered on the cut. `b` plays to `bEnd`. Times are seconds into each file; the result starts
 * where `a` starts.
 */
export function splice(
  a: Stereo,
  aCut: number,
  b: Stereo,
  bStart: number,
  bEnd: number,
  rate: number,
  fade = 0.03,
): Stereo {
  const cut = Math.round(aCut * rate);
  const half = Math.round((fade * rate) / 2);
  const bAt = Math.round(bStart * rate);
  const bTo = Math.min(b.L.length, Math.round(bEnd * rate));
  const len = cut + (bTo - bAt);
  const out: Stereo = { L: new Float32Array(len), R: new Float32Array(len) };
  for (const ch of ['L', 'R'] as const) {
    const o = out[ch];
    const x = a[ch];
    const y = b[ch];
    for (let i = 0; i < len; i++) {
      const j = i - cut + bAt;
      const xa = i < x.length ? x[i]! : 0;
      const yb = j >= 0 && j < y.length ? y[j]! : 0;
      if (i < cut - half) o[i] = xa;
      else if (i >= cut + half) o[i] = yb;
      else {
        const p = (i - (cut - half)) / Math.max(1, 2 * half);
        o[i] = xa * Math.cos((p * Math.PI) / 2) + yb * Math.sin((p * Math.PI) / 2);
      }
    }
  }
  return out;
}

/**
 * A town loop filling `seconds`: its repeating stretch (loopStart to loopEnd) joined to itself with
 * an equal-power crossfade of `seam` seconds, faded in over `fadeIn` and out over `fadeOut`.
 */
export function fillLoop(
  mono: Float32Array,
  loopStart: number,
  loopEnd: number,
  seconds: number,
  rate: number,
  fadeIn = 2,
  fadeOut = 3,
  seam = 0.25,
): Float32Array {
  const a = Math.floor(loopStart * rate);
  const b = Math.floor(loopEnd * rate);
  const s = Math.floor(seam * rate);
  const len = Math.floor(seconds * rate);
  const out = new Float32Array(len);
  const period = b - a - s;
  if (period <= 0) throw new Error('the loop is shorter than its seam');
  for (let i = 0; i < len; i++) {
    const k = Math.floor(i / period);
    const pos = i - k * period;
    // Each repetition plays [a, b); the last `s` samples of one overlap the first `s` of the next.
    let v = mono[a + pos]!;
    if (k > 0 && pos < s) {
      const p = pos / s;
      v = mono[a + pos]! * Math.sin((p * Math.PI) / 2) + mono[b - s + pos]! * Math.cos((p * Math.PI) / 2);
    }
    const t = i / rate;
    const env = Math.min(1, t / fadeIn, (seconds - t) / fadeOut);
    out[i] = v * Math.max(0, env);
  }
  return out;
}

/** The beats of every other phrase (the second, fourth, ...): a phrase is 8 bars from the downbeat. */
export function clapBeats(
  downbeat: number,
  period: number,
  beatsPerBar: number,
  from: number,
  to: number,
): number[] {
  const phrase = 8 * beatsPerBar;
  const out: number[] = [];
  for (let k = Math.ceil((from - downbeat) / period - 1e-9); downbeat + k * period < to; k++) {
    const idx = Math.floor(k / phrase);
    if (k >= 0 && idx % 2 === 1) out.push(downbeat + k * period);
  }
  return out;
}

/** A crowd's claps on the given times (seconds): a handful of short band-passed noise bursts each. */
export function clapTrack(
  beats: readonly number[],
  seconds: number,
  rate: number,
  gain = 0.25,
): Float32Array {
  const rand = seededRand(31);
  const out = new Float32Array(Math.floor(seconds * rate));
  // A one-pole band-pass around 1.3 kHz, made of a high-pass and a low-pass.
  const hp = Math.exp((-2 * Math.PI * 900) / rate);
  const lp = Math.exp((-2 * Math.PI * 2200) / rate);
  for (const t of beats) {
    for (let c = 0; c < 6; c++) {
      const at = Math.floor((t + rand() * 0.03) * rate);
      const g = gain * (0.4 + rand() * 0.6);
      let hx = 0;
      let hy = 0;
      let ly = 0;
      for (let i = 0; i < 0.09 * rate && at + i < out.length; i++) {
        const x = rand() * 2 - 1;
        hy = hp * (hy + x - hx);
        hx = x;
        ly = lp * ly + (1 - lp) * hy;
        out[at + i] = out[at + i]! + ly * Math.exp(-i / (0.0022 * rate)) * g * 6;
      }
    }
  }
  return out;
}
