// The measurements `npm run audio:tracks` makes on a recorded track (M1), as pure functions on
// Float32Array PCM so the tests need no ffmpeg: levels and trims, tempo and a constant beat grid
// with its steadiness, the first downbeat, key and mode, festival cuts and the outro, loop points.
// Ported from the master's numpy check (validated on the anchor: 96.0 bpm, grid steady within 22 ms,
// B-flat major). Its lesson: chroma alone mistakes the overtones of a Bb for an F tonic, so the
// tonic comes from the final chord's lowest strong partial and the bass note per bar, and the
// chroma only decides the mode.
import { PITCH_CLASSES, type PitchClass, type TrackKind } from '../../apps/client/src/audio/tracks';
import type { CueMode } from '../../apps/client/src/audio/synth/cues';

/** Everything is analyzed on a mono mix at this rate (ffmpeg resamples; times are unchanged). */
export const ANALYSIS_RATE = 22050;
/** Level windows, seconds. */
export const LEVEL_WINDOW = 0.05;
/** The first sound is the first window above this, dBFS. */
export const LEAD_DB = -50;
/** The ring-out ends at the last window above this, dBFS. */
export const TAIL_DB = -60;
/** Onset detection frame and hop (the hop is about 6 ms at 22.05 kHz). */
export const FRAME = 1024;
export const HOP = 128;

// ---------------------------------------------------------------- FFT

interface Plan {
  rev: Uint32Array;
  cos: Float64Array;
  sin: Float64Array;
}
const plans = new Map<number, Plan>();

function planFor(n: number): Plan {
  let p = plans.get(n);
  if (p) return p;
  const bits = Math.round(Math.log2(n));
  if (1 << bits !== n) throw new Error(`FFT size ${n} is not a power of two`);
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let k = 0; k < n / 2; k++) {
    cos[k] = Math.cos((2 * Math.PI * k) / n);
    sin[k] = -Math.sin((2 * Math.PI * k) / n);
  }
  p = { rev, cos, sin };
  plans.set(n, p);
  return p;
}

/** In-place complex FFT of a power-of-two length, with cached twiddles. */
export function fftFast(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  const { rev, cos, sin } = planFor(n);
  for (let i = 0; i < n; i++) {
    const j = rev[i]!;
    if (i < j) {
      const tr = re[i]!;
      re[i] = re[j]!;
      re[j] = tr;
      const ti = im[i]!;
      im[i] = im[j]!;
      im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const step = n / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0, t = 0; k < half; k++, t += step) {
        const wr = cos[t]!;
        const wi = sin[t]!;
        const a = i + k;
        const b = a + half;
        const xr = re[b]! * wr - im[b]! * wi;
        const xi = re[b]! * wi + im[b]! * wr;
        re[b] = re[a]! - xr;
        im[b] = im[a]! - xi;
        re[a] = re[a]! + xr;
        im[a] = im[a]! + xi;
      }
    }
  }
}

/** Magnitude spectra of Hann-windowed frames, one callback per frame (bins 0 to n/2). */
function eachFrame(
  x: Float32Array,
  n: number,
  hop: number,
  fn: (mag: Float64Array, index: number) => void,
): number {
  const count = x.length >= n ? 1 + Math.floor((x.length - n) / hop) : 0;
  const win = new Float64Array(n);
  for (let i = 0; i < n; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  const mag = new Float64Array(n / 2 + 1);
  for (let f = 0; f < count; f++) {
    const at = f * hop;
    for (let i = 0; i < n; i++) {
      re[i] = x[at + i]! * win[i]!;
      im[i] = 0;
    }
    fftFast(re, im);
    for (let k = 0; k <= n / 2; k++) mag[k] = Math.sqrt(re[k]! * re[k]! + im[k]! * im[k]!);
    fn(mag, f);
  }
  return count;
}

// ---------------------------------------------------------------- levels, lead and tail

/** RMS level in dBFS of consecutive windows. */
export function windowDb(x: Float32Array, sr: number, win = LEVEL_WINDOW): Float64Array {
  const n = Math.max(1, Math.round(sr * win));
  const m = Math.floor(x.length / n);
  const out = new Float64Array(m);
  for (let w = 0; w < m; w++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += x[w * n + i]! * x[w * n + i]!;
    out[w] = 20 * Math.log10(Math.sqrt(s / n) + 1e-6);
  }
  return out;
}

export interface Trims {
  /** Where the sound begins: the first 50 ms window above -50 dBFS, minus 50 ms, not below 0. */
  lead: number;
  /** Where playback stops: the last window above -60 dBFS, plus 0.2 s, capped at the file's end. */
  tail: number;
  /** The end of the last window above -50 dBFS (the music proper, before the ring-out's last whisper). */
  lastLoud: number;
}

export function trims(db: Float64Array, seconds: number, win = LEVEL_WINDOW): Trims {
  let first = db.findIndex((v) => v > LEAD_DB);
  if (first < 0) first = 0;
  let lastTail = -1;
  let lastLoud = -1;
  for (let i = 0; i < db.length; i++) {
    if (db[i]! > TAIL_DB) lastTail = i;
    if (db[i]! > LEAD_DB) lastLoud = i;
  }
  return {
    lead: Math.max(0, first * win - win),
    tail: Math.min(seconds, (Math.max(lastTail, first) + 1) * win + 0.2),
    lastLoud: (Math.max(lastLoud, first) + 1) * win,
  };
}

/** The longest stretch under -50 dBFS between two times, seconds. */
export function longestSilence(db: Float64Array, from: number, to: number, win = LEVEL_WINDOW): number {
  let run = 0;
  let best = 0;
  for (let i = Math.floor(from / win); i < Math.min(db.length, Math.ceil(to / win)); i++) {
    if (db[i]! <= LEAD_DB) {
      run++;
      best = Math.max(best, run);
    } else run = 0;
  }
  return best * win;
}

export interface Settle {
  /** How far the level falls within 6 s of the final chord, dB. */
  fall: number;
  /** The level of the file's last window, dBFS. */
  endDb: number;
}

/** Does it settle? The level near the final chord against the quietest it gets within 6 s of it. */
export function settle(db: Float64Array, onset: number, win = LEVEL_WINDOW): Settle {
  const a = Math.max(0, Math.floor(onset / win));
  let peak = -Infinity;
  for (let i = a; i < Math.min(db.length, a + Math.ceil(0.5 / win)); i++) peak = Math.max(peak, db[i]!);
  let low = Infinity;
  for (let i = a; i < Math.min(db.length, a + Math.ceil(6 / win)); i++) low = Math.min(low, db[i]!);
  return { fall: peak - low, endDb: db.length ? db[db.length - 1]! : -Infinity };
}

// ---------------------------------------------------------------- onsets and the beat grid

export interface OnsetEnv {
  /** Log spectral flux of 0 to 8 kHz, smoothed and normalized. */
  env: Float64Array;
  /** The same for 40 to 200 Hz (the bass attacks, for the downbeat). */
  low: Float64Array;
  /** Frames a second. */
  fps: number;
  /** Seconds from a frame's index to the time of its sound (the frame's center). */
  offset: number;
}

function smoothEnv(flux: Float64Array, k: number): Float64Array {
  const n = flux.length;
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i]! + flux[i]!;
  const env = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - (k >> 1));
    const b = Math.min(n, i - (k >> 1) + k);
    env[i] = Math.max(0, flux[i]! - (prefix[b]! - prefix[a]!) / k);
  }
  // Gaussian, sigma 2 frames, 13 taps.
  const g = Array.from({ length: 13 }, (_, i) => Math.exp(-0.5 * ((i - 6) / 2) ** 2));
  const gs = g.reduce((a, b) => a + b, 0);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < 13; j++) {
      const at = i + j - 6;
      if (at >= 0 && at < n) s += env[at]! * g[j]!;
    }
    out[i] = s / gs;
  }
  let mean = 0;
  for (const v of out) mean += v;
  mean /= Math.max(1, n);
  let varr = 0;
  for (const v of out) varr += (v - mean) * (v - mean);
  const sd = Math.sqrt(varr / Math.max(1, n)) + 1e-9;
  for (let i = 0; i < n; i++) out[i] = out[i]! / sd;
  return out;
}

/**
 * The log flux peaks a little ahead of the center of the frame an attack lands in; measured on
 * synthetic clicks (tracks.analysis.test.ts), so a beat time is the time the sound is heard.
 */
export const ONSET_LATENCY = -0.012;

/** Log spectral flux with the slow trend (about a second) taken off, so the attacks stand out. */
export function onsetEnvelope(x: Float32Array, sr: number, n = FRAME, hop = HOP): OnsetEnv {
  const bw = sr / n;
  const top = Math.floor(8000 / bw);
  const lowA = Math.max(1, Math.ceil(40 / bw));
  const lowB = Math.floor(200 / bw);
  const count = x.length >= n ? 1 + Math.floor((x.length - n) / hop) : 0;
  const flux = new Float64Array(count);
  const lowFlux = new Float64Array(count);
  const prev = new Float64Array(top);
  eachFrame(x, n, hop, (mag, f) => {
    let s = 0;
    let l = 0;
    for (let k = 1; k < top; k++) {
      const v = Math.log1p(100 * mag[k]!);
      if (f > 0) {
        const d = v - prev[k]!;
        if (d > 0) {
          s += d;
          if (k >= lowA && k <= lowB) l += d;
        }
      }
      prev[k] = v;
    }
    flux[f] = s;
    lowFlux[f] = l;
  });
  const k = Math.max(3, Math.floor(sr / hop));
  return {
    env: smoothEnv(flux, k),
    low: smoothEnv(lowFlux, k),
    fps: sr / hop,
    offset: n / 2 / sr - ONSET_LATENCY,
  };
}

/** The envelope at fractional frames, linearly interpolated (0 outside). */
function at(env: Float64Array, t: number): number {
  const i = Math.floor(t);
  if (i < 0 || i + 1 >= env.length) return 0;
  const f = t - i;
  return env[i]! * (1 - f) + env[i + 1]! * f;
}

export interface TempoCandidate {
  bpm: number;
  strength: number;
}

/** Tempo candidates from the autocorrelation of the onset envelope, strongest first. */
export function tempoCandidates(env: Float64Array, fps: number, lo = 50, hi = 200): TempoCandidate[] {
  let mean = 0;
  for (const v of env) mean += v;
  mean /= Math.max(1, env.length);
  const e = env.map((v) => v - mean);
  const lagMin = Math.max(2, Math.floor((fps * 60) / hi) - 1);
  const lagMax = Math.ceil((fps * 60) / lo) + 1;
  const ac = new Float64Array(lagMax + 2);
  let zero = 0;
  for (let i = 0; i < e.length; i++) zero += e[i]! * e[i]!;
  for (let lag = lagMin; lag <= lagMax + 1; lag++) {
    let s = 0;
    for (let i = 0; i + lag < e.length; i++) s += e[i]! * e[i + lag]!;
    ac[lag] = s / (zero + 1e-12);
  }
  const peaks: { lag: number; v: number }[] = [];
  for (let lag = lagMin + 1; lag <= lagMax; lag++) {
    if (ac[lag]! > ac[lag - 1]! && ac[lag]! >= ac[lag + 1]!) peaks.push({ lag, v: ac[lag]! });
  }
  peaks.sort((a, b) => b.v - a.v);
  return peaks.slice(0, 6).map(({ lag, v }) => {
    const y0 = ac[lag - 1]!;
    const y1 = ac[lag]!;
    const y2 = ac[lag + 1]!;
    const d = (0.5 * (y0 - y2)) / (y0 - 2 * y1 + y2 || 1e-12);
    return { bpm: (60 * fps) / (lag + d), strength: v };
  });
}

interface Grid {
  score: number;
  /** Frames between beats. */
  period: number;
  /** The frame of the first beat at or after the search start. */
  phase: number;
}

function gridScore(env: Float64Array, first: number, period: number, count: number, phaseStep: number) {
  let best = -1;
  let bestPhase = 0;
  for (let ph = 0; ph < period; ph += phaseStep) {
    let s = 0;
    for (let k = 0; k < count; k++) s += at(env, first + ph + k * period);
    s /= Math.max(1, count);
    if (s > best) {
      best = s;
      bestPhase = ph;
    }
  }
  return { score: best, phase: bestPhase };
}

/**
 * The best constant grid (period and phase) near a tempo: the one whose beats sit on the highest
 * mean envelope, found coarse then fine.
 */
export function fitGrid(
  env: Float64Array,
  fps: number,
  bpm: number,
  startS: number,
  endS: number,
  spread: number,
): Grid {
  const p0 = (fps * 60) / bpm;
  const first = startS * fps;
  const span = (endS - startS) * fps;
  let best: Grid = { score: -1, period: p0, phase: first };
  const tryPeriod = (period: number, phaseStep: number): void => {
    const count = Math.max(1, Math.floor(span / period));
    const g = gridScore(env, first, period, count, phaseStep);
    if (g.score > best.score) best = { score: g.score, period, phase: first + g.phase };
  };
  const coarse = Math.max(8, Math.round(spread / 0.001));
  for (let i = -coarse; i <= coarse; i++) tryPeriod(p0 * (1 + (i * spread) / coarse), 0.5);
  const centre = best.period;
  for (let i = -20; i <= 20; i++) tryPeriod(centre * (1 + i * 0.00005), 0.25);
  return best;
}

/**
 * Steadiness: the best local shift of each 8-beat window against the constant grid; the worst
 * deviation of those shifts from their median, in milliseconds.
 */
export function gridDrift(env: Float64Array, fps: number, grid: Grid, endFrame: number, window = 8): number {
  const count = Math.floor((endFrame - grid.phase) / grid.period);
  const shifts: number[] = [];
  for (let a = 0; a + window <= count || a === 0; a += window >> 1) {
    const len = Math.min(window, count - a);
    if (len < 4) break;
    let bestShift = 0;
    let bestScore = -Infinity;
    for (let ms = -80; ms <= 80; ms++) {
      const d = (ms * fps) / 1000;
      let s = 0;
      for (let k = a; k < a + len; k++) s += at(env, grid.phase + k * grid.period + d);
      if (s > bestScore) {
        bestScore = s;
        bestShift = ms;
      }
    }
    shifts.push(bestShift);
  }
  if (shifts.length === 0) return 0;
  const sorted = [...shifts].sort((x, y) => x - y);
  const median = sorted[sorted.length >> 1]!;
  return Math.max(...shifts.map((s) => Math.abs(s - median)));
}

export interface BeatOptions {
  /** The tempo the prompt asked for: searched within 8% of it (the audio decides what is reported). */
  asked?: number;
  /** Fold doubles and halves of the found tempo into this range (festival sets: 100 to 130). */
  range?: readonly [number, number];
  /** The grid is fitted between these times (the music proper, away from the ends). */
  startS: number;
  endS: number;
}

export interface BeatResult {
  bpm: number;
  /** Seconds between beats. */
  period: number;
  /** The grid's first beat at or after `startS`, seconds. */
  first: number;
  /** Worst local deviation of the beat grid, ms. */
  steadiness: number;
  /** Mean envelope on the grid's beats (how well a grid fits at all). */
  score: number;
  candidates: TempoCandidate[];
}

export function foldTempo(bpm: number, range: readonly [number, number]): number {
  let b = bpm;
  while (b > range[1] && b / 2 >= range[0] * 0.95) b /= 2;
  while (b < range[0] && b * 2 <= range[1] * 1.05) b *= 2;
  return b;
}

export function analyzeBeat(oe: OnsetEnv, o: BeatOptions): BeatResult {
  const candidates = tempoCandidates(oe.env, oe.fps);
  let target = o.asked ?? candidates[0]?.bpm ?? 100;
  if (!o.asked && o.range) target = foldTempo(target, o.range);
  const spread = o.asked ? 0.08 : 0.04;
  const startS = o.startS - oe.offset;
  const endS = o.endS - oe.offset;
  const grid = fitGrid(oe.env, oe.fps, target, startS, endS, spread);
  const steadiness = gridDrift(oe.env, oe.fps, grid, endS * oe.fps);
  return {
    bpm: (60 * oe.fps) / grid.period,
    period: grid.period / oe.fps,
    first: grid.phase / oe.fps + oe.offset,
    steadiness,
    score: grid.score,
    candidates,
  };
}

/** Grid beat times from `from` to `to`. */
export function beatTimes(first: number, period: number, from: number, to: number): number[] {
  const out: number[] = [];
  let k = Math.ceil((from - first) / period - 1e-9);
  for (; first + k * period <= to; k++) out.push(first + k * period);
  return out;
}

/**
 * The downbeat: among the first `beatsPerBar` grid beats from `from`, the one whose beats (every
 * bar) carry the most low-band onset energy.
 */
export function pickDownbeat(
  oe: OnsetEnv,
  first: number,
  period: number,
  beatsPerBar: number,
  from: number,
  to: number,
): number {
  const start = beatTimes(first, period, from, from + period * (beatsPerBar - 0.5));
  let best = start[0] ?? from;
  let bestScore = -Infinity;
  for (const s of start) {
    let sum = 0;
    for (let t = s; t <= to; t += period * beatsPerBar) sum += at(oe.low, (t - oe.offset) * oe.fps);
    if (sum > bestScore) {
      bestScore = sum;
      best = s;
    }
  }
  return best;
}

/**
 * The final chord's onset: the last strong onset before the ring-out (a peak of the envelope at
 * least 40% as high as a typical strong onset, the 90th percentile of the peaks).
 */
export function finalOnset(oe: OnsetEnv, before: number): number {
  const peaks: { i: number; v: number }[] = [];
  for (let i = 1; i < oe.env.length - 1; i++) {
    const v = oe.env[i]!;
    if (v >= oe.env[i - 1]! && v > oe.env[i + 1]! && v > 0.5) peaks.push({ i, v });
  }
  if (!peaks.length) return before;
  const heights = peaks.map((p) => p.v).sort((a, b) => a - b);
  const ref = heights[Math.floor(0.9 * (heights.length - 1))]!;
  const floor = Math.max(0.15 * ref, 0.8);
  let last = peaks[0]!;
  for (const p of peaks) if (p.v >= floor && p.i / oe.fps + oe.offset <= before) last = p;
  return last.i / oe.fps + oe.offset;
}

// ---------------------------------------------------------------- key and mode

const MODES: Record<'major' | 'mixolydian' | 'minor' | 'dorian', readonly number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
};

export function pitchClassOf(hz: number): number {
  return (((Math.round(12 * Math.log2(hz / 440) + 69) % 12) + 12) % 12) as number;
}

/** Spectral peaks in a band, strongest first, as [Hz, dB re the strongest]. */
export function spectralPeaks(
  seg: Float32Array,
  sr: number,
  fmin: number,
  fmax: number,
  top: number,
): [number, number][] {
  let n = 1;
  while (n < seg.length) n <<= 1;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < seg.length; i++)
    re[i] = seg[i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / seg.length));
  fftFast(re, im);
  const bin = sr / n;
  const a = Math.max(1, Math.ceil(fmin / bin));
  const b = Math.min(n / 2 - 1, Math.floor(fmax / bin));
  const mag = new Float64Array(b - a + 1);
  for (let k = a; k <= b; k++) mag[k - a] = Math.sqrt(re[k]! * re[k]! + im[k]! * im[k]!);
  const idx: number[] = [];
  for (let i = 1; i < mag.length - 1; i++) if (mag[i]! > mag[i - 1]! && mag[i]! >= mag[i + 1]!) idx.push(i);
  idx.sort((p, q) => mag[q]! - mag[p]!);
  if (!idx.length) return [];
  const peak = mag[idx[0]!]!;
  return idx.slice(0, top).map((i) => [(a + i) * bin, 20 * Math.log10(mag[i]! / peak + 1e-12)]);
}

/** The pitch class of the lowest of the strong partials (within `within` dB of the strongest), or null. */
export function lowestStrong(
  seg: Float32Array,
  sr: number,
  fmin: number,
  fmax: number,
  top: number,
  within: number,
) {
  const ps = spectralPeaks(seg, sr, fmin, fmax, top);
  if (!ps.length) return null;
  const strong = ps.filter((p) => p[1] > -within);
  const low = (strong.length ? strong : ps.slice(0, 1)).reduce((m, p) => (p[0] < m[0] ? p : m));
  return pitchClassOf(low[0]);
}

function chromaProfile(x: Float32Array, sr: number): number[] {
  const n = 8192;
  const hop = 4096;
  const bw = sr / n;
  const pcOf: number[] = [];
  for (let k = 0; k <= n / 2; k++) {
    const f = k * bw;
    pcOf.push(f >= 65 && f <= 2100 ? pitchClassOf(f) : -1);
  }
  const frames: { c: number[]; w: number }[] = [];
  let wmax = 0;
  eachFrame(x, n, hop, (mag) => {
    const c = new Array<number>(12).fill(0);
    for (let k = 0; k <= n / 2; k++) {
      const pc = pcOf[k]!;
      if (pc >= 0) c[pc]! += mag[k]! * mag[k]!;
    }
    const w = c.reduce((a, b) => a + b, 0);
    wmax = Math.max(wmax, w);
    frames.push({ c, w });
  });
  const prof = new Array<number>(12).fill(0);
  for (const f of frames) {
    if (f.w <= 0.05 * wmax) continue;
    for (let i = 0; i < 12; i++) prof[i]! += f.c[i]! / f.w;
  }
  const total = prof.reduce((a, b) => a + b, 0) + 1e-12;
  return prof.map((v) => v / total);
}

export interface KeyResult {
  tonic: PitchClass;
  mode: CueMode;
  /** The pitch class of the final chord's lowest strong partial. */
  finalRoot: PitchClass | null;
  /** The most common lowest bass note per bar, and how many bars the tonic holds the bass. */
  bassTop: PitchClass | null;
  tonicShare: number;
  bassByBar: PitchClass[];
  /** Profile mass inside each mode's scale on the tonic. */
  modeFits: Record<'major' | 'mixolydian' | 'minor' | 'dorian', number>;
  /** The winning mode's fit over the best fit of any different mode (dorian counts as minor). */
  modeMargin: number;
}

export interface KeyOptions {
  /** The final chord's onset, seconds. */
  onset: number;
  /** Where bars start, and how long they are, seconds. */
  downbeat: number;
  bar: number;
  /** Bars are read up to here. */
  end: number;
}

export function analyzeKey(x: Float32Array, sr: number, o: KeyOptions): KeyResult {
  // The final chord: its first 2 s.
  const a = Math.max(0, Math.floor((o.onset - 0.1) * sr));
  const fin = x.subarray(a, Math.min(x.length, a + Math.floor(2 * sr)));
  const root = fin.length > sr / 2 ? lowestStrong(fin, sr, 40, 1200, 12, 15) : null;
  // The bass note of each bar.
  const bars: number[] = [];
  for (let t = o.downbeat; t + o.bar <= o.end + 0.01; t += o.bar) {
    const seg = x.subarray(Math.floor(t * sr), Math.floor((t + o.bar) * sr));
    const pc = lowestStrong(seg, sr, 40, 300, 6, 12);
    if (pc !== null) bars.push(pc);
  }
  const hist = new Array<number>(12).fill(0);
  for (const b of bars) hist[b]!++;
  let top = 0;
  for (let i = 1; i < 12; i++) if (hist[i]! > hist[top]!) top = i;
  const tonic = root ?? (bars.length ? top : 0);
  const prof = chromaProfile(x, sr);
  const fit = (steps: readonly number[]): number => steps.reduce((s, st) => s + prof[(tonic + st) % 12]!, 0);
  const modeFits = {
    major: fit(MODES.major),
    mixolydian: fit(MODES.mixolydian),
    minor: fit(MODES.minor),
    dorian: fit(MODES.dorian),
  };
  const groups: [CueMode, number][] = [
    ['major', modeFits.major],
    ['mixolydian', modeFits.mixolydian],
    ['minor', Math.max(modeFits.minor, modeFits.dorian)],
  ];
  groups.sort((p, q) => q[1] - p[1]);
  return {
    tonic: PITCH_CLASSES[tonic]!,
    mode: groups[0]![0],
    finalRoot: root === null ? null : PITCH_CLASSES[root]!,
    bassTop: bars.length ? PITCH_CLASSES[top]! : null,
    tonicShare: bars.length ? hist[tonic]! / bars.length : 0,
    bassByBar: bars.map((b) => PITCH_CLASSES[b]!),
    modeFits,
    modeMargin: groups[0]![1] - groups[1]![1],
  };
}

// ---------------------------------------------------------------- a tune or a noise

/** Where a pipe, a fiddle or a whistled tune puts its partials, Hz. */
export const TONAL_BAND: readonly [number, number] = [250, 3000];
/** A bin counts as a partial when it stands this far over the median of the bins around it, dB. */
export const TONAL_DB = 12;

/**
 * The share of the band's power in narrow spectral peaks, 0 to 1: high for a played tune (a flute or
 * a fiddle puts its power in partials), near 0 for breeze, rain or a crowd, whose spectrum is smooth.
 * The mean over 2048-sample frames (bins of about 11 Hz at the analysis rate), each bin judged
 * against the median of the 21 bins around it (about 225 Hz). Measured on the first loops: a lute,
 * fiddles, a recorder, a whistler and a flute 0.27 to 0.88; breeze with no player 0.003 to 0.011.
 */
export function tonalShare(x: Float32Array, sr: number): number {
  const n = 2048;
  const hop = 1024;
  const half = 10;
  const bin = sr / n;
  const a = Math.max(half, Math.ceil(TONAL_BAND[0] / bin));
  const b = Math.min(n / 2 - 1 - half, Math.floor(TONAL_BAND[1] / bin));
  const over = Math.pow(10, TONAL_DB / 10);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  const power = new Float64Array(n / 2);
  const around = new Float64Array(2 * half + 1);
  let sum = 0;
  let frames = 0;
  for (let s = 0; s + n <= x.length; s += hop) {
    for (let i = 0; i < n; i++) {
      re[i] = x[s + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
      im[i] = 0;
    }
    fftFast(re, im);
    for (let k = 0; k < n / 2; k++) power[k] = re[k]! * re[k]! + im[k]! * im[k]!;
    let tonal = 0;
    let total = 0;
    for (let k = a; k <= b; k++) {
      for (let j = 0; j < around.length; j++) around[j] = power[k - half + j]!;
      around.sort();
      total += power[k]!;
      if (power[k]! > around[half]! * over) tonal += power[k]!;
    }
    if (total > 0) {
      sum += tonal / total;
      frames++;
    }
  }
  return frames ? sum / frames : 0;
}

// ---------------------------------------------------------------- one track, end to end

export interface AnalyzeOptions {
  kind: TrackKind;
  /** The tempo the prompt asked for (the grid is searched near it). */
  askedBpm?: number;
  /** Beats per bar (the entry's `meter`; default 4 for a piece, 2 for a festival set). */
  beatsPerBar?: number;
}

export interface PcmAnalysis {
  seconds: number;
  lead: number;
  tail: number;
  bpm: number;
  downbeat: number;
  beatsPerBar: number;
  steadiness: number;
  /** The final chord's onset (a loop has none: its last loud moment). */
  finalChord: number;
  /** The final chord's downbeat on the grid, and the downbeat two bars before it (the outro). */
  finalDownbeat: number;
  outro?: number;
  cuts?: number[];
  loopStart?: number;
  loopEnd?: number;
  /** A loop's tonal share (`tonalShare`): a town musician has to carry a tune. */
  tonal?: number;
  key: KeyResult;
  /** The longest silence between the lead and the final chord, seconds. */
  silence: number;
  settle: Settle;
  candidates: TempoCandidate[];
}

const ms = (v: number): number => Math.round(v * 1000) / 1000;

/** The cuts: a phrase end every 8 bars from the downbeat, while a whole bar remains before the outro. */
export function festivalCuts(downbeat: number, bar: number, outro: number): number[] {
  const cuts: number[] = [];
  for (let k = 1; downbeat + 8 * bar * k < outro - bar * 0.25; k++) cuts.push(ms(downbeat + 8 * bar * k));
  return cuts;
}

export function analyzePcm(x: Float32Array, sr: number, o: AnalyzeOptions): PcmAnalysis {
  const seconds = x.length / sr;
  const db = windowDb(x, sr);
  const tr = trims(db, seconds);
  const beatsPerBar = o.beatsPerBar ?? (o.kind === 'festival' ? 2 : 4);
  const oe = onsetEnvelope(x, sr);
  const onset = finalOnset(oe, tr.lastLoud);
  const silence = longestSilence(db, tr.lead, o.kind === 'loop' ? tr.tail : onset);
  const empty = {
    seconds: ms(seconds),
    lead: ms(tr.lead),
    tail: ms(tr.tail),
    beatsPerBar,
    silence,
    settle: settle(db, onset),
    candidates: [] as TempoCandidate[],
  };
  if (o.kind === 'loop') {
    return {
      ...empty,
      bpm: 0,
      downbeat: 0,
      steadiness: 0,
      finalChord: ms(onset),
      finalDownbeat: 0,
      loopStart: ms(tr.lead + 0.5),
      loopEnd: ms(tr.tail - 0.5),
      tonal: Math.round(tonalShare(x, sr) * 1000) / 1000,
      key: {
        tonic: 'C',
        mode: 'major',
        finalRoot: null,
        bassTop: null,
        tonicShare: 0,
        bassByBar: [],
        modeFits: { major: 0, mixolydian: 0, minor: 0, dorian: 0 },
        modeMargin: 0,
      },
    };
  }
  const range = o.kind === 'festival' ? ([100, 130] as const) : undefined;
  const beat = analyzeBeat(oe, {
    asked: o.askedBpm,
    range,
    startS: tr.lead + 0.5,
    endS: Math.max(tr.lead + 2, onset - 0.5),
  });
  const bar = beat.period * beatsPerBar;
  const downbeat = pickDownbeat(oe, beat.first, beat.period, beatsPerBar, tr.lead - beat.period * 0.1, onset);
  const finalDownbeat = downbeat + Math.round((onset - downbeat) / bar) * bar;
  const key = analyzeKey(x, sr, { onset, downbeat, bar, end: onset });
  const result: PcmAnalysis = {
    ...empty,
    bpm: Math.round(beat.bpm * 100) / 100,
    downbeat: ms(downbeat),
    steadiness: Math.round(beat.steadiness * 10) / 10,
    finalChord: ms(onset),
    finalDownbeat: ms(finalDownbeat),
    key,
    candidates: beat.candidates,
  };
  if (o.kind === 'festival') {
    const outro = Math.max(downbeat, finalDownbeat - 2 * bar);
    result.outro = ms(outro);
    result.cuts = festivalCuts(downbeat, bar, outro);
  }
  return result;
}
